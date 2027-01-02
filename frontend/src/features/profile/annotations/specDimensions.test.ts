import { describe, expect, it } from 'vitest'
import { buildAutoDimensionCommands, generateAutoDimensionCandidates } from './autoDimension'
import { isDimensionVisible } from './specDimensions'
import { ProfileCommandBus } from '../commands/bus'
import { specMeasurements } from '../document/sem'
import { SPROFILE_SCHEMA_VERSION, type DimensionNode, type ProfileDocument } from '../document/types'
import { serializeDocument, validateDocument } from '../document/validator'

function buildComplexProfileDoc(): ProfileDocument {
  return {
    schemaVersion: SPROFILE_SCHEMA_VERSION,
    id: 'doc_complex_dim_test',
    name: 'SiC_Double_Trench_Spec_Test',
    updatedAt: '2027-01-02T00:00:00.000Z',
    pubStyle: 'corporate',
    activeArtboardId: 'ab_1',
    artboards: [
      {
        id: 'ab_1',
        name: 'Baseline',
        subtitle: 'Double Trench Spec Map',
        width: 960,
        height: 560,
        scaleMode: 'engineering_schematic',
        nodeIds: [
          'ly_sub', 'ly_drift', 'ly_pbase', 'ly_gox_cap',
          'tr_left', 'tr_right',
          'imp_p1', 'imp_p2',
          'br_1', 'path_free',
          'dm_manual',
        ],
      },
      {
        id: 'ab_2',
        name: 'Exp A (Deep)',
        subtitle: 'Deeper Trench Variant',
        width: 960,
        height: 560,
        scaleMode: 'engineering_schematic',
        nodeIds: ['ly_sub_2', 'tr_exp'],
      },
    ],
    nodes: {
      ly_sub: {
        id: 'ly_sub', type: 'layer', name: 'N+ Substrate', x: 60, y: 420, w: 820, h: 90,
        mat: 'n_sub', label: 'N⁺ Sub', thin: false, visible: true, locked: false,
        specs: { thickness: { nominal: 150, unit: 'um' } },
      },
      ly_drift: {
        id: 'ly_drift', type: 'layer', name: 'N- Drift EPI', x: 60, y: 200, w: 820, h: 220,
        mat: 'n_drift', label: 'N⁻ Drift', thin: false, visible: true, locked: false,
        specs: { thickness: { nominal: 10, min: 9.5, max: 10.5, unit: 'um' } },
      },
      ly_pbase: {
        id: 'ly_pbase', type: 'layer', name: 'P-Base', x: 60, y: 140, w: 820, h: 60,
        mat: 'p_base', label: 'P-Base', thin: false, visible: true, locked: false,
        specs: { thickness: { nominal: 0.8, min: 0.72, max: 0.88, unit: 'um' } },
      },
      ly_gox_cap: {
        id: 'ly_gox_cap', type: 'layer', name: 'ILD Oxide', x: 60, y: 112, w: 820, h: 28,
        mat: 'oxide', label: 'ILD', thin: true, visible: true, locked: false,
        specs: { thickness: { nominal: 600, min: 540, max: 660, unit: 'nm' } },
      },
      tr_left: {
        id: 'tr_left', type: 'trench', name: 'Gate Trench L', x: 220, y: 140, w: 110, h: 190,
        taper: 8, radius: 14, oxideThick: 12, bottomEtch: false, splitPoly: false,
        oxideMat: 'oxide', fillMat: 'poly_n', lowerFillMat: 'poly_p', fillHeightRatio: 0.9,
        visible: true, locked: false, roleTag: 'Gate L',
        specs: {
          depth: { nominal: 1.4, min: 1.3, max: 1.5, unit: 'um' },
          width: { nominal: 0.9, min: 0.85, max: 0.95, unit: 'um' },
          bottomWidth: { nominal: 0.72, unit: 'um' },
          radius: { nominal: 120, unit: 'nm' },
          taperAngle: { nominal: 86, min: 84, max: 88, unit: 'deg' },
          oxideThick: { nominal: 50, min: 45, max: 55, unit: 'nm' },
          bottomOxideThick: { nominal: 85, min: 75, max: 95, unit: 'nm' },
          pitch: { nominal: 3.2, min: 3.1, max: 3.3, unit: 'um' },
          spacing: { nominal: 2.3, unit: 'um' },
        },
      },
      tr_right: {
        id: 'tr_right', type: 'trench', name: 'Gate Trench R', x: 520, y: 140, w: 110, h: 190,
        taper: 8, radius: 14, oxideThick: 12, bottomEtch: false, splitPoly: false,
        oxideMat: 'oxide', fillMat: 'poly_n', lowerFillMat: 'poly_p', fillHeightRatio: 0.9,
        visible: true, locked: false, roleTag: 'Gate R',
        specs: {
          depth: { nominal: 1.4, min: 1.3, max: 1.5, unit: 'um' },
          width: { nominal: 0.9, unit: 'um' },
          oxideThick: { nominal: 50, min: 45, max: 55, unit: 'nm' },
          bottomOxideThick: { nominal: 85, min: 75, max: 95, unit: 'nm' },
        },
      },
      imp_p1: {
        id: 'imp_p1', type: 'implant', name: 'P+ Shield L', x: 210, y: 330, w: 130, h: 36, radius: 10,
        mat: 'p_shield', label: 'P⁺ L', visible: true, locked: false,
        specs: { height: { nominal: 0.45, unit: 'um' }, width: { nominal: 1.1, unit: 'um' } },
      },
      imp_p2: {
        id: 'imp_p2', type: 'implant', name: 'P+ Shield R', x: 510, y: 330, w: 130, h: 36, radius: 10,
        mat: 'p_shield', label: 'P⁺ R', visible: true, locked: false,
        specs: { height: { nominal: 0.45, unit: 'um' } },
      },
      br_1: {
        id: 'br_1', type: 'branch', name: 'Side Branch', originX: 330, originY: 220, angleDeg: 35,
        length: 72, entryW: 24, tipW: 14, lockMode: 'fixed_length', oxideThick: 6,
        oxideMat: 'oxide', fillMat: 'poly_n', visible: true, locked: false,
        specs: { length: { nominal: 0.6, unit: 'um' }, angleDeg: { nominal: 35, unit: 'deg' } },
      },
      path_free: {
        id: 'path_free', type: 'path', name: 'LOCOS Beak',
        anchors: [{ x: 100, y: 120 }, { x: 160, y: 115 }, { x: 170, y: 140 }, { x: 100, y: 140 }],
        closed: true, mat: 'oxide', visible: true, locked: false,
      },
      dm_manual: {
        id: 'dm_manual', type: 'dimension', name: 'Manual Contact CD',
        x1: 380, y1: 100, x2: 460, y2: 100, label: '[M1] Contact CD: 0.45 μm',
        dimNumber: 'M1', manualNumber: true, manualLabelText: true, manualLabelPos: true,
        labelX: 420, labelY: 82, featureKind: 'manual', location: 'custom',
        visible: true, locked: false,
      },
      ly_sub_2: {
        id: 'ly_sub_2', type: 'layer', name: 'N+ Sub (Exp A)', x: 60, y: 420, w: 820, h: 90,
        mat: 'n_sub', label: 'N⁺ Sub', thin: false, visible: true, locked: false,
      },
      tr_exp: {
        id: 'tr_exp', type: 'trench', name: 'Deep Trench', x: 360, y: 140, w: 110, h: 240,
        taper: 6, radius: 12, oxideThick: 10, bottomEtch: false, splitPoly: false,
        oxideMat: 'oxide', fillMat: 'poly_n', lowerFillMat: 'poly_p', fillHeightRatio: 0.9,
        visible: true, locked: false,
        specs: { depth: { nominal: 2.0, unit: 'um' }, oxideThick: { nominal: 60, unit: 'nm' } },
      },
    },
    bindings: [],
    components: [],
    provenance: { source: 'user_specified' },
  }
}

