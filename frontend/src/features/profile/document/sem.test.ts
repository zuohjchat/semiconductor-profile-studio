import { describe, expect, it } from 'vitest'
import { ProfileCommandBus } from '../commands/bus'
import { createTemplateDocument } from '../document/templates'
import type { EngineeringSpec, TrenchNode } from './types'
import { calibrate, deviation, fitTrenchFromLines, reading, specMeasurements, transform, type Line } from './sem'

function withImage(bus: ProfileCommandBus, w = 640, h = 480) {
  expect(bus.dispatch({
    type: 'artboard.set_reference',
    reference: {
      dataUrl: 'data:image/png;base64,AA==', name: 'sem_a.png',
      pixelWidth: w, pixelHeight: h, x: 100, y: 20, w: w / 2, h: h / 2,
      opacity: 0.7, rotation: 0, locked: false, visible: true,
    },
  }).ok).toBe(true)
  return bus.getDocument().artboards[0]
}

describe('SEM calibration, coordinate transforms, multi-point spec comparison & trench fit', () => {
  it('preserves physical readings across pan, rotation, and uniform scale, and rejects distortion or image swap', () => {
    const bus = new ProfileCommandBus(createTemplateDocument('blank'))
    const ab = () => bus.getDocument().artboards[0]
    withImage(bus)
    expect(bus.dispatch({
      type: 'artboard.calibrate_scale',
      points: [{ x: 100, y: 50 }, { x: 260, y: 50 }],
      length: 1, unit: 'um', pxPerUm: 80, scaleMode: 'calibrated',
    }).ok).toBe(true)

    const imgId = ab().referenceImage!.imageId!
    const rev = ab().calibration!.revision!
    const line: Line = {
      id: 'l_d1', imageId: imgId, revision: rev,
      a: { x: 200, y: 100 }, b: { x: 200, y: 340 },
      label: 'D1', kind: 'Trench Depth', method: 'manual', unit: 'nm',
    }
    expect(bus.dispatch({ type: 'sem.accept', lines: [line] }).ok).toBe(true)
    expect(reading(ab(), ab().semLines![0])).toBeCloseTo(1500, 6)

    // Pan + rotate 35 deg + uniform 1.25x scale -> physical reading stays identical!
    expect(bus.dispatch({
      type: 'artboard.update_reference',
      patch: { x: 140, y: 55, w: 400, h: 300, rotation: 35 },
    }).ok).toBe(true)
    expect(ab().scaleMode).toBe('calibrated')
    expect(reading(ab(), ab().semLines![0])).toBeCloseTo(1500, 6)
    const tr = transform(ab().referenceImage!)
    expect(tr.source(tr.board({ x: 200, y: 100 })).x).toBeCloseTo(200, 6)
    expect(tr.source(tr.board({ x: 200, y: 100 })).y).toBeCloseTo(100, 6)

    // Non-uniform scale -> unreliable, drops calibrated mode & refuses physical reading
    expect(bus.dispatch({ type: 'artboard.update_reference', patch: { w: 450, h: 300 } }).ok).toBe(true)
    expect(ab().scaleMode).toBe('schematic')
    expect(reading(ab(), ab().semLines![0])).toBeUndefined()

    // Restore uniform scale + recalibrate to 2 um -> preserves history and updates current reading
    expect(bus.dispatch({ type: 'artboard.update_reference', patch: { w: 400, h: 300 } }).ok).toBe(true)
    expect(bus.dispatch({
      type: 'artboard.calibrate_scale',
      points: [{ x: 100, y: 50 }, { x: 260, y: 50 }],
      length: 2, unit: 'um', pxPerUm: 50, scaleMode: 'calibrated',
    }).ok).toBe(true)
    expect(reading(ab(), ab().semLines![0])).toBeCloseTo(3000, 6)
    expect(ab().semLines![0].history?.length).toBe(1)
    expect(ab().semLines![0].history?.[0].value).toBeCloseTo(1500, 6)

    // Swapping image clears calibration and refuses to inherit old calibration
    withImage(bus, 880, 680)
    expect(ab().calibration).toBeUndefined()
    expect(ab().scaleMode).toBe('schematic')
    expect(reading(ab(), ab().semLines![0])).toBeUndefined()
    expect(calibrate(ab().referenceImage!, [{ x: 0, y: 0 }, { x: 900, y: 0 }], 1, 'um', 'bad')).toBeUndefined()
  })

  it('tracks 5 GOX measurements (48, 51, 54, 57, 49 nm) on 50 ± 5 nm, range-only, um, mismatch, and legacy compatibility', () => {
    const bus = new ProfileCommandBus(createTemplateDocument('dtmos'))
    const ab = () => bus.getDocument().artboards[0]
    withImage(bus, 1000, 500)
    const tr = bus.getDocument().nodes.gate_tr as TrenchNode
    expect(bus.dispatch({
      type: 'spec.set', nodeId: tr.id, paramKey: 'oxideThick',
      spec: { nominal: 50, min: 45, max: 55, unit: 'nm' },
    }).ok).toBe(true)
    expect(bus.dispatch({
      type: 'artboard.calibrate_scale',
      points: [{ x: 100, y: 20 }, { x: 600, y: 20 }],
      length: 500, unit: 'nm', pxPerUm: 500, scaleMode: 'calibrated',
    }).ok).toBe(true) // 1 px = 1 nm

    const imgId = ab().referenceImage!.imageId!
    const rev = ab().calibration!.revision!
    const samples = [48, 51, 54, 57, 49]
    const lines: Line[] = samples.map((nm, i) => ({
      id: `gox_${i + 1}`, imageId: imgId, revision: rev,
      a: { x: 100, y: 100 + i * 20 }, b: { x: 100 + nm, y: 100 + i * 20 },
      label: `T${i + 1}`, kind: 'Sidewall Oxide', method: 'snap', unit: 'nm',
      spec: { node: tr.id, key: 'oxideThick', matched: true },
    }))
    expect(bus.dispatch({ type: 'sem.accept', lines }).ok).toBe(true)

    // Design spec truth is NEVER mutated by measurements
    const spec = bus.getDocument().nodes.gate_tr.specs!.oxideThick
    expect(spec).toMatchObject({ nominal: 50, min: 45, max: 55, unit: 'nm' })

    const items = specMeasurements(ab(), tr.id, 'oxideThick', spec)
    expect(items).toHaveLength(5)
    expect(items.map(i => i.nm)).toEqual([48, 51, 54, 57, 49])
    expect(items[3].diff).toEqual({ delta: 7, above: 2, below: 0 })

    // Lower bound, range-only (no invented nominal), um normalization, and mismatched location
    expect(deviation(42, spec, true)).toEqual({ delta: -8, above: 0, below: 3 })
    const rangeOnly: EngineeringSpec = { min: 45, max: 55, unit: 'nm' }
    expect(deviation(57, rangeOnly, true)).toEqual({ delta: undefined, above: 2, below: 0 })
    const inUm: EngineeringSpec = { nominal: 0.05, min: 0.045, max: 0.055, unit: 'um' }
    expect(deviation(57, inUm, true)).toEqual({ delta: 7, above: 2, below: 0 })
    expect(deviation(57, spec, false)).toBeUndefined()

    // Legacy single measurement compatibility (without creating a second active copy)
    const legacySpec: EngineeringSpec = {
      nominal: 50, min: 45, max: 55, unit: 'nm',
      measurement: { value: 0.057, unit: 'um', source: 'SEM-legacy', calibrated: true, location: 'Sidewall' },
    }
    const blankAb = createTemplateDocument('blank').artboards[0]
    const legacyItems = specMeasurements(blankAb, 'n1', 'oxideThick', legacySpec)
    expect(legacyItems).toHaveLength(1)
    expect(legacyItems[0].source).toBe('legacy')
    expect(legacyItems[0].nm).toBeCloseTo(57, 6)
    expect(legacyItems[0].diff).toEqual({ delta: 7, above: 2, below: 0 })

    // Artboard clone remaps semLines IDs & spec.node references cleanly
    const cloneRes = bus.dispatch({ type: 'doc.create_artboard', name: 'Copy', copyFromId: ab().id })
    expect(cloneRes.ok).toBe(true)
    const clonedAb = bus.getDocument().artboards[1]
    expect(clonedAb.semLines).toHaveLength(5)
    expect(clonedAb.semLines![0].id).not.toBe(ab().semLines![0].id)
    expect(clonedAb.semLines![0].spec?.node).not.toBe(tr.id)
    expect(clonedAb.nodeIds).toContain(clonedAb.semLines![0].spec?.node)
  })

  it('fits a parametric trench only when sufficient geometric evidence exists and refuses otherwise', () => {
    const bus = new ProfileCommandBus(createTemplateDocument('blank'))
    const ab = () => bus.getDocument().artboards[0]
    withImage(bus, 640, 480)
    expect(fitTrenchFromLines(ab(), 'tr_fit')).toBeNull()

    expect(bus.dispatch({
      type: 'artboard.calibrate_scale',
      points: [{ x: 205, y: 52 }, { x: 365, y: 52 }],
      length: 1, unit: 'um', pxPerUm: 80, scaleMode: 'calibrated',
    }).ok).toBe(true)
    const imgId = ab().referenceImage!.imageId!
    const rev = ab().calibration!.revision!
    expect(bus.dispatch({
      type: 'sem.accept',
      lines: [
        { id: 'd1', imageId: imgId, revision: rev, a: { x: 285, y: 100 }, b: { x: 285, y: 340 }, label: 'D1', kind: 'Trench Depth', method: 'snap', unit: 'nm' },
      ],
    }).ok).toBe(true)
    // Depth alone without Top CD must refuse
    expect(fitTrenchFromLines(ab(), 'tr_fit')).toBeNull()

    expect(bus.dispatch({
      type: 'sem.accept',
      lines: [
        { id: 'w1', imageId: imgId, revision: rev, a: { x: 185, y: 160 }, b: { x: 385, y: 160 }, label: 'W1', kind: 'Top CD', method: 'snap', unit: 'nm' },
        { id: 'w2', imageId: imgId, revision: rev, a: { x: 205, y: 280 }, b: { x: 365, y: 280 }, label: 'W2', kind: 'Bottom CD', method: 'snap', unit: 'nm' },
        { id: 't1', imageId: imgId, revision: rev, a: { x: 185, y: 190 }, b: { x: 205, y: 190 }, label: 'T1', kind: 'Sidewall Oxide', method: 'snap', unit: 'nm' },
      ],
    }).ok).toBe(true)
    const fitted = fitTrenchFromLines(ab(), 'tr_fit')
    expect(fitted).not.toBeNull()
    expect(fitted!.type).toBe('trench')
    expect(fitted!.specs?.depth?.nominal).toBeCloseTo(1.5, 3)
    expect(fitted!.specs?.width?.nominal).toBeCloseTo(1.25, 3)
    expect(fitted!.specs?.oxideThick?.nominal).toBeCloseTo(125, 1)
    expect(fitted!.taper).toBeGreaterThan(0)
    expect(bus.dispatch({ type: 'node.add', node: fitted! }).ok).toBe(true)
  })
})
