import type { EngineeringSpec, ReferenceImage } from './types'
import type { Point2D as Point } from '../geometry/types'

export type Pair = [Point, Point]
export interface Calibration {
  pxPerUm: number
  unit: 'nm' | 'um'
  points?: Pair
  length?: number
  sourcePxPerUm?: number
  revision?: string
  imageId?: string
}

export const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y)
const positive = (n?: number): n is number => n !== undefined && Number.isFinite(n) && n > 0
export const inside = (r: ReferenceImage, p: Point) =>
  p.x >= 0 && p.y >= 0 && p.x < Number(r.pixelWidth) && p.y < Number(r.pixelHeight)

export function transform(r: ReferenceImage) {
  const w = Number(r.pixelWidth), h = Number(r.pixelHeight)
  const scale = Math.min(r.w / w, r.h / h) // SVG xMidYMid meet
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2
  const c = Math.cos(r.rotation * Math.PI / 180), s = Math.sin(r.rotation * Math.PI / 180)
  return {
    scale,
    reliable: !r.distorted && positive(scale) && Math.abs(r.w / w - r.h / h) < scale * 1e-6 &&
      [cx, cy, c, s].every(Number.isFinite),
    board(p: Point) {
      const x = (p.x - w / 2) * scale, y = (p.y - h / 2) * scale
      return { x: cx + c * x - s * y, y: cy + s * x + c * y }
    },
    source(p: Point) {
      const x = p.x - cx, y = p.y - cy
      return { x: w / 2 + (c * x + s * y) / scale, y: h / 2 + (c * y - s * x) / scale }
    },
  }
}

export function calibrate(r: ReferenceImage, points: Pair, length: number, unit: Calibration['unit'], revision: string) {
  const t = transform(r)
  if (!t.reliable || !r.imageId || !points.every(p => inside(r, p)) || !positive(length)) return
  const sourcePxPerUm = distance(...points) / (unit === 'nm' ? length / 1000 : length)
  const pxPerUm = sourcePxPerUm * t.scale
  if (positive(sourcePxPerUm) && positive(pxPerUm)) {
    return { points, length, unit, revision, imageId: r.imageId, sourcePxPerUm, pxPerUm }
  }
}

export function deviation(nm: number | undefined, spec: EngineeringSpec, matched: boolean) {
  if (!matched || !positive(nm) || !['nm', 'um', 'A'].includes(spec.unit)) return
  const k = spec.unit === 'um' ? 1000 : spec.unit === 'A' ? 0.1 : 1
  const { nominal, min, max } = spec
  if ([nominal, min, max].some(v => v !== undefined && !Number.isFinite(v)) ||
      (min !== undefined && max !== undefined && min > max)) return
  return {
    delta: nominal === undefined ? undefined : nm - nominal * k,
    above: max === undefined ? undefined : Math.max(0, nm - max * k),
    below: min === undefined ? undefined : Math.max(0, min * k - nm),
  }
}

export interface SpecMeasurementItem {
  id: string
  label: string
  source: 'legacy'
  nm?: number
  rawText: string
  matched: boolean
  diff?: ReturnType<typeof deviation>
}

export function specMeasurements(
  nodeId: string,
  paramKey: string,
  spec: EngineeringSpec,
): SpecMeasurementItem[] {
  const legacy = spec.measurement
  if (!legacy) return []
  const k = legacy.unit === 'um' ? 1000 : legacy.unit === 'nm' ? 1 : legacy.unit === 'A' ? 0.1 : 0
  const nm = legacy.calibrated && k && positive(legacy.value) ? legacy.value * k : undefined
  return [{
    id: `legacy_${nodeId}_${paramKey}`,
    label: legacy.location || legacy.source || '外部實測紀錄',
    source: 'legacy',
    nm,
    rawText: `${legacy.value} ${legacy.unit === 'um' ? 'μm' : legacy.unit === 'A' ? 'Å' : legacy.unit}`,
    matched: Boolean(legacy.calibrated),
    diff: deviation(nm, spec, Boolean(legacy.calibrated)),
  }]
}
