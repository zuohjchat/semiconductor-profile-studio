import type { Artboard, EngineeringSpec, ReferenceImage, TrenchNode } from './types'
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
export interface Line {
  id: string
  imageId: string
  revision?: string
  a: Point
  b: Point
  label: string
  kind: string
  method: 'manual' | 'snap'
  value?: number
  unit: 'nm'
  spec?: { node: string; key: string; matched: boolean }
  history?: { calibration: Calibration; value?: number }[]
}
export interface Recipe {
  label: string
  kind: string
  a: Point
  b: Point
  radius: number
}
export interface Benchmark { name: string; items: Recipe[] }

export const distance = (a: Point, b: Point) => Math.hypot(b.x-a.x, b.y-a.y)
const positive = (n?: number): n is number => n !== undefined && Number.isFinite(n) && n > 0
export const inside = (r: ReferenceImage, p: Point) =>
  p.x >= 0 && p.y >= 0 && p.x < Number(r.pixelWidth) && p.y < Number(r.pixelHeight)

export function transform(r: ReferenceImage) {
  const w = Number(r.pixelWidth), h = Number(r.pixelHeight)
  const scale = Math.min(r.w/w, r.h/h) // SVG xMidYMid meet
  const cx = r.x+r.w/2, cy = r.y+r.h/2
  const c = Math.cos(r.rotation*Math.PI/180), s = Math.sin(r.rotation*Math.PI/180)
  return {
    scale,
    reliable: !r.distorted && positive(scale) && Math.abs(r.w/w-r.h/h) < scale*1e-6 &&
      [cx,cy,c,s].every(Number.isFinite),
    board(p: Point) {
      const x = (p.x-w/2)*scale, y = (p.y-h/2)*scale
      return { x: cx+c*x-s*y, y: cy+s*x+c*y }
    },
    source(p: Point) {
      const x = p.x-cx, y = p.y-cy
      return { x: w/2+(c*x+s*y)/scale, y: h/2+(c*y-s*x)/scale }
    },
  }
}

export function calibrate(r: ReferenceImage, points: Pair, length: number, unit: Calibration['unit'], revision: string) {
  const t = transform(r)
  if (!t.reliable || !r.imageId || !points.every(p => inside(r,p)) || !positive(length)) return
  const sourcePxPerUm = distance(...points)/(unit === 'nm' ? length/1000 : length)
  const pxPerUm = sourcePxPerUm*t.scale
  if (positive(sourcePxPerUm) && positive(pxPerUm)) {
    return { points, length, unit, revision, imageId:r.imageId, sourcePxPerUm, pxPerUm }
  }
}

export function reading(ab: Artboard, line: Line) {
  const r = ab.referenceImage, c = ab.calibration
  if (ab.scaleMode !== 'calibrated' || !r?.imageId || line.imageId !== r.imageId ||
      !c?.revision || c.revision !== line.revision || c.imageId !== r.imageId ||
      !c.points || !c.length || !inside(r,line.a) || !inside(r,line.b)) return
  const current = calibrate(r,c.points,c.length,c.unit,c.revision)
  if (!current || current.sourcePxPerUm !== c.sourcePxPerUm) return
  const nm = distance(line.a,line.b)*1000/current.sourcePxPerUm
  if (positive(nm)) return nm
}

export function deviation(nm: number | undefined, spec: EngineeringSpec, matched: boolean) {
  if (!matched || !positive(nm) || !['nm','um'].includes(spec.unit)) return
  const k = spec.unit === 'um' ? 1000 : 1
  const {nominal,min,max} = spec
  if ([nominal,min,max].some(v => v !== undefined && !Number.isFinite(v)) ||
      (min !== undefined && max !== undefined && min > max)) return
  return {
    delta: nominal === undefined ? undefined : nm-nominal*k,
    above: max === undefined ? undefined : Math.max(0,nm-max*k),
    below: min === undefined ? undefined : Math.max(0,min*k-nm),
  }
}

// The two landmarks define a local oriented frame. No source pixels or values are persisted.
export function frame([a,b]: Pair) {
  const x = b.x-a.x, y = b.y-a.y, d = distance(a,b)
  if (!Number.isFinite(d) || d < 5) throw Error('請選兩個相距至少 5 px 的地標')
  return {
    d,
    relative(p:Point) {
      return {x: ((p.x-a.x)*x+(p.y-a.y)*y)/(d*d), y: ((p.y-a.y)*x-(p.x-a.x)*y)/(d*d)}
    },
    place(p:Point) { return {x:a.x+x*p.x-y*p.y, y:a.y+y*p.x+x*p.y} },
  }
}

export function recipe(name:string, lines:Line[], anchors:Pair, radius:number):Benchmark {
  const f = frame(anchors)
  return {name, items: lines.map(l => ({
    label:l.label, kind:l.kind, a:f.relative(l.a), b:f.relative(l.b), radius:radius/f.d,
  }))}
}

