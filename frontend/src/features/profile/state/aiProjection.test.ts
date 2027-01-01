import { expect, it } from 'vitest'
import { compileAi } from '../commands/ai'
import { createTemplateDocument } from '../document/templates'
import { aiProjection } from './aiProjection'
import { replay } from './aiReplay'

it('大圖保留於本機重播基準，文字請求不含影像、檔名與標註內容，換圖改變識別', async () => {
  const doc = createTemplateDocument('dtmos')
  const mark = Object.values(doc.nodes).find(n => n.type === 'callout')!
  mark.text = 'private-note'
  const board = doc.artboards[0]
  const dataUrl = 'data:image/png;base64,' + 'A'.repeat(8 * 1024 * 1024)
  board.referenceImage = {
    dataUrl, name: 'private.png', x: 40, y: 40, w: 440, h: 440,
    locked: true, visible: true, rotation: 0, opacity: 1,
  }
  const snapshot = await aiProjection(doc)
  const wire = JSON.stringify(snapshot)
  expect(wire.length).toBeLessThan(8192)
  expect(wire).not.toMatch(/private|data:image|dataUrl/)
  const groups = compileAi(doc, board.id, [mark.id], [
    { id: mark.id, field: 'tx', mode: 'add', value: 10, unit: 'px' },
  ])
  const result = replay(doc, groups, ['g1'], 'studio-123')
  expect(result.document.artboards[0].referenceImage?.dataUrl === dataUrl).toBe(true)
  expect(result.document.nodes[mark.id]).toMatchObject({ tx: mark.tx + 10, x: mark.x })
  board.referenceImage.dataUrl = dataUrl.slice(0, -1) + 'B'
  expect((await aiProjection(doc)).images).not.toEqual(snapshot.images)
})
