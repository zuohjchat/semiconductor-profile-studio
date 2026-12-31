import type {
  BezierAnchor,
  BranchLockMode,
  BranchSpec,
  GeometryResult,
  Point2D,
  Polygon2D,
  TrenchSpec,
} from './types'

export function rectPolygon(x: number, y: number, w: number, h: number): Polygon2D {
  return [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
  ]
}

export function roundedRectPolygon(x: number, y: number, w: number, h: number, radius: number, segments = 6): Polygon2D {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2))
  if (r <= 0.5) return rectPolygon(x, y, w, h)
  const pts: Polygon2D = []
  const corners = [
    { cx: x + w - r, cy: y + r, start: -Math.PI / 2, end: 0 },
    { cx: x + w - r, cy: y + h - r, start: 0, end: Math.PI / 2 },
    { cx: x + r, cy: y + h - r, start: Math.PI / 2, end: Math.PI },
    { cx: x + r, cy: y + r, start: Math.PI, end: (3 * Math.PI) / 2 },
  ]
  for (const c of corners) {
    for (let i = 0; i <= segments; i++) {
      const a = c.start + ((c.end - c.start) * i) / segments
      pts.push({ x: c.cx + Math.cos(a) * r, y: c.cy + Math.sin(a) * r })
    }
  }
  return pts
}

function sampleQuad(p0: Point2D, p1: Point2D, p2: Point2D, steps: number): Point2D[] {
  const pts: Point2D[] = []
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    const mt = 1 - t
    pts.push({
      x: mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x,
      y: mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y,
    })
  }
  return pts
}

export function buildTrenchPolygon(spec: TrenchSpec, arcSteps = 8): GeometryResult<Polygon2D> {
  const { x, y, w, h, taper, radius, stepped } = spec
  if (![x, y, w, h, taper, radius].every(Number.isFinite) || w <= 0 || h <= 0) {
    return { ok: false, code: 'INVALID_NUMERIC', reason: '溝槽尺寸必須為正有限數值' }
  }
  if (taper * 2 >= w - 1) {
    return { ok: false, code: 'NEGATIVE_WIDTH', reason: '斜壁內縮過大導致溝槽底部寬度為負' }
  }

  if (stepped && stepped.inset > 0 && stepped.depthRatio > 0.1 && stepped.depthRatio < 0.9) {
    const stepY = y + h * stepped.depthRatio
    const xL1 = x + taper * stepped.depthRatio
    const xR1 = x + w - taper * stepped.depthRatio
    const xL2 = xL1 + stepped.inset
    const xR2 = xR1 - stepped.inset
    if (xR2 - xL2 <= 2) {
      return { ok: false, code: 'NEGATIVE_WIDTH', reason: '階梯內縮導致下段溝槽寬度不足' }
    }
    return {
      ok: true,
      data: [
        { x, y },
        { x: x + w, y },
        { x: xR1, y: stepY },
        { x: xR2, y: stepY },
        { x: xR2, y: y + h },
        { x: xL2, y: y + h },
        { x: xL2, y: stepY },
        { x: xL1, y: stepY },
      ],
    }
  }

  const xLTop = x
  const xRTop = x + w
  const xLBot = x + taper
  const xRBot = x + w - taper
  const yBot = y + h
  const botW = xRBot - xLBot
  const cr = Math.max(0, Math.min(radius, botW * 0.48, h * 0.45))

  if (cr <= 0.5) {
    return {
      ok: true,
      data: [
        { x: xLTop, y },
        { x: xRTop, y },
        { x: xRBot, y: yBot },
        { x: xLBot, y: yBot },
      ],
    }
  }

  const pts: Polygon2D = [
    { x: xLTop, y },
    { x: xRTop, y },
    { x: xRBot, y: yBot - cr },
    ...sampleQuad({ x: xRBot, y: yBot - cr }, { x: xRBot, y: yBot }, { x: xRBot - cr, y: yBot }, arcSteps),
    { x: xLBot + cr, y: yBot },
    ...sampleQuad({ x: xLBot + cr, y: yBot }, { x: xLBot, y: yBot }, { x: xLBot, y: yBot - cr }, arcSteps),
  ]
  return { ok: true, data: pts }
}

