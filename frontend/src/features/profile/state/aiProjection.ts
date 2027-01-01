import type { ProfileDocument } from '../document/types'

// This projection is transport-only. The command bus always replays against
// the complete local snapshot or the owner's persisted working document.
export async function aiProjection(doc: ProfileDocument) {
  const images: { boardId: string; sha256: string }[] = []
  for (const board of doc.artboards) {
    if (!board.referenceImage) continue
    const data = board.referenceImage.dataUrl
    if (!data || !crypto.subtle) throw Error('請在 HTTPS 或 localhost 開啟，並確認底圖來源有效')
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data))
    images.push({
      boardId: board.id,
      sha256: Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join(''),
    })
  }
  return {
    images,
    document: {
      activeArtboardId: doc.activeArtboardId,
      artboards: doc.artboards.map(({ id, nodeIds }) => ({ id, nodeIds })),
      nodes: Object.fromEntries(Object.entries(doc.nodes).map(([key, node]) => [key, {
        id: node.id, type: node.type, childIds: node.type === 'group' ? node.childIds : undefined,
      }])),
    },
  }
}
