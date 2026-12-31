import { describe, expect, it } from 'vitest'
import {
  booleanDifference,
  booleanUnion,
  buildConformalFilm,
  getPolygonsBBox,
  multiPolygonArea,
  offsetPolygons,
  polygonArea,
  validatePolygon,
} from './engine'
import { buildBranchPolygon, buildTrenchPolygon, rectPolygon, solveBranchGeometry } from './primitives'
import type { Polygon2D } from './types'

describe('POC 02: clipper2-ts 12 極端幾何案例驗證', () => {
  it('Case 1: 直壁溝槽挖空多層 EPI', () => {
    const epiTop = rectPolygon(0, 100, 400, 60)
    const epiBot = rectPolygon(0, 160, 400, 120)
    const trench = buildTrenchPolygon({ x: 150, y: 100, w: 100, h: 110, taper: 0, radius: 0 })
    expect(trench.ok).toBe(true)
    if (!trench.ok) return

    const cutTop = booleanDifference([epiTop], [trench.data])
    const cutBot = booleanDifference([epiBot], [trench.data])

    expect(cutTop.length).toBe(2) // 被完全切開成左右兩塊
    expect(multiPolygonArea(cutTop)).toBeCloseTo(400 * 60 - 100 * 60, 0)
    expect(cutBot.length).toBe(1) // 底部連通的凹槽
    expect(multiPolygonArea(cutBot)).toBeCloseTo(400 * 120 - 100 * 50, 0)
  })

  it('Case 2: 斜壁槽等厚氧化層', () => {
    const trench = buildTrenchPolygon({ x: 100, y: 100, w: 120, h: 140, taper: 24, radius: 0 })
    expect(trench.ok).toBe(true)
    if (!trench.ok) return

    const film = buildConformalFilm(trench.data, 12, { openTop: true, joinType: 'round' })
    expect(film.ok).toBe(true)
    if (!film.ok) return
    expect(film.data.filmPolygons.length).toBe(1)
    expect(polygonArea(film.data.innerCavity)).toBeGreaterThan(1000)
    expect(multiPolygonArea(film.data.filmPolygons)).toBeCloseTo(
      polygonArea(trench.data) - polygonArea(film.data.innerCavity),
      0,
    )
  })

  it('Case 3: 圓底槽內外圓角 Offset', () => {
    const trench = buildTrenchPolygon({ x: 100, y: 100, w: 120, h: 160, taper: 6, radius: 22 })
    expect(trench.ok).toBe(true)
    if (!trench.ok) return

    const film = buildConformalFilm(trench.data, 14, { openTop: true, joinType: 'round' })
    expect(film.ok).toBe(true)
    if (!film.ok) return
    const outerBox = getPolygonsBBox([film.data.outerCavity])
    const innerBox = getPolygonsBBox([film.data.innerCavity])
    expect(innerBox.y + innerBox.h).toBeCloseTo(outerBox.y + outerBox.h - 14, 0)
  })

  it('Case 4: V 型尖角 Miter 限制', () => {
    const vTrench: Polygon2D = [
      { x: 100, y: 100 },
      { x: 200, y: 100 },
      { x: 150, y: 240 },
    ]
    const mitered = offsetPolygons([vTrench], 10, 'miter', 2.0)
    expect(mitered.length).toBe(1)
    const box = getPolygonsBBox(mitered)
    // Miter 限制避免尖角無限延伸
    expect(box.y + box.h).toBeLessThan(240 + 35)
  })

  it('Case 5: 階梯氧化層 (Stepped Oxide)', () => {
    const stepped = buildTrenchPolygon({
      x: 100,
      y: 100,
      w: 120,
      h: 200,
      taper: 4,
      radius: 0,
      stepped: { depthRatio: 0.45, inset: 16 },
    })
    expect(stepped.ok).toBe(true)
    if (!stepped.ok) return

    const film = buildConformalFilm(stepped.data, 10, { openTop: true, joinType: 'round' })
    expect(film.ok).toBe(true)
    if (!film.ok) return
    expect(film.data.filmPolygons.length).toBeGreaterThanOrEqual(1)
    expect(polygonArea(film.data.innerCavity)).toBeGreaterThan(2000)
  })

  it('Case 6: 單斜向 Branch 合併空腔', () => {
    const trench = buildTrenchPolygon({ x: 100, y: 100, w: 80, h: 160, taper: 0, radius: 6 })
    const branch = buildBranchPolygon({
      originX: 180,
      originY: 180,
      angleDeg: 35,
      length: 75,
      entryW: 28,
      tipW: 18,
      lockMode: 'fixed_length',
    })
    expect(trench.ok && branch.ok).toBe(true)
    if (!trench.ok || !branch.ok) return

    const merged = booleanUnion([trench.data], [branch.data])
    expect(merged.length).toBe(1)
    expect(multiPolygonArea(merged)).toBeGreaterThan(polygonArea(trench.data))
  })

  it('Case 7: 多 Branch 交會', () => {
    const main = buildTrenchPolygon({ x: 140, y: 100, w: 70, h: 180, taper: 0, radius: 0 })
    const brLeft = buildBranchPolygon({
      originX: 140,
      originY: 180,
      angleDeg: 145,
      length: 65,
      entryW: 24,
      tipW: 16,
      lockMode: 'fixed_tip_depth',
    })
    const brRight = buildBranchPolygon({
      originX: 210,
      originY: 180,
      angleDeg: 35,
      length: 65,
      entryW: 24,
      tipW: 16,
      lockMode: 'fixed_dx',
    })
    expect(main.ok && brLeft.ok && brRight.ok).toBe(true)
    if (!main.ok || !brLeft.ok || !brRight.ok) return

    const merged = booleanUnion([main.data, brLeft.data, brRight.data])
    expect(merged.length).toBe(1)
    expect(multiPolygonArea(merged)).toBeGreaterThan(polygonArea(main.data) + 1500)
  })

  it('Case 8: 窄頸逼近閉合（尚有餘裕時應成功）', () => {
    const narrow = buildTrenchPolygon({ x: 100, y: 100, w: 40, h: 120, taper: 0, radius: 0 })
    expect(narrow.ok).toBe(true)
    if (!narrow.ok) return

    const film = buildConformalFilm(narrow.data, 18, { openTop: true })
    expect(film.ok).toBe(true)
    if (!film.ok) return
    const innerBox = getPolygonsBBox([film.data.innerCavity])
    expect(innerBox.w).toBeCloseTo(4, 0)
  })

  it('Case 9: 膜厚過大觸發封口攔截（FILM_PINCH_OFF）', () => {
    const narrow = buildTrenchPolygon({ x: 100, y: 100, w: 40, h: 120, taper: 0, radius: 0 })
    expect(narrow.ok).toBe(true)
    if (!narrow.ok) return

    const film = buildConformalFilm(narrow.data, 22, { openTop: true, targetId: 'gate_tr' })
    expect(film.ok).toBe(false)
    if (film.ok) return
    expect(film.code).toBe('FILM_PINCH_OFF')
    expect(film.targetId).toBe('gate_tr')
    expect(film.maxValidThickness).toBeGreaterThan(0)
  })

  it('Case 10: 自交輪廓防呆（SELF_INTERSECTION）', () => {
    const bowtie: Polygon2D = [
      { x: 0, y: 0 },
      { x: 100, y: 100 },
      { x: 100, y: 0 },
      { x: 0, y: 100 },
    ]
    const res = validatePolygon(bowtie, 'bad_poly')
    expect(res.ok).toBe(false)
    if (res.ok) return
    expect(res.code).toBe('SELF_INTERSECTION')
    expect(res.conflictPoint).toBeDefined()
  })

  it('Case 11: 內縮後空腔分裂（CAVITY_SPLIT）', () => {
    // 啞鈴型空腔：上下寬、中間細頸
    const dumbbell: Polygon2D = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 60 },
      { x: 60, y: 60 },
      { x: 60, y: 90 },
      { x: 100, y: 90 },
      { x: 100, y: 150 },
      { x: 0, y: 150 },
      { x: 0, y: 90 },
      { x: 40, y: 90 },
      { x: 40, y: 60 },
      { x: 0, y: 60 },
    ]
    const res = buildConformalFilm(dumbbell, 12, { openTop: false, targetId: 'neck_tr' })
    expect(res.ok).toBe(false)
    if (res.ok) return
    expect(res.code).toBe('CAVITY_SPLIT')
  })

  it('Case 12: 局部移除底膜但保留側壁膜', () => {
    const trench = buildTrenchPolygon({ x: 100, y: 100, w: 100, h: 140, taper: 0, radius: 0 })
    expect(trench.ok).toBe(true)
    if (!trench.ok) return

    const fullFilm = buildConformalFilm(trench.data, 12, { openTop: true, removeBottom: false })
    const etchedFilm = buildConformalFilm(trench.data, 12, { openTop: true, removeBottom: true })
    expect(fullFilm.ok && etchedFilm.ok).toBe(true)
    if (!fullFilm.ok || !etchedFilm.ok) return

    expect(etchedFilm.data.remainingRegions).toEqual(['left', 'right'])
    expect(etchedFilm.data.filmPolygons.length).toBe(2) // 左右兩片獨立側壁膜
    expect(multiPolygonArea(etchedFilm.data.filmPolygons)).toBeLessThan(
      multiPolygonArea(fullFilm.data.filmPolygons) - 500,
    )
  })

  it('額外驗證: 負寬度防呆與 Branch 固定末端深度無解攔截', () => {
    const negTrench = buildTrenchPolygon({ x: 0, y: 0, w: 40, h: 100, taper: 25, radius: 0 })
    expect(negTrench.ok).toBe(false)
    if (!negTrench.ok) expect(negTrench.code).toBe('NEGATIVE_WIDTH')

    const noSol = solveBranchGeometry(
      {
        originX: 100,
        originY: 100,
        angleDeg: 45,
        length: 80,
        entryW: 20,
        tipW: 12,
        lockMode: 'fixed_tip_depth',
      },
      { x: 260, y: 101 }, // 幾乎水平，但固定末端深度非零 -> 無解
    )
    expect(noSol.ok).toBe(false)
    if (!noSol.ok) expect(noSol.code).toBe('BRANCH_NO_SOLUTION')
  })
})