export function solveBranchGeometry(
  spec: BranchSpec,
  dragTarget?: Point2D,
): GeometryResult<{ angleDeg: number; length: number; tipX: number; tipY: number }> {
  if (![spec.originX, spec.originY, spec.angleDeg, spec.length, spec.entryW, spec.tipW].every(Number.isFinite)) {
    return { ok: false, code: 'INVALID_NUMERIC', reason: 'Branch 參數包含非有限數值' }
  }
  if (spec.entryW <= 0 || spec.tipW <= 0 || spec.length <= 0) {
    return { ok: false, code: 'NEGATIVE_WIDTH', reason: 'Branch 寬度與長度必須大於 0' }
  }

  const rad = (spec.angleDeg * Math.PI) / 180
  if (!dragTarget) {
    return {
      ok: true,
      data: {
        angleDeg: spec.angleDeg,
        length: spec.length,
        tipX: spec.originX + Math.cos(rad) * spec.length,
        tipY: spec.originY + Math.sin(rad) * spec.length,
      },
    }
  }

  const dx = dragTarget.x - spec.originX
  const dy = dragTarget.y - spec.originY
  const mode: BranchLockMode = spec.lockMode

  if (mode === 'free') {
    const len = Math.max(8, Math.hypot(dx, dy))
    const ang = (Math.atan2(dy, dx) * 180) / Math.PI
    return { ok: true, data: { angleDeg: ang, length: len, tipX: spec.originX + dx, tipY: spec.originY + dy } }
  }

  if (mode === 'fixed_length') {
    const angRad = Math.atan2(dy, dx)
    const ang = (angRad * 180) / Math.PI
    return {
      ok: true,
      data: {
        angleDeg: ang,
        length: spec.length,
        tipX: spec.originX + Math.cos(angRad) * spec.length,
        tipY: spec.originY + Math.sin(angRad) * spec.length,
      },
    }
  }

  if (mode === 'fixed_tip_depth') {
    const targetDy = Math.sin(rad) * spec.length
    const newAngleRad = Math.atan2(dy, dx)
    if (Math.abs(targetDy) > 1e-3 && Math.abs(Math.sin(newAngleRad)) < 0.08) {
      return {
        ok: false,
        code: 'BRANCH_NO_SOLUTION',
        reason: '固定末端深度非零時，無法將 Branch 調整為接近水平方向（無解），已保留上一有效值',
      }
    }
    const newLen = Math.abs(targetDy) < 1e-3 ? Math.max(8, Math.hypot(dx, dy)) : targetDy / Math.sin(newAngleRad)
    if (newLen <= 4 || newLen > 2000) {
      return {
        ok: false,
        code: 'BRANCH_NO_SOLUTION',
        reason: '固定末端深度下該角度導致分支長度超出有效範圍，已保留上一有效值',
      }
    }
    return {
      ok: true,
      data: {
        angleDeg: (newAngleRad * 180) / Math.PI,
        length: newLen,
        tipX: spec.originX + Math.cos(newAngleRad) * newLen,
        tipY: spec.originY + targetDy,
      },
    }
  }

  // fixed_dx
  const targetDx = Math.cos(rad) * spec.length
  const newAngleRad = Math.atan2(dy, dx)
  if (Math.abs(targetDx) > 1e-3 && Math.abs(Math.cos(newAngleRad)) < 0.08) {
    return {
      ok: false,
      code: 'BRANCH_NO_SOLUTION',
      reason: '固定水平延伸非零時，無法將 Branch 調整為接近垂直方向（無解），已保留上一有效值',
    }
  }
  const newLen = Math.abs(targetDx) < 1e-3 ? Math.max(8, Math.hypot(dx, dy)) : targetDx / Math.cos(newAngleRad)
  if (newLen <= 4 || newLen > 2000) {
    return { ok: false, code: 'BRANCH_NO_SOLUTION', reason: '固定水平延伸下該角度超出有效範圍' }
  }
  return {
    ok: true,
    data: {
      angleDeg: (newAngleRad * 180) / Math.PI,
      length: newLen,
      tipX: spec.originX + targetDx,
      tipY: spec.originY + Math.sin(newAngleRad) * newLen,
    },
  }
}

export function buildBranchPolygon(spec: BranchSpec): GeometryResult<Polygon2D> {
  const solved = solveBranchGeometry(spec)
  if (!solved.ok) return solved
  const rad = (solved.data.angleDeg * Math.PI) / 180
  const nx = -Math.sin(rad)
  const ny = Math.cos(rad)
  const { originX: ox, originY: oy, entryW, tipW } = spec
  const { tipX: tx, tipY: ty } = solved.data

  const p0 = { x: ox + nx * (entryW / 2), y: oy + ny * (entryW / 2) }
  const p1 = { x: tx + nx * (tipW / 2), y: ty + ny * (tipW / 2) }
  const p2 = { x: tx - nx * (tipW / 2), y: ty - ny * (tipW / 2) }
  const p3 = { x: ox - nx * (entryW / 2), y: oy - ny * (entryW / 2) }
  return { ok: true, data: [p0, p1, p2, p3] }
}

function sampleCubic(p0: Point2D, p1: Point2D, p2: Point2D, p3: Point2D, steps = 10): Point2D[] {
  const pts: Point2D[] = []
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    const mt = 1 - t
    pts.push({
      x: mt ** 3 * p0.x + 3 * mt ** 2 * t * p1.x + 3 * mt * t ** 2 * p2.x + t ** 3 * p3.x,
      y: mt ** 3 * p0.y + 3 * mt ** 2 * t * p1.y + 3 * mt * t ** 2 * p2.y + t ** 3 * p3.y,
    })
  }
  return pts
}

