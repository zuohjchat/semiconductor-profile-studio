import {
  SPROFILE_SCHEMA_VERSION,
  type ProfileDocument,
  type ProfileNode,
} from './types'

export type TemplateKey = 'dtmos' | 'splitgate' | 'ganhemt' | 'blank'

export interface TemplateMeta {
  key: TemplateKey
  label: string
  description: string
}

export const TEMPLATE_LIST: TemplateMeta[] = [
  { key: 'dtmos', label: '範例 1 · SHG-DTMOS 雙溝槽 SiC', description: '合成範例：雙溝槽＋屏蔽區＋Split-Gate Poly' },
  { key: 'splitgate', label: '範例 2 · Split-Gate Field Plate 3-Cell', description: '合成範例：週期性 3-Cell 場板陣列' },
  { key: 'ganhemt', label: '範例 3 · AlGaN/GaN MIS-HEMT 超薄層', description: '合成範例：含 13nm 超薄 AlGaN 障壁層（可測薄層透視 X）' },
  { key: 'blank', label: '空白畫布 · 從零建立', description: '標準基板起點，自由組裝原語或繪製自由曲線' },
]

function packDoc(
  id: string,
  name: string,
  subtitle: string,
  width: number,
  height: number,
  list: ProfileNode[],
): ProfileDocument {
  const nodes: Record<string, ProfileNode> = {}
  const nodeIds: string[] = []
  for (const n of list) {
    nodes[n.id] = {
      ...n,
      provenance: n.provenance ?? { source: 'synthetic_template', note: subtitle },
    }
    nodeIds.push(n.id)
  }
  return {
    schemaVersion: SPROFILE_SCHEMA_VERSION,
    id,
    name,
    updatedAt: new Date().toISOString(),
    pubStyle: 'corporate',
    activeArtboardId: 'ab_baseline',
    artboards: [
      {
        id: 'ab_baseline',
        name: 'Baseline',
        subtitle,
        width,
        height,
        scaleMode: 'schematic',
        nodeIds,
      },
    ],
    nodes,
    bindings: [],
    components: [],
    provenance: { source: 'synthetic_template', note: subtitle },
  }
}

function buildDtmosNodes(): ProfileNode[] {
  return [
    { id: 'sub_1', type: 'layer', name: 'N⁺ 4H-SiC Substrate', x: 90, y: 425, w: 560, h: 65, mat: 'n_sub', label: 'N⁺ Substrate', thin: false, visible: true, locked: false, roleTag: 'Base' },
    { id: 'drift_1', type: 'layer', name: 'N-Drift Layer', x: 90, y: 225, w: 560, h: 200, mat: 'n_drift', label: 'N-Drift', thin: false, visible: true, locked: false, roleTag: 'EPI' },
    { id: 'csl_1', type: 'layer', name: 'CSL Current Spreading', x: 90, y: 175, w: 560, h: 50, mat: 'csl', label: 'CSL', thin: false, visible: true, locked: false, roleTag: 'EPI' },
    { id: 'pbase_1', type: 'layer', name: 'P-Base Region', x: 90, y: 132, w: 560, h: 43, mat: 'p_base', label: 'P-Base', thin: false, visible: true, locked: false, roleTag: 'Well' },
    { id: 'nsrc_1', type: 'layer', name: 'N⁺ Source Layer', x: 90, y: 110, w: 560, h: 22, mat: 'n_source', label: 'N⁺ Source', thin: false, visible: true, locked: false, roleTag: 'Source' },
    { id: 'src_tr_l', type: 'trench', name: 'Source Trench', x: 90, y: 108, w: 74, h: 104, taper: 0, radius: 4, oxideThick: 0, bottomEtch: true, splitPoly: false, oxideMat: 'oxide', fillMat: 'metal', lowerFillMat: 'metal', fillHeightRatio: 0.98, visible: true, locked: false, roleTag: 'Left Source' },
    { id: 'src_tr_r', type: 'trench', name: 'Source Trench', x: 576, y: 108, w: 74, h: 104, taper: 0, radius: 4, oxideThick: 0, bottomEtch: true, splitPoly: false, oxideMat: 'oxide', fillMat: 'metal', lowerFillMat: 'metal', fillHeightRatio: 0.98, visible: true, locked: false, roleTag: 'Right Source' },
    { id: 'psh_l', type: 'implant', name: 'P⁺ Shield', x: 90, y: 212, w: 86, h: 22, radius: 6, mat: 'p_shield', label: 'P⁺', visible: true, locked: false, roleTag: 'Left Source' },
    { id: 'psh_r', type: 'implant', name: 'P⁺ Shield', x: 564, y: 212, w: 86, h: 22, radius: 6, mat: 'p_shield', label: 'P⁺', visible: true, locked: false, roleTag: 'Right Source' },
    { id: 'psh_g', type: 'implant', name: 'P⁺ Shield', x: 292, y: 248, w: 156, h: 24, radius: 8, mat: 'p_shield', label: 'P⁺ Shield', visible: true, locked: false, roleTag: 'Gate Bottom' },
    { id: 'gate_tr', type: 'trench', name: 'Gate Trench (SHG)', x: 298, y: 108, w: 144, h: 142, taper: 4, radius: 10, oxideThick: 11, bottomEtch: false, splitPoly: true, oxideMat: 'oxide', fillMat: 'poly_n', lowerFillMat: 'poly_p', fillHeightRatio: 0.95, visible: true, locked: false, roleTag: 'Center Gate' },
    { id: 'arr_1', type: 'arrowGroup', name: 'Gate Etch / Implant', x: 330, y: 38, w: 80, h: 36, count: 4, label: 'Dry Ox / Poly', visible: true, locked: false },
    { id: 'cal_1', type: 'callout', name: 'Gate Oxide Callout', x: 438, y: 170, tx: 492, ty: 142, text: 'Gate Oxide (50nm)', visible: true, locked: false },
    { id: 'dim_1', type: 'dimension', name: 'Cell Pitch', x1: 90, y1: 90, x2: 650, y2: 90, label: 'Cell Pitch = 4.2 μm', visible: true, locked: false },
  ]
}

