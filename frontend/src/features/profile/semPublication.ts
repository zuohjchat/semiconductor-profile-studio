import { reading } from './document/sem'
import type { Artboard } from './document/types'

export function publication(ab: Artboard) {
  const image = ab.referenceImage
  if (!image?.imageId || !image.pixelWidth || !image.pixelHeight) return
  const lines = (ab.semLines ?? []).filter(line => line.imageId === image.imageId)
    .map(line => ({
      a: { x: line.a.x, y: line.a.y },
      b: { x: line.b.x, y: line.b.y },
      label: line.label,
      nm: reading(ab, line),
    }))
  if (!lines.length) return
  return {
    width: image.pixelWidth, height: image.pixelHeight, dataUrl: image.dataUrl,
    sourcePxPerUm: lines.some(line => line.nm !== undefined) ? ab.calibration?.sourcePxPerUm : undefined,
    lines,
  }
}

export async function publicationDigest(dataUrl: string) {
  if (!/^data:image\/(png|jpeg|webp);base64,/.test(dataUrl)) throw Error('請使用本機 PNG、JPEG 或 WebP')
  if (dataUrl.length > 24 * 1024 * 1024) throw Error('SEM 成果請求上限為 24 MiB')
  const raw = atob(dataUrl.slice(dataUrl.indexOf(',') + 1))
  const bytes = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('')
}

export function downloadSem(blob: Blob, format: 'png' | 'pptx') {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'sem.' + format
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
