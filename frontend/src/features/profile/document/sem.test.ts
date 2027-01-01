import { describe, expect, it } from 'vitest'
import { ProfileCommandBus } from '../commands/bus'
import { createTemplateDocument } from '../document/templates'
import type { EngineeringSpec } from './types'
import { calibrate, deviation, specMeasurements, transform } from './sem'

function withImage(bus: ProfileCommandBus, w = 640, h = 480) {
  expect(bus.dispatch({
    type: 'artboard.set_reference',
    reference: {
      dataUrl: 'data:image/png;base64,AA==', name: 'underlay_a.png',
      pixelWidth: w, pixelHeight: h, x: 100, y: 20, w: w / 2, h: h / 2,
      opacity: 0.7, rotation: 0, locked: false, visible: true,
    },
  }).ok).toBe(true)
}

describe('Underlay calibration, coordinate transforms & spec deviation helpers', () => {
  it('preserves calibration across pan, rotation, and uniform scale, and drops calibrated mode on distortion or image swap', () => {
    const bus = new ProfileCommandBus(createTemplateDocument('blank'))
    const ab = () => bus.getDocument().artboards[0]
    withImage(bus)
    expect(bus.dispatch({
      type: 'artboard.calibrate_scale',
      points: [{ x: 100, y: 50 }, { x: 260, y: 50 }],
      length: 1, unit: 'um', pxPerUm: 80, scaleMode: 'calibrated',
    }).ok).toBe(true)
    expect(ab().calibration?.sourcePxPerUm).toBeCloseTo(160, 6)

    // Pan + rotate 35 deg + uniform 1.25x scale -> stays calibrated and round-trips coords
    expect(bus.dispatch({
      type: 'artboard.update_reference',
      patch: { x: 140, y: 55, w: 400, h: 300, rotation: 35 },
    }).ok).toBe(true)
    expect(ab().scaleMode).toBe('calibrated')
    const tr = transform(ab().referenceImage!)
    expect(tr.reliable).toBe(true)
    expect(tr.source(tr.board({ x: 200, y: 100 })).x).toBeCloseTo(200, 6)
    expect(tr.source(tr.board({ x: 200, y: 100 })).y).toBeCloseTo(100, 6)

    // Non-uniform scale -> unreliable, drops calibrated mode
    expect(bus.dispatch({ type: 'artboard.update_reference', patch: { w: 450, h: 300 } }).ok).toBe(true)
    expect(ab().scaleMode).toBe('schematic')
    expect(transform(ab().referenceImage!).reliable).toBe(false)

    // Swapping image clears calibration and refuses to inherit old calibration
    withImage(bus, 880, 680)
    expect(ab().calibration).toBeUndefined()
    expect(ab().scaleMode).toBe('schematic')
    expect(calibrate(ab().referenceImage!, [{ x: 0, y: 0 }, { x: 900, y: 0 }], 1, 'um', 'bad')).toBeUndefined()
  })

  it('computes spec deviation for 50 ± 5 nm (upper, lower, range-only, um, mismatch) and legacy measurement compatibility', () => {
    const spec: EngineeringSpec = { nominal: 50, min: 45, max: 55, unit: 'nm' }
    expect(deviation(57, spec, true)).toEqual({ delta: 7, above: 2, below: 0 })
    expect(deviation(42, spec, true)).toEqual({ delta: -8, above: 0, below: 3 })
    expect(deviation(57, { min: 45, max: 55, unit: 'nm' }, true)).toEqual({ delta: undefined, above: 2, below: 0 })
    expect(deviation(57, { nominal: 0.05, min: 0.045, max: 0.055, unit: 'um' }, true)).toEqual({ delta: 7, above: 2, below: 0 })
    expect(deviation(57, spec, false)).toBeUndefined()

    const legacySpec: EngineeringSpec = {
      ...spec,
      measurement: { value: 0.057, unit: 'um', source: 'TEM-tool', calibrated: true, location: 'Sidewall' },
    }
    const items = specMeasurements('n1', 'oxideThick', legacySpec)
    expect(items).toHaveLength(1)
    expect(items[0].nm).toBeCloseTo(57, 6)
    expect(items[0].diff).toEqual({ delta: 7, above: 2, below: 0 })
  })
})
