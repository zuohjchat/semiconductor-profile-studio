import type { BBox } from './types'

export interface GuideLine {
  x1: number
  y1: number
  x2: number
  y2: number
}

export interface SnapResult {
  dx: number
  dy: number
  guides: GuideLine[]
}

export function computeSmartGuides(
  moving: BBox,
  others: BBox[],
  artboardW: number,
  artboardH: number,
  threshold = 5,
): SnapResult {
  const mXs = [moving.x, moving.x + moving.w / 2, moving.x + moving.w]
  const mYs = [moving.y, moving.y + moving.h / 2, moving.y + moving.h]
  const targetXs = [artboardW / 2]
  const targetYs = [artboardH / 2]

  for (const o of others) {
    targetXs.push(o.x, o.x + o.w / 2, o.x + o.w)
    targetYs.push(o.y, o.y + o.h / 2, o.y + o.h)
  }

  let bestDx = 0
  let bestDistX = threshold + 1
  let snapX: number | null = null
  for (const mx of mXs) {
    for (const tx of targetXs) {
      const dist = Math.abs(tx - mx)
      if (dist < bestDistX) {
        bestDistX = dist
        bestDx = tx - mx
        snapX = tx
      }
    }
  }

  let bestDy = 0
  let bestDistY = threshold + 1
  let snapY: number | null = null
  for (const my of mYs) {
    for (const ty of targetYs) {
      const dist = Math.abs(ty - my)
      if (dist < bestDistY) {
        bestDistY = dist
        bestDy = ty - my
        snapY = ty
      }
    }
  }

  const guides: GuideLine[] = []
  if (snapX !== null && bestDistX <= threshold) {
    guides.push({ x1: snapX, y1: 0, x2: snapX, y2: artboardH })
  } else {
    bestDx = 0
  }
  if (snapY !== null && bestDistY <= threshold) {
    guides.push({ x1: 0, y1: snapY, x2: artboardW, y2: snapY })
  } else {
    bestDy = 0
  }

  return { dx: bestDx, dy: bestDy, guides }
}
