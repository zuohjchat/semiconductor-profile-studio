export type PublicationStyle = 'corporate' | 'ieee' | 'cad' | 'monochrome'
export type HatchPattern = 'none' | 'cross' | 'diagL' | 'diagR' | 'fine' | 'metal' | 'dots' | 'horiz'

export interface MaterialDef {
  id: string
  name: string
  short: string
  category: 'semiconductor' | 'dielectric' | 'metal' | 'compound'
  corp: string
  ieee: string
  cad: string
  mono: string
  hatch: HatchPattern
  stroke: string
  darkText?: boolean
}

export const MATERIALS: Record<string, MaterialDef> = {
  n_sub:     { id: 'n_sub',     name: 'N⁺ Substrate',     short: 'N⁺ Sub',    category: 'semiconductor', corp: '#E2A44D', ieee: '#D99B38', cad: '#E8C589', mono: '#D1D5DB', hatch: 'none',  stroke: '#7A541C' },
  n_drift:   { id: 'n_drift',   name: 'N-Drift / Epi',    short: 'N-Drift',   category: 'semiconductor', corp: '#F6E7B4', ieee: '#F9F0C8', cad: '#FAF4DC', mono: '#F9FAFB', hatch: 'none',  stroke: '#9B8746' },
  csl:       { id: 'csl',       name: 'CSL (N-Type)',     short: 'CSL',       category: 'semiconductor', corp: '#F2C97D', ieee: '#F2CA74', cad: '#F5DCB0', mono: '#F3F4F6', hatch: 'dots',  stroke: '#996D24' },
  p_base:    { id: 'p_base',    name: 'P-Base / P-Body',  short: 'P-Base',    category: 'semiconductor', corp: '#7FB3D5', ieee: '#6EA8D6', cad: '#B5D4EA', mono: '#E5E7EB', hatch: 'diagL', stroke: '#2C5E85' },
  p_shield:  { id: 'p_shield',  name: 'P⁺ Shielding',     short: 'P⁺ Shield', category: 'semiconductor', corp: '#3A6FA5', ieee: '#2B5C94', cad: '#7FA3CA', mono: '#9CA3AF', hatch: 'diagR', stroke: '#1B3B61', darkText: true },
  n_source:  { id: 'n_source',  name: 'N⁺ Source',        short: 'N⁺ Source', category: 'semiconductor', corp: '#E68A5C', ieee: '#E07A48', cad: '#F0B697', mono: '#D1D5DB', hatch: 'none',  stroke: '#8C3F19' },
  oxide:     { id: 'oxide',     name: 'Gate / Field SiO₂',short: 'SiO₂',      category: 'dielectric',    corp: '#93C5BD', ieee: '#75B5AA', cad: '#C4E2DD', mono: '#F3F4F6', hatch: 'fine',  stroke: '#2E6A60' },
  poly_n:    { id: 'poly_n',    name: 'N⁺ Poly-Si',       short: 'N⁺ Poly',   category: 'metal',         corp: '#D46A6A', ieee: '#CC5656', cad: '#E5A3A3', mono: '#D1D5DB', hatch: 'cross', stroke: '#782626', darkText: true },
  poly_p:    { id: 'poly_p',    name: 'P⁺ Poly / FP',     short: 'P⁺ Poly',   category: 'metal',         corp: '#8E9CC9', ieee: '#7A8BC2', cad: '#BDC6E3', mono: '#E5E7EB', hatch: 'cross', stroke: '#3C4A7A', darkText: true },
  metal:     { id: 'metal',     name: 'Source Metal',     short: 'Metal',     category: 'metal',         corp: '#B4BCC8', ieee: '#A7B0BE', cad: '#D4D9E1', mono: '#E5E7EB', hatch: 'metal', stroke: '#4B5563' },
  gan_buf:   { id: 'gan_buf',   name: 'AlGaN/AlN Buffer', short: 'Buffer',    category: 'compound',      corp: '#6BB5E0', ieee: '#55A4D4', cad: '#A8D4EE', mono: '#E5E7EB', hatch: 'horiz', stroke: '#256085' },
  gan_i:     { id: 'gan_i',     name: 'i-GaN Channel',    short: 'i-GaN',     category: 'compound',      corp: '#B7DCF2', ieee: '#A8D3EE', cad: '#D9EDF9', mono: '#F9FAFB', hatch: 'none',  stroke: '#487C9C' },
  algan:     { id: 'algan',     name: 'Al₀.₂₃Ga₀.₇₇N',    short: 'AlGaN',     category: 'compound',      corp: '#2F80B8', ieee: '#1F6DA3', cad: '#6CA9D4', mono: '#6B7280', hatch: 'none',  stroke: '#164566', darkText: true },
  p_gan:     { id: 'p_gan',     name: 'P-GaN Gate',       short: 'P-GaN',     category: 'compound',      corp: '#225A8C', ieee: '#1A4973', cad: '#5987B0', mono: '#9CA3AF', hatch: 'diagL', stroke: '#102F4C', darkText: true },
  sinx:      { id: 'sinx',      name: 'SiNₓ Passivation', short: 'SiNₓ',      category: 'dielectric',    corp: '#46B3A5', ieee: '#349E90', cad: '#8FD6CD', mono: '#E5E7EB', hatch: 'fine',  stroke: '#1C635A' },
  si_sub:    { id: 'si_sub',    name: 'Si Substrate',     short: 'Si Sub',    category: 'semiconductor', corp: '#949AA3', ieee: '#848A94', cad: '#BEC2C9', mono: '#D1D5DB', hatch: 'none',  stroke: '#464B54' },
  etch_zone: { id: 'etch_zone', name: 'Ohmic Etch Zone',  short: 'Etch Zone', category: 'compound',      corp: '#E89258', ieee: '#DF7F3E', cad: '#F2BC97', mono: '#E5E7EB', hatch: 'diagR', stroke: '#8F4514' },
}