export function bezierAnchorsToSvgPath(anchors: BezierAnchor[], closed: boolean): string {
  if (!anchors.length) return ''
  const parts: string[] = [`M ${anchors[0].x.toFixed(2)} ${anchors[0].y.toFixed(2)}`]
  const count = closed ? anchors.length : anchors.length - 1
  for (let i = 0; i < count; i++) {
    const a = anchors[i]
    const b = anchors[(i + 1) % anchors.length]
    if (a.outHandle || b.inHandle) {
      const c1 = a.outHandle ?? { x: a.x, y: a.y }
      const c2 = b.inHandle ?? { x: b.x, y: b.y }
      parts.push(`C ${c1.x.toFixed(2)} ${c1.y.toFixed(2)} ${c2.x.toFixed(2)} ${c2.y.toFixed(2)} ${b.x.toFixed(2)} ${b.y.toFixed(2)}`)
    } else {
      parts.push(`L ${b.x.toFixed(2)} ${b.y.toFixed(2)}`)
    }
  }
  if (closed) parts.push('Z')
  return parts.join(' ')
}

export function discretizeBezierPath(anchors: BezierAnchor[], closed: boolean, steps = 10): Polygon2D {
  if (!anchors.length) return []
  const pts: Polygon2D = [{ x: anchors[0].x, y: anchors[0].y }]
  const count = closed ? anchors.length : anchors.length - 1
  for (let i = 0; i < count; i++) {
    const a = anchors[i]
    const b = anchors[(i + 1) % anchors.length]
    if (a.outHandle || b.inHandle) {
      const c1 = a.outHandle ?? { x: a.x, y: a.y }
      const c2 = b.inHandle ?? { x: b.x, y: b.y }
      pts.push(...sampleCubic(a, c1, c2, b, steps))
    } else {
      pts.push({ x: b.x, y: b.y })
    }
  }
  return pts
}

export type BasicShapeKind =
  | 'rect'
  | 'roundedRect'
  | 'circle'
  | 'ellipse'
  | 'trapezoid'
  | 'triangle'
  | 'polygon'
  | 'line'

export function buildBasicShapeAnchors(
  kind: BasicShapeKind,
  cx: number,
  cy: number,
  w = 96,
  h = 64,
): { anchors: BezierAnchor[]; closed: boolean; strokeOnly?: boolean } {
  const x = Math.round(cx - w / 2)
  const y = Math.round(cy - h / 2)

  if (kind === 'rect') {
    return {
      closed: true,
      anchors: rectPolygon(x, y, w, h).map((p) => ({ x: p.x, y: p.y })),
    }
  }
  if (kind === 'roundedRect') {
    const pts = roundedRectPolygon(x, y, w, h, Math.min(w, h) * 0.22, 4)
    return { closed: true, anchors: pts.map((p) => ({ x: Number(p.x.toFixed(1)), y: Number(p.y.toFixed(1)) })) }
  }
  if (kind === 'circle' || kind === 'ellipse') {
    const rx = kind === 'circle' ? Math.min(w, h) / 2 : w / 2
    const ry = kind === 'circle' ? Math.min(w, h) / 2 : h / 2
    const k = 0.55228475
    const kx = rx * k
    const ky = ry * k
    return {
      closed: true,
      anchors: [
        { x: cx, y: cy - ry, inHandle: { x: cx - kx, y: cy - ry }, outHandle: { x: cx + kx, y: cy - ry }, smooth: true },
        { x: cx + rx, y: cy, inHandle: { x: cx + rx, y: cy - ky }, outHandle: { x: cx + rx, y: cy + ky }, smooth: true },
        { x: cx, y: cy + ry, inHandle: { x: cx + kx, y: cy + ry }, outHandle: { x: cx - kx, y: cy + ry }, smooth: true },
        { x: cx - rx, y: cy, inHandle: { x: cx - rx, y: cy + ky }, outHandle: { x: cx - rx, y: cy - ky }, smooth: true },
      ],
    }
  }
  if (kind === 'trapezoid') {
    const inset = Math.round(w * 0.18)
    return {
      closed: true,
      anchors: [
        { x: x + inset, y },
        { x: x + w - inset, y },
        { x: x + w, y: y + h },
        { x, y: y + h },
      ],
    }
  }
  if (kind === 'triangle') {
    return {
      closed: true,
      anchors: [
        { x: cx, y },
        { x: x + w, y: y + h },
        { x, y: y + h },
      ],
    }
  }
  if (kind === 'polygon') {
    const r = Math.min(w, h) / 2
    const anchors: BezierAnchor[] = []
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 2
      anchors.push({ x: Number((cx + Math.cos(a) * r).toFixed(1)), y: Number((cy + Math.sin(a) * r).toFixed(1)) })
    }
    return { closed: true, anchors }
  }
  // line / polyline
  return {
    closed: false,
    strokeOnly: true,
    anchors: [
      { x, y: cy },
      { x: cx, y: cy - 16 },
      { x: x + w, y: cy },
    ],
  }
}
