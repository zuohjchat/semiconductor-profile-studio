import {
  FillRule,
  JoinType,
  EndType,
  unionD,
  differenceD,
  intersectD,
  xorD,
  inflatePathsD,
  areaD,
  areaPathsD,
  getBoundsPathsD,
  type PathD,
  type PathsD,
} from 'clipper2-ts'
import type {
  BBox,
  ConformalFilmOutput,
  FilmRegion,
  GeometryResult,
  MultiPolygon2D,
  Point2D,
  Polygon2D,
} from './types'

const PRECISION = 4

export function isFinitePoint(p: Point2D): boolean {
  return Number.isFinite(p.x) && Number.isFinite(p.y)
}

export function polygonArea(poly: Polygon2D): number {
  if (poly.length < 3) return 0
  return Math.abs(areaD(poly as PathD))
}

export function multiPolygonArea(polys: MultiPolygon2D): number {
  if (!polys.length) return 0
  return Math.abs(areaPathsD(polys as PathsD))
}

export function getPolygonsBBox(polys: MultiPolygon2D): BBox {
  if (!polys.length || !polys[0]?.length) return { x: 0, y: 0, w: 0, h: 0 }
  const r = getBoundsPathsD(polys as PathsD)
  return { x: r.left, y: r.top, w: Math.max(0, r.right - r.left), h: Math.max(0, r.bottom - r.top) }
}

function orient2d(a: Point2D, b: Point2D, c: Point2D): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
}

function segmentsProperlyIntersect(a: Point2D, b: Point2D, c: Point2D, d: Point2D): Point2D | null {
  const o1 = orient2d(a, b, c)
  const o2 = orient2d(a, b, d)
  const o3 = orient2d(c, d, a)
  const o4 = orient2d(c, d, b)
  if ((o1 > 1e-6 && o2 < -1e-6) || (o1 < -1e-6 && o2 > 1e-6)) {
    if ((o3 > 1e-6 && o4 < -1e-6) || (o3 < -1e-6 && o4 > 1e-6)) {
      const denom = (a.x - b.x) * (c.y - d.y) - (a.y - b.y) * (c.x - d.x)
      if (Math.abs(denom) < 1e-9) return null
      const t = ((a.x - c.x) * (c.y - d.y) - (a.y - c.y) * (c.x - d.x)) / denom
      return { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) }
    }
  }
  return null
}

export function findSelfIntersection(poly: Polygon2D): Point2D | null {
  const n = poly.length
  if (n < 4) return null
  for (let i = 0; i < n; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % n]
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue
      const c = poly[j]
      const d = poly[(j + 1) % n]
      const hit = segmentsProperlyIntersect(a, b, c, d)
      if (hit) return hit
    }
  }
  return null
}

export function validatePolygon(poly: Polygon2D, targetId?: string): GeometryResult<Polygon2D> {
  if (poly.length < 3 || !poly.every(isFinitePoint)) {
    return { ok: false, code: 'INVALID_NUMERIC', targetId, reason: '輪廓點數不足或包含非有限數值' }
  }
  const hit = findSelfIntersection(poly)
  if (hit) {
    return {
      ok: false,
      code: 'SELF_INTERSECTION',
      targetId,
      conflictPoint: hit,
      reason: `偵測到輪廓自交於 (${hit.x.toFixed(1)}, ${hit.y.toFixed(1)})，已攔截並保留上一有效狀態`,
    }
  }
  if (polygonArea(poly) < 1e-4) {
    return { ok: false, code: 'EMPTY_GEOMETRY', targetId, reason: '輪廓面積趨近於零' }
  }
  return { ok: true, data: poly }
}

export function normalizePolygon(poly: Polygon2D): Polygon2D {
  if (poly.length < 3) return poly
  return areaD(poly as PathD) < 0 ? [...poly].reverse() : poly
}

function normalizeMulti(polys: MultiPolygon2D): MultiPolygon2D {
  return polys.map(normalizePolygon)
}

export function booleanUnion(a: MultiPolygon2D, b?: MultiPolygon2D): MultiPolygon2D {
  const all = normalizeMulti(b ? [...a, ...b] : a)
  if (!all.length) return []
  return unionD(all as PathsD, FillRule.NonZero, PRECISION) as MultiPolygon2D
}

export function booleanDifference(subject: MultiPolygon2D, clip: MultiPolygon2D): MultiPolygon2D {
  if (!subject.length) return []
  if (!clip.length) return normalizeMulti(subject)
  return differenceD(normalizeMulti(subject) as PathsD, normalizeMulti(clip) as PathsD, FillRule.NonZero, PRECISION) as MultiPolygon2D
}

export function booleanIntersect(subject: MultiPolygon2D, clip: MultiPolygon2D): MultiPolygon2D {
  if (!subject.length || !clip.length) return []
  return intersectD(normalizeMulti(subject) as PathsD, normalizeMulti(clip) as PathsD, FillRule.NonZero, PRECISION) as MultiPolygon2D
}

export function booleanXor(subject: MultiPolygon2D, clip: MultiPolygon2D): MultiPolygon2D {
  return xorD(normalizeMulti(subject) as PathsD, normalizeMulti(clip) as PathsD, FillRule.NonZero, PRECISION) as MultiPolygon2D
}

