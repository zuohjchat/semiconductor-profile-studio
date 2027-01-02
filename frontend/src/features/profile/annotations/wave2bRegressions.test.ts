import { describe, expect, it } from 'vitest'
import { buildAutoDimensionCommands, generateAutoDimensionCandidates } from './autoDimension'
import { ProfileCommandBus } from '../commands/bus'
import { deviation, formatPreciseNumber, specMeasurements } from '../document/sem'
import { SPROFILE_SCHEMA_VERSION, type EngineeringSpec, type ProfileDocument } from '../document/types'
import { serializeDocument, validateDocument } from '../document/validator'

function makeCalibratedDoc(nonUniformHint = false): ProfileDocument {
  return {
    schemaVersion: SPROFILE_SCHEMA_VERSION,
    id: 'doc_cal_reg',
    name: 'Calibrated_Regression',
    updatedAt: '2027-01-02T00:00:00.000Z',
    pubStyle: 'corporate',
    activeArtboardId: 'ab_cal',
    artboards: [
      {
        id: 'ab_cal',
        name: 'Calibrated',
        width: 800,
        height: 500,
        scaleMode: 'calibrated',
        calibration: { pxPerUm: 100, unit: 'um' },
        styleOverrides: nonUniformHint ? { nonUniformHint: true } : undefined,
        nodeIds: ['tr_1', 'br_1', 'ly_thin'],
      },
    ],
    nodes: {
      tr_1: {
        id: 'tr_1', type: 'trench', name: 'Gate Trench', x: 200, y: 100, w: 100, h: 200,
        taper: 10, radius: 12, oxideThick: 5, bottomEtch: false, splitPoly: false,
        oxideMat: 'oxide', fillMat: 'poly_n', lowerFillMat: 'poly_p', fillHeightRatio: 0.9,
        visible: true, locked: false,
      },
      br_1: {
        id: 'br_1', type: 'branch', name: 'Side Branch', originX: 300, originY: 180,
        angleDeg: 30, length: 60, entryW: 20, tipW: 10, lockMode: 'fixed_length',
        oxideThick: 4, oxideMat: 'oxide', fillMat: 'poly_n', visible: true, locked: false,
      },
      ly_thin: {
        id: 'ly_thin', type: 'layer', name: 'Thin GOX', x: 60, y: 80, w: 600, h: 20,
        mat: 'oxide', label: 'GOX', thin: true, visible: true, locked: false,
      },
    },
    bindings: [],
    components: [],
    provenance: { source: 'user_specified' },
  }
}