function buildSplitGateNodes(): ProfileNode[] {
  return [
    { id: 'sg_sub', type: 'layer', name: 'Drain Substrate', x: 70, y: 440, w: 640, h: 50, mat: 'n_sub', label: 'Drain Contact / N⁺ Sub', thin: false, visible: true, locked: false, roleTag: 'Base' },
    { id: 'sg_drift', type: 'layer', name: 'N⁻ Epitaxial Drift', x: 70, y: 170, w: 640, h: 270, mat: 'n_drift', label: 'N⁻ Drift', thin: false, visible: true, locked: false, roleTag: 'EPI' },
    { id: 'sg_p', type: 'layer', name: 'P-Body Well', x: 70, y: 122, w: 640, h: 48, mat: 'p_base', label: 'P-Body', thin: false, visible: true, locked: false, roleTag: 'Well' },
    { id: 'sg_ns', type: 'layer', name: 'N⁺ Source', x: 70, y: 102, w: 640, h: 20, mat: 'n_source', label: 'N⁺', thin: false, visible: true, locked: false, roleTag: 'Source' },
    { id: 'sg_met', type: 'layer', name: 'Top Source Metal', x: 70, y: 68, w: 640, h: 34, mat: 'metal', label: 'Source Contact Metal', thin: false, visible: true, locked: false, roleTag: 'Metal' },
    { id: 'sg_t1', type: 'trench', name: 'Split-Gate FP', x: 130, y: 88, w: 88, h: 292, taper: 3, radius: 22, oxideThick: 16, bottomEtch: false, splitPoly: true, oxideMat: 'oxide', fillMat: 'poly_n', lowerFillMat: 'poly_p', fillHeightRatio: 0.92, visible: true, locked: false, roleTag: 'Cell 1' },
    { id: 'sg_t2', type: 'trench', name: 'Split-Gate FP', x: 346, y: 88, w: 88, h: 292, taper: 3, radius: 22, oxideThick: 16, bottomEtch: false, splitPoly: true, oxideMat: 'oxide', fillMat: 'poly_n', lowerFillMat: 'poly_p', fillHeightRatio: 0.92, visible: true, locked: false, roleTag: 'Cell 2' },
    { id: 'sg_t3', type: 'trench', name: 'Split-Gate FP', x: 562, y: 88, w: 88, h: 292, taper: 3, radius: 22, oxideThick: 16, bottomEtch: false, splitPoly: true, oxideMat: 'oxide', fillMat: 'poly_n', lowerFillMat: 'poly_p', fillHeightRatio: 0.92, visible: true, locked: false, roleTag: 'Cell 3' },
    { id: 'sg_dim', type: 'dimension', name: "Section Cut B-B'", x1: 70, y1: 46, x2: 710, y2: 46, label: "Cross-Section Cut B — B'", visible: true, locked: false },
    { id: 'sg_cal', type: 'callout', name: 'Field Plate Note', x: 430, y: 295, tx: 486, ty: 265, text: 'RESURF Field Plate', visible: true, locked: false },
  ]
}

