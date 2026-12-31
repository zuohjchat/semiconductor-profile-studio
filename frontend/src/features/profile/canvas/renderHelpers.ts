import {
  buildConformalFilm,
  getPolygonsBBox,
  multiPolygonToSvgPath,
  polygonToSvgPath,
} from '../geometry/engine'
import {
  bezierAnchorsToSvgPath,
  buildBranchPolygon,
  buildTrenchPolygon,
  solveBranchGeometry,
  type BasicShapeKind,
} from '../geometry/primitives'
import type { BranchNode, BreakLineNode, FreePathNode, ProfileNode, TrenchNode } from '../document/types'
import { createNodeFromTool, type StudioTool } from '../state/studioStore'

export interface RenderedTrench {
  outerPath: string
  filmPath: string
  fillPath: string
  lowerFillPath?: string
  sepRect?: { x: number; y: number; w: number; h: number }
  upperRect?: { x: number; y: number; w: number; h: number }
  innerBox: { x: number; y: number; w: number; h: number }
  effOxide: number
}

export function computeTrenchRender(n: TrenchNode, xray: boolean): RenderedTrench {
  const outerRes = buildTrenchPolygon(n)
  const outerPoly = outerRes.ok ? outerRes.data : []
  const outerPath = polygonToSvgPath(outerPoly)
  const effOxide = xray && n.oxideThick > 0 ? Math.max(n.oxideThick, 14) : n.oxideThick

  if (!outerPoly.length) {
    return { outerPath: '', filmPath: '', fillPath: '', innerBox: { x: n.x, y: n.y, w: n.w, h: n.h }, effOxide }
  }

  let filmPath = ''
  let innerPoly = outerPoly
  if (effOxide > 0) {
    const filmRes = buildConformalFilm(outerPoly, effOxide, {
      openTop: true,
      removeBottom: n.bottomEtch,
      targetId: n.id,
    })
    if (filmRes.ok) {
      filmPath = multiPolygonToSvgPath(filmRes.data.filmPolygons)
      innerPoly = filmRes.data.innerCavity
    }
  }

  const innerBox = getPolygonsBBox([innerPoly])
  const topGap = Math.max(0, innerBox.h * (1 - (n.fillHeightRatio || 0.92)))

  if (n.splitPoly && innerBox.h > 44) {
    const splitY = innerBox.y + innerBox.h * 0.48
    const sepH = Math.max(6, effOxide * 0.7)
    const upperY = innerBox.y + topGap
    const upperH = Math.max(10, splitY - sepH - upperY)
    const lowerH = Math.max(10, innerBox.y + innerBox.h - splitY)
    const lowerRes = buildTrenchPolygon({
      x: innerBox.x,
      y: splitY,
      w: innerBox.w,
      h: lowerH,
      taper: Math.min(n.taper * 0.4, innerBox.w * 0.25),
      radius: Math.max(0, n.radius - effOxide * 0.6),
    })
    return {
      outerPath,
      filmPath,
      fillPath: '',
      lowerFillPath: lowerRes.ok ? polygonToSvgPath(lowerRes.data) : '',
      sepRect: { x: innerBox.x, y: splitY - sepH, w: innerBox.w, h: sepH },
      upperRect: { x: innerBox.x, y: upperY, w: innerBox.w, h: upperH },
      innerBox,
      effOxide,
    }
  }

  const fillH = Math.max(10, innerBox.h - topGap)
  const fillRes = buildTrenchPolygon({
    x: innerBox.x,
    y: innerBox.y + topGap,
    w: innerBox.w,
    h: fillH,
    taper: Math.min(n.taper * 0.8, innerBox.w * 0.35),
    radius: Math.max(0, n.radius - effOxide * 0.6),
  })
  return {
    outerPath,
    filmPath,
    fillPath: fillRes.ok ? polygonToSvgPath(fillRes.data) : polygonToSvgPath(innerPoly),
    innerBox,
    effOxide,
  }
}

export function computeBranchRender(n: BranchNode) {
  const poly = buildBranchPolygon(n)
  const solved = solveBranchGeometry(n)
  return {
    path: poly.ok ? polygonToSvgPath(poly.data) : '',
    tipX: solved.ok ? solved.data.tipX : n.originX + n.length,
    tipY: solved.ok ? solved.data.tipY : n.originY,
  }
}

export function computeFreePathSvg(n: FreePathNode): string {
  return bezierAnchorsToSvgPath(n.anchors, n.closed)
}

export function computeGhostNode(tool: StudioTool, x: number, y: number, shapeKind: BasicShapeKind = 'rect'): ProfileNode | null {
  if (tool === 'pen' || tool === 'calibrate') return null
  return createNodeFromTool(tool, x, y, shapeKind)
}

export function buildBreakLinePath(n: BreakLineNode): string {
  const mx = (n.x1 + n.x2) / 2
  const my = (n.y1 + n.y2) / 2
  const a = n.amplitude || 8
  if (n.orientation === 'vertical') {
    return `M ${n.x1} ${n.y1} L ${mx} ${my - 14} L ${mx - a} ${my - 5} L ${mx + a} ${my + 5} L ${mx} ${my + 14} L ${n.x2} ${n.y2}`
  }
  return `M ${n.x1} ${n.y1} L ${mx - 14} ${my} L ${mx - 5} ${my - a} L ${mx + 5} ${my + a} L ${mx + 14} ${my} L ${n.x2} ${n.y2}`
}

export function downloadTextFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function collectUsedMaterials(nodes: ProfileNode[]): string[] {
  const set = new Set<string>()
  for (const n of nodes) {
    if (!n.visible) continue
    if (n.type === 'layer' || n.type === 'implant' || n.type === 'path') set.add(n.mat)
    if (n.type === 'trench') {
      if (n.oxideThick > 0) set.add(n.oxideMat)
      set.add(n.fillMat)
      if (n.splitPoly) set.add(n.lowerFillMat)
    }
    if (n.type === 'branch') set.add(n.fillMat)
  }
  return Array.from(set)
}
