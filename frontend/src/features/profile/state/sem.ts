import type { StudioStore } from './studioStore'
import type { Point2D } from '../geometry/types'
import { pixels } from '../geometry/semEdges'
import type { ReferenceImage } from '../document/types'

export const semState = () => ({
  mode: 'calibrate' as 'calibrate' | 'trace',
  raw: [] as Point2D[],
  path: [] as Point2D[],
  preview: true,
})

const pending = new WeakMap<StudioStore, File>()
export function loadReference(store: StudioStore, file: File) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) return store.showToast('請選 PNG、JPEG 或 WebP', 'error')
  pending.set(store, file)
  const ab = store.activeArtboard.value
  const reader = new FileReader()
  reader.onerror = () => store.showToast('圖片讀取失敗', 'error')
  reader.onload = async () => {
    const image = new Image()
    image.src = String(reader.result)
    try { await image.decode() } catch { return store.showToast('圖片解碼失敗', 'error') }
    if (pending.get(store) !== file || ab !== store.activeArtboard.value) return
    const pixelWidth = image.naturalWidth, pixelHeight = image.naturalHeight
    const scale = Math.min((ab.width - 80) / pixelWidth, (ab.height - 80) / pixelHeight)
    const w = pixelWidth * scale, h = pixelHeight * scale
    store.dispatch({
      type: 'artboard.set_reference',
      reference: {
        dataUrl: image.src, name: file.name, pixelWidth, pixelHeight,
        x: (ab.width - w) / 2, y: (ab.height - h) / 2, w, h, opacity: 0.65, rotation: 0, locked: false, visible: true,
      },
    })
    store.ui.selectedIds = []
    store.showToast('參考底圖已載入，可進行兩點校正或框選輔助描圖（匯出與公版不含底圖）')
  }
  reader.readAsDataURL(file)
}

export async function sampler(r: ReferenceImage) {
  if (!/^data:image\/(png|jpeg|webp);base64,/i.test(r.dataUrl)) throw Error('請使用本機影像')
  const image = new Image()
  image.src = r.dataUrl
  await image.decode()
  const w = image.naturalWidth, h = image.naturalHeight
  if (w !== r.pixelWidth || h !== r.pixelHeight || w * h > 32_000_000) throw Error('影像尺寸不符或超過 32 MP，請裁切後重載')
  const canvas = document.createElement('canvas')
  canvas.width = w; canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw Error('無法讀取像素')
  ctx.drawImage(image, 0, 0)
  const data = ctx.getImageData(0, 0, w, h).data
  canvas.width = 0
  return pixels(data, w, h)
}