describe('Phase 3 Wave 2b Review Regressions (dc3a85b)', () => {
  it('never derives 0.743 um for trench taper angle on 100 px/um calibrated artboard; respects feature dimensionality and non-uniform guard', () => {
    const doc = makeCalibratedDoc(false)
    const preview = generateAutoDimensionCandidates(doc, { artboardId: 'ab_cal' })

    const angleCand = preview.candidates.find((c) => c.targetNodeId === 'tr_1' && c.featureKind === 'trench_taper_angle')!
    expect(angleCand).toBeDefined()
    expect(angleCand.calibratedValue?.unit).toBe('deg')
    // atan2(200, 10) = 87.13759... deg -> 87.14°
    expect(angleCand.calibratedValue?.value).toBeCloseTo(87.14, 2)
    expect(angleCand.previewLabel).not.toContain('0.743')
    expect(angleCand.previewLabel).not.toContain('μm')
    expect(angleCand.previewLabel).toContain('°')

    const branchAngle = preview.candidates.find((c) => c.targetNodeId === 'br_1' && c.featureKind === 'branch_angle')!
    expect(branchAngle.calibratedValue).toEqual({ value: 30, unit: 'deg' })

    // True geometry lengths: depth=200px -> 2 um, topWidth=100px -> 1 um, bottomWidth=80px -> 0.8 um
    const depthCand = preview.candidates.find((c) => c.targetNodeId === 'tr_1' && c.featureKind === 'trench_depth')!
    expect(depthCand.calibratedValue).toEqual({ value: 2, unit: 'um' })
    const botWCand = preview.candidates.find((c) => c.targetNodeId === 'tr_1' && c.featureKind === 'trench_bottom_width')!
    expect(botWCand.calibratedValue).toEqual({ value: 0.8, unit: 'um' })

    // Thin layer (visual exaggeration) must NOT fabricate calibrated thickness
    const thinCand = preview.candidates.find((c) => c.targetNodeId === 'ly_thin' && c.featureKind === 'layer_thickness')!
    expect(thinCand.calibratedValue).toBeUndefined()
    expect(thinCand.status).toBe('missing_spec')

    // Adopting calibrated candidates must NOT write fabricated nominal into node.specs
    const bus = new ProfileCommandBus(doc)
    const cmds = buildAutoDimensionCommands(bus.getDocument(), [angleCand, depthCand], { artboardId: 'ab_cal' })
    expect(bus.dispatchBatch(cmds).ok).toBe(true)
    expect(bus.getDocument().nodes.tr_1.specs?.taperAngle).toBeUndefined()
    expect(bus.getDocument().nodes.tr_1.specs?.depth).toBeUndefined()

    // Non-uniform hint artboard must suppress ALL calibrated derivations
    const nonUniPreview = generateAutoDimensionCandidates(makeCalibratedDoc(true), { artboardId: 'ab_cal' })
    expect(nonUniPreview.candidates.every((c) => c.calibratedValue === undefined)).toBe(true)
  })

  it('preserves 5 external measurements + legacy measurement across spec.set, shared bind/update/unbind, save/reopen, and undo/redo', () => {
    const doc = makeCalibratedDoc(false)
    doc.nodes.tr_1.specs = {
      oxideThick: {
        nominal: 50,
        min: 45,
        max: 55,
        unit: 'nm',
        measurement: { value: 49.5, unit: 'nm', source: 'Legacy TEM', calibrated: true, location: 'Legacy' },
        measurements: [
          { id: 'm1', value: 48, unit: 'nm', source: 'TEM #1', location: 'L-Top', calibrated: true },
          { id: 'm2', value: 51, unit: 'nm', source: 'TEM #1', location: 'L-Mid', calibrated: true },
          { id: 'm3', value: 54, unit: 'nm', source: 'TEM #2', location: 'R-Mid', calibrated: true },
          { id: 'm4', value: 57, unit: 'nm', source: 'TEM #2', location: 'Bottom', calibrated: true },
          { id: 'm5', value: 490, unit: 'A', source: 'Ellipsometer', location: 'Cap', calibrated: true },
        ],
      },
    }

    const bus = new ProfileCommandBus(doc)
    // 1. Modify design spec via spec.set without passing measurements -> MUST preserve all 6!
    expect(bus.dispatch({
      type: 'spec.set',
      nodeId: 'tr_1',
      paramKey: 'oxideThick',
      spec: { nominal: 52, min: 47, max: 57, unit: 'nm' },
    }).ok).toBe(true)
    expect(bus.getDocument().nodes.tr_1.specs!.oxideThick.measurement?.value).toBe(49.5)
    expect(bus.getDocument().nodes.tr_1.specs!.oxideThick.measurements?.length).toBe(5)

    // 2. Bind to shared variable -> MUST preserve all 6!
    expect(bus.dispatch({
      type: 'spec.create_shared',
      varId: 'sv_gox',
      name: 't_ox',
      nominal: 50,
      min: 45,
      max: 55,
      unit: 'nm',
      bindTargets: [{ nodeId: 'tr_1', paramKey: 'oxideThick' }],
    }).ok).toBe(true)
    expect(bus.getDocument().nodes.tr_1.specs!.oxideThick.measurements?.length).toBe(5)
    expect(bus.getDocument().nodes.tr_1.specs!.oxideThick.measurement?.value).toBe(49.5)

    // 3. Unbind shared variable -> MUST preserve all 6!
    expect(bus.dispatch({ type: 'spec.unbind_shared', nodeId: 'tr_1', paramKey: 'oxideThick' }).ok).toBe(true)
    expect(bus.getDocument().nodes.tr_1.specs!.oxideThick.measurements?.length).toBe(5)

    // 4. Serialize & reopen round-trip
    const reopened = validateDocument(JSON.parse(serializeDocument(bus.getDocument())))
    expect(reopened.ok).toBe(true)
    expect(reopened.document?.nodes.tr_1.specs?.oxideThick.measurements?.length).toBe(5)
    expect(reopened.document?.nodes.tr_1.specs?.oxideThick.measurement?.value).toBe(49.5)

    // 5. Undo & Redo
    expect(bus.undo()).toBe(true)
    expect(bus.undo()).toBe(true)
    expect(bus.getDocument().nodes.tr_1.specs!.oxideThick.measurements?.length).toBe(5)
    expect(bus.redo()).toBe(true)
    expect(bus.getDocument().nodes.tr_1.specs!.oxideThick.measurements?.length).toBe(5)
  })

  it('judges nominal-only as reference_only, avoids pre-rounding 55.00004 nm, and handles one-sided bounds & unit mismatch', () => {
    // 1. Nominal-only 50 nm with 57 nm measurement -> delta +7 nm, status 'reference_only' (NOT 'pass'!)
    const nomOnly: EngineeringSpec = {
      nominal: 50,
      unit: 'nm',
      measurements: [{ id: 'm1', value: 57, unit: 'nm', source: 'TEM', calibrated: true }],
    }
    const nomItems = specMeasurements('n1', 'gox', nomOnly)
    expect(nomItems[0].diff?.delta).toBe(7)
    expect(nomItems[0].status).toBe('reference_only')

    // 2. Upper limit 55 nm, actual 55.00004 nm -> MUST NOT round to 55 before judging!
    const highPrec: EngineeringSpec = {
      nominal: 50,
      min: 45,
      max: 55,
      unit: 'nm',
      measurements: [
        { id: 'm_over', value: 55.00004, unit: 'nm', source: 'TEM', calibrated: true },
        { id: 'm_exact', value: 55, unit: 'nm', source: 'TEM', calibrated: true },
      ],
    }
    const hpItems = specMeasurements('n1', 'gox', highPrec)
    expect(hpItems[0].status).toBe('above')
    expect(hpItems[0].diff?.above).toBeCloseTo(0.00004, 9)
    expect(formatPreciseNumber(hpItems[0].diff!.above!)).toBe('0.00004')
    expect(hpItems[1].status).toBe('pass')
    expect(hpItems[1].diff?.above).toBe(0)

    // 3. One-sided upper limit only (max 55 nm)
    const upperOnly: EngineeringSpec = {
      max: 55,
      unit: 'nm',
      measurements: [
        { id: 'm_ok', value: 54, unit: 'nm', source: 'TEM', calibrated: true },
        { id: 'm_ng', value: 55.00004, unit: 'nm', source: 'TEM', calibrated: true },
      ],
    }
    const uoItems = specMeasurements('n1', 'gox', upperOnly)
    expect(uoItems[0].status).toBe('pass')
    expect(uoItems[1].status).toBe('above')

    // 4. Unit mismatch (deg spec vs nm measurement)
    const degSpec: EngineeringSpec = {
      nominal: 88,
      min: 86,
      max: 90,
      unit: 'deg',
      measurements: [{ id: 'm_bad', value: 88, unit: 'nm', source: 'TEM', calibrated: true }],
    }
    expect(specMeasurements('n1', 'angle', degSpec)[0].status).toBe('unit_mismatch')

    // 5. Direct deviation precision check
    expect(deviation(55.00004, { max: 55, unit: 'nm' }, true)?.above).toBeCloseTo(0.00004, 9)
  })
})