export const MATERIAL_LIST: MaterialDef[] = Object.values(MATERIALS)

export const SEMICONDUCTOR_SYMBOLS = ['N⁺', 'P⁺', 'N⁻', 'SiO₂', 'Si₃N₄', 'AlGaN', 'μm', 'nm', '°'] as const

export function getMaterialColor(matId: string, style: PublicationStyle): string {
  const m = MATERIALS[matId] ?? MATERIALS.n_drift
  if (style === 'ieee') return m.ieee
  if (style === 'cad') return m.cad
  if (style === 'monochrome') return m.mono
  return m.corp
}

export function getMaterialFill(matId: string, style: PublicationStyle): string {
  const m = MATERIALS[matId] ?? MATERIALS.n_drift
  if (style === 'ieee' && m.hatch !== 'none') return `url(#pat_${m.id})`
  if (style === 'monochrome' && m.hatch !== 'none') return `url(#pat_mono_${m.id})`
  return getMaterialColor(matId, style)
}

export function getMaterialTextColor(matId: string, style?: PublicationStyle): string {
  if (style === 'monochrome') {
    const m = MATERIALS[matId]
    return m?.id === 'algan' ? '#ffffff' : '#111827'
  }
  return MATERIALS[matId]?.darkText ? '#ffffff' : '#1e293b'
}

export interface LibraryPreset {
  id: string
  category: 'trench' | 'layer' | 'branch' | 'implant' | 'basic' | 'annotation'
  name: string
  sub: string
  icon: string
}

export const LIBRARY_PRESETS: LibraryPreset[] = [
  { id: 'lib_utrench', category: 'trench', name: 'U-Trench 溝槽', sub: '等厚貼壁氧化＋填充', icon: 'utrench' },
  { id: 'lib_vtrench', category: 'trench', name: 'V-Trench 斜壁槽', sub: '大傾角蝕刻輪廓', icon: 'vtrench' },
  { id: 'lib_split', category: 'trench', name: 'Split-Gate 雙層槽', sub: '上閘極＋下場板', icon: 'split' },
  { id: 'lib_stepped', category: 'trench', name: '階梯氧化溝槽', sub: '上下段不同寬度', icon: 'stepped' },
  { id: 'lib_branch', category: 'branch', name: '斜向 Branch 分支', sub: '4 種鎖定條件', icon: 'branch' },
  { id: 'lib_layer', category: 'layer', name: 'EPI / 疊層材料', sub: '水平連續疊層', icon: 'layer' },
  { id: 'lib_thin', category: 'layer', name: '超薄阻障層', sub: '支援薄層透視 X', icon: 'thin' },
  { id: 'lib_implant', category: 'implant', name: 'P⁺ 屏蔽植入區', sub: '圓角擴散疊合', icon: 'implant' },
  { id: 'lib_rect', category: 'basic', name: '矩形 (Rectangle)', sub: '可布林運算與節點編輯', icon: 'rect' },
  { id: 'lib_rrect', category: 'basic', name: '圓角矩形', sub: '平滑圓角幾何區塊', icon: 'rrect' },
  { id: 'lib_circle', category: 'basic', name: '圓形 (Circle)', sub: '空洞 / 接點 / 圓柱剖面', icon: 'circle' },
  { id: 'lib_ellipse', category: 'basic', name: '橢圓 (Ellipse)', sub: '橫向擴散 / 局部區域', icon: 'ellipse' },
  { id: 'lib_trapezoid', category: 'basic', name: '梯形 (Trapezoid)', sub: 'Mesa / 側壁斜角形狀', icon: 'trapezoid' },
  { id: 'lib_triangle', category: 'basic', name: '三角形 (Triangle)', sub: 'V 型刻槽 / 倒角', icon: 'triangle' },
  { id: 'lib_polygon', category: 'basic', name: '正六邊形 (Polygon)', sub: '多邊形基本幾何', icon: 'polygon' },
  { id: 'lib_line', category: 'basic', name: '直線 / 折線', sub: '開放向量輔助線段', icon: 'line' },
  { id: 'lib_arrow', category: 'annotation', name: '製程箭頭組', sub: 'RIE / Implant 方向', icon: 'arrow' },
  { id: 'lib_callout', category: 'annotation', name: '工程引線標註', sub: '可綁定結構邊段', icon: 'callout' },
  { id: 'lib_dimension', category: 'annotation', name: '雙向尺寸線', sub: '標示 Pitch / 深度', icon: 'dimension' },
  { id: 'lib_inset', category: 'annotation', name: '局部放大鏡 (Inset)', sub: '微細界面局部特寫', icon: 'inset' },
  { id: 'lib_breakline', category: 'annotation', name: '斷裂省略線', sub: '深層基板省略符號', icon: 'breakline' },
  { id: 'lib_sectionline', category: 'annotation', name: "切面 / 中心線 (B–B')", sub: '剖面切線或對稱中心線', icon: 'sectionline' },
]
