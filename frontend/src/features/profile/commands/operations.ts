import {
  booleanDifference,
  booleanIntersect,
  booleanUnion,
  booleanXor,
  buildConformalFilm,
} from '../geometry/engine'
import {
  buildBranchPolygon,
  buildTrenchPolygon,
  discretizeBezierPath,
  rectPolygon,
} from '../geometry/primitives'
import type { MultiPolygon2D, Polygon2D } from '../geometry/types'
import type {
  Artboard,
  CalloutNode,
  FreePathNode,
  GroupNode,
  ProfileDocument,
  ProfileNode,
  ProvenanceSource,
} from '../document/types'
import type { BooleanOp, CommandResult, ZOrderDirection } from './types'

let seq = 1
let replay: { seed: string; index: number } | undefined

/** Command execution is synchronous. Never leak the preview sequence to manual edits. */
export function withReplayIds<T>(seed: string, run: () => T): T {
  const previous = replay
  replay = { seed, index: 1 }
  try { return run() } finally { replay = previous }
}

export function nextUid(prefix: string): string {
  if (replay) return `${prefix}_${replay.seed}_${replay.index++}`
  return `${prefix}_${Date.now().toString(36).slice(-4)}_${seq++}`
}

export function deepClone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T
}

export function getActiveArtboard(doc: ProfileDocument, artboardId?: string): Artboard {
  const id = artboardId ?? doc.activeArtboardId
  return doc.artboards.find((a) => a.id === id) ?? doc.artboards[0]
}

export function getNodeBounds(n: ProfileNode): { x: number; y: number; w: number; h: number } {
  if (n.type === 'dimension') {
    const xs = [n.x1, n.x2]
    const ys = [n.y1, n.y2]
    if (n.labelX !== undefined) xs.push(n.labelX - 36, n.labelX + 36)
    if (n.labelY !== undefined) ys.push(n.labelY - 10, n.labelY + 10)
    const minX = Math.min(...xs)
    const minY = Math.min(...ys) - 8
    return {
      x: minX,
      y: minY,
      w: Math.max(10, Math.max(...xs) - minX),
      h: Math.max(16, Math.max(...ys) - minY + 8),
    }
  }
  if (n.type === 'breakLine' || n.type === 'sectionLine') {
    return {
      x: Math.min(n.x1, n.x2),
      y: Math.min(n.y1, n.y2) - 8,
      w: Math.max(10, Math.abs(n.x2 - n.x1)),
      h: Math.max(16, Math.abs(n.y2 - n.y1) + 16),
    }
  }
  if (n.type === 'insetZoom') {
    const x1 = Math.min(n.x, n.viewX)
    const y1 = Math.min(n.y, n.viewY)
    const x2 = Math.max(n.x + n.w, n.viewX + n.viewW)
    const y2 = Math.max(n.y + n.h, n.viewY + n.viewH)
    return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 }
  }
  if (n.type === 'callout') {
    const x1 = Math.min(n.x, n.tx)
    const y1 = Math.min(n.y, n.ty - 12)
    const x2 = Math.max(n.x, n.tx + Math.max(82, n.text.length * 6.8 + 14))
    const y2 = Math.max(n.y, n.ty + 12)
    return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 }
  }
  if (n.type === 'branch') {
    const poly = buildBranchPolygon(n)
    if (poly.ok && poly.data.length) {
      const xs = poly.data.map((p) => p.x)
      const ys = poly.data.map((p) => p.y)
      return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }
    }
    return { x: n.originX - 20, y: n.originY - 20, w: 40, h: 40 }
  }
  if (n.type === 'path') {
    if (!n.anchors.length) return { x: 0, y: 0, w: 0, h: 0 }
    const xs = n.anchors.map((a) => a.x)
    const ys = n.anchors.map((a) => a.y)
    return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(4, Math.max(...xs) - Math.min(...xs)), h: Math.max(4, Math.max(...ys) - Math.min(...ys)) }
  }
  if (n.type === 'group') return { x: 0, y: 0, w: 0, h: 0 }
  return { x: n.x, y: n.y, w: n.w, h: n.h }
}

