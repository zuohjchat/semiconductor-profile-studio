/* ==========================================================================
   Profile Studio — Interactive Semiconductor Cross-Section Workbench Engine
   Pure JS Scene Graph + Parametric Trench/Film/Doping + Dual Workspace HUD
   ========================================================================== */

(() => {
  const SVG_NS = 'http://www.w3.org/2000/svg';

  // ---------------- 1. Semiconductor Material Palette & Publication Styles ----------------
  const MATERIALS = {
    n_sub:     { name: 'N⁺ Substrate',     short: 'N⁺ Sub',     corp: '#E2A44D', ieee: '#D99B38', cad: '#E8C589', hatch: 'none',   stroke: '#7A541C' },
    n_drift:   { name: 'N-Drift / Epi',    short: 'N-Drift',    corp: '#F6E7B4', ieee: '#F9F0C8', cad: '#FAF4DC', hatch: 'none',   stroke: '#9B8746' },
    csl:       { name: 'CSL (N-Type)',     short: 'CSL',        corp: '#F2C97D', ieee: '#F2CA74', cad: '#F5DCB0', hatch: 'dots',   stroke: '#996D24' },
    p_base:    { name: 'P-Base / P-Body',  short: 'P-Base',     corp: '#7FB3D5', ieee: '#6EA8D6', cad: '#B5D4EA', hatch: 'diagL',  stroke: '#2C5E85' },
    p_shield:  { name: 'P⁺ Shielding',     short: 'P⁺ Shield',  corp: '#3A6FA5', ieee: '#2B5C94', cad: '#7FA3CA', hatch: 'diagR',  stroke: '#1B3B61' },
    n_source:  { name: 'N⁺ Source',        short: 'N⁺ Source',  corp: '#E68A5C', ieee: '#E07A48', cad: '#F0B697', hatch: 'none',   stroke: '#8C3F19' },
    oxide:     { name: 'Gate / Field SiO₂',short: 'SiO₂',       corp: '#93C5BD', ieee: '#75B5AA', cad: '#C4E2DD', hatch: 'fine',   stroke: '#2E6A60' },
    poly_n:    { name: 'N⁺ Poly-Si',       short: 'N⁺ Poly',    corp: '#D46A6A', ieee: '#CC5656', cad: '#E5A3A3', hatch: 'cross',  stroke: '#782626' },
    poly_p:    { name: 'P⁺ Poly / FP',     short: 'P⁺ Poly',    corp: '#8E9CC9', ieee: '#7A8BC2', cad: '#BDC6E3', hatch: 'cross',  stroke: '#3C4A7A' },
    metal:     { name: 'Source Metal',     short: 'Metal',      corp: '#B4BCC8', ieee: '#A7B0BE', cad: '#D4D9E1', hatch: 'metal',  stroke: '#4B5563' },
    gan_buf:   { name: 'AlGaN/AlN Buffer', short: 'Buffer',     corp: '#6BB5E0', ieee: '#55A4D4', cad: '#A8D4EE', hatch: 'horiz',  stroke: '#256085' },
    gan_i:     { name: 'i-GaN Channel',    short: 'i-GaN',      corp: '#B7DCF2', ieee: '#A8D3EE', cad: '#D9EDF9', hatch: 'none',   stroke: '#487C9C' },
    algan:     { name: 'Al₀.₂₃Ga₀.₇₇N',    short: 'AlGaN',      corp: '#2F80B8', ieee: '#1F6DA3', cad: '#6CA9D4', hatch: 'none',   stroke: '#164566' },
    p_gan:     { name: 'P-GaN Gate',       short: 'P-GaN',      corp: '#225A8C', ieee: '#1A4973', cad: '#5987B0', hatch: 'diagL',  stroke: '#102F4C' },
    sinx:      { name: 'SiNₓ Passivation', short: 'SiNₓ',       corp: '#46B3A5', ieee: '#349E90', cad: '#8FD6CD', hatch: 'fine',   stroke: '#1C635A' },
    si_sub:    { name: 'Si Substrate',     short: 'Si Sub',     corp: '#949AA3', ieee: '#848A94', cad: '#BEC2C9', hatch: 'none',   stroke: '#464B54' },
    etch_zone: { name: 'Ohmic Etch Zone',  short: 'Etch Zone',  corp: '#E89258', ieee: '#DF7F3E', cad: '#F2BC97', hatch: 'diagR',  stroke: '#8F4514' },
  };

  // ---------------- 2. Library Presets ----------------
  const LIBRARY_ITEMS = [
    { id: 'lib_utrench', name: 'U-Trench 溝槽', sub: '含貼壁氧化與填充', create: (cx) => ({
      id: uid('tr'), type: 'trench', name: 'New Gate Trench', x: cx - 55, y: 120, w: 110, h: 150,
      taper: 6, radius: 14, oxideThick: 12, bottomEtch: false, splitPoly: false,
      oxideMat: 'oxide', fillMat: 'poly_n', lowerFillMat: 'poly_p', fillHeightRatio: 0.88,
      visible: true, locked: false
    })},
    { id: 'lib_vtrench', name: 'V-Trench 斜壁槽', sub: '大傾角蝕刻輪廓', create: (cx) => ({
      id: uid('tr'), type: 'trench', name: 'V-Trench', x: cx - 55, y: 120, w: 110, h: 140,
      taper: 38, radius: 6, oxideThick: 10, bottomEtch: false, splitPoly: false,
      oxideMat: 'oxide', fillMat: 'poly_n', lowerFillMat: 'poly_p', fillHeightRatio: 0.85,
      visible: true, locked: false
    })},
    { id: 'lib_split', name: 'Split-Gate 雙層槽', sub: '上閘極 + 下場板', create: (cx) => ({
      id: uid('tr'), type: 'trench', name: 'Split-Gate Trench', x: cx - 55, y: 120, w: 110, h: 185,
      taper: 5, radius: 16, oxideThick: 13, bottomEtch: false, splitPoly: true,
      oxideMat: 'oxide', fillMat: 'poly_n', lowerFillMat: 'poly_p', fillHeightRatio: 0.9,
      visible: true, locked: false
    })},
    { id: 'lib_layer', name: 'EPI / 疊層材料', sub: '水平連續層', create: (cx) => ({
      id: uid('ly'), type: 'layer', name: 'New Epi Layer', x: 110, y: 90, w: 560, h: 34,
      mat: 'csl', label: 'New Layer', thin: false, visible: true, locked: false
    })},
    { id: 'lib_thin', name: '超薄阻障層', sub: '支援薄層透視', create: (cx) => ({
      id: uid('ly'), type: 'layer', name: 'Thin Barrier (15nm)', x: 110, y: 115, w: 560, h: 6,
      mat: 'algan', label: '15nm Barrier', thin: true, visible: true, locked: false
    })},
    { id: 'lib_implant', name: 'P⁺ 屏蔽植入區', sub: '圓角擴散疊合', create: (cx) => ({
      id: uid('im'), type: 'implant', name: 'P+ Shielding', x: cx - 60, y: 265, w: 120, h: 32,
      radius: 10, mat: 'p_shield', label: 'P⁺ Shield', visible: true, locked: false
    })},
    { id: 'lib_arrow', name: '蝕刻/植入箭頭組', sub: '製程方向標示', create: (cx) => ({
      id: uid('ar'), type: 'arrowGroup', name: 'RIE Etch Arrows', x: cx - 36, y: 54, w: 72, h: 46,
      count: 4, label: 'RIE-ICP', visible: true, locked: false
    })},
    { id: 'lib_callout', name: '工程標註 / 尺寸', sub: '引線文字註解', create: (cx) => ({
      id: uid('ca'), type: 'callout', name: 'Callout', x: cx, y: 180, tx: cx + 95, ty: 145,
      text: 't_ox = 50 nm', visible: true, locked: false
    })},
  ];

  // ---------------- 3. Realistic Paper-Derived Templates ----------------
  function createTemplates() {
    return {
      dtmos: {
        name: 'SHG-DTMOS_4H-SiC_Rev3',
        subtitle: 'Na et al., Materials 2021 (Fig. 10j 合成結構)',
        artboard: { w: 840, h: 520 },
        nodes: [
          { id: 'sub_1', type: 'layer', name: 'N⁺ 4H-SiC Substrate', x: 90, y: 425, w: 560, h: 65, mat: 'n_sub', label: 'N⁺ Substrate', thin: false, visible: true, locked: false },
          { id: 'drift_1', type: 'layer', name: 'N-Drift Layer', x: 90, y: 225, w: 560, h: 200, mat: 'n_drift', label: 'N-Drift', thin: false, visible: true, locked: false },
          { id: 'csl_1', type: 'layer', name: 'CSL Current Spreading', x: 90, y: 175, w: 560, h: 50, mat: 'csl', label: 'CSL', thin: false, visible: true, locked: false },
          { id: 'pbase_1', type: 'layer', name: 'P-Base Region', x: 90, y: 132, w: 560, h: 43, mat: 'p_base', label: 'P-Base', thin: false, visible: true, locked: false },
          { id: 'nsrc_1', type: 'layer', name: 'N⁺ Source Layer', x: 90, y: 110, w: 560, h: 22, mat: 'n_source', label: 'N⁺ Source', thin: false, visible: true, locked: false },
          // Left & Right Source Trenches (cut into top mesa)
          { id: 'src_tr_l', type: 'trench', name: 'Left Source Trench', x: 90, y: 108, w: 74, h: 104, taper: 0, radius: 4, oxideThick: 0, bottomEtch: true, splitPoly: false, oxideMat: 'oxide', fillMat: 'metal', lowerFillMat: 'metal', fillHeightRatio: 0.98, visible: true, locked: false },
          { id: 'src_tr_r', type: 'trench', name: 'Right Source Trench', x: 576, y: 108, w: 74, h: 104, taper: 0, radius: 4, oxideThick: 0, bottomEtch: true, splitPoly: false, oxideMat: 'oxide', fillMat: 'metal', lowerFillMat: 'metal', fillHeightRatio: 0.98, visible: true, locked: false },
          // P+ Shielding implants
          { id: 'psh_l', type: 'implant', name: 'P⁺ Source Shield (L)', x: 90, y: 212, w: 86, h: 22, radius: 6, mat: 'p_shield', label: 'P⁺', visible: true, locked: false },
          { id: 'psh_r', type: 'implant', name: 'P⁺ Source Shield (R)', x: 564, y: 212, w: 86, h: 22, radius: 6, mat: 'p_shield', label: 'P⁺', visible: true, locked: false },
          { id: 'psh_g', type: 'implant', name: 'P⁺ Gate Shielding', x: 292, y: 248, w: 156, h: 24, radius: 8, mat: 'p_shield', label: 'P⁺ Shield', visible: true, locked: false },
          // Center Split-Gate Trench (P+ Poly bottom + CVD Oxide + N+ Poly top)
          { id: 'gate_tr', type: 'trench', name: 'Gate Trench (SHG)', x: 298, y: 108, w: 144, h: 142, taper: 4, radius: 10, oxideThick: 11, bottomEtch: false, splitPoly: true, oxideMat: 'oxide', fillMat: 'poly_n', lowerFillMat: 'poly_p', fillHeightRatio: 0.95, visible: true, locked: false },
          // Annotations
          { id: 'arr_1', type: 'arrowGroup', name: 'Gate Etch / Implant', x: 330, y: 38, w: 80, h: 36, count: 4, label: 'Dry Ox / Poly', visible: true, locked: false },
          { id: 'cal_1', type: 'callout', name: 'Gate Oxide Callout', x: 438, y: 170, tx: 492, ty: 142, text: 'Gate Oxide (50nm)', visible: true, locked: false },
          { id: 'dim_1', type: 'dimension', name: 'Cell Pitch', x1: 90, y1: 90, x2: 650, y2: 90, label: 'Cell Pitch = 4.2 μm', visible: true, locked: false }
        ]
      },
      splitgate: {
        name: 'SplitGate_FP_3Cell_Array',
        subtitle: 'Tambone et al. / Infineon 2023 (週期性多 Cell 場板剖面)',
        artboard: { w: 780, h: 520 },
        nodes: [
          { id: 'sg_sub', type: 'layer', name: 'Drain Substrate', x: 70, y: 440, w: 640, h: 50, mat: 'n_sub', label: 'Drain Contact / N⁺ Sub', thin: false, visible: true, locked: false },
          { id: 'sg_drift', type: 'layer', name: 'N⁻ Epitaxial Drift', x: 70, y: 170, w: 640, h: 270, mat: 'n_drift', label: 'N⁻ Drift', thin: false, visible: true, locked: false },
          { id: 'sg_p', type: 'layer', name: 'P-Body Well', x: 70, y: 122, w: 640, h: 48, mat: 'p_base', label: 'P-Body', thin: false, visible: true, locked: false },
          { id: 'sg_ns', type: 'layer', name: 'N⁺ Source', x: 70, y: 102, w: 640, h: 20, mat: 'n_source', label: 'N⁺', thin: false, visible: true, locked: false },
          { id: 'sg_met', type: 'layer', name: 'Top Source Metal', x: 70, y: 68, w: 640, h: 34, mat: 'metal', label: 'Source Contact Metal', thin: false, visible: true, locked: false },
          { id: 'sg_t1', type: 'trench', name: 'Cell 1 · Split-Gate FP', x: 130, y: 88, w: 88, h: 292, taper: 3, radius: 22, oxideThick: 16, bottomEtch: false, splitPoly: true, oxideMat: 'oxide', fillMat: 'poly_n', lowerFillMat: 'poly_p', fillHeightRatio: 0.92, visible: true, locked: false },
          { id: 'sg_t2', type: 'trench', name: 'Cell 2 · Split-Gate FP', x: 346, y: 88, w: 88, h: 292, taper: 3, radius: 22, oxideThick: 16, bottomEtch: false, splitPoly: true, oxideMat: 'oxide', fillMat: 'poly_n', lowerFillMat: 'poly_p', fillHeightRatio: 0.92, visible: true, locked: false },
          { id: 'sg_t3', type: 'trench', name: 'Cell 3 · Split-Gate FP', x: 562, y: 88, w: 88, h: 292, taper: 3, radius: 22, oxideThick: 16, bottomEtch: false, splitPoly: true, oxideMat: 'oxide', fillMat: 'poly_n', lowerFillMat: 'poly_p', fillHeightRatio: 0.92, visible: true, locked: false },
          { id: 'sg_dim', type: 'dimension', name: 'Section Cut B-B\'', x1: 70, y1: 46, x2: 710, y2: 46, label: 'Cross-Section Cut B — B\'', visible: true, locked: false },
          { id: 'sg_cal', type: 'callout', name: 'Field Plate Note', x: 430, y: 295, tx: 486, ty: 265, text: 'RESURF Field Plate', visible: true, locked: false }
        ]
      },
      ganhemt: {
        name: 'AlGaN_GaN_MIS_HEMT_UltraThin',
        subtitle: 'Chen et al., 2025 (含 13nm 超薄 AlGaN 障壁層，可測薄層透視 X)',
        artboard: { w: 840, h: 520 },
        nodes: [
          { id: 'g_si', type: 'layer', name: '8-inch Si Substrate', x: 90, y: 400, w: 560, h: 68, mat: 'si_sub', label: '8-inch Si Substrate', thin: false, visible: true, locked: false },
          { id: 'g_aln', type: 'layer', name: 'AlN Nucleation', x: 90, y: 368, w: 560, h: 32, mat: 'n_source', label: 'AlN Nucleation', thin: false, visible: true, locked: false },
          { id: 'g_buf', type: 'layer', name: '4.8μm AlGaN/AlN Buffer', x: 90, y: 306, w: 560, h: 62, mat: 'gan_buf', label: '4.8 μm AlGaN/AlN Buffer', thin: false, visible: true, locked: false },
          { id: 'g_igan', type: 'layer', name: '350nm i-GaN Channel', x: 90, y: 256, w: 560, h: 50, mat: 'gan_i', label: '350 nm i-GaN', thin: false, visible: true, locked: false },
          { id: 'g_algan', type: 'layer', name: '13nm Al₀.₂₃Ga₀.₇₇N Barrier', x: 90, y: 249, w: 560, h: 7, mat: 'algan', label: '13nm AlGaN', thin: true, visible: true, locked: false },
          { id: 'g_pgan', type: 'layer', name: '80nm P-GaN Mesa', x: 295, y: 207, w: 150, h: 42, mat: 'p_gan', label: 'P-GaN (80nm)', thin: false, visible: true, locked: false },
          { id: 'g_sinx', type: 'layer', name: 'SiNₓ Gate Dielectric', x: 295, y: 199, w: 150, h: 8, mat: 'sinx', label: 'SiNₓ', thin: true, visible: true, locked: false },
          { id: 'g_ni', type: 'layer', name: 'Ni Gate Metal', x: 312, y: 170, w: 116, h: 29, mat: 'poly_n', label: 'Ni Gate', thin: false, visible: true, locked: false },
          { id: 'g_el', type: 'layer', name: 'Source Ohmic Etch', x: 145, y: 220, w: 72, h: 44, mat: 'etch_zone', label: 'Ohmic', thin: false, visible: true, locked: false },
          { id: 'g_er', type: 'layer', name: 'Drain Ohmic Etch', x: 523, y: 220, w: 72, h: 44, mat: 'etch_zone', label: 'Ohmic', thin: false, visible: true, locked: false },
          { id: 'g_s', type: 'layer', name: 'Source Metal (Ti/Al/Ni/Au)', x: 152, y: 174, w: 58, h: 46, mat: 'n_sub', label: 'S', thin: false, visible: true, locked: false },
          { id: 'g_d', type: 'layer', name: 'Drain Metal (Ti/Al/Ni/Au)', x: 530, y: 174, w: 58, h: 46, mat: 'n_sub', label: 'D', thin: false, visible: true, locked: false },
          { id: 'g_cal', type: 'callout', name: '2DEG Barrier Note', x: 472, y: 252, tx: 535, ty: 145, text: '13 nm AlGaN (按 X 透視強化)', visible: true, locked: false }
        ]
      },
      blank: {
        name: 'Untitled_CrossSection',
        subtitle: '空白剖面畫布 · 請按 + 或左側工具列加入元件',
        artboard: { w: 780, h: 520 },
        nodes: [
          { id: 'b_sub', type: 'layer', name: 'Substrate', x: 120, y: 360, w: 540, h: 110, mat: 'n_drift', label: 'Substrate / Drift', thin: false, visible: true, locked: false }
        ]
      }
    };
  }

  // ---------------- 4. Application State ----------------
  let uidCounter = 1;
  const uid = (p) => `${p}_${Date.now().toString(36).slice(-4)}_${uidCounter++}`;
  const clone = (v) => JSON.parse(JSON.stringify(v));

  const templates = createTemplates();
  const state = {
    doc: clone(templates.dtmos),
    selectedIds: ['gate_tr'],
    tool: 'select',
    pubStyle: 'corporate', // corporate | ieee | cad
    theme: 'slate',        // slate | obsidian
    workspace: 'dock',     // dock | hud
    xray: false,
    snap: true,
    showGrid: true,
    showLegend: true,
    scaleMode: 'schematic', // schematic | calibrated
    refImage: { src: null, opacity: 0.35, locked: false, visible: true },
    view: { x: 40, y: 20, scale: 1 },
    history: [],
    future: [],
    dirty: false,
    treeQuery: '',
    libQuery: '',
    guides: [],
  };

  // ---------------- 5. DOM Elements ----------------
  const els = {
    html: document.documentElement,
    workbench: document.querySelector('.workbench'),
    stageSvg: document.getElementById('stageSvg'),
    svgDefs: document.getElementById('svgDefs'),
    vpGroup: document.getElementById('viewportTransform'),
    artboardLayer: document.getElementById('artboardLayer'),
    referenceLayer: document.getElementById('referenceLayer'),
    structureLayer: document.getElementById('structureLayer'),
    annotationLayer: document.getElementById('annotationLayer'),
    legendLayer: document.getElementById('legendLayer'),
    overlayLayer: document.getElementById('overlayLayer'),
    docNameInput: document.getElementById('docNameInput'),
    dirtyBadge: document.getElementById('dirtyBadge'),
    templateSelect: document.getElementById('templateSelect'),
    treeList: document.getElementById('treeList'),
    treeSearch: document.getElementById('treeSearch'),
    nodeCountBadge: document.getElementById('nodeCountBadge'),
    inspectorTitle: document.getElementById('inspectorTitle'),
    inspectorBody: document.getElementById('inspectorBody'),
    libraryDrawer: document.getElementById('libraryDrawer'),
    libraryGrid: document.getElementById('libraryGrid'),
    libSearch: document.getElementById('libSearch'),
    btnUndo: document.getElementById('btnUndo'),
    btnRedo: document.getElementById('btnRedo'),
    btnTheme: document.getElementById('btnTheme'),
    btnXray: document.getElementById('btnXray'),
    xrayBanner: document.getElementById('xrayBanner'),
    btnExportMenu: document.getElementById('btnExportMenu'),
    exportDropdown: document.getElementById('exportDropdown'),
    importJsonInput: document.getElementById('importJsonInput'),
    statusTool: document.getElementById('statusTool'),
    statusCoords: document.getElementById('statusCoords'),
    statusZoom: document.getElementById('statusZoom'),
    statusScaleMode: document.getElementById('statusScaleMode'),
    chkSnap: document.getElementById('chkSnap'),
    chkGrid: document.getElementById('chkGrid'),
    chkLegend: document.getElementById('chkLegend'),
    toast: document.getElementById('toast'),
  };

  let toastTimer = null;
  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.add('hidden'), 2400);
  }

  // ---------------- 6. History (Undo/Redo) ----------------
  function pushHistory() {
    state.history.push(clone(state.doc));
    if (state.history.length > 50) state.history.shift();
    state.future = [];
    state.dirty = true;
    syncHistoryUI();
  }
  function undo() {
    if (!state.history.length) return;
    state.future.push(clone(state.doc));
    state.doc = state.history.pop();
    state.selectedIds = state.selectedIds.filter(id => state.doc.nodes.some(n => n.id === id));
    syncHistoryUI();
    renderAll();
    showToast('已復原上一步');
  }
  function redo() {
    if (!state.future.length) return;
    state.history.push(clone(state.doc));
    state.doc = state.future.pop();
    syncHistoryUI();
    renderAll();
    showToast('已重做');
  }
  function syncHistoryUI() {
    els.btnUndo.disabled = state.history.length === 0;
    els.btnRedo.disabled = state.future.length === 0;
    els.dirtyBadge.classList.toggle('dirty', state.dirty);
    els.dirtyBadge.title = state.dirty ? '有未儲存變更' : '已儲存';
  }

  // ---------------- 7. SVG Helper & Material Pattern Defs ----------------
  function svgEl(tag, attrs = {}, text = null) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v !== undefined && v !== null) el.setAttribute(k, String(v));
    }
    if (text !== null) el.textContent = text;
    return el;
  }

  function getMatColor(matKey) {
    const m = MATERIALS[matKey] || MATERIALS.n_drift;
    return state.pubStyle === 'ieee' ? m.ieee : state.pubStyle === 'cad' ? m.cad : m.corp;
  }

  function getMatFill(matKey) {
    const m = MATERIALS[matKey] || MATERIALS.n_drift;
    if (state.pubStyle === 'ieee' && m.hatch !== 'none') {
      return `url(#pat_${matKey})`;
    }
    return getMatColor(matKey);
  }

  function buildDefs() {
    els.svgDefs.innerHTML = '';
    // Arrowhead markers
    const mkr = svgEl('marker', { id: 'arrowHead', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' });
    mkr.appendChild(svgEl('path', { d: 'M 0 1.5 L 9 5 L 0 8.5 z', fill: '#1f2937' }));
    els.svgDefs.appendChild(mkr);

    const mkrDim = svgEl('marker', { id: 'dimArrow', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 5, markerHeight: 5, orient: 'auto-start-reverse' });
    mkrDim.appendChild(svgEl('path', { d: 'M 0 2 L 9 5 L 0 8 z', fill: '#334155' }));
    els.svgDefs.appendChild(mkrDim);

    // Subtle paper grid pattern
    const gridPat = svgEl('pattern', { id: 'paperGrid', width: 20, height: 20, patternUnits: 'userSpaceOnUse' });
    gridPat.appendChild(svgEl('path', { d: 'M 20 0 L 0 0 0 20', fill: 'none', stroke: '#e5e7eb', 'stroke-width': 0.7 }));
    els.svgDefs.appendChild(gridPat);

    // Material Hatch Patterns (used in IEEE Academic Print preset)
    for (const [key, m] of Object.entries(MATERIALS)) {
      if (m.hatch === 'none') continue;
      const p = svgEl('pattern', { id: `pat_${key}`, width: 8, height: 8, patternUnits: 'userSpaceOnUse' });
      p.appendChild(svgEl('rect', { width: 8, height: 8, fill: m.ieee }));
      if (m.hatch === 'cross') {
        p.appendChild(svgEl('path', { d: 'M0 0L8 8M8 0L0 8', stroke: m.stroke, 'stroke-width': 0.7, opacity: 0.45 }));
      } else if (m.hatch === 'diagL') {
        p.appendChild(svgEl('path', { d: 'M0 8L8 0', stroke: m.stroke, 'stroke-width': 0.75, opacity: 0.38 }));
      } else if (m.hatch === 'diagR') {
        p.appendChild(svgEl('path', { d: 'M0 0L8 8', stroke: m.stroke, 'stroke-width': 0.8, opacity: 0.42 }));
      } else if (m.hatch === 'fine') {
        p.appendChild(svgEl('path', { d: 'M0 4L8 4', stroke: m.stroke, 'stroke-width': 0.6, opacity: 0.35 }));
      } else if (m.hatch === 'metal') {
        p.appendChild(svgEl('path', { d: 'M0 8L8 0', stroke: m.stroke, 'stroke-width': 0.85, opacity: 0.32 }));
      } else if (m.hatch === 'dots') {
        p.appendChild(svgEl('circle', { cx: 2, cy: 2, r: 0.8, fill: m.stroke, opacity: 0.45 }));
        p.appendChild(svgEl('circle', { cx: 6, cy: 6, r: 0.8, fill: m.stroke, opacity: 0.45 }));
      } else if (m.hatch === 'horiz') {
        p.appendChild(svgEl('path', { d: 'M0 3H8M0 7H8', stroke: m.stroke, 'stroke-width': 0.6, opacity: 0.3 }));
      }
      els.svgDefs.appendChild(p);
    }
  }

  // ---------------- 8. Parametric Trench Geometry Builder ----------------
  function buildTrenchPath(x, y, w, h, taper, r) {
    const t = Math.max(0, Math.min(taper, w * 0.42));
    const maxR = Math.min((w - 2 * t) / 2, h * 0.45);
    const cr = Math.max(0, Math.min(r, maxR));
    const xLTop = x, xRTop = x + w;
    const xLBot = x + t, xRBot = x + w - t;
    const yBot = y + h;
    if (cr <= 1) {
      return `M ${xLTop} ${y} L ${xLBot} ${yBot} L ${xRBot} ${yBot} L ${xRTop} ${y} Z`;
    }
    return [
      `M ${xLTop} ${y}`,
      `L ${xLBot} ${yBot - cr}`,
      `Q ${xLBot} ${yBot} ${xLBot + cr} ${yBot}`,
      `L ${xRBot - cr} ${yBot}`,
      `Q ${xRBot} ${yBot} ${xRBot} ${yBot - cr}`,
      `L ${xRTop} ${y}`,
      'Z'
    ].join(' ');
  }

  // ---------------- 9. Render Canvas Stage ----------------
  function renderStage() {
    buildDefs();
    els.vpGroup.setAttribute('transform', `translate(${state.view.x}, ${state.view.y}) scale(${state.view.scale})`);

    const { w, h } = state.doc.artboard;
    const strokeW = state.pubStyle === 'cad' ? 1.35 : state.pubStyle === 'ieee' ? 1.15 : 0.9;
    const borderCol = state.pubStyle === 'cad' ? '#1e293b' : '#334155';

    // Artboard paper (always bright publication canvas regardless of UI dark mode!)
    els.artboardLayer.innerHTML = '';
    els.artboardLayer.appendChild(svgEl('rect', {
      x: 0, y: 0, width: w, height: h, rx: 4,
      fill: '#ffffff', stroke: '#cbd5e1', 'stroke-width': 1,
      filter: 'drop-shadow(0 6px 18px rgba(15,23,42,0.12))'
    }));
    if (state.showGrid) {
      els.artboardLayer.appendChild(svgEl('rect', { x: 0, y: 0, width: w, height: h, fill: 'url(#paperGrid)', 'pointer-events': 'none' }));
    }
    // Subtle header inside artboard
    els.artboardLayer.appendChild(svgEl('text', {
      x: 18, y: 24, fill: '#64748b', 'font-size': 11, 'font-weight': 600, 'pointer-events': 'none'
    }, state.doc.subtitle || ''));

    // Center symmetry line in CAD mode
    if (state.pubStyle === 'cad') {
      els.artboardLayer.appendChild(svgEl('line', {
        x1: w / 2, y1: 34, x2: w / 2, y2: h - 18,
        stroke: '#94a3b8', 'stroke-width': 1, 'stroke-dasharray': '8 4 2 4', 'pointer-events': 'none'
      }));
    }

    // Reference image layer
    els.referenceLayer.innerHTML = '';
    if (state.refImage.src && state.refImage.visible) {
      els.referenceLayer.appendChild(svgEl('image', {
        href: state.refImage.src, x: 60, y: 40, width: w - 120, height: h - 80,
        opacity: state.refImage.opacity, preserveAspectRatio: 'xMidYMid meet',
        'pointer-events': 'none'
      }));
    }

    // Structure & Annotation layers
    els.structureLayer.innerHTML = '';
    els.annotationLayer.innerHTML = '';

    const usedMaterials = new Set();

    for (const node of state.doc.nodes) {
      if (!node.visible) continue;
      const g = svgEl('g', { 'data-id': node.id, style: node.locked ? 'cursor:not-allowed' : 'cursor:move' });

      if (node.type === 'layer') {
        usedMaterials.add(node.mat);
        const visualH = (state.xray && node.thin) ? Math.max(node.h, 14) : node.h;
        const yOff = (state.xray && node.thin) ? node.y - (visualH - node.h) / 2 : node.y;
        g.appendChild(svgEl('rect', {
          x: node.x, y: yOff, width: node.w, height: visualH,
          fill: getMatFill(node.mat),
          stroke: (state.xray && node.thin) ? '#ea580c' : borderCol,
          'stroke-width': (state.xray && node.thin) ? 1.8 : strokeW
        }));
        if (node.label && visualH >= 14) {
          const textColor = ['p_shield', 'p_gan', 'algan', 'poly_n'].includes(node.mat) ? '#ffffff' : '#1e293b';
          g.appendChild(svgEl('text', {
            x: node.x + node.w / 2, y: yOff + visualH / 2 + 4,
            'text-anchor': 'middle', fill: textColor,
            'font-size': visualH < 22 ? 10 : 12, 'font-weight': 600, 'pointer-events': 'none'
          }, node.label));
        }
        els.structureLayer.appendChild(g);
      } else if (node.type === 'implant') {
        usedMaterials.add(node.mat);
        g.appendChild(svgEl('rect', {
          x: node.x, y: node.y, width: node.w, height: node.h, rx: node.radius || 8,
          fill: getMatFill(node.mat),
          stroke: borderCol, 'stroke-width': strokeW,
          'stroke-dasharray': state.pubStyle === 'cad' ? '4 2' : 'none'
        }));
        if (node.label) {
          g.appendChild(svgEl('text', {
            x: node.x + node.w / 2, y: node.y + node.h / 2 + 4,
            'text-anchor': 'middle', fill: '#ffffff', 'font-size': 10.5, 'font-weight': 600, 'pointer-events': 'none'
          }, node.label));
        }
        els.structureLayer.appendChild(g);
      } else if (node.type === 'trench') {
        const effOx = (state.xray && node.oxideThick > 0) ? Math.max(node.oxideThick, 15) : node.oxideThick;
        if (effOx > 0) usedMaterials.add(node.oxideMat);
        usedMaterials.add(node.fillMat);
        if (node.splitPoly) usedMaterials.add(node.lowerFillMat);

        // Outer trench cavity (Oxide shell)
        const outerPath = buildTrenchPath(node.x, node.y, node.w, node.h, node.taper, node.radius);
        g.appendChild(svgEl('path', {
          d: outerPath,
          fill: effOx > 0 ? getMatFill(node.oxideMat) : '#ffffff',
          stroke: (state.xray && effOx > 0) ? '#ea580c' : borderCol,
          'stroke-width': (state.xray && effOx > 0) ? 1.8 : strokeW
        }));

        // Inner fill geometry (respecting oxide thickness & bottomEtch)
        const inX = node.x + effOx;
        const inW = Math.max(10, node.w - effOx * 2);
        const botOx = node.bottomEtch ? 0 : effOx;
        const inH = Math.max(12, node.h - botOx);
        const topGap = Math.max(0, inH * (1 - (node.fillHeightRatio || 0.92)));
        const inR = Math.max(0, node.radius - effOx * 0.65);

        if (node.splitPoly && inH > 40) {
          // Lower Field Plate / P+ Poly
          const splitY = node.y + inH * 0.48;
          const lowerH = Math.max(10, (node.y + inH) - splitY);
          const lowerPath = buildTrenchPath(inX, splitY, inW, lowerH, node.taper * 0.5, inR);
          g.appendChild(svgEl('path', {
            d: lowerPath, fill: getMatFill(node.lowerFillMat), stroke: borderCol, 'stroke-width': strokeW
          }));
          // Inter-poly oxide separator
          const sepH = Math.max(6, effOx * 0.7);
          g.appendChild(svgEl('rect', {
            x: inX, y: splitY - sepH, width: inW, height: sepH,
            fill: getMatFill(node.oxideMat), stroke: borderCol, 'stroke-width': strokeW * 0.8
          }));
          // Upper Gate Poly
          const upperY = node.y + topGap;
          const upperH = Math.max(10, (splitY - sepH) - upperY);
          g.appendChild(svgEl('rect', {
            x: inX, y: upperY, width: inW, height: upperH, rx: 2,
            fill: getMatFill(node.fillMat), stroke: borderCol, 'stroke-width': strokeW
          }));
          // Labels inside split poly
          if (inW >= 42) {
            g.appendChild(svgEl('text', {
              x: inX + inW / 2, y: upperY + upperH / 2 + 4,
              'text-anchor': 'middle', fill: '#fff', 'font-size': 10.5, 'font-weight': 700, 'pointer-events': 'none'
            }, 'Gate'));
            g.appendChild(svgEl('text', {
              x: inX + inW / 2, y: splitY + lowerH / 2 + 4,
              'text-anchor': 'middle', fill: '#fff', 'font-size': 10, 'font-weight': 700, 'pointer-events': 'none'
            }, 'P⁺ / FP'));
          }
        } else {
          const fillPath = buildTrenchPath(inX, node.y + topGap, inW, Math.max(10, inH - topGap), node.taper, inR);
          g.appendChild(svgEl('path', {
            d: fillPath, fill: getMatFill(node.fillMat), stroke: borderCol, 'stroke-width': strokeW
          }));
          if (inW >= 36 && inH >= 28) {
            const tc = ['poly_n', 'poly_p', 'p_shield'].includes(node.fillMat) ? '#fff' : '#1e293b';
            g.appendChild(svgEl('text', {
              x: inX + inW / 2, y: node.y + topGap + (inH - topGap) / 2 + 4,
              'text-anchor': 'middle', fill: tc, 'font-size': 10.5, 'font-weight': 700, 'pointer-events': 'none'
            }, MATERIALS[node.fillMat]?.short || 'Fill'));
          }
        }
        els.structureLayer.appendChild(g);
      } else if (node.type === 'arrowGroup') {
        const cnt = Math.max(1, node.count || 3);
        const step = cnt > 1 ? node.w / (cnt - 1) : 0;
        for (let i = 0; i < cnt; i++) {
          const ax = cnt > 1 ? node.x + i * step : node.x + node.w / 2;
          g.appendChild(svgEl('line', {
            x1: ax, y1: node.y + 14, x2: ax, y2: node.y + node.h,
            stroke: '#1f2937', 'stroke-width': 1.8, 'marker-end': 'url(#arrowHead)'
          }));
        }
        if (node.label) {
          g.appendChild(svgEl('text', {
            x: node.x + node.w / 2, y: node.y + 8,
            'text-anchor': 'middle', fill: '#1f2937', 'font-size': 10.5, 'font-weight': 700
          }, node.label));
        }
        // Invisible hit area for easy dragging
        g.appendChild(svgEl('rect', { x: node.x - 8, y: node.y - 6, width: node.w + 16, height: node.h + 12, fill: 'transparent' }));
        els.annotationLayer.appendChild(g);
      } else if (node.type === 'callout') {
        g.appendChild(svgEl('circle', { cx: node.x, cy: node.y, r: 3.5, fill: '#ea580c' }));
        g.appendChild(svgEl('polyline', {
          points: `${node.x},${node.y} ${node.tx - 12},${node.ty} ${node.tx},${node.ty}`,
          fill: 'none', stroke: '#334155', 'stroke-width': 1.2
        }));
        const pillW = Math.max(82, node.text.length * 6.8 + 14);
        g.appendChild(svgEl('rect', {
          x: node.tx, y: node.ty - 11, width: pillW, height: 22, rx: 4,
          fill: '#ffffff', stroke: '#cbd5e1', 'stroke-width': 1
        }));
        g.appendChild(svgEl('text', {
          x: node.tx + 7, y: node.ty + 4, fill: '#0f172a', 'font-size': 11, 'font-weight': 600
        }, node.text));
        els.annotationLayer.appendChild(g);
      } else if (node.type === 'dimension') {
        g.appendChild(svgEl('line', {
          x1: node.x1, y1: node.y1, x2: node.x2, y2: node.y2,
          stroke: '#334155', 'stroke-width': 1.2, 'marker-start': 'url(#dimArrow)', 'marker-end': 'url(#dimArrow)'
        }));
        const mx = (node.x1 + node.x2) / 2;
        const my = (node.y1 + node.y2) / 2;
        const lw = Math.max(76, node.label.length * 6.6 + 14);
        g.appendChild(svgEl('rect', { x: mx - lw / 2, y: my - 10, width: lw, height: 19, rx: 3, fill: '#ffffff' }));
        g.appendChild(svgEl('text', {
          x: mx, y: my + 3.5, 'text-anchor': 'middle', fill: '#0f172a', 'font-size': 11, 'font-weight': 600
        }, node.label));
        els.annotationLayer.appendChild(g);
      }
    }

    // Auto Material Legend
    els.legendLayer.innerHTML = '';
    if (state.showLegend && usedMaterials.size > 0) {
      const mats = Array.from(usedMaterials);
      const legW = 104, rowH = 18;
      const legH = 22 + mats.length * rowH;
      const lx = w - legW - 14, ly = h - legH - 14;
      const lg = svgEl('g', { 'pointer-events': 'none' });
      lg.appendChild(svgEl('rect', {
        x: lx, y: ly, width: legW, height: legH, rx: 5,
        fill: 'rgba(255,255,255,0.94)', stroke: '#cbd5e1', 'stroke-width': 1
      }));
      lg.appendChild(svgEl('text', {
        x: lx + 8, y: ly + 14, fill: '#475569', 'font-size': 9.5, 'font-weight': 700
      }, 'MATERIALS'));
      mats.forEach((mk, idx) => {
        const ry = ly + 22 + idx * rowH;
        lg.appendChild(svgEl('rect', {
          x: lx + 8, y: ry, width: 12, height: 10, rx: 2,
          fill: getMatFill(mk), stroke: '#475569', 'stroke-width': 0.7
        }));
        lg.appendChild(svgEl('text', {
          x: lx + 25, y: ry + 8.5, fill: '#1e293b', 'font-size': 10, 'font-weight': 500
        }, MATERIALS[mk]?.short || mk));
      });
      els.legendLayer.appendChild(lg);
    }

    renderOverlay();
  }

  function getNodeBBox(n) {
    if (n.type === 'dimension') {
      return { x: Math.min(n.x1, n.x2), y: Math.min(n.y1, n.y2) - 8, w: Math.abs(n.x2 - n.x1), h: Math.abs(n.y2 - n.y1) + 16 };
    }
    if (n.type === 'callout') {
      const x1 = Math.min(n.x, n.tx), y1 = Math.min(n.y, n.ty - 11);
      const x2 = Math.max(n.x, n.tx + 100), y2 = Math.max(n.y, n.ty + 11);
      return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
    }
    return { x: n.x, y: n.y, w: n.w, h: n.h };
  }

  function renderOverlay() {
    els.overlayLayer.innerHTML = '';

    // Smart Guides
    for (const gd of state.guides) {
      els.overlayLayer.appendChild(svgEl('line', {
        x1: gd.x1, y1: gd.y1, x2: gd.x2, y2: gd.y2,
        stroke: '#e11d48', 'stroke-width': 1 / state.view.scale, 'stroke-dasharray': '4 3', 'pointer-events': 'none'
      }));
    }

    // Selection highlights & direct manipulation handles
    for (const id of state.selectedIds) {
      const n = state.doc.nodes.find(item => item.id === id);
      if (!n || !n.visible) continue;
      const b = getNodeBBox(n);
      els.overlayLayer.appendChild(svgEl('rect', {
        x: b.x - 1.5, y: b.y - 1.5, width: b.w + 3, height: b.h + 3,
        fill: 'none', stroke: '#3b4ec7', 'stroke-width': 1.6 / state.view.scale,
        'stroke-dasharray': n.locked ? '3 3' : 'none', 'pointer-events': 'none'
      }));

      // Direct resize handles for single selection & unlocked geometry
      if (state.selectedIds.length === 1 && !n.locked && ['layer', 'trench', 'implant'].includes(n.type)) {
        const hs = 8 / state.view.scale;
        const handles = [
          { kind: 'e', cx: b.x + b.w, cy: b.y + b.h / 2, cur: 'ew-resize' },
          { kind: 's', cx: b.x + b.w / 2, cy: b.y + b.h, cur: 'ns-resize' },
          { kind: 'se', cx: b.x + b.w, cy: b.y + b.h, cur: 'nwse-resize' }
        ];
        for (const h of handles) {
          els.overlayLayer.appendChild(svgEl('rect', {
            x: h.cx - hs / 2, y: h.cy - hs / 2, width: hs, height: hs, rx: 1.5 / state.view.scale,
            fill: '#ffffff', stroke: '#ea580c', 'stroke-width': 1.8 / state.view.scale,
            'data-handle': h.kind, 'data-id': n.id, style: `cursor:${h.cur}`
          }));
        }
      }
    }
  }

  // ---------------- 10. Render Tree & Inspector & Library ----------------
  function renderTree() {
    els.treeList.innerHTML = '';
    els.nodeCountBadge.textContent = state.doc.nodes.length;
    const q = state.treeQuery.trim().toLowerCase();

    const groups = [
      { title: '溝槽與空腔 (Trenches)', items: state.doc.nodes.filter(n => n.type === 'trench') },
      { title: '摻雜與屏蔽 (Implants)', items: state.doc.nodes.filter(n => n.type === 'implant') },
      { title: '材料疊層 (Layers)', items: state.doc.nodes.filter(n => n.type === 'layer').reverse() },
      { title: '標註與製程符號', items: state.doc.nodes.filter(n => ['arrowGroup', 'callout', 'dimension'].includes(n.type)) },
    ];

    for (const grp of groups) {
      const filtered = grp.items.filter(n => !q || n.name.toLowerCase().includes(q) || (n.label || '').toLowerCase().includes(q));
      if (!filtered.length) continue;
      const hdr = document.createElement('div');
      hdr.className = 'tree-group-hdr';
      hdr.textContent = grp.title;
      els.treeList.appendChild(hdr);

      for (const n of filtered) {
        const row = document.createElement('div');
        row.className = 'tree-item' + (state.selectedIds.includes(n.id) ? ' selected' : '') + (!n.visible ? ' is-hidden' : '');
        row.dataset.id = n.id;

        const sw = document.createElement('span');
        sw.className = 'tree-swatch';
        sw.style.background = getMatColor(n.mat || n.fillMat || 'oxide');

        const lbl = document.createElement('span');
        lbl.className = 'tree-label';
        lbl.textContent = n.name;

        const btnEye = document.createElement('button');
        btnEye.className = 'tree-act';
        btnEye.title = n.visible ? '隱藏' : '顯示';
        btnEye.textContent = n.visible ? '👁' : '🚫';
        btnEye.onclick = (e) => { e.stopPropagation(); pushHistory(); n.visible = !n.visible; renderAll(); };

        const btnLock = document.createElement('button');
        btnLock.className = 'tree-act';
        btnLock.title = n.locked ? '解鎖' : '鎖定';
        btnLock.textContent = n.locked ? '🔒' : '🔓';
        btnLock.onclick = (e) => { e.stopPropagation(); pushHistory(); n.locked = !n.locked; renderAll(); };

        row.append(sw, lbl, btnEye, btnLock);
        row.onclick = (e) => {
          if (e.shiftKey) {
            if (state.selectedIds.includes(n.id)) state.selectedIds = state.selectedIds.filter(i => i !== n.id);
            else state.selectedIds.push(n.id);
          } else {
            state.selectedIds = [n.id];
          }
          renderAll();
        };
        els.treeList.appendChild(row);
      }
    }
  }

  function renderInspector() {
    els.inspectorBody.innerHTML = '';

    // Case 1: Nothing selected -> Artboard, Publication Style, Reference Tracing
    if (state.selectedIds.length === 0) {
      els.inspectorTitle.textContent = '圖紙與出版設定';
      els.inspectorBody.innerHTML = `
        <div class="insp-section">
          <div class="insp-sec-title">比例與單位模式</div>
          <div class="field-row">
            <label>比例模式</label>
            <select id="inspScaleMode" class="text-input">
              <option value="schematic" ${state.scaleMode === 'schematic' ? 'selected' : ''}>示意模式 (Schematic)</option>
              <option value="calibrated" ${state.scaleMode === 'calibrated' ? 'selected' : ''}>校正比例 (μm)</option>
            </select>
          </div>
          <label class="check-row"><input id="inspXray" type="checkbox" ${state.xray ? 'checked' : ''} /> 薄層透視強化 (凸顯超薄層)</label>
          <label class="check-row"><input id="inspLegend" type="checkbox" ${state.showLegend ? 'checked' : ''} /> 自動產生材料圖例</label>
        </div>
        <div class="insp-section">
          <div class="insp-sec-title">舊圖描繪 (Reference Tracing)</div>
          <label class="soft-btn" style="display:grid;place-items:center;cursor:pointer;">
            上傳參考底圖 (PNG / JPG)
            <input id="refFileInput" type="file" accept="image/*" hidden />
          </label>
          <div class="slider-row">
            <div class="slider-head"><span>底圖透明度</span><strong>${Math.round(state.refImage.opacity * 100)}%</strong></div>
            <input id="refOpacity" type="range" min="0.1" max="0.9" step="0.05" value="${state.refImage.opacity}" />
          </div>
          ${state.refImage.src ? '<button id="btnClearRef" class="soft-btn danger">移除底圖</button>' : '<span style="font-size:11px;color:var(--muted)">匯出時自動排除底圖、格線與選框。</span>'}
        </div>
      `;
      document.getElementById('inspScaleMode').onchange = (e) => {
        state.scaleMode = e.target.value;
        els.statusScaleMode.textContent = state.scaleMode === 'schematic' ? '比例：示意模式 (Schematic)' : '比例：已校正 (10px = 0.1μm)';
      };
      document.getElementById('inspXray').onchange = (e) => toggleXray(e.target.checked);
      document.getElementById('inspLegend').onchange = (e) => { state.showLegend = e.target.checked; els.chkLegend.checked = e.target.checked; renderStage(); };
      document.getElementById('refFileInput').onchange = (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const reader = new FileReader();
        reader.onload = () => { state.refImage.src = reader.result; renderAll(); showToast('已載入參考底圖，可開始描繪'); };
        reader.readAsDataURL(f);
      };
      document.getElementById('refOpacity').oninput = (e) => { state.refImage.opacity = parseFloat(e.target.value); renderStage(); };
      const clearBtn = document.getElementById('btnClearRef');
      if (clearBtn) clearBtn.onclick = () => { state.refImage.src = null; renderAll(); };
      return;
    }

    // Case 2: Multi-select
    if (state.selectedIds.length > 1) {
      els.inspectorTitle.textContent = `已選取 ${state.selectedIds.length} 個物件`;
      els.inspectorBody.innerHTML = `
        <div class="insp-section">
          <div class="insp-sec-title">對齊與排列</div>
          <div class="action-grid">
            <button id="btnAlignL" class="soft-btn">靠左對齊</button>
            <button id="btnAlignC" class="soft-btn">水平置中</button>
            <button id="btnAlignT" class="soft-btn">靠上對齊</button>
            <button id="btnDistH" class="soft-btn">水平等距</button>
          </div>
        </div>
        <div class="insp-section">
          <div class="insp-sec-title">批次操作</div>
          <div class="action-grid">
            <button id="btnDupSel" class="soft-btn">複製 (Ctrl+D)</button>
            <button id="btnDelSel" class="soft-btn danger">刪除選取</button>
          </div>
        </div>
      `;
      const selNodes = state.doc.nodes.filter(n => state.selectedIds.includes(n.id) && !n.locked);
      document.getElementById('btnAlignL').onclick = () => { pushHistory(); const minX = Math.min(...selNodes.map(n => n.x)); selNodes.forEach(n => n.x = minX); renderAll(); };
      document.getElementById('btnAlignC').onclick = () => { pushHistory(); const avg = selNodes.reduce((s, n) => s + n.x + n.w / 2, 0) / selNodes.length; selNodes.forEach(n => n.x = Math.round(avg - n.w / 2)); renderAll(); };
      document.getElementById('btnAlignT').onclick = () => { pushHistory(); const minY = Math.min(...selNodes.map(n => n.y)); selNodes.forEach(n => n.y = minY); renderAll(); };
      document.getElementById('btnDistH').onclick = () => {
        if (selNodes.length < 3) return;
        pushHistory();
        const sorted = [...selNodes].sort((a, b) => a.x - b.x);
        const first = sorted[0].x, last = sorted[sorted.length - 1].x;
        const step = (last - first) / (sorted.length - 1);
        sorted.forEach((n, i) => n.x = Math.round(first + i * step));
        renderAll();
      };
      document.getElementById('btnDupSel').onclick = duplicateSelected;
      document.getElementById('btnDelSel').onclick = deleteSelected;
      return;
    }

    // Case 3: Single selection -> Rich Parametric Semiconductor Inspector
    const n = state.doc.nodes.find(item => item.id === state.selectedIds[0]);
    if (!n) return;
    els.inspectorTitle.textContent = `${n.name}`;

    const secBasic = document.createElement('div');
    secBasic.className = 'insp-section';
    secBasic.innerHTML = `
      <div class="insp-sec-title">基本識別 <span>${n.type.toUpperCase()}</span></div>
      <div class="field-row"><label>名稱</label><input id="fName" class="text-input" value="${n.name}" /></div>
      ${n.label !== undefined ? `<div class="field-row"><label>圖面標字</label><input id="fLabel" class="text-input" value="${n.label}" /></div>` : ''}
      ${n.text !== undefined ? `<div class="field-row"><label>標註文字</label><input id="fText" class="text-input" value="${n.text}" /></div>` : ''}
    `;
    els.inspectorBody.appendChild(secBasic);
    secBasic.querySelector('#fName').onchange = (e) => { pushHistory(); n.name = e.target.value; renderAll(); };
    if (secBasic.querySelector('#fLabel')) secBasic.querySelector('#fLabel').oninput = (e) => { n.label = e.target.value; renderStage(); };
    if (secBasic.querySelector('#fText')) secBasic.querySelector('#fText').oninput = (e) => { n.text = e.target.value; renderStage(); };

    // Geometry coordinates
    if (['layer', 'trench', 'implant', 'arrowGroup'].includes(n.type)) {
      const secGeo = document.createElement('div');
      secGeo.className = 'insp-section';
      secGeo.innerHTML = `
        <div class="insp-sec-title">位置與幾何尺寸</div>
        <div class="field-grid-2">
          <div class="num-box"><span>X</span><input id="fX" type="number" value="${Math.round(n.x)}" /></div>
          <div class="num-box"><span>Y</span><input id="fY" type="number" value="${Math.round(n.y)}" /></div>
          <div class="num-box"><span>W</span><input id="fW" type="number" value="${Math.round(n.w)}" /></div>
          <div class="num-box"><span>H</span><input id="fH" type="number" value="${Math.round(n.h)}" /></div>
        </div>
      `;
      els.inspectorBody.appendChild(secGeo);
      const bindNum = (id, key, min = -500) => {
        secGeo.querySelector(id).onchange = (e) => {
          const val = parseFloat(e.target.value);
          if (!Number.isFinite(val)) return;
          pushHistory();
          n[key] = Math.max(min, val);
          renderAll();
        };
      };
      bindNum('#fX', 'x'); bindNum('#fY', 'y'); bindNum('#fW', 'w', 8); bindNum('#fH', 'h', 4);
    }

    // Trench-specific parametric controls (the killer semiconductor feature!)
    if (n.type === 'trench') {
      const secTrench = document.createElement('div');
      secTrench.className = 'insp-section';
      secTrench.innerHTML = `
        <div class="insp-sec-title">溝槽與貼壁膜參數</div>
        <div class="slider-row">
          <div class="slider-head"><span>側壁內縮斜角 (Taper)</span><strong id="vTaper">${n.taper}px</strong></div>
          <input id="sTaper" type="range" min="0" max="42" value="${n.taper}" />
        </div>
        <div class="slider-row">
          <div class="slider-head"><span>底部圓角 (Corner Radius)</span><strong id="vRad">${n.radius}px</strong></div>
          <input id="sRad" type="range" min="0" max="36" value="${n.radius}" />
        </div>
        <div class="slider-row">
          <div class="slider-head"><span>貼壁氧化層厚度 (Gate Ox)</span><strong id="vOx">${n.oxideThick}px</strong></div>
          <input id="sOx" type="range" min="0" max="28" value="${n.oxideThick}" />
        </div>
        <label class="check-row"><input id="cBotEtch" type="checkbox" ${n.bottomEtch ? 'checked' : ''} /> 蝕刻底部氧化層 (Bottom Ox Etch)</label>
        <label class="check-row"><input id="cSplitPoly" type="checkbox" ${n.splitPoly ? 'checked' : ''} /> Split-Gate 雙層多晶矽 (上 Gate / 下 FP)</label>
      `;
      els.inspectorBody.appendChild(secTrench);

      const bindSlider = (sid, vid, key) => {
        const inp = secTrench.querySelector(sid);
        inp.onpointerdown = () => pushHistory();
        inp.oninput = (e) => {
          n[key] = parseFloat(e.target.value);
          secTrench.querySelector(vid).textContent = `${n[key]}px`;
          renderStage();
        };
      };
      bindSlider('#sTaper', '#vTaper', 'taper');
      bindSlider('#sRad', '#vRad', 'radius');
      bindSlider('#sOx', '#vOx', 'oxideThick');
      secTrench.querySelector('#cBotEtch').onchange = (e) => { pushHistory(); n.bottomEtch = e.target.checked; renderStage(); };
      secTrench.querySelector('#cSplitPoly').onchange = (e) => { pushHistory(); n.splitPoly = e.target.checked; renderStage(); };
    }

    // Material Palette Picker
    if (n.mat || n.fillMat) {
      const matKeyField = n.type === 'trench' ? 'fillMat' : 'mat';
      const secMat = document.createElement('div');
      secMat.className = 'insp-section';
      secMat.innerHTML = `<div class="insp-sec-title">${n.type === 'trench' ? '填充材料 (Fill Material)' : '半導體材料語彙'}</div>`;
      const grid = document.createElement('div');
      grid.className = 'mat-grid';
      for (const [mk, m] of Object.entries(MATERIALS)) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'mat-chip' + (n[matKeyField] === mk ? ' active' : '');
        btn.innerHTML = `<span class="mat-dot" style="background:${getMatColor(mk)}"></span><span>${m.short}</span>`;
        btn.onclick = () => { pushHistory(); n[matKeyField] = mk; renderAll(); };
        grid.appendChild(btn);
      }
      secMat.appendChild(grid);
      els.inspectorBody.appendChild(secMat);
    }

    // Quick Engineering Actions (Duplicate, Array x3, Mirror, Delete)
    const secAct = document.createElement('div');
    secAct.className = 'insp-section';
    secAct.innerHTML = `
      <div class="insp-sec-title">快速工程操作</div>
      <div class="action-grid">
        <button id="actDup" class="soft-btn">複製 (Ctrl+D)</button>
        <button id="actArray" class="soft-btn">水平陣列 ×3</button>
        <button id="actMirror" class="soft-btn">水平鏡射</button>
        <button id="actDel" class="soft-btn danger">刪除物件</button>
      </div>
    `;
    els.inspectorBody.appendChild(secAct);
    secAct.querySelector('#actDup').onclick = duplicateSelected;
    secAct.querySelector('#actArray').onclick = () => {
      pushHistory();
      const b = getNodeBBox(n);
      const gap = 24;
      const newIds = [n.id];
      for (let i = 1; i <= 2; i++) {
        const cp = clone(n);
        cp.id = uid(n.type.slice(0, 2));
        cp.name = `${n.name} #${i + 1}`;
        cp.x = n.x + (b.w + gap) * i;
        state.doc.nodes.push(cp);
        newIds.push(cp.id);
      }
      state.selectedIds = newIds;
      renderAll();
      showToast('已建立 3 組獨立副本，可單獨修改任一結構');
    };
    secAct.querySelector('#actMirror').onclick = () => {
      pushHistory();
      const cx = state.doc.artboard.w / 2;
      n.x = Math.round(cx + (cx - (n.x + n.w)));
      renderAll();
      showToast('已沿圖紙中心線水平鏡射');
    };
    secAct.querySelector('#actDel').onclick = deleteSelected;
  }

  function renderLibrary() {
    els.libraryGrid.innerHTML = '';
    const q = state.libQuery.trim().toLowerCase();
    for (const item of LIBRARY_ITEMS) {
      if (q && !item.name.toLowerCase().includes(q) && !item.sub.toLowerCase().includes(q)) continue;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'lib-card';
      card.innerHTML = `
        <svg viewBox="0 0 60 36" fill="none">
          ${item.id.includes('trench') || item.id.includes('split')
            ? '<path d="M6 6h12v22a4 4 0 004 4h16a4 4 0 004-4V6h12" stroke="currentColor" stroke-width="2"/><rect x="21" y="9" width="18" height="19" rx="2" fill="currentColor" opacity="0.22"/>'
            : item.id.includes('implant')
            ? '<rect x="10" y="8" width="40" height="20" rx="8" stroke="currentColor" stroke-width="1.8" stroke-dasharray="3 2" fill="currentColor" opacity="0.16"/>'
            : item.id.includes('arrow')
            ? '<path d="M18 6v22m0 0l-4-4m4 4l4-4M42 6v22m0 0l-4-4m4 4l4-4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'
            : '<rect x="6" y="10" width="48" height="16" rx="2" stroke="currentColor" stroke-width="1.8" fill="currentColor" opacity="0.18"/>'}
        </svg>
        <span class="lib-card-name">${item.name}</span>
        <span class="lib-card-sub">${item.sub}</span>
      `;
      card.onclick = () => {
        pushHistory();
        const node = item.create(state.doc.artboard.w / 2);
        state.doc.nodes.push(node);
        state.selectedIds = [node.id];
        els.libraryDrawer.classList.add('hidden');
        renderAll();
        showToast(`已插入「${node.name}」`);
      };
      els.libraryGrid.appendChild(card);
    }
  }

  function renderAll() {
    renderStage();
    renderTree();
    renderInspector();
    syncHistoryUI();
    els.statusZoom.textContent = `${Math.round(state.view.scale * 100)}%`;
  }

  // ---------------- 11. Interactive Pointer Handling (Drag, Resize, Pan, Zoom, Smart Guides) ----------------
  function screenToWorld(clientX, clientY) {
    const rect = els.stageSvg.getBoundingClientRect();
    return {
      x: (clientX - rect.left - state.view.x) / state.view.scale,
      y: (clientY - rect.top - state.view.y) / state.view.scale
    };
  }

  let interaction = null;
  let spaceDown = false;

  els.stageSvg.addEventListener('pointerdown', (e) => {
    els.exportDropdown.classList.add('hidden');
    const pt = screenToWorld(e.clientX, e.clientY);

    // Pan with middle mouse, spacebar, or pan tool
    if (e.button === 1 || spaceDown || state.tool === 'pan') {
      interaction = { mode: 'pan', sx: e.clientX, sy: e.clientY, vx: state.view.x, vy: state.view.y };
      els.stageSvg.setPointerCapture(e.pointerId);
      return;
    }

    // Direct resize handle
    const handleEl = e.target.closest('[data-handle]');
    if (handleEl) {
      const id = handleEl.getAttribute('data-id');
      const kind = handleEl.getAttribute('data-handle');
      const n = state.doc.nodes.find(i => i.id === id);
      if (n && !n.locked) {
        pushHistory();
        interaction = { mode: 'resize', kind, node: n, startPt: pt, orig: { x: n.x, y: n.y, w: n.w, h: n.h } };
        els.stageSvg.setPointerCapture(e.pointerId);
        return;
      }
    }

    // Click to insert if a creation tool is active
    if (['trench', 'layer', 'implant', 'arrow', 'callout'].includes(state.tool)) {
      pushHistory();
      let newNode;
      if (state.tool === 'trench') newNode = LIBRARY_ITEMS[0].create(pt.x);
      else if (state.tool === 'layer') { newNode = LIBRARY_ITEMS[3].create(pt.x); newNode.y = Math.round(pt.y - 17); }
      else if (state.tool === 'implant') { newNode = LIBRARY_ITEMS[5].create(pt.x); newNode.y = Math.round(pt.y - 16); }
      else if (state.tool === 'arrow') { newNode = LIBRARY_ITEMS[6].create(pt.x); newNode.y = Math.round(pt.y - 20); }
      else { newNode = LIBRARY_ITEMS[7].create(pt.x); newNode.y = Math.round(pt.y); newNode.ty = Math.round(pt.y - 32); }
      state.doc.nodes.push(newNode);
      state.selectedIds = [newNode.id];
      setTool('select');
      renderAll();
      showToast(`已建立「${newNode.name}」`);
      return;
    }

    // Select & drag node
    const nodeEl = e.target.closest('[data-id]');
    if (nodeEl) {
      const id = nodeEl.getAttribute('data-id');
      const n = state.doc.nodes.find(i => i.id === id);
      if (!n) return;
      if (e.shiftKey) {
        if (state.selectedIds.includes(id)) state.selectedIds = state.selectedIds.filter(i => i !== id);
        else state.selectedIds.push(id);
      } else if (!state.selectedIds.includes(id)) {
        state.selectedIds = [id];
      }
      renderAll();

      if (!n.locked) {
        const targets = state.doc.nodes.filter(item => state.selectedIds.includes(item.id) && !item.locked);
        interaction = {
          mode: 'drag',
          startPt: pt,
          moved: false,
          snapshot: targets.map(t => ({ node: t, x: t.x, y: t.y, tx: t.tx, ty: t.ty, x1: t.x1, y1: t.y1, x2: t.x2, y2: t.y2 }))
        };
        els.stageSvg.setPointerCapture(e.pointerId);
      }
    } else {
      state.selectedIds = [];
      renderAll();
    }
  });

  els.stageSvg.addEventListener('pointermove', (e) => {
    const pt = screenToWorld(e.clientX, e.clientY);
    els.statusCoords.textContent = `X: ${Math.round(pt.x)}, Y: ${Math.round(pt.y)}`;

    if (!interaction) return;

    if (interaction.mode === 'pan') {
      state.view.x = interaction.vx + (e.clientX - interaction.sx);
      state.view.y = interaction.vy + (e.clientY - interaction.sy);
      els.vpGroup.setAttribute('transform', `translate(${state.view.x}, ${state.view.y}) scale(${state.view.scale})`);
      return;
    }

    if (interaction.mode === 'resize') {
      const dx = pt.x - interaction.startPt.x;
      const dy = pt.y - interaction.startPt.y;
      const n = interaction.node;
      if (interaction.kind.includes('e')) n.w = Math.max(18, Math.round(interaction.orig.w + dx));
      if (interaction.kind.includes('s')) n.h = Math.max(6, Math.round(interaction.orig.h + dy));
      renderStage();
      return;
    }

    if (interaction.mode === 'drag') {
      let dx = pt.x - interaction.startPt.x;
      let dy = pt.y - interaction.startPt.y;
      if (!interaction.moved && Math.hypot(dx, dy) > 2) {
        pushHistory();
        interaction.moved = true;
      }
      if (!interaction.moved) return;

      state.guides = [];
      // Smart Guides snap to artboard center X or sibling edges
      if (state.snap && interaction.snapshot.length === 1) {
        const s0 = interaction.snapshot[0];
        if (s0.node.w) {
          const cx = state.doc.artboard.w / 2;
          const curCx = s0.x + dx + s0.node.w / 2;
          if (Math.abs(curCx - cx) < 7) {
            dx = cx - s0.node.w / 2 - s0.x;
            state.guides.push({ x1: cx, y1: 0, x2: cx, y2: state.doc.artboard.h });
          }
          // Snap to 5px grid if no center guide
          if (!state.guides.length) {
            dx = Math.round(dx / 5) * 5;
            dy = Math.round(dy / 5) * 5;
          }
        }
      }

      for (const s of interaction.snapshot) {
        if (s.node.type === 'dimension') {
          s.node.x1 = Math.round(s.x1 + dx); s.node.y1 = Math.round(s.y1 + dy);
          s.node.x2 = Math.round(s.x2 + dx); s.node.y2 = Math.round(s.y2 + dy);
        } else if (s.node.type === 'callout') {
          s.node.x = Math.round(s.x + dx); s.node.y = Math.round(s.y + dy);
          s.node.tx = Math.round(s.tx + dx); s.node.ty = Math.round(s.ty + dy);
        } else {
          s.node.x = Math.round(s.x + dx); s.node.y = Math.round(s.y + dy);
        }
      }
      renderStage();
    }
  });

  function endInteraction(e) {
    if (!interaction) return;
    state.guides = [];
    if (interaction.mode === 'resize' || interaction.moved) renderAll();
    else renderOverlay();
    interaction = null;
    try { els.stageSvg.releasePointerCapture(e.pointerId); } catch {}
  }
  els.stageSvg.addEventListener('pointerup', endInteraction);
  els.stageSvg.addEventListener('pointercancel', endInteraction);

  // Cursor-centered Zoom
  els.stageSvg.addEventListener('wheel', (e) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.1 : 0.91;
    zoomAt(factor, e.clientX, e.clientY);
  }, { passive: false });

  function zoomAt(factor, clientX, clientY) {
    const rect = els.stageSvg.getBoundingClientRect();
    const mx = clientX - rect.left;
    const my = clientY - rect.top;
    const newScale = Math.max(0.35, Math.min(3.5, state.view.scale * factor));
    const ratio = newScale / state.view.scale;
    state.view.x = mx - (mx - state.view.x) * ratio;
    state.view.y = my - (my - state.view.y) * ratio;
    state.view.scale = newScale;
    els.vpGroup.setAttribute('transform', `translate(${state.view.x}, ${state.view.y}) scale(${state.view.scale})`);
    els.statusZoom.textContent = `${Math.round(state.view.scale * 100)}%`;
  }

  function zoomFit() {
    const rect = els.stageSvg.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    let padL = 36, padR = 36, padT = 44, padB = 36;
    if (state.workspace === 'hud') {
      if (!els.workbench.classList.contains('left-collapsed')) padL = 254;
      if (!els.workbench.classList.contains('right-collapsed')) padR = 296;
      padB = 76;
    }
    const availW = Math.max(240, rect.width - padL - padR);
    const availH = Math.max(200, rect.height - padT - padB);
    const sx = availW / state.doc.artboard.w;
    const sy = availH / state.doc.artboard.h;
    state.view.scale = Math.max(0.4, Math.min(1.25, Math.min(sx, sy)));
    state.view.x = Math.round(padL + (availW - state.doc.artboard.w * state.view.scale) / 2);
    state.view.y = Math.round(padT + (availH - state.doc.artboard.h * state.view.scale) / 2);
    renderStage();
    els.statusZoom.textContent = `${Math.round(state.view.scale * 100)}%`;
  }

  // ---------------- 12. Actions & Shortcuts ----------------
  function duplicateSelected() {
    if (!state.selectedIds.length) return;
    pushHistory();
    const nextIds = [];
    for (const id of state.selectedIds) {
      const n = state.doc.nodes.find(i => i.id === id);
      if (!n) continue;
      const cp = clone(n);
      cp.id = uid(n.type.slice(0, 2));
      cp.name = `${n.name} Copy`;
      if (cp.x !== undefined) cp.x += 24;
      if (cp.y !== undefined) cp.y += 14;
      if (cp.tx !== undefined) { cp.tx += 24; cp.ty += 14; }
      if (cp.x1 !== undefined) { cp.x1 += 24; cp.x2 += 24; cp.y1 += 14; cp.y2 += 14; }
      state.doc.nodes.push(cp);
      nextIds.push(cp.id);
    }
    state.selectedIds = nextIds;
    renderAll();
    showToast('已建立獨立副本');
  }

  function deleteSelected() {
    if (!state.selectedIds.length) return;
    pushHistory();
    state.doc.nodes = state.doc.nodes.filter(n => !state.selectedIds.includes(n.id) || n.locked);
    state.selectedIds = [];
    renderAll();
    showToast('已刪除選取物件');
  }

  function setTool(t) {
    state.tool = t;
    document.querySelectorAll('.tool-btn[data-tool]').forEach(b => b.classList.toggle('active', b.dataset.tool === t));
    const names = { select: '選取 (V)', pan: '平移 (H)', trench: '新增溝槽 (T)', layer: '新增材料層 (L)', implant: '新增摻雜區 (D)', arrow: '製程箭頭 (R)', callout: '標註 (M)' };
    els.statusTool.textContent = `工具：${names[t] || t}`;
  }

  function toggleXray(force) {
    state.xray = force !== undefined ? force : !state.xray;
    els.btnXray.classList.toggle('active', state.xray);
    els.xrayBanner.classList.toggle('hidden', !state.xray);
    document.getElementById('modeHint')?.classList.toggle('hidden', state.xray);
    renderStage();
    renderInspector();
  }

  // ---------------- 13. Clean Export (SVG / PNG 2x / JSON) ----------------
  function buildCleanSvgString() {
    const { w, h } = state.doc.artboard;
    const cloneSvg = svgEl('svg', { xmlns: SVG_NS, width: w, height: h, viewBox: `0 0 ${w} ${h}` });
    cloneSvg.appendChild(els.svgDefs.cloneNode(true));
    cloneSvg.appendChild(svgEl('rect', { x: 0, y: 0, width: w, height: h, fill: '#ffffff' }));
    cloneSvg.appendChild(els.structureLayer.cloneNode(true));
    cloneSvg.appendChild(els.annotationLayer.cloneNode(true));
    if (state.showLegend) cloneSvg.appendChild(els.legendLayer.cloneNode(true));
    return new XMLSerializer().serializeToString(cloneSvg);
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportFile(fmt) {
    const base = (state.doc.name || 'profile').replace(/[^\w\-]+/g, '_');
    if (fmt === 'svg') {
      const svgStr = buildCleanSvgString();
      downloadBlob(new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' }), `${base}.svg`);
      showToast(`已匯出純淨向量 ${base}.svg`);
    } else if (fmt === 'png') {
      const svgStr = buildCleanSvgString();
      const img = new Image();
      img.onload = () => {
        const scale = 2;
        const cv = document.createElement('canvas');
        cv.width = state.doc.artboard.w * scale;
        cv.height = state.doc.artboard.h * scale;
        const ctx = cv.getContext('2d');
        ctx.scale(scale, scale);
        ctx.drawImage(img, 0, 0);
        cv.toBlob(b => { downloadBlob(b, `${base}_2x.png`); showToast(`已匯出高解析 ${base}_2x.png`); }, 'image/png');
      };
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgStr);
    } else if (fmt === 'json') {
      const payload = { schemaVersion: '1.0', exportedAt: new Date().toISOString(), pubStyle: state.pubStyle, document: state.doc };
      downloadBlob(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }), `${base}.profile.json`);
      state.dirty = false;
      syncHistoryUI();
      showToast(`已另存專案模型 ${base}.profile.json`);
    }
  }

  // ---------------- 14. Wire Up Controls ----------------
  els.docNameInput.onchange = (e) => { state.doc.name = e.target.value.trim() || 'Untitled'; state.dirty = true; syncHistoryUI(); };

  els.templateSelect.onchange = (e) => {
    const key = e.target.value;
    pushHistory();
    state.doc = clone(templates[key]);
    els.docNameInput.value = state.doc.name;
    state.selectedIds = state.doc.nodes.length ? [state.doc.nodes.find(n => n.type === 'trench')?.id || state.doc.nodes[0].id] : [];
    renderAll();
    zoomFit();
    showToast(`已載入範本：${state.doc.name}`);
  };

  document.querySelectorAll('[data-pub]').forEach(btn => {
    btn.onclick = () => {
      state.pubStyle = btn.dataset.pub;
      document.querySelectorAll('[data-pub]').forEach(b => b.classList.toggle('active', b === btn));
      renderAll();
      showToast(`圖面出版風格已切換為：${btn.textContent}`);
    };
  });

  document.querySelectorAll('[data-ws]').forEach(btn => {
    btn.onclick = () => {
      state.workspace = btn.dataset.ws;
      els.html.setAttribute('data-workspace', state.workspace);
      document.querySelectorAll('[data-ws]').forEach(b => b.classList.toggle('active', b === btn));
      setTimeout(zoomFit, 40);
      showToast(state.workspace === 'hud' ? '已切換至方案 B：畫布優先浮動 HUD' : '已切換至方案 A：精準雙側停駐工作台');
    };
  });

  els.btnTheme.onclick = () => {
    state.theme = state.theme === 'slate' ? 'obsidian' : 'slate';
    els.html.setAttribute('data-theme', state.theme);
    showToast(state.theme === 'obsidian' ? '介面切換為 Obsidian 深色主題（圖紙維持輸出原色）' : '介面切換為 Slate 淺色主題');
  };

  els.btnUndo.onclick = undo;
  els.btnRedo.onclick = redo;
  els.btnXray.onclick = () => toggleXray();

  document.querySelectorAll('.tool-btn[data-tool]').forEach(b => b.onclick = () => setTool(b.dataset.tool));
  document.getElementById('btnQuickInsert').onclick = () => {
    els.libraryDrawer.classList.toggle('hidden');
    if (!els.libraryDrawer.classList.contains('hidden')) { renderLibrary(); els.libSearch.focus(); }
  };
  document.getElementById('btnCloseLibrary').onclick = () => els.libraryDrawer.classList.add('hidden');

  document.getElementById('btnToggleLeft').onclick = () => { els.workbench.classList.toggle('left-collapsed'); setTimeout(zoomFit, 40); };
  document.getElementById('btnFloatLeft').onclick = () => { els.workbench.classList.toggle('left-collapsed'); setTimeout(zoomFit, 40); };
  document.getElementById('btnToggleRight').onclick = () => { els.workbench.classList.toggle('right-collapsed'); setTimeout(zoomFit, 40); };
  document.getElementById('btnFloatRight').onclick = () => { els.workbench.classList.toggle('right-collapsed'); setTimeout(zoomFit, 40); };

  els.treeSearch.oninput = (e) => { state.treeQuery = e.target.value; renderTree(); };
  els.libSearch.oninput = (e) => { state.libQuery = e.target.value; renderLibrary(); };

  els.btnExportMenu.onclick = (e) => { e.stopPropagation(); els.exportDropdown.classList.toggle('hidden'); };
  document.querySelectorAll('[data-export]').forEach(b => b.onclick = () => { els.exportDropdown.classList.add('hidden'); exportFile(b.dataset.export); });
  els.importJsonInput.onchange = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (!parsed?.document?.nodes || !Array.isArray(parsed.document.nodes)) throw new Error('格式無效');
        pushHistory();
        state.doc = parsed.document;
        els.docNameInput.value = state.doc.name || 'Imported';
        state.selectedIds = [];
        renderAll();
        zoomFit();
        showToast('已成功匯入專案模型');
      } catch {
        showToast('匯入失敗：JSON 結構不正確，已保留原圖');
      }
    };
    reader.readAsText(f);
    e.target.value = '';
  };

  els.chkSnap.onchange = (e) => { state.snap = e.target.checked; };
  els.chkGrid.onchange = (e) => { state.showGrid = e.target.checked; renderStage(); };
  els.chkLegend.onchange = (e) => { state.showLegend = e.target.checked; renderStage(); };
  document.getElementById('btnZoomIn').onclick = () => { const r = els.stageSvg.getBoundingClientRect(); zoomAt(1.18, r.left + r.width / 2, r.top + r.height / 2); };
  document.getElementById('btnZoomOut').onclick = () => { const r = els.stageSvg.getBoundingClientRect(); zoomAt(0.84, r.left + r.width / 2, r.top + r.height / 2); };
  document.getElementById('btnZoomFit').onclick = zoomFit;

  // Global keyboard shortcuts (guarded against input fields!)
  window.addEventListener('keydown', (e) => {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (e.code === 'Space') { spaceDown = true; els.stageSvg.style.cursor = 'grab'; e.preventDefault(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') { e.preventDefault(); duplicateSelected(); }
    else if (e.shiftKey && e.key.toLowerCase() === 'a') { e.preventDefault(); document.getElementById('btnQuickInsert').click(); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSelected(); }
    else if (e.key === 'Escape') { els.libraryDrawer.classList.add('hidden'); state.selectedIds = []; renderAll(); }
    else if (e.key.toLowerCase() === 'v') setTool('select');
    else if (e.key.toLowerCase() === 'h') setTool('pan');
    else if (e.key.toLowerCase() === 't') setTool('trench');
    else if (e.key.toLowerCase() === 'l') setTool('layer');
    else if (e.key.toLowerCase() === 'd') setTool('implant');
    else if (e.key.toLowerCase() === 'r') setTool('arrow');
    else if (e.key.toLowerCase() === 'm') setTool('callout');
    else if (e.key.toLowerCase() === 'x') toggleXray();
    else if (e.key === '0') zoomFit();
    else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key) && state.selectedIds.length) {
      e.preventDefault();
      const step = e.shiftKey ? 10 : 1;
      const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
      const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
      for (const id of state.selectedIds) {
        const n = state.doc.nodes.find(i => i.id === id);
        if (n && !n.locked && n.x !== undefined) { n.x += dx; n.y += dy; }
      }
      renderStage();
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') { spaceDown = false; els.stageSvg.style.cursor = ''; }
  });
  window.addEventListener('resize', zoomFit);

  // ---------------- 15. Boot (with optional URL state params for QA/sharing) ----------------
  const params = new URLSearchParams(location.search);
  if (params.get('tpl') && templates[params.get('tpl')]) {
    state.doc = clone(templates[params.get('tpl')]);
    els.templateSelect.value = params.get('tpl');
    els.docNameInput.value = state.doc.name;
    state.selectedIds = state.doc.nodes.length ? [state.doc.nodes.find(n => n.type === 'trench')?.id || state.doc.nodes[0].id] : [];
  }
  if (params.get('pub') && ['corporate', 'ieee', 'cad'].includes(params.get('pub'))) {
    state.pubStyle = params.get('pub');
    document.querySelectorAll('[data-pub]').forEach(b => b.classList.toggle('active', b.dataset.pub === state.pubStyle));
  }
  if (params.get('ws') && ['dock', 'hud'].includes(params.get('ws'))) {
    state.workspace = params.get('ws');
    els.html.setAttribute('data-workspace', state.workspace);
    document.querySelectorAll('[data-ws]').forEach(b => b.classList.toggle('active', b.dataset.ws === state.workspace));
  }
  if (params.get('theme') && ['slate', 'obsidian'].includes(params.get('theme'))) {
    state.theme = params.get('theme');
    els.html.setAttribute('data-theme', state.theme);
  }
  if (params.get('xray') === '1') {
    state.xray = true;
    els.btnXray.classList.add('active');
    els.xrayBanner.classList.remove('hidden');
    document.getElementById('modeHint')?.classList.add('hidden');
  }
  if (params.get('lib') === '1') {
    els.libraryDrawer.classList.remove('hidden');
  }

  renderLibrary();
  renderAll();
  requestAnimationFrame(zoomFit);
})();