export interface SpecMeasurementItem {
  id: string
  label: string
  source: 'sem' | 'legacy'
  nm?: number
  rawText: string
  matched: boolean
  stale: boolean
  diff?: ReturnType<typeof deviation>
}

export function specMeasurements(
  ab: Artboard,
  nodeId: string,
  paramKey: string,
  spec: EngineeringSpec,
): SpecMeasurementItem[] {
  const items: SpecMeasurementItem[] = []
  const imgId = ab.referenceImage?.imageId
  const rev = ab.calibration?.revision
  for (const line of ab.semLines ?? []) {
    if (line.spec?.node !== nodeId || line.spec?.key !== paramKey) continue
    const nm = reading(ab, line)
    const stale = !imgId || line.imageId !== imgId || (Boolean(rev) && line.revision !== rev)
    items.push({
      id: line.id, label: line.label, source: 'sem', nm,
      rawText: nm !== undefined ? `${nm.toFixed(2)} nm` : `${distance(line.a, line.b).toFixed(2)} px`,
      matched: line.spec.matched, stale, diff: deviation(nm, spec, line.spec.matched),
    })
  }
  const legacy = spec.measurement
  if (legacy && items.length === 0) {
    const k = legacy.unit === 'um' ? 1000 : legacy.unit === 'nm' ? 1 : 0
    const nm = legacy.calibrated && k && positive(legacy.value) ? legacy.value * k : undefined
    items.push({
      id: `legacy_${nodeId}_${paramKey}`, label: legacy.location || legacy.source || '舊檔單筆實測',
      source: 'legacy', nm, rawText: `${legacy.value} ${legacy.unit === 'um' ? 'μm' : legacy.unit}`,
      matched: Boolean(legacy.calibrated), stale: false, diff: deviation(nm, spec, Boolean(legacy.calibrated)),
    })
  }
  return items
}

export function fitTrenchFromLines(ab: Artboard, id: string): TrenchNode | null {
  const r = ab.referenceImage
  if (!r?.imageId) return null
  const t = transform(r)
  if (!t.reliable) return null
  const current = (ab.semLines ?? []).filter(l => l.imageId === r.imageId)
  const depth = current.find(l => l.kind === 'Trench Depth')
  const top = current.find(l => l.kind === 'Top CD')
  if (!depth || !top) return null
  const dA = t.board(depth.a), dB = t.board(depth.b)
  const tA = t.board(top.a), tB = t.board(top.b)
  if (Math.abs(dB.y - dA.y) <= Math.abs(dB.x - dA.x) || Math.abs(tB.x - tA.x) <= Math.abs(tB.y - tA.y)) return null
  const w = distance(tA, tB), h = distance(dA, dB)
  if (!positive(w) || !positive(h) || w < 8 || h < 8) return null
  const bottom = current.find(l => l.kind === 'Bottom CD')
  const side = current.find(l => l.kind === 'Sidewall Oxide')
  const botW = bottom ? distance(t.board(bottom.a), t.board(bottom.b)) : w
  const taper = Math.max(0, Math.min(w * 0.4, (w - botW) / 2))
  const rawOx = side ? distance(t.board(side.a), t.board(side.b)) : 8
  const oxideThick = Math.max(2, Math.min(rawOx, Math.min(w, botW) / 3))
  const specs: TrenchNode['specs'] = {}
  const dNm = reading(ab, depth), wNm = reading(ab, top), oxNm = side ? reading(ab, side) : undefined
  if (dNm !== undefined) specs.depth = { nominal: Number((dNm / 1000).toFixed(4)), unit: 'um', provenance: { source: 'manual_trace' } }
  if (wNm !== undefined) specs.width = { nominal: Number((wNm / 1000).toFixed(4)), unit: 'um', provenance: { source: 'manual_trace' } }
  if (oxNm !== undefined) specs.oxideThick = { nominal: Number(oxNm.toFixed(2)), unit: 'nm', provenance: { source: 'manual_trace' } }
  return {
    id, type: 'trench', name: 'SEM 擬合溝槽',
    x: Number(Math.min(tA.x, tB.x).toFixed(2)), y: Number(Math.min(dA.y, dB.y).toFixed(2)),
    w: Number(w.toFixed(2)), h: Number(h.toFixed(2)),
    taper: Number(taper.toFixed(2)), radius: 6, oxideThick: Number(oxideThick.toFixed(2)),
    bottomEtch: false, splitPoly: false, oxideMat: 'oxide', fillMat: 'poly_n', lowerFillMat: 'poly_p',
    fillHeightRatio: 0.9, visible: true, locked: false, roleTag: 'SEM Fit',
    specs: Object.keys(specs).length ? specs : undefined,
    provenance: { source: 'manual_trace', note: `由 ${[depth.label, top.label, bottom?.label, side?.label].filter(Boolean).join(' / ')} 幾何量測擬合` },
  }
}
