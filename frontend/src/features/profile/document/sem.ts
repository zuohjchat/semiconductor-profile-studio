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

function cleanFloat(n: number): number {
  if (Math.abs(n) < 1e-12) return 0
  return Number(n.toPrecision(12))
}

export function formatPreciseNumber(n: number): string {
  const abs = Math.abs(n)
  if (abs === 0) return '0'
  if (abs < 0.01) return String(Number(n.toPrecision(6)))
  if (Number.isInteger(n)) return String(n)
  return String(Number(n.toFixed(4)))
}

export function deviation(nm: number | undefined, spec: EngineeringSpec, matched: boolean) {
  if (!matched || !positive(nm) || !['nm', 'um', 'A'].includes(spec.unit)) return
  const k = spec.unit === 'um' ? 1000 : spec.unit === 'A' ? 0.1 : 1
  const { nominal, min, max } = spec
  if ([nominal, min, max].some(v => v !== undefined && !Number.isFinite(v)) ||
      (min !== undefined && max !== undefined && min > max)) return
  const scale = Math.max(1, Math.abs(nm), Math.abs((nominal ?? 0) * k), Math.abs((min ?? 0) * k), Math.abs((max ?? 0) * k))
  const eps = 1e-12 * scale
  const rawDelta = nominal === undefined ? undefined : nm - nominal * k
  const rawAbove = max === undefined ? undefined : nm - max * k
  const rawBelow = min === undefined ? undefined : min * k - nm
  const delta = rawDelta === undefined ? undefined : (Math.abs(rawDelta) <= eps ? 0 : cleanFloat(rawDelta))
  const above = rawAbove === undefined ? undefined : (rawAbove > eps ? cleanFloat(rawAbove) : 0)
  const below = rawBelow === undefined ? undefined : (rawBelow > eps ? cleanFloat(rawBelow) : 0)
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
  status: 'pass' | 'above' | 'below' | 'reference_only' | 'unit_mismatch' | 'uncalibrated'
  diff?: ReturnType<typeof deviation>
}

function formatUnitDisplay(unit: EngineeringSpec['unit']): string {
  return unit === 'um' ? 'μm' : unit === 'A' ? 'Å' : unit === 'deg' ? '°' : unit === 'ratio' ? '' : unit
}

const LENGTH_UNIT_SET = new Set<EngineeringSpec['unit']>(['nm', 'um', 'A'])

function buildMeasurementItem(
  id: string,
  obs: NonNullable<EngineeringSpec['measurement']>,
  source: 'legacy' | 'external',
  spec: EngineeringSpec,
): SpecMeasurementItem {
  const obsIsLen = LENGTH_UNIT_SET.has(obs.unit)
  const specIsLen = LENGTH_UNIT_SET.has(spec.unit)
  const unitCompatible = (obsIsLen && specIsLen) || obs.unit === spec.unit
  const k = obs.unit === 'um' ? 1000 : obs.unit === 'nm' ? 1 : obs.unit === 'A' ? 0.1 : 0
  const calibrated = obs.calibrated !== false
  // Keep full floating-point precision before comparing against bounds; never round before judgment!
  const nm = calibrated && k && positive(obs.value) ? cleanFloat(obs.value * k) : undefined
  const diff = unitCompatible && specIsLen ? deviation(nm, spec, calibrated) : undefined
  const hasLimits = spec.min !== undefined || spec.max !== undefined

  let status: SpecMeasurementItem['status']
  if (!calibrated) {
    status = 'uncalibrated'
  } else if (!unitCompatible) {
    status = 'unit_mismatch'
  } else if (!diff) {
    // Non-length same-unit comparison (e.g. deg vs deg)
    if (obs.unit === spec.unit && Number.isFinite(obs.value)) {
      const eps = 1e-12 * Math.max(1, Math.abs(obs.value), Math.abs(spec.min ?? 0), Math.abs(spec.max ?? 0))
      if (spec.max !== undefined && obs.value - spec.max > eps) status = 'above'
      else if (spec.min !== undefined && spec.min - obs.value > eps) status = 'below'
      else status = hasLimits ? 'pass' : 'reference_only'
    } else {
      status = 'uncalibrated'
    }
  } else if ((diff.above ?? 0) > 0) {
    status = 'above'
  } else if ((diff.below ?? 0) > 0) {
    status = 'below'
  } else if (!hasLimits) {
    status = 'reference_only'
  } else {
    status = 'pass'
  }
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
    matched: calibrated && unitCompatible,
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
