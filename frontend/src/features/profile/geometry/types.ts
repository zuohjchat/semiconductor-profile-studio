export interface Point2D {
  x: number
  y: number
}

export type Polygon2D = Point2D[]
export type MultiPolygon2D = Polygon2D[]

export interface BBox {
  x: number
  y: number
  w: number
  h: number
}

export interface BezierAnchor {
  x: number
  y: number
  inHandle?: Point2D | null
  outHandle?: Point2D | null
  smooth?: boolean
}

export type BranchLockMode = 'fixed_length' | 'fixed_tip_depth' | 'fixed_dx' | 'free'

export type GeometryErrorCode =
  | 'INVALID_NUMERIC'
  | 'NEGATIVE_WIDTH'
  | 'SELF_INTERSECTION'
  | 'FILM_PINCH_OFF'
  | 'CAVITY_SPLIT'
  | 'BRANCH_NO_SOLUTION'
  | 'EMPTY_GEOMETRY'

export interface GeometryError {
  ok: false
  code: GeometryErrorCode
  reason: string
  targetId?: string
  maxValidThickness?: number
  conflictPoint?: Point2D
}

export interface GeometrySuccess<T> {
  ok: true
  data: T
  warnings?: string[]
}

export type GeometryResult<T> = GeometrySuccess<T> | GeometryError

export type FilmRegion = 'left' | 'right' | 'bottom'

export interface ConformalFilmOutput {
  outerCavity: Polygon2D
  innerCavity: Polygon2D
  filmPolygons: MultiPolygon2D
  remainingRegions: FilmRegion[]
}

export interface TrenchSpec {
  x: number
  y: number
  w: number
  h: number
  taper: number
  radius: number
  stepped?: {
    depthRatio: number
    inset: number
  }
}

export interface BranchSpec {
  originX: number
  originY: number
  angleDeg: number
  length: number
  entryW: number
  tipW: number
  tipRadius?: number
  lockMode: BranchLockMode
}
