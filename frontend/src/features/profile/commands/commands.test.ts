import { describe, expect, it } from 'vitest'
import { createTemplateDocument } from '../document/templates'
import { ProfileCommandBus } from './bus'

describe('AI-Ready 統一 Command Bus 與 Undo/Redo', () => {
  it('單一命令與 Batch 交易可原子執行並單鍵 Undo/Redo', () => {
    const bus = new ProfileCommandBus(createTemplateDocument('dtmos'))
    const initialCount = bus.getDocument().artboards[0].nodeIds.length

    const res = bus.dispatchBatch([
      { type: 'node.array_horizontal', ids: ['gate_tr'], count: 2, pitch: 180 },
      { type: 'trench.remove_film_region', id: 'gate_tr', region: 'bottom' },
    ])
    expect(res.ok).toBe(true)
    expect(bus.getDocument().artboards[0].nodeIds.length).toBe(initialCount + 2)
    expect((bus.getDocument().nodes.gate_tr as { bottomEtch: boolean }).bottomEtch).toBe(true)

    expect(bus.undo()).toBe(true)
    expect(bus.getDocument().artboards[0].nodeIds.length).toBe(initialCount)
    expect((bus.getDocument().nodes.gate_tr as { bottomEtch: boolean }).bottomEtch).toBe(false)

    expect(bus.redo()).toBe(true)
    expect(bus.getDocument().artboards[0].nodeIds.length).toBe(initialCount + 2)
  })

  it('幾何驗證閘門攔截膜厚封口並回傳結構化錯誤碼，不污染文件', () => {
    const bus = new ProfileCommandBus(createTemplateDocument('dtmos'))
    const res = bus.dispatch({
      type: 'node.update',
      id: 'gate_tr',
      patch: { oxideThick: 90 },
    })
    expect(res.ok).toBe(false)
    if (!res.ok) {
      expect(res.code).toBe('FILM_PINCH_OFF')
      expect(res.maxValidThickness).toBeGreaterThan(0)
    }
    expect((bus.getDocument().nodes.gate_tr as { oxideThick: number }).oxideThick).toBe(11)
  })

  it('AI 候選命令不可靜默覆蓋人工確認節點 (PROVENANCE_PROTECTED)', () => {
    const bus = new ProfileCommandBus(createTemplateDocument('dtmos'))
    bus.dispatch({
      type: 'node.update',
      id: 'gate_tr',
      patch: { provenance: { source: 'user_specified' } },
    })
    const aiTry = bus.dispatch(
      { type: 'node.update', id: 'gate_tr', patch: { h: 200 } },
      { provenance: 'ai_candidate' },
    )
    expect(aiTry.ok).toBe(false)
    if (!aiTry.ok) expect(aiTry.code).toBe('PROVENANCE_PROTECTED')
  })

  it('參數溝槽轉自由路徑可完整 Undo 還原原始參數', () => {
    const bus = new ProfileCommandBus(createTemplateDocument('dtmos'))
    const res = bus.dispatch({ type: 'node.convert_to_path', id: 'gate_tr' })
    expect(res.ok).toBe(true)
    expect(bus.getDocument().nodes.gate_tr.type).toBe('path')

    bus.undo()
    expect(bus.getDocument().nodes.gate_tr.type).toBe('trench')
  })

  it('結構樹管理：建立空白群組、拖進／拖出群組、防循環嵌套與 Z-Order 排序皆支援 Undo', () => {
    const bus = new ProfileCommandBus(createTemplateDocument('dtmos'))
    const gRes = bus.dispatch({ type: 'node.create_group', name: 'Gate Stack' })
    expect(gRes.ok).toBe(true)
    const gid = gRes.ok ? gRes.createdIds![0] : ''
    expect(bus.getDocument().nodes[gid]?.type).toBe('group')

    const into = bus.dispatch({ type: 'node.set_parent', id: 'gate_tr', parentId: gid })
    expect(into.ok).toBe(true)
    expect(bus.getDocument().nodes.gate_tr.parentId).toBe(gid)

    // Prevent self-parenting
    const bad = bus.dispatch({ type: 'node.set_parent', id: gid, parentId: gid })
    expect(bad.ok).toBe(false)

    // Z-order top & bottom
    const zTop = bus.dispatch({ type: 'node.z_order', ids: ['sub_1'], direction: 'top' })
    expect(zTop.ok).toBe(true)
    const ids = bus.getDocument().artboards[0].nodeIds
    expect(ids[ids.length - 1]).toBe('sub_1')

    // Move out of group
    const out = bus.dispatch({ type: 'node.set_parent', id: 'gate_tr', parentId: null })
    expect(out.ok).toBe(true)
    expect(bus.getDocument().nodes.gate_tr.parentId).toBeNull()

    bus.undo()
    expect(bus.getDocument().nodes.gate_tr.parentId).toBe(gid)
  })

  it('Pathfinder 布林運算（聯集 / 差集 / 交集 / 排除）呼叫 Clipper2 產生乾淨新輪廓並可 Undo', () => {
    for (const op of ['union', 'subtract', 'intersect', 'exclude'] as const) {
      const bus = new ProfileCommandBus(createTemplateDocument('blank'))
      bus.dispatch({
        type: 'node.add',
        node: { id: 'r1', type: 'layer', name: 'Rect A', x: 100, y: 100, w: 120, h: 80, mat: 'oxide', label: '', thin: false, visible: true, locked: false },
      })
      bus.dispatch({
        type: 'node.add',
        node: { id: 'r2', type: 'layer', name: 'Rect B', x: 160, y: 120, w: 120, h: 80, mat: 'poly_n', label: '', thin: false, visible: true, locked: false },
      })
      const res = bus.dispatch({ type: 'node.boolean', ids: ['r1', 'r2'], op })
      expect(res.ok).toBe(true)
      if (res.ok) {
        expect(res.createdIds!.length).toBeGreaterThanOrEqual(1)
        const created = bus.getDocument().nodes[res.createdIds![0]]
        expect(created?.type).toBe('path')
        expect(bus.getDocument().nodes.r1).toBeUndefined()
        expect(bus.getDocument().nodes.r2).toBeUndefined()
      }
      bus.undo()
      expect(bus.getDocument().nodes.r1).toBeDefined()
      expect(bus.getDocument().nodes.r2).toBeDefined()
    }
  })

  it('出版風格（含 monochrome）與一鍵整理圖面（Auto-Tidy）避讓重疊標註', () => {
    const bus = new ProfileCommandBus(createTemplateDocument('dtmos'))
    const styleRes = bus.dispatch({ type: 'style.set_publication', preset: 'monochrome' })
    expect(styleRes.ok).toBe(true)
    expect(bus.getDocument().pubStyle).toBe('monochrome')

    bus.dispatch({
      type: 'node.add',
      node: { id: 'cal_overlap', type: 'callout', name: 'Overlap Note', x: 438, y: 172, tx: 492, ty: 145, text: 'Si₃N₄ Liner', visible: true, locked: false },
    })
    const tidy = bus.dispatch({ type: 'doc.auto_tidy' })
    expect(tidy.ok).toBe(true)
    const c1 = bus.getDocument().nodes.cal_1 as { ty: number }
    const c2 = bus.getDocument().nodes.cal_overlap as { ty: number }
    expect(Math.abs(c2.ty - c1.ty)).toBeGreaterThanOrEqual(28)
  })

  it('多畫板建立、複製、重新命名與刪除（保護最後畫板）', () => {
    const bus = new ProfileCommandBus(createTemplateDocument('dtmos'))
    expect(bus.dispatch({ type: 'doc.delete_artboard', artboardId: 'ab_baseline' }).ok).toBe(false)

    const dup = bus.dispatch({ type: 'doc.create_artboard', name: 'Exp A', copyFromId: 'ab_baseline' })
    expect(dup.ok).toBe(true)
    const expId = dup.ok ? dup.createdIds![0] : ''
    expect(bus.getDocument().artboards.length).toBe(2)

    const ren = bus.dispatch({ type: 'doc.rename_artboard', artboardId: expId, name: 'Exp A · Deep Trench' })
    expect(ren.ok).toBe(true)
    expect(bus.getDocument().artboards[1].name).toBe('Exp A · Deep Trench')

    const del = bus.dispatch({ type: 'doc.delete_artboard', artboardId: expId })
    expect(del.ok).toBe(true)
    expect(bus.getDocument().artboards.length).toBe(1)
  })

  it('參考底圖設定、兩點比例校正與個人元件庫收藏／插入獨立 ID', () => {
    const bus = new ProfileCommandBus(createTemplateDocument('dtmos'))
    const refRes = bus.dispatch({
      type: 'artboard.set_reference',
      reference: {
        dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
        name: 'sem.png', x: 0, y: 0, w: 800, h: 500, opacity: 0.5, rotation: 0, locked: true, visible: true,
      },
    })
    expect(refRes.ok).toBe(true)
    expect(bus.getDocument().artboards[0].referenceImage?.locked).toBe(true)

    const calRes = bus.dispatch({
      type: 'artboard.calibrate_scale',
      pxPerUm: 120,
      unit: 'um',
      scaleMode: 'calibrated',
    })
    expect(calRes.ok).toBe(true)
    expect(bus.getDocument().artboards[0].scaleMode).toBe('calibrated')
    expect(bus.getDocument().artboards[0].calibration?.pxPerUm).toBe(120)

    const saveComp = bus.dispatch({ type: 'component.save', name: 'My Gate Cell', ids: ['gate_tr', 'psh_g'] })
    expect(saveComp.ok).toBe(true)
    const compId = saveComp.ok ? saveComp.createdIds![0] : ''
    expect(bus.getDocument().components.length).toBe(1)

    const ins1 = bus.dispatch({ type: 'component.insert', componentId: compId, x: 150, y: 120 })
    const ins2 = bus.dispatch({ type: 'component.insert', componentId: compId, x: 350, y: 120 })
    expect(ins1.ok && ins2.ok).toBe(true)
    if (ins1.ok && ins2.ok) {
      expect(ins1.createdIds![0]).not.toBe(ins2.createdIds![0])
      expect(ins1.createdIds![0]).not.toBe('gate_tr')
    }
  })
})