export function validateNodeGeometry(node: ProfileNode): CommandResult {
  if (node.type === 'trench') {
    const poly = buildTrenchPolygon(node)
    if (!poly.ok) return { ok: false, code: poly.code, reason: poly.reason, targetId: node.id }
    if (node.oxideThick > 0) {
      const film = buildConformalFilm(poly.data, node.oxideThick, {
        openTop: true,
        removeBottom: node.bottomEtch,
        targetId: node.id,
      })
      if (!film.ok) {
        return {
          ok: false,
          code: film.code,
          reason: film.reason,
          targetId: node.id,
          maxValidThickness: film.maxValidThickness,
        }
      }
    }
  }
  if (node.type === 'branch') {
    const poly = buildBranchPolygon(node)
    if (!poly.ok) return { ok: false, code: poly.code, reason: poly.reason, targetId: node.id }
  }
  return { ok: true }
}

export function shiftNode(node: ProfileNode, dx: number, dy: number): ProfileNode {
  const c = deepClone(node)
  if (c.type === 'dimension') {
    c.x1 += dx; c.x2 += dx; c.y1 += dy; c.y2 += dy
    if (c.labelX !== undefined) c.labelX += dx
    if (c.labelY !== undefined) c.labelY += dy
  } else if (c.type === 'breakLine' || c.type === 'sectionLine') {
    c.x1 += dx; c.x2 += dx; c.y1 += dy; c.y2 += dy
  } else if (c.type === 'insetZoom') {
    c.x += dx; c.y += dy; c.viewX += dx; c.viewY += dy
  } else if (c.type === 'callout') {
    c.x += dx; c.tx += dx; c.y += dy; c.ty += dy
  } else if (c.type === 'branch') {
    c.originX += dx; c.originY += dy
  } else if (c.type === 'path') {
    c.anchors = c.anchors.map((a) => ({
      ...a,
      x: a.x + dx,
      y: a.y + dy,
      inHandle: a.inHandle ? { x: a.inHandle.x + dx, y: a.inHandle.y + dy } : a.inHandle,
      outHandle: a.outHandle ? { x: a.outHandle.x + dx, y: a.outHandle.y + dy } : a.outHandle,
    }))
  } else if (c.type !== 'group') {
    c.x += dx; c.y += dy
  }
  return c
}

export function mirrorNodeX(node: ProfileNode, axisX: number): ProfileNode {
  const c = deepClone(node)
  const mx = (v: number) => 2 * axisX - v
  if (c.type === 'dimension') {
    c.x1 = mx(c.x1); c.x2 = mx(c.x2)
    if (c.labelX !== undefined) c.labelX = mx(c.labelX)
    if (c.location === 'left_sidewall') c.location = 'right_sidewall'
    else if (c.location === 'right_sidewall') c.location = 'left_sidewall'
    else if (c.location === 'left') c.location = 'right'
    else if (c.location === 'right') c.location = 'left'
  } else if (c.type === 'breakLine' || c.type === 'sectionLine') {
    c.x1 = mx(c.x1); c.x2 = mx(c.x2)
  } else if (c.type === 'insetZoom') {
    c.x = mx(c.x + c.w); c.viewX = mx(c.viewX + c.viewW)
  } else if (c.type === 'callout') {
    c.x = mx(c.x); c.tx = mx(c.tx)
  } else if (c.type === 'branch') {
    c.originX = mx(c.originX)
    c.angleDeg = 180 - c.angleDeg
  } else if (c.type === 'path') {
    c.anchors = c.anchors.map((a) => ({
      ...a,
      x: mx(a.x),
      inHandle: a.inHandle ? { x: mx(a.inHandle.x), y: a.inHandle.y } : a.inHandle,
      outHandle: a.outHandle ? { x: mx(a.outHandle.x), y: a.outHandle.y } : a.outHandle,
    }))
  } else if (c.type !== 'group') {
    c.x = mx(c.x + c.w)
  }
  return c
}

export function convertNodeToPath(node: ProfileNode): FreePathNode | null {
  let pts: { x: number; y: number }[] = []
  let mat = 'n_drift'
  if (node.type === 'trench') {
    const res = buildTrenchPolygon(node, 4)
    if (!res.ok) return null
    pts = res.data
    mat = node.oxideThick > 0 ? node.oxideMat : node.fillMat
  } else if (node.type === 'branch') {
    const res = buildBranchPolygon(node)
    if (!res.ok) return null
    pts = res.data
    mat = node.fillMat
  } else if (node.type === 'layer' || node.type === 'implant') {
    pts = rectPolygon(node.x, node.y, node.w, node.h)
    mat = node.mat
  } else {
    return null
  }
  return {
    id: node.id,
    type: 'path',
    name: `${node.name} (Path)`,
    parentId: node.parentId,
    visible: node.visible,
    locked: node.locked,
    roleTag: node.roleTag,
    provenance: { source: 'user_specified', note: `由 ${node.type} 轉為自由路徑` },
    anchors: pts.map((p) => ({ x: p.x, y: p.y })),
    closed: true,
    mat,
    convertedFrom: { type: node.type, params: deepClone(node) as unknown as Record<string, unknown> },
  }
}