describe('Phase 3 Wave 2b: Auto-Dimensioning, Layers, Lifecycle & Passive Measurements', () => {
  it('generates 20+ spec dimensions across 3+ groups, deduplicates on re-run, preserves manual edits, and supports 1-step Undo/Redo', () => {
    const bus = new ProfileCommandBus(buildComplexProfileDoc())

    // 1. Selection scope vs artboard scope
    const selPreview = generateAutoDimensionCandidates(bus.getDocument(), { selectedIds: ['tr_left'] })
    expect(selPreview.scope).toBe('selection')
    expect(selPreview.candidates.some((c) => c.featureKind === 'trench_sidewall_oxide' && c.location === 'left_sidewall')).toBe(true)
    expect(selPreview.candidates.some((c) => c.featureKind === 'trench_bottom_oxide' && c.location === 'bottom')).toBe(true)

    const fullPreview = generateAutoDimensionCandidates(bus.getDocument())
    expect(fullPreview.scope).toBe('artboard')
    expect(fullPreview.newCount).toBeGreaterThanOrEqual(20)
    expect(fullPreview.ambiguousCount).toBeGreaterThanOrEqual(1) // path_free

    // Verify schematic pixels are NEVER turned into fake engineering specs (imp_p2 has no width spec!)
    const imp2Width = fullPreview.candidates.find((c) => c.targetNodeId === 'imp_p2' && c.featureKind === 'implant_width')
    expect(imp2Width?.status).toBe('missing_spec')
    expect(imp2Width?.previewLabel).toContain('待補規格')

    // 2. Partial adoption (first 10) then adopt remaining
    const first10 = fullPreview.candidates.filter((c) => c.state === 'new').slice(0, 10)
    const batch1 = buildAutoDimensionCommands(bus.getDocument(), first10)
    const r1 = bus.dispatchBatch(batch1)
    expect(r1.ok).toBe(true)

    // Re-run preview: the 10 adopted must be marked 'existing' and NOT duplicated!
    const preview2 = generateAutoDimensionCandidates(bus.getDocument())
    expect(preview2.existingCount).toBe(10)
    const remaining = preview2.candidates.filter((c) => c.state === 'new')
    const r2 = bus.dispatchBatch(buildAutoDimensionCommands(bus.getDocument(), remaining))
    expect(r2.ok).toBe(true)

    const dims = Object.values(bus.getDocument().nodes).filter((n): n is DimensionNode => n.type === 'dimension')
    expect(dims.length).toBeGreaterThanOrEqual(21) // 20+ auto + 1 manual
    expect((bus.getDocument().dimensionGroups ?? []).length).toBeGreaterThanOrEqual(4)

    // Move one dimension's label independently without changing x1,y1,x2,y2
    const sideOxDim = dims.find((d) => d.targetNodeId === 'tr_left' && d.featureKind === 'trench_sidewall_oxide')!
    const origEndpoints = { x1: sideOxDim.x1, y1: sideOxDim.y1, x2: sideOxDim.x2, y2: sideOxDim.y2 }
    const origNum = sideOxDim.dimNumber
    bus.dispatch({ type: 'node.update', id: sideOxDim.id, patch: { labelX: 120, labelY: 210, manualLabelPos: true } })
    const moved = bus.getDocument().nodes[sideOxDim.id] as DimensionNode
    expect({ x1: moved.x1, y1: moved.y1, x2: moved.x2, y2: moved.y2 }).toEqual(origEndpoints)
    expect(moved.labelX).toBe(120)
    expect(moved.manualLabelPos).toBe(true)

    // Re-run dim.auto_generate: 0 duplicates, manual label position & dimNumber untouched!
    const r3 = bus.dispatch({ type: 'dim.auto_generate' })
    expect(r3.ok).toBe(true)
    const afterRerun = bus.getDocument().nodes[sideOxDim.id] as DimensionNode
    expect(afterRerun.dimNumber).toBe(origNum)
    expect(afterRerun.labelX).toBe(120)

    // 1-step Undo/Redo on batch
    expect(bus.undo()).toBe(true) // undo r3
    expect(bus.undo()).toBe(true) // undo move
    expect(bus.undo()).toBe(true) // undo r2 (entire remaining batch in 1 step!)
    const afterUndoCount = Object.values(bus.getDocument().nodes).filter((n) => n.type === 'dimension').length
    expect(afterUndoCount).toBe(11) // 10 + 1 manual
    expect(bus.redo()).toBe(true)
    expect(Object.values(bus.getDocument().nodes).filter((n) => n.type === 'dimension').length).toBe(dims.length)
  })

  it('tracks geometry move, spec update/clear, mirror/duplicate remapping, delete detachment, and group solo/restore', () => {
    const bus = new ProfileCommandBus(buildComplexProfileDoc())
    expect(bus.dispatch({ type: 'dim.auto_generate', targetIds: ['tr_left', 'tr_right'] }).ok).toBe(true)

    const findDim = (tid: string, kind: string) =>
      Object.values(bus.getDocument().nodes).find(
        (n): n is DimensionNode => n.type === 'dimension' && n.targetNodeId === tid && n.featureKind === kind,
      )

    const depthDim = findDim('tr_left', 'trench_depth')!
    const origX1 = depthDim.x1

    // Move tr_left by +40px -> depthDim endpoints follow automatically!
    expect(bus.dispatch({ type: 'node.update', id: 'tr_left', patch: { x: 260 } }).ok).toBe(true)
    expect(findDim('tr_left', 'trench_depth')!.x1).toBe(origX1 + 40)

    // Update spec -> label updates; Clear spec -> NO stale value remains!
    expect(bus.dispatch({ type: 'spec.set', nodeId: 'tr_left', paramKey: 'depth', spec: { nominal: 1.8, min: 1.7, max: 1.9, unit: 'um' } }).ok).toBe(true)
    expect(findDim('tr_left', 'trench_depth')!.label).toContain('1.8 ± 0.1 μm')

    expect(bus.dispatch({ type: 'spec.set', nodeId: 'tr_left', paramKey: 'depth', spec: null }).ok).toBe(true)
    const cleared = findDim('tr_left', 'trench_depth')!
    expect(cleared.status).toBe('missing_spec')
    expect(cleared.label).not.toContain('1.8')

    // Bottom etch removes bottom film -> bottom oxide dimension detaches!
    expect(bus.dispatch({ type: 'trench.remove_film_region', id: 'tr_left', region: 'bottom' }).ok).toBe(true)
    const botOx = findDim('tr_left', 'trench_bottom_oxide')!
    expect(botOx.status).toBe('detached')
    expect(botOx.label).not.toContain('85')

    // Mirror tr_right + its sidewall oxide dim together -> remaps targetNodeId and flips left_sidewall -> right_sidewall
    const rightSideDim = findDim('tr_right', 'trench_sidewall_oxide')!
    const mirRes = bus.dispatch({ type: 'node.mirror_horizontal', ids: ['tr_right', rightSideDim.id] })
    expect(mirRes.ok).toBe(true)
    if (!mirRes.ok) throw new Error(mirRes.reason)
    const mirroredDim = (mirRes.createdIds ?? [])
      .map((id) => bus.getDocument().nodes[id])
      .find((n): n is DimensionNode => n?.type === 'dimension')!
    expect(mirroredDim.targetNodeId).not.toBe('tr_right')
    expect(mirroredDim.location).toBe('right_sidewall')
    expect(mirroredDim.dimNumber).not.toBe(rightSideDim.dimNumber)

    // Duplicate a dimension WITHOUT its target -> must detach and NOT point to original!
    const dupSolo = bus.dispatch({ type: 'node.duplicate', ids: [rightSideDim.id] })
    expect(dupSolo.ok).toBe(true)
    if (!dupSolo.ok) throw new Error(dupSolo.reason)
    const orphanCopy = bus.getDocument().nodes[dupSolo.createdIds![0]] as DimensionNode
    expect(orphanCopy.targetNodeId).toBeUndefined()
    expect(orphanCopy.status).toBe('detached')

    // Delete tr_right -> bound dimensions detach & stop showing stale value
    expect(bus.dispatch({ type: 'node.delete', ids: ['tr_right'] }).ok).toBe(true)
    const afterDel = bus.getDocument().nodes[rightSideDim.id] as DimensionNode
    expect(afterDel.targetNodeId).toBeUndefined()
    expect(afterDel.status).toBe('detached')
    expect(afterDel.label).not.toContain('50')

    // Group visibility, Solo & Restore, and batch dim.assign_group
    const groups = bus.getDocument().dimensionGroups ?? []
    expect(groups.length).toBeGreaterThanOrEqual(3)
    const soloVis: Record<string, boolean> = {}
    groups.forEach((g, idx) => { soloVis[g.id] = idx === 0 })
    expect(bus.dispatch({ type: 'dim_group.set_visibility', visibility: soloVis }).ok).toBe(true)
    const hiddenDim = Object.values(bus.getDocument().nodes).find(
      (n): n is DimensionNode => n.type === 'dimension' && n.dimGroupId === groups[1].id,
    )!
    expect(isDimensionVisible(bus.getDocument(), hiddenDim)).toBe(false)

    // Serialize + reopen round-trip preserves dimensionGroups & numbers
    const text = serializeDocument(bus.getDocument())
    const reopened = validateDocument(JSON.parse(text))
    expect(reopened.ok).toBe(true)
    expect(reopened.document?.dimensionGroups?.length).toBe(groups.length)
  })

  it('validates GOX 50 ± 5 nm with 5 multi-location external measurements (48, 51, 54, 57, 49 nm) and unit conversions without overwriting design spec', () => {
    const bus = new ProfileCommandBus(buildComplexProfileDoc())
    const obsList = [
      { location: 'Left Sidewall Top', source: 'TEM #1', value: 48, unit: 'nm' as const },
      { location: 'Left Sidewall Mid', source: 'TEM #1', value: 51, unit: 'nm' as const },
      { location: 'Right Sidewall Mid', source: 'TEM #2', value: 54, unit: 'nm' as const },
      { location: 'Bottom Corner', source: 'TEM #2', value: 57, unit: 'nm' as const },
      { location: 'Right Sidewall Top', source: 'TEM #3', value: 49, unit: 'nm' as const },
      { location: 'Angstrom Check', source: 'Ellipsometer', value: 500, unit: 'A' as const },
      { location: 'Micron Check', source: 'SEM', value: 0.057, unit: 'um' as const },
    ]
    for (const m of obsList) {
      expect(bus.dispatch({ type: 'spec.add_measurement', nodeId: 'tr_left', paramKey: 'oxideThick', measurement: m }).ok).toBe(true)
    }

    const spec = bus.getDocument().nodes.tr_left.specs!.oxideThick
    // Design spec NEVER overwritten!
    expect(spec.nominal).toBe(50)
    expect(spec.min).toBe(45)
    expect(spec.max).toBe(55)

    const items = specMeasurements('tr_left', 'oxideThick', spec)
    expect(items.length).toBe(7)
    expect(items[0].diff).toEqual({ delta: -2, above: 0, below: 0 })
    expect(items[0].status).toBe('pass')
    expect(items[1].diff).toEqual({ delta: 1, above: 0, below: 0 })
    expect(items[2].diff).toEqual({ delta: 4, above: 0, below: 0 })
    expect(items[3].diff).toEqual({ delta: 7, above: 2, below: 0 })
    expect(items[3].status).toBe('above')
    expect(items[4].diff).toEqual({ delta: -1, above: 0, below: 0 })
    expect(items[5].nm).toBe(50) // 500 Å = 50 nm
    expect(items[5].diff).toEqual({ delta: 0, above: 0, below: 0 })
    expect(items[6].nm).toBe(57) // 0.057 μm = 57 nm
    expect(items[6].diff).toEqual({ delta: 7, above: 2, below: 0 })

    // Range-only spec (no nominal): must NOT fabricate nominal!
    const rangeOnlySpec = { min: 45, max: 55, unit: 'nm' as const, measurements: [{ id: 'm1', value: 42, unit: 'nm' as const, source: 'TEM' }] }
    const rangeItems = specMeasurements('n1', 'gox', rangeOnlySpec)
    expect(rangeItems[0].diff?.delta).toBeUndefined()
    expect(rangeItems[0].diff?.below).toBe(3)
    expect(rangeItems[0].status).toBe('below')
  })

  it('enforces AI candidate boundaries: AI can propose auto-dimensions but cannot overwrite design specs', () => {
    const bus = new ProfileCommandBus(buildComplexProfileDoc())
    const okAi = bus.dispatch({ type: 'dim.auto_generate', targetIds: ['tr_left'] }, { provenance: 'ai_candidate' })
    expect(okAi.ok).toBe(true)
    if (!okAi.ok) throw new Error(okAi.reason)
    const createdDim = bus.getDocument().nodes[okAi.createdIds![0]]
    expect(createdDim.provenance?.source).toBe('ai_candidate')

    const blockedOverride = bus.dispatch(
      { type: 'dim.auto_generate', targetIds: ['tr_left'], overrideSpecs: { k: { nominal: 99, unit: 'nm' } } },
      { provenance: 'ai_candidate' },
    )
    expect(blockedOverride.ok).toBe(false)
    if (blockedOverride.ok) throw new Error('expected blocked')
    expect(blockedOverride.code).toBe('PROVENANCE_PROTECTED')
  })
})
