import { describe, expect, it } from 'vitest'
import { createTemplateDocument } from '../document/templates'
import type { DimensionNode, TrenchNode } from '../document/types'
import { ProfileCommandBus } from './bus'

function makeTrench(id: string, name: string, x: number): TrenchNode {
  return {
    id,
    type: 'trench',
    name,
    x,
    y: 120,
    w: 90,
    h: 150,
    taper: 4,
    radius: 10,
    oxideThick: 8,
    bottomEtch: false,
    splitPoly: false,
    oxideMat: 'oxide',
    fillMat: 'poly_n',
    lowerFillMat: 'poly_p',
    fillHeightRatio: 0.9,
    visible: true,
    locked: false,
    roleTag: id,
    provenance: { source: 'user_specified' },
  }
}

describe('Phase 2 Wave 2 TypeScript core: specs, shared vars, style sync, modules', () => {
  it('separates 50 nm engineering truth from visual thickness and syncs bound dimension on spec edit', () => {
    const bus = new ProfileCommandBus(createTemplateDocument('blank'))
    expect(bus.dispatch({ type: 'node.add', node: makeTrench('tr1', 'Gate Trench', 200) }).ok).toBe(true)
    const dim: DimensionNode = {
      id: 'dim1',
      type: 'dimension',
      name: 'GOX Spec',
      x1: 200,
      y1: 110,
      x2: 290,
      y2: 110,
      label: '50 nm',
      targetNodeId: 'tr1',
      targetParam: 'oxideThick',
      autoSync: true,
      visible: true,
      locked: false,
    }
    expect(bus.dispatch({ type: 'node.add', node: dim }).ok).toBe(true)
    expect(
      bus.dispatch({
        type: 'spec.set',
        nodeId: 'tr1',
        paramKey: 'oxideThick',
        spec: { nominal: 50, min: 45, max: 55, unit: 'nm' },
      }).ok,
    ).toBe(true)

    // Visually thicken oxide for presentation (8px -> 16px): engineering truth MUST remain 50 nm!
    expect(bus.dispatch({ type: 'node.update', id: 'tr1', patch: { oxideThick: 16 } }).ok).toBe(true)
    const trAfterVisual = bus.getDocument().nodes.tr1 as TrenchNode
    expect(trAfterVisual.oxideThick).toBe(16)
    expect(trAfterVisual.specs?.oxideThick.nominal).toBe(50)
    expect((bus.getDocument().nodes.dim1 as DimensionNode).label).toBe('50 ± 5 nm')

    // Now change engineering spec to 55 nm -> spec & bound dimension update, Undo restores 50 nm
    expect(
      bus.dispatch({
        type: 'spec.set',
        nodeId: 'tr1',
        paramKey: 'oxideThick',
        spec: { nominal: 55, min: 50, max: 60, unit: 'nm' },
      }).ok,
    ).toBe(true)
    expect(bus.getDocument().nodes.tr1.specs?.oxideThick.nominal).toBe(55)
    expect((bus.getDocument().nodes.dim1 as DimensionNode).label).toBe('55 ± 5 nm')

    bus.undo()
    expect(bus.getDocument().nodes.tr1.specs?.oxideThick.nominal).toBe(50)
    expect((bus.getDocument().nodes.dim1 as DimensionNode).label).toBe('50 ± 5 nm')

    // Invalid spec range rejected atomically
    const bad = bus.dispatch({
      type: 'spec.set',
      nodeId: 'tr1',
      paramKey: 'oxideThick',
      spec: { nominal: 50, min: 60, max: 40, unit: 'nm' },
    })
    expect(bad.ok).toBe(false)
    if (!bad.ok) expect(bad.code).toBe('SPEC_RANGE_INVALID')
  })

  it('handles 3 trenches sharing 50 nm, unlinking #2, and updating remaining 2 to 55 nm', () => {
    const bus = new ProfileCommandBus(createTemplateDocument('blank'))
    bus.dispatchBatch([
      { type: 'node.add', node: makeTrench('tr1', 'Trench 1', 120) },
      { type: 'node.add', node: makeTrench('tr2', 'Trench 2', 300) },
      { type: 'node.add', node: makeTrench('tr3', 'Trench 3', 480) },
      {
        type: 'spec.create_shared',
        varId: 't_ox',
        name: 'Gate Oxide t_ox',
        nominal: 50,
        min: 45,
        max: 55,
        unit: 'nm',
        bindTargets: [
          { nodeId: 'tr1', paramKey: 'oxideThick' },
          { nodeId: 'tr2', paramKey: 'oxideThick' },
          { nodeId: 'tr3', paramKey: 'oxideThick' },
        ],
      },
    ])
    expect(bus.getDocument().nodes.tr1.specs?.oxideThick.nominal).toBe(50)
    expect(bus.getDocument().nodes.tr2.specs?.oxideThick.nominal).toBe(50)
    expect(bus.getDocument().nodes.tr3.specs?.oxideThick.nominal).toBe(50)

    // Unbind 2nd trench -> preserves 50 nm locally
    expect(bus.dispatch({ type: 'spec.unbind_shared', nodeId: 'tr2', paramKey: 'oxideThick' }).ok).toBe(true)
    expect(bus.getDocument().nodes.tr2.specs?.oxideThick.sharedVarId).toBeNull()
    expect(bus.getDocument().nodes.tr2.specs?.oxideThick.nominal).toBe(50)

    // Update shared var to 55 nm -> tr1 & tr3 become 55 nm, tr2 stays 50 nm!
    expect(bus.dispatch({ type: 'spec.update_shared', varId: 't_ox', nominal: 55, min: 50, max: 60 }).ok).toBe(true)
    expect(bus.getDocument().nodes.tr1.specs?.oxideThick.nominal).toBe(55)
    expect(bus.getDocument().nodes.tr2.specs?.oxideThick.nominal).toBe(50)
    expect(bus.getDocument().nodes.tr3.specs?.oxideThick.nominal).toBe(55)
  })

  it('syncs multi-artboard presentation style without altering engineering values and supports single Undo', () => {
    const bus = new ProfileCommandBus(createTemplateDocument('blank'))
    const baseAbId = bus.getDocument().activeArtboardId
    bus.dispatch({ type: 'node.add', node: makeTrench('tr1', 'Gate', 200) })
    bus.dispatch({ type: 'spec.set', nodeId: 'tr1', paramKey: 'oxideThick', spec: { nominal: 50, unit: 'nm' } })
    const resAb = bus.dispatch({ type: 'doc.create_artboard', name: 'Exp A', copyFromId: baseAbId })
    expect(resAb.ok).toBe(true)
    const expAbId = resAb.ok ? resAb.createdIds![0] : ''
    const expTrId = bus.getDocument().artboards.find((a) => a.id === expAbId)!.nodeIds[0]
    bus.dispatch({ type: 'spec.set', nodeId: expTrId, paramKey: 'oxideThick', spec: { nominal: 65, unit: 'nm' } })

    const syncRes = bus.dispatch({
      type: 'artboard.sync_style',
      sourceArtboardId: baseAbId,
      targetArtboardIds: [baseAbId, expAbId],
      pubStyle: 'ieee',
      styleOverrides: { fontSize: 13, showLegend: true },
    })
    expect(syncRes.ok).toBe(true)
    expect(bus.getDocument().pubStyle).toBe('ieee')
    expect(bus.getDocument().artboards.find((a) => a.id === expAbId)?.styleOverrides?.fontSize).toBe(13)
    // Engineering values remain completely untouched!
    expect(bus.getDocument().nodes.tr1.specs?.oxideThick.nominal).toBe(50)
    expect(bus.getDocument().nodes[expTrId].specs?.oxideThick.nominal).toBe(65)

    bus.undo()
    expect(bus.getDocument().pubStyle).toBe('corporate')
  })

  it('isolates two pinned instances of the same Process Module and preserves legal overrides on upgrade', () => {
    const bus = new ProfileCommandBus(createTemplateDocument('blank'))
    const modNode = makeTrench('tpl_tr', 'Trench Gate', 100)
    const r1 = bus.dispatch({
      type: 'module.insert',
      moduleId: 'mod_tg',
      moduleName: 'Trench Gate',
      versionNum: 1,
      mode: 'pinned',
      nodes: [modNode],
      x: 150,
      y: 120,
    })
    const r2 = bus.dispatch({
      type: 'module.insert',
      moduleId: 'mod_tg',
      moduleName: 'Trench Gate',
      versionNum: 1,
      mode: 'pinned',
      nodes: [modNode],
      x: 350,
      y: 120,
    })
    expect(r1.ok && r2.ok).toBe(true)
    const id1 = r1.ok ? r1.createdIds![0] : ''
    const id2 = r2.ok ? r2.createdIds![0] : ''
    const inst1 = bus.getDocument().nodes[id1].moduleRef!.instanceId
    const inst2 = bus.getDocument().nodes[id2].moduleRef!.instanceId
    expect(inst1).not.toBe(inst2)

    // Override depth on instance #2 only -> instance #1 stays 150
    expect(bus.dispatch({ type: 'module.set_override', instanceId: inst2, paramKey: 'depth', value: 170 }).ok).toBe(true)
    expect((bus.getDocument().nodes[id1] as TrenchNode).h).toBe(150)
    expect((bus.getDocument().nodes[id2] as TrenchNode).h).toBe(170)

    // Upgrade instance #2 to v2 (default depth=180, width=96): legal override depth=170 preserved, width updated to 96!
    expect(
      bus.dispatch({
        type: 'module.upgrade_instance',
        instanceId: inst2,
        targetVersionNum: 2,
        newDefaults: { depth: 180, width: 96 },
      }).ok,
    ).toBe(true)
    expect((bus.getDocument().nodes[id2] as TrenchNode).h).toBe(170)
    expect((bus.getDocument().nodes[id2] as TrenchNode).w).toBe(96)
    expect(bus.getDocument().nodes[id2].moduleRef!.versionNum).toBe(2)
    // Instance #1 still on v1 untouched
    expect(bus.getDocument().nodes[id1].moduleRef!.versionNum).toBe(1)
    expect((bus.getDocument().nodes[id1] as TrenchNode).w).toBe(90)
  })
})