function nodeToPolygon(node: ProfileNode): Polygon2D | null {
  if (node.type === 'layer' || node.type === 'implant') return rectPolygon(node.x, node.y, node.w, node.h)
  if (node.type === 'trench') {
    const r = buildTrenchPolygon(node, 6)
    return r.ok ? r.data : null
  }
  if (node.type === 'branch') {
    const r = buildBranchPolygon(node)
    return r.ok ? r.data : null
  }
  if (node.type === 'path' && node.closed && node.anchors.length >= 3) {
    return discretizeBezierPath(node.anchors, true, 8)
  }
  return null
}

function getNodeMaterial(node: ProfileNode): string {
  if ('mat' in node) return node.mat
  if ('fillMat' in node) return node.fillMat
  return 'oxide'
}

export function applyBooleanOp(doc: ProfileDocument, ids: string[], op: BooleanOp, provenance: ProvenanceSource): CommandResult {
  const ab = getActiveArtboard(doc)
  const nodes = ids.map((id) => doc.nodes[id]).filter((n): n is ProfileNode => Boolean(n && !n.locked))
  if (nodes.length < 2) {
    return { ok: false, code: 'INVALID_COMMAND', reason: 'Pathfinder 布林運算至少需要選取 2 個未鎖定形狀' }
  }
  const polys: Polygon2D[] = []
  for (const n of nodes) {
    const p = nodeToPolygon(n)
    if (!p) return { ok: false, code: 'INVALID_COMMAND', reason: `節點「${n.name}」無法轉為封閉多邊形進行布林運算` }
    polys.push(p)
  }

  let result: MultiPolygon2D = []
  if (op === 'union') result = booleanUnion(polys)
  else if (op === 'subtract') result = booleanDifference([polys[0]], polys.slice(1))
  else if (op === 'intersect') {
    result = [polys[0]]
    for (let i = 1; i < polys.length; i++) result = booleanIntersect(result, [polys[i]])
  } else {
    result = [polys[0]]
    for (let i = 1; i < polys.length; i++) result = booleanXor(result, [polys[i]])
  }

  if (!result.length) return { ok: false, code: 'EMPTY_GEOMETRY', reason: '布林運算結果為空集合，已保留原本圖形' }

  const baseMat = getNodeMaterial(nodes[0])
  const opLabel: Record<BooleanOp, string> = { union: 'Union', subtract: 'Subtract', intersect: 'Intersect', exclude: 'Exclude' }
  const createdIds: string[] = []
  for (let i = 0; i < result.length; i++) {
    const pid = nextUid('bool')
    doc.nodes[pid] = {
      id: pid,
      type: 'path',
      name: `${nodes[0].name} [${opLabel[op]}${result.length > 1 ? ` #${i + 1}` : ''}]`,
      anchors: result[i].map((pt) => ({ x: Number(pt.x.toFixed(2)), y: Number(pt.y.toFixed(2)) })),
      closed: true,
      mat: baseMat,
      visible: true,
      locked: false,
      roleTag: opLabel[op],
      provenance: { source: provenance, note: `Pathfinder ${opLabel[op]} (${nodes.length} shapes)` },
    }
    ab.nodeIds.push(pid)
    createdIds.push(pid)
  }

  for (const n of nodes) {
    if (n.parentId && doc.nodes[n.parentId]?.type === 'group') {
      const g = doc.nodes[n.parentId] as GroupNode
      g.childIds = g.childIds.filter((c) => c !== n.id)
    }
    delete doc.nodes[n.id]
    ab.nodeIds = ab.nodeIds.filter((x) => x !== n.id)
  }
  return { ok: true, createdIds, affectedIds: ids }
}

