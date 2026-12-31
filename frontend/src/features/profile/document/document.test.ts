import { describe, expect, it } from 'vitest'
import { createTemplateDocument } from './templates'
import { serializeDocument, validateDocument } from './validator'

describe('*.sprofile 文件模型與驗證器', () => {
  it('3 個合成範例皆通過嚴格 Schema 驗證與序列化往返', () => {
    for (const key of ['dtmos', 'splitgate', 'ganhemt', 'blank'] as const) {
      const doc = createTemplateDocument(key)
      const json = serializeDocument(doc)
      const parsed = JSON.parse(json)
      const res = validateDocument(parsed)
      expect(res.ok).toBe(true)
      expect(res.document?.schemaVersion).toBe('1.0.0')
      expect(res.document?.provenance.source).toBe('synthetic_template')
    }
  })

  it('拒收未知高版本、NaN、危險腳本與循環依附', () => {
    const base = createTemplateDocument('dtmos')
    expect(validateDocument({ ...base, schemaVersion: '2.0.0' }).ok).toBe(false)
    expect(validateDocument({ ...base, name: '<script>alert(1)</script>' }).ok).toBe(false)
    expect(validateDocument({ ...base, artboards: [{ ...base.artboards[0], width: Number.NaN }] }).ok).toBe(false)
    const cyclic = {
      ...base,
      bindings: [
        { id: 'b1', sourceId: 'a', targetId: 'b' },
        { id: 'b2', sourceId: 'b', targetId: 'a' },
      ],
    }
    expect(validateDocument(cyclic).ok).toBe(false)
  })

  it('相容匯入舊版 profile-studio-demo-v1 並標記轉換摘要', () => {
    const legacy = {
      format: 'profile-studio-demo-v1',
      name: 'Legacy_Trench',
      artboard: { w: 800, h: 500 },
      nodes: [
        { id: 'l1', type: 'layer', name: 'Sub', x: 50, y: 300, w: 600, h: 100, mat: 'n_sub', label: 'Sub', thin: false },
      ],
    }
    const res = validateDocument(legacy)
    expect(res.ok).toBe(true)
    expect(res.warnings.length).toBeGreaterThan(0)
    expect(res.document?.nodes.l1?.type).toBe('layer')
  })

  it('支援 Wave 2 新節點（放大鏡 / 斷裂線 / 切面線）、參考底圖與個人元件庫往返驗證', () => {
    const doc = createTemplateDocument('dtmos')
    doc.pubStyle = 'monochrome'
    doc.artboards[0].referenceImage = {
      dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      name: 'sem_ref.png', x: 10, y: 10, w: 600, h: 400, opacity: 0.4, rotation: 2, locked: true, visible: true,
    }
    doc.nodes.in_1 = {
      id: 'in_1', type: 'insetZoom', name: 'Detail A', x: 280, y: 140, w: 60, h: 40,
      viewX: 520, viewY: 40, viewW: 140, viewH: 100, zoom: 2.2, label: 'Detail A', visible: true, locked: false,
    }
    doc.nodes.bk_1 = {
      id: 'bk_1', type: 'breakLine', name: 'Break', x1: 90, y1: 440, x2: 650, y2: 440,
      orientation: 'horizontal', amplitude: 8, visible: true, locked: false,
    }
    doc.nodes.sc_1 = {
      id: 'sc_1', type: 'sectionLine', name: "B-B'", x1: 80, y1: 120, x2: 660, y2: 120,
      label: "B–B'", kind: 'section', visible: true, locked: false,
    }
    doc.artboards[0].nodeIds.push('in_1', 'bk_1', 'sc_1')

    const parsed = JSON.parse(serializeDocument(doc))
    const res = validateDocument(parsed)
    expect(res.ok).toBe(true)
    expect(res.document?.pubStyle).toBe('monochrome')
    expect(res.document?.artboards[0].referenceImage?.name).toBe('sem_ref.png')
    expect(res.document?.nodes.in_1?.type).toBe('insetZoom')
  })
})
