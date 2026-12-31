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
})