export function applyZOrder(ab: Artboard, ids: string[], direction: ZOrderDirection): CommandResult {
  const idSet = new Set(ids)
  const arr = [...ab.nodeIds]
  if (direction === 'top') {
    ab.nodeIds = [...arr.filter((x) => !idSet.has(x)), ...arr.filter((x) => idSet.has(x))]
  } else if (direction === 'bottom') {
    ab.nodeIds = [...arr.filter((x) => idSet.has(x)), ...arr.filter((x) => !idSet.has(x))]
  } else if (direction === 'up') {
    for (let i = arr.length - 2; i >= 0; i--) {
      if (idSet.has(arr[i]) && !idSet.has(arr[i + 1])) [arr[i], arr[i + 1]] = [arr[i + 1], arr[i]]
    }
    ab.nodeIds = arr
  } else {
    for (let i = 1; i < arr.length; i++) {
      if (idSet.has(arr[i]) && !idSet.has(arr[i - 1])) [arr[i], arr[i - 1]] = [arr[i - 1], arr[i]]
    }
    ab.nodeIds = arr
  }
  return { ok: true, affectedIds: ids }
}

export function applyAlignment(doc: ProfileDocument, ids: string[], mode: 'left' | 'centerX' | 'top' | 'distributeH'): CommandResult {
  const nodes = ids.map((id) => doc.nodes[id]).filter((n): n is ProfileNode => Boolean(n && !n.locked && n.type !== 'group'))
  if (nodes.length < 2) return { ok: true, affectedIds: [] }
  const boxes = nodes.map((n) => ({ n, b: getNodeBounds(n) }))

  if (mode === 'left') {
    const minX = Math.min(...boxes.map((x) => x.b.x))
    boxes.forEach(({ n, b }) => { doc.nodes[n.id] = shiftNode(n, minX - b.x, 0) })
  } else if (mode === 'centerX') {
    const avg = boxes.reduce((s, x) => s + x.b.x + x.b.w / 2, 0) / boxes.length
    boxes.forEach(({ n, b }) => { doc.nodes[n.id] = shiftNode(n, Math.round(avg - (b.x + b.w / 2)), 0) })
  } else if (mode === 'top') {
    const minY = Math.min(...boxes.map((x) => x.b.y))
    boxes.forEach(({ n, b }) => { doc.nodes[n.id] = shiftNode(n, 0, minY - b.y) })
  } else if (mode === 'distributeH' && boxes.length >= 3) {
    const sorted = [...boxes].sort((a, b) => a.b.x - b.b.x)
    const first = sorted[0].b.x
    const step = (sorted[sorted.length - 1].b.x - first) / (sorted.length - 1)
    sorted.forEach(({ n, b }, i) => { doc.nodes[n.id] = shiftNode(n, Math.round(first + i * step - b.x), 0) })
  }
  return { ok: true, affectedIds: nodes.map((n) => n.id) }
}

export function applyAutoTidy(doc: ProfileDocument, artboardId?: string): CommandResult {
  const ab = getActiveArtboard(doc, artboardId)
  const callouts = ab.nodeIds
    .map((id) => doc.nodes[id])
    .filter((n): n is CalloutNode => Boolean(n && n.type === 'callout' && n.visible && !n.locked))
    .sort((a, b) => a.ty - b.ty)

  const affected: string[] = []
  for (let i = 0; i < callouts.length; i++) {
    const c = callouts[i]
    const nextTx = Math.round(c.tx / 2) * 2
    let nextTy = Math.round(c.ty / 2) * 2
    if (i > 0 && Math.abs(nextTx - callouts[i - 1].tx) < 110 && nextTy - callouts[i - 1].ty < 28) {
      nextTy = callouts[i - 1].ty + 28
    }
    const clampedTx = Math.min(nextTx, Math.max(80, ab.width - 210))
    const clampedTy = Math.max(36, Math.min(ab.height - 24, nextTy))
    if (clampedTx !== c.tx || clampedTy !== c.ty) {
      c.tx = clampedTx; c.ty = clampedTy; affected.push(c.id)
    }
  }
  for (const id of ab.nodeIds) {
    const n = doc.nodes[id]
    if (n && !n.locked && n.type === 'dimension') {
      n.x1 = Math.round(n.x1); n.y1 = Math.round(n.y1); n.x2 = Math.round(n.x2); n.y2 = Math.round(n.y2)
      affected.push(n.id)
    }
  }
  return { ok: true, affectedIds: affected }
}

export function isDescendantOf(doc: ProfileDocument, candidateId: string, ancestorId: string): boolean {
  let cur = doc.nodes[candidateId]?.parentId
  const seen = new Set<string>()
  while (cur) {
    if (cur === ancestorId || seen.has(cur)) return true
    seen.add(cur)
    cur = doc.nodes[cur]?.parentId
  }
  return false
}
