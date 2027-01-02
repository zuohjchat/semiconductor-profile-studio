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
  const delta = nominal === undefined ? undefined : Number((nm - nominal * k).toFixed(4))
  const above = max === undefined ? undefined : Number(Math.max(0, nm - max * k).toFixed(4))
  const below = min === undefined ? undefined : Number(Math.max(0, min * k - nm).toFixed(4))
  return { delta, above, below }
}

export interface SpecMeasurementItem {
  id: string
  label: string
  location: string
  sourceName: string
  source: 'legacy' | 'external'
  nm?: number
  rawValue: number
  unit: EngineeringSpec['unit']
  rawText: string
  matched: boolean
  status: 'pass' | 'above' | 'below' | 'uncalibrated'
  diff?: ReturnType<typeof deviation>
}

function formatUnitDisplay(unit: EngineeringSpec['unit']): string {
  return unit === 'um' ? 'μm' : unit === 'A' ? 'Å' : unit === 'deg' ? '°' : unit === 'ratio' ? '' : unit
}

function buildMeasurementItem(
  id: string,
  obs: NonNullable<EngineeringSpec['measurement']>,
  source: 'legacy' | 'external',
  spec: EngineeringSpec,
): SpecMeasurementItem {
  const k = obs.unit === 'um' ? 1000 : obs.unit === 'nm' ? 1 : obs.unit === 'A' ? 0.1 : 0
  const calibrated = obs.calibrated !== false
  const nm = calibrated && k && positive(obs.value) ? Number((obs.value * k).toFixed(4)) : undefined
  const diff = deviation(nm, spec, calibrated)
  const status: SpecMeasurementItem['status'] = !calibrated || !diff
    ? 'uncalibrated'
    : (diff.above ?? 0) > 0
      ? 'above'
      : (diff.below ?? 0) > 0
        ? 'below'
        : 'pass'
  const unitDisp = formatUnitDisplay(obs.unit)
  const location = obs.location?.trim() || ''
  const sourceName = obs.source?.trim() || '外部實測'
  return {
    id,
    label: location ? `${location} (${sourceName})` : sourceName,
    location,
    sourceName,
    source,
    nm,
    rawValue: obs.value,
    unit: obs.unit,
    rawText: `${obs.value} ${unitDisp}`.trim(),
    matched: calibrated,
    status,
    diff,
  }
}

export function specMeasurements(
  nodeId: string,
  paramKey: string,
  spec: EngineeringSpec,
): SpecMeasurementItem[] {
  const out: SpecMeasurementItem[] = []
  if (spec.measurement) {
    // Legacy single measurement required explicit calibrated: true to compute deviation
    const legacyObs = { ...spec.measurement, calibrated: Boolean(spec.measurement.calibrated) }
    out.push(buildMeasurementItem(`legacy_${nodeId}_${paramKey}`, legacyObs, 'legacy', spec))
  }
  if (Array.isArray(spec.measurements)) {
    spec.measurements.forEach((m, idx) => {
      const id = m.id || `meas_${nodeId}_${paramKey}_${idx + 1}`
      out.push(buildMeasurementItem(id, m, 'external', spec))
    })
  }
  return out
}
