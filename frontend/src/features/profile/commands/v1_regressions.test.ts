import { describe, expect, it } from 'vitest'
import { createTemplateDocument } from '../document/templates'
import type { BranchNode, CalloutNode, GroupNode } from '../document/types'
import { createStudioStore } from '../state/studioStore'
import { ProfileCommandBus } from './bus'

describe('Phase 2 Wave 1｜四項 V1 核心缺陷回歸測試', () => {
  it('缺陷 1：在畫板 A 編輯後切換至畫板 B，Undo / Redo 歷史不清空且回到正確目標畫板', () => {
    const store = createStudioStore()
    const abA = store.doc.value.artboards[0].id
    const dup = store.dispatch({ type: 'doc.create_artboard', name: 'Exp A', copyFromId: abA })
    expect(dup.ok).toBe(true)
    const abB = dup.ok ? dup.createdIds![0] : ''

    store.switchArtboard(abA)
    const origH = (store.doc.value.nodes.gate_tr as { h: number }).h
    store.dispatch({ type: 'node.update', id: 'gate_tr', patch: { h: origH + 20 } })
    expect(store.canUndo.value).toBe(true)

    store.switchArtboard(abB)
    expect(store.activeArtboard.value.id).toBe(abB)
    expect(store.canUndo.value).toBe(true)

    store.undo()
    expect(store.activeArtboard.value.id).toBe(abA)
    expect((store.doc.value.nodes.gate_tr as { h: number }).h).toBe(origH)
    expect(store.canRedo.value).toBe(true)

    store.redo()
    expect(store.activeArtboard.value.id).toBe(abA)
    expect((store.doc.value.nodes.gate_tr as { h: number }).h).toBe(origH + 20)
  })

  it('缺陷 2：複製畫板、複製物件與個人元件存取皆完整重建 group / attachTrenchId / targetNodeId / bindings', () => {
    const doc = createTemplateDocument('dtmos')
    doc.nodes.br_1 = {
      id: 'br_1', type: 'branch', name: 'Branch 1', originX: 250, originY: 180,
      angleDeg: 35, length: 60, entryW: 22, tipW: 12, lockMode: 'fixed_length',
      oxideThick: 4, oxideMat: 'oxide', fillMat: 'poly_n', attachTrenchId: 'gate_tr',
      visible: true, locked: false,
    } as BranchNode
    doc.nodes.co_1 = {
      id: 'co_1', type: 'callout', name: 'Callout 1', x: 250, y: 180, tx: 360, ty: 140,
      text: 't_ox = 50 nm', targetNodeId: 'gate_tr', visible: true, locked: false,
    } as CalloutNode
    doc.artboards[0].nodeIds.push('br_1', 'co_1')
    doc.bindings.push({ id: 'bind_orig', sourceId: 'br_1', targetId: 'gate_tr', constraint: 'attached' })

    const bus = new ProfileCommandBus(doc)
    const grpRes = bus.dispatch({ type: 'node.group', ids: ['gate_tr', 'br_1', 'co_1'], name: 'Gate Assembly' })
    expect(grpRes.ok).toBe(true)
    const origGrpId = grpRes.ok ? grpRes.createdIds![0] : ''

    // 1. Artboard copy
    const abCopy = bus.dispatch({ type: 'doc.create_artboard', name: 'Exp B', copyFromId: doc.artboards[0].id })
    expect(abCopy.ok).toBe(true)
    const expAb = bus.getDocument().artboards[1]
    const expNodes = expAb.nodeIds.map((id) => bus.getDocument().nodes[id])
    const expTrench = expNodes.find((n) => n.type === 'trench' && n.name === doc.nodes.gate_tr.name)
    const expBranch = expNodes.find((n) => n.type === 'branch') as BranchNode | undefined
    const expCallout = expNodes.find((n) => n.type === 'callout' && n.name === 'Callout 1') as CalloutNode | undefined
    const expGroup = expNodes.find((n) => n.type === 'group') as GroupNode | undefined

    expect(expTrench && expBranch && expCallout && expGroup).toBeTruthy()
    expect(expBranch!.attachTrenchId).toBe(expTrench!.id)
    expect(expCallout!.targetNodeId).toBe(expTrench!.id)
    expect(expGroup!.childIds).toContain(expTrench!.id)
    expect(expGroup!.childIds).toContain(expBranch!.id)
    expect(bus.getDocument().bindings.some((b) => b.sourceId === expBranch!.id && b.targetId === expTrench!.id)).toBe(true)

    // 2. Save & insert personal component, then delete originals and verify zero dangling refs
    bus.setActiveArtboard(doc.artboards[0].id)
    const saveComp = bus.dispatch({ type: 'component.save', name: 'Gate Cell', ids: [origGrpId] })
    expect(saveComp.ok).toBe(true)
    const compId = saveComp.ok ? saveComp.createdIds![0] : ''
    expect(bus.getDocument().components[0].bindings.length).toBe(1)

    const ins = bus.dispatch({ type: 'component.insert', componentId: compId, x: 100, y: 80 })
    expect(ins.ok).toBe(true)
    const insIds = ins.ok ? ins.createdIds! : []
    const insNodes = insIds.map((id) => bus.getDocument().nodes[id])
    const insTrench = insNodes.find((n) => n.type === 'trench')!
    const insBranch = insNodes.find((n) => n.type === 'branch') as BranchNode
    const insCallout = insNodes.find((n) => n.type === 'callout') as CalloutNode
    expect(insBranch.attachTrenchId).toBe(insTrench.id)
    expect(insCallout.targetNodeId).toBe(insTrench.id)
    expect(bus.getDocument().bindings.some((b) => b.sourceId === insBranch.id && b.targetId === insTrench.id)).toBe(true)

    // Delete originals -> inserted & copied artboard refs remain intact
    bus.dispatch({ type: 'node.delete', ids: [origGrpId, 'gate_tr', 'br_1', 'co_1'] })
    expect(bus.getDocument().nodes[insBranch.attachTrenchId!]).toBeDefined()
    expect(bus.getDocument().nodes[expBranch!.attachTrenchId!]).toBeDefined()
  })

  it('缺陷 3：匯出 .sprofile 本機副本不清除 dirty 狀態，只有 markSaved() 才清除', () => {
    const store = createStudioStore()
    store.dispatch({ type: 'doc.rename', name: 'Modified_Profile' })
    expect(store.isDirty.value).toBe(true)

    const json = store.exportSprofileText()
    expect(json).toContain('Modified_Profile')
    expect(store.isDirty.value).toBe(true)

    store.markSaved()
    expect(store.isDirty.value).toBe(false)
  })

  it('缺陷 4：AI 來源保護涵蓋新增偽造、重複 ID、刪除、間接刪畫板、布林替換與批次原子回滾', () => {
    const bus = new ProfileCommandBus(createTemplateDocument('dtmos'))
    bus.dispatch({ type: 'node.update', id: 'gate_tr', patch: { provenance: { source: 'enterprise_spec' } } })
    bus.dispatch({ type: 'node.update', id: 'sub_1', patch: { provenance: { source: 'approved' } } })

    // Spoofed provenance on add
    const spoofAdd = bus.dispatch({
      type: 'node.add',
      node: {
        id: 'ai_fake', type: 'layer', name: 'Fake', x: 0, y: 0, w: 100, h: 20,
        mat: 'oxide', label: 'Fake', thin: false, visible: true, locked: false,
        provenance: { source: 'approved' },
      },
    }, { provenance: 'ai_candidate' })
    expect(spoofAdd.ok).toBe(false)
    if (!spoofAdd.ok) expect(spoofAdd.code).toBe('PROVENANCE_PROTECTED')

    // Duplicate ID on add
    const dupId = bus.dispatch({
      type: 'node.add',
      node: {
        id: 'gate_tr', type: 'layer', name: 'Overwrite', x: 0, y: 0, w: 100, h: 20,
        mat: 'oxide', label: 'X', thin: false, visible: true, locked: false,
      },
    }, { provenance: 'ai_candidate' })
    expect(dupId.ok).toBe(false)
    if (!dupId.ok) expect(dupId.code).toBe('DUPLICATE_ID')

    // Delete protected node
    const delTry = bus.dispatch({ type: 'node.delete', ids: ['gate_tr'] }, { provenance: 'ai_candidate' })
    expect(delTry.ok).toBe(false)
    if (!delTry.ok) expect(delTry.code).toBe('PROVENANCE_PROTECTED')

    // Indirect delete via delete_artboard
    bus.dispatch({ type: 'doc.create_artboard', name: 'Extra' })
    const delAb = bus.dispatch({ type: 'doc.delete_artboard', artboardId: 'ab_baseline' }, { provenance: 'ai_candidate' })
    expect(delAb.ok).toBe(false)
    if (!delAb.ok) expect(delAb.code).toBe('PROVENANCE_PROTECTED')

    // Indirect replace via boolean
    const boolTry = bus.dispatch({ type: 'node.boolean', ids: ['gate_tr', 'sub_1'], op: 'union' }, { provenance: 'ai_candidate' })
    expect(boolTry.ok).toBe(false)
    if (!boolTry.ok) expect(boolTry.code).toBe('PROVENANCE_PROTECTED')

    // Atomic batch: valid head + invalid middle + valid tail -> zero partial writes + commandIndex=1
    const beforeCount = Object.keys(bus.getDocument().nodes).length
    const batchRes = bus.dispatchBatch([
      {
        type: 'node.add',
        node: { id: 'ai_ok_1', type: 'layer', name: 'OK 1', x: 0, y: 0, w: 100, h: 12, mat: 'oxide', label: '', thin: false, visible: true, locked: false },
      },
      { type: 'node.delete', ids: ['gate_tr'] },
      {
        type: 'node.add',
        node: { id: 'ai_ok_2', type: 'layer', name: 'OK 2', x: 0, y: 20, w: 100, h: 12, mat: 'oxide', label: '', thin: false, visible: true, locked: false },
      },
    ], { provenance: 'ai_candidate' })
    expect(batchRes.ok).toBe(false)
    if (!batchRes.ok) {
      expect(batchRes.code).toBe('PROVENANCE_PROTECTED')
      expect(batchRes.commandIndex).toBe(1)
    }
    expect(Object.keys(bus.getDocument().nodes).length).toBe(beforeCount)
    expect(bus.getDocument().nodes.ai_ok_1).toBeUndefined()
  })
})
