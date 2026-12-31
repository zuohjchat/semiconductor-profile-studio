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
})
