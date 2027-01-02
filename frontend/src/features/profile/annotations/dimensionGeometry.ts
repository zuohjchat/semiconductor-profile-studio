import type {
  BranchNode,
  DimensionFeatureKind,
  DimensionLocation,
  ProfileNode,
  TrenchNode,
} from '../document/types'
import { solveBranchGeometry } from '../geometry/primitives'
import { getNodeBounds } from '../commands/operations'

export interface FeatureEndpoints {
  x1: number
  y1: number
  x2: number
  y2: number
  defaultLabelX: number
  defaultLabelY: number
}

export function computeFeatureEndpoints(
  node: ProfileNode,
  featureKind: DimensionFeatureKind,
  location: DimensionLocation,
  secondary?: ProfileNode,
): FeatureEndpoints | null {
  if (featureKind === 'layer_thickness' && node.type === 'layer') {
    const x = location === 'left' ? node.x - 18 : node.x + node.w + 18
    const midY = node.y + node.h / 2
    return {
      x1: x, y1: node.y, x2: x, y2: node.y + node.h,
      defaultLabelX: location === 'left' ? x - 52 : x + 56,
      defaultLabelY: midY,
    }
  }
  if (node.type === 'trench') {
    return computeTrenchFeatureEndpoints(node, featureKind, location, secondary)
  }
  if (node.type === 'implant') {
    if (featureKind === 'implant_depth') {
      const x = location === 'left' ? node.x - 16 : node.x + node.w + 16
      return {
        x1: x, y1: node.y, x2: x, y2: node.y + node.h,
        defaultLabelX: location === 'left' ? x - 50 : x + 52,
        defaultLabelY: node.y + node.h / 2,
      }
    }
    if (featureKind === 'implant_width') {
      const y = node.y + node.h + 16
      return {
        x1: node.x, y1: y, x2: node.x + node.w, y2: y,
        defaultLabelX: node.x + node.w / 2,
        defaultLabelY: y + 16,
      }
    }
  }
  if (node.type === 'branch') {
    return computeBranchFeatureEndpoints(node, featureKind)
  }
  if ((featureKind === 'pitch' || featureKind === 'spacing') && secondary) {
    return computePairwiseEndpoints(node, secondary, featureKind)
  }
  return null
}

function computeTrenchFeatureEndpoints(
  t: TrenchNode,
  kind: DimensionFeatureKind,
  loc: DimensionLocation,
  secondary?: ProfileNode,
): FeatureEndpoints | null {
  if (kind === 'trench_depth') {
    const x = loc === 'left' ? t.x - 20 : t.x + t.w + 20
    return {
      x1: x, y1: t.y, x2: x, y2: t.y + t.h,
      defaultLabelX: loc === 'left' ? x - 54 : x + 54,
      defaultLabelY: t.y + t.h / 2,
    }
  }
  if (kind === 'trench_top_width') {
    const y = t.y - 18
    return {
      x1: t.x, y1: y, x2: t.x + t.w, y2: y,
      defaultLabelX: t.x + t.w / 2,
      defaultLabelY: y - 15,
    }
  }
  if (kind === 'trench_bottom_width') {
    const bw = Math.max(8, t.w - 2 * t.taper)
    const x1 = t.x + (t.w - bw) / 2
    const y = t.y + t.h + 18
    return {
      x1, y1: y, x2: x1 + bw, y2: y,
      defaultLabelX: t.x + t.w / 2,
      defaultLabelY: y + 16,
    }
  }
  if (kind === 'trench_radius') {
    const r = Math.max(4, t.radius)
    const cx = t.x + t.taper + r
    const cy = t.y + t.h - r
    return {
      x1: cx, y1: cy, x2: cx - r * 0.707, y2: cy + r * 0.707,
      defaultLabelX: t.x - 42,
      defaultLabelY: t.y + t.h + 14,
    }
  }
  if (kind === 'trench_taper_angle') {
    const x1 = t.x + t.w
    const y1 = t.y + t.h * 0.28
    const x2 = t.x + t.w - t.taper * 0.65
    const y2 = t.y + t.h * 0.65
    return {
      x1, y1, x2, y2,
      defaultLabelX: t.x + t.w + 56,
      defaultLabelY: (y1 + y2) / 2,
    }
  }
  if (kind === 'trench_sidewall_oxide') {
    const ox = Math.max(2, t.oxideThick)
    const midY = t.y + t.h * 0.42
    const taperAtMid = t.taper * 0.42
    if (loc === 'right_sidewall') {
      const outerX = t.x + t.w - taperAtMid
      return {
        x1: outerX - ox, y1: midY, x2: outerX, y2: midY,
        defaultLabelX: outerX + 58,
        defaultLabelY: midY - 12,
      }
    }
    const outerX = t.x + taperAtMid
    return {
      x1: outerX, y1: midY, x2: outerX + ox, y2: midY,
      defaultLabelX: outerX - 58,
      defaultLabelY: midY - 12,
    }
  }
  if (kind === 'trench_bottom_oxide') {
    const ox = Math.max(2, t.oxideThick)
    const cx = t.x + t.w / 2
    const by = t.y + t.h
    return {
      x1: cx, y1: by - ox, x2: cx, y2: by,
      defaultLabelX: cx + 64,
      defaultLabelY: by + 26,
    }
  }
  if ((kind === 'pitch' || kind === 'spacing') && secondary) {
    return computePairwiseEndpoints(t, secondary, kind)
  }
  return null
}

function computeBranchFeatureEndpoints(b: BranchNode, kind: DimensionFeatureKind): FeatureEndpoints | null {
  const solved = solveBranchGeometry(b)
  const tipX = solved.ok ? solved.data.tipX : b.originX + b.length
  const tipY = solved.ok ? solved.data.tipY : b.originY
  if (kind === 'branch_length') {
    const dx = tipX - b.originX
    const dy = tipY - b.originY
    const len = Math.hypot(dx, dy) || 1
    const nx = (-dy / len) * 16
    const ny = (dx / len) * 16
    return {
      x1: b.originX + nx, y1: b.originY + ny,
      x2: tipX + nx, y2: tipY + ny,
      defaultLabelX: (b.originX + tipX) / 2 + nx * 1.8,
      defaultLabelY: (b.originY + tipY) / 2 + ny * 1.8,
    }
  }
  if (kind === 'branch_angle') {
    return {
      x1: b.originX, y1: b.originY,
      x2: b.originX + 26, y2: b.originY,
      defaultLabelX: b.originX + 42,
      defaultLabelY: b.originY - 14,
    }
  }
  return null
}

function computePairwiseEndpoints(a: ProfileNode, b: ProfileNode, kind: 'pitch' | 'spacing'): FeatureEndpoints {
  const ba = getNodeBounds(a)
  const bb = getNodeBounds(b)
  const [left, right] = ba.x <= bb.x ? [ba, bb] : [bb, ba]
  const topY = Math.min(left.y, right.y) - (kind === 'pitch' ? 38 : 22)
  if (kind === 'pitch') {
    const x1 = left.x + left.w / 2
    const x2 = right.x + right.w / 2
    return {
      x1, y1: topY, x2, y2: topY,
      defaultLabelX: (x1 + x2) / 2,
      defaultLabelY: topY - 14,
    }
  }
  const x1 = left.x + left.w
  const x2 = right.x
  return {
    x1, y1: topY, x2, y2: topY,
    defaultLabelX: (x1 + x2) / 2,
    defaultLabelY: topY - 14,
  }
}