function buildGanHemtNodes(): ProfileNode[] {
  return [
    { id: 'g_si', type: 'layer', name: '8-inch Si Substrate', x: 90, y: 400, w: 560, h: 68, mat: 'si_sub', label: '8-inch Si Substrate', thin: false, visible: true, locked: false, roleTag: 'Base' },
    { id: 'g_aln', type: 'layer', name: 'AlN Nucleation', x: 90, y: 368, w: 560, h: 32, mat: 'n_source', label: 'AlN Nucleation', thin: false, visible: true, locked: false, roleTag: 'Buffer' },
    { id: 'g_buf', type: 'layer', name: '4.8μm AlGaN/AlN Buffer', x: 90, y: 306, w: 560, h: 62, mat: 'gan_buf', label: '4.8 μm AlGaN/AlN Buffer', thin: false, visible: true, locked: false, roleTag: 'Buffer' },
    { id: 'g_igan', type: 'layer', name: '350nm i-GaN Channel', x: 90, y: 256, w: 560, h: 50, mat: 'gan_i', label: '350 nm i-GaN', thin: false, visible: true, locked: false, roleTag: 'Channel' },
    { id: 'g_algan', type: 'layer', name: '13nm Al₀.₂₃Ga₀.₇₇N Barrier', x: 90, y: 249, w: 560, h: 7, mat: 'algan', label: '13nm AlGaN', thin: true, physicalSpec: '13 nm', visible: true, locked: false, roleTag: 'Barrier' },
    { id: 'g_pgan', type: 'layer', name: '80nm P-GaN Mesa', x: 295, y: 207, w: 150, h: 42, mat: 'p_gan', label: 'P-GaN (80nm)', thin: false, visible: true, locked: false, roleTag: 'Gate' },
    { id: 'g_sinx', type: 'layer', name: 'SiNₓ Gate Dielectric', x: 295, y: 199, w: 150, h: 8, mat: 'sinx', label: 'SiNₓ', thin: true, physicalSpec: '20 nm', visible: true, locked: false, roleTag: 'Gate' },
    { id: 'g_ni', type: 'layer', name: 'Ni Gate Metal', x: 312, y: 170, w: 116, h: 29, mat: 'poly_n', label: 'Ni Gate', thin: false, visible: true, locked: false, roleTag: 'Gate' },
    { id: 'g_el', type: 'layer', name: 'Ohmic Etch', x: 145, y: 220, w: 72, h: 44, mat: 'etch_zone', label: 'Ohmic', thin: false, visible: true, locked: false, roleTag: 'Source' },
    { id: 'g_er', type: 'layer', name: 'Ohmic Etch', x: 523, y: 220, w: 72, h: 44, mat: 'etch_zone', label: 'Ohmic', thin: false, visible: true, locked: false, roleTag: 'Drain' },
    { id: 'g_s', type: 'layer', name: 'Ti/Al/Ni/Au Metal', x: 152, y: 174, w: 58, h: 46, mat: 'n_sub', label: 'S', thin: false, visible: true, locked: false, roleTag: 'Source' },
    { id: 'g_d', type: 'layer', name: 'Ti/Al/Ni/Au Metal', x: 530, y: 174, w: 58, h: 46, mat: 'n_sub', label: 'D', thin: false, visible: true, locked: false, roleTag: 'Drain' },
    { id: 'g_cal', type: 'callout', name: '2DEG Barrier Note', x: 472, y: 252, tx: 535, ty: 145, text: '13 nm AlGaN (按 X 透視強化)', visible: true, locked: false },
  ]
}

export function createTemplateDocument(key: TemplateKey): ProfileDocument {
  if (key === 'splitgate') {
    return packDoc('doc_splitgate', 'SplitGate_FP_3Cell_Array', '合成範例 · Split-Gate 週期性 3-Cell 場板剖面', 780, 520, buildSplitGateNodes())
  }
  if (key === 'ganhemt') {
    return packDoc('doc_ganhemt', 'AlGaN_GaN_MIS_HEMT_UltraThin', '合成範例 · 含 13nm 超薄 AlGaN 障壁層（可測薄層透視 X）', 840, 520, buildGanHemtNodes())
  }
  if (key === 'blank') {
    return packDoc('doc_blank', 'Untitled_CrossSection', '空白剖面畫布 · 請用左側工具軌或 Shift+A 元件庫加入結構', 780, 520, [
      { id: 'b_sub', type: 'layer', name: 'Substrate', x: 120, y: 360, w: 540, h: 110, mat: 'n_drift', label: 'Substrate / Drift', thin: false, visible: true, locked: false, roleTag: 'Base' },
    ])
  }
  return packDoc('doc_dtmos', 'SHG-DTMOS_4H-SiC_Rev3', '合成範例 · SHG-DTMOS 4H-SiC 雙溝槽剖面', 840, 520, buildDtmosNodes())
}