export function offsetPolygons(
  polys: MultiPolygon2D,
  delta: number,
  joinType: 'round' | 'miter' | 'bevel' = 'round',
  miterLimit = 2.0,
): MultiPolygon2D {
  if (!polys.length) return []
  const jt = joinType === 'miter' ? JoinType.Miter : joinType === 'bevel' ? JoinType.Bevel : JoinType.Round
  return inflatePathsD(normalizeMulti(polys) as PathsD, delta, jt, EndType.Polygon, miterLimit, PRECISION, 0.25) as MultiPolygon2D
}

function extendTopOpening(poly: Polygon2D, topY: number, extra: number): Polygon2D {
  return poly.map((p) => (Math.abs(p.y - topY) <= 0.5 ? { x: p.x, y: p.y - extra } : { ...p }))
}

function buildBottomEtchBox(cavity: Polygon2D, thickness: number, topY: number): Polygon2D {
  const box = getPolygonsBBox([cavity])
  const bottomY = box.y + box.h
  const cutTop = Math.max(topY + 1, bottomY - thickness * 1.45)
  return [
    { x: box.x + thickness * 0.95, y: cutTop },
    { x: box.x + box.w - thickness * 0.95, y: cutTop },
    { x: box.x + box.w - thickness * 0.95, y: bottomY + 2 },
    { x: box.x + thickness * 0.95, y: bottomY + 2 },
  ]
}

export function buildConformalFilm(
  cavity: Polygon2D,
  thickness: number,
  options: {
    openTop?: boolean
    removeBottom?: boolean
    joinType?: 'round' | 'miter' | 'bevel'
    miterLimit?: number
    targetId?: string
  } = {},
): GeometryResult<ConformalFilmOutput> {
  const valid = validatePolygon(cavity, options.targetId)
  if (!valid.ok) return valid
  if (!Number.isFinite(thickness) || thickness < 0) {
    return { ok: false, code: 'INVALID_NUMERIC', targetId: options.targetId, reason: '膜厚必須為非負有限數值' }
  }
  if (thickness === 0) {
    return {
      ok: true,
      data: { outerCavity: cavity, innerCavity: cavity, filmPolygons: [], remainingRegions: [] },
    }
  }

  const bbox = getPolygonsBBox([cavity])
  const openTop = options.openTop !== false
  const working = openTop ? extendTopOpening(cavity, bbox.y, thickness * 2.2) : cavity
  const shrunk = offsetPolygons([working], -thickness, options.joinType ?? 'round', options.miterLimit ?? 2.0)

  const clipRect: Polygon2D = [
    { x: bbox.x - 10, y: bbox.y },
    { x: bbox.x + bbox.w + 10, y: bbox.y },
    { x: bbox.x + bbox.w + 10, y: bbox.y + bbox.h + 10 },
    { x: bbox.x - 10, y: bbox.y + bbox.h + 10 },
  ]
  const innerList = openTop ? booleanIntersect(shrunk, [clipRect]) : shrunk
  const positiveInner = innerList.filter((p) => polygonArea(p) > 0.5)

  if (positiveInner.length === 0) {
    return {
      ok: false,
      code: 'FILM_PINCH_OFF',
      targetId: options.targetId,
      maxValidThickness: Number(Math.max(0, bbox.w * 0.45).toFixed(2)),
      reason: `膜厚 ${thickness} 超過空腔最小半寬，將導致窄頸封口或負寬度`,
    }
  }
  if (positiveInner.length > 1) {
    return {
      ok: false,
      code: 'CAVITY_SPLIT',
      targetId: options.targetId,
      maxValidThickness: Number(Math.max(0, thickness * 0.8).toFixed(2)),
      reason: `內縮膜厚 ${thickness} 導致內部空腔分裂為 ${positiveInner.length} 個孤立區域`,
    }
  }

  const innerCavity = positiveInner[0]
  let filmPolygons = booleanDifference([cavity], [innerCavity])
  const remainingRegions: FilmRegion[] = ['left', 'right', 'bottom']

  if (options.removeBottom) {
    const etchBox = buildBottomEtchBox(cavity, thickness, bbox.y)
    filmPolygons = booleanDifference(filmPolygons, [etchBox])
    remainingRegions.splice(remainingRegions.indexOf('bottom'), 1)
  }

  return {
    ok: true,
    data: { outerCavity: cavity, innerCavity, filmPolygons, remainingRegions },
  }
}

export function polygonToSvgPath(poly: Polygon2D): string {
  if (!poly.length) return ''
  const parts = [`M ${poly[0].x.toFixed(2)} ${poly[0].y.toFixed(2)}`]
  for (let i = 1; i < poly.length; i++) {
    parts.push(`L ${poly[i].x.toFixed(2)} ${poly[i].y.toFixed(2)}`)
  }
  parts.push('Z')
  return parts.join(' ')
}

export function multiPolygonToSvgPath(polys: MultiPolygon2D): string {
  return polys.map(polygonToSvgPath).filter(Boolean).join(' ')
}
