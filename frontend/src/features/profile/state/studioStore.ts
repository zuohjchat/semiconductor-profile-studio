import { semState } from './sem'
import { computed, reactive, ref } from 'vue'
import { generateAutoDimensionCandidates, type AutoDimensionPreview } from '../annotations/autoDimension'
import { ProfileCommandBus, deepClone, getActiveArtboard, nextUid } from '../commands/bus'
import type { CommandResult, DispatchOptions, SemanticCommand } from '../commands/types'
import { createTemplateDocument, type TemplateKey } from '../document/templates'
import type { ProfileDocument, ProfileNode } from '../document/types'
import { serializeDocument, validateDocument } from '../document/validator'
import { buildBasicShapeAnchors, type BasicShapeKind } from '../geometry/primitives'
import type { GuideLine } from '../geometry/smartGuides'
import type { Point2D } from '../geometry/types'

export type StudioTool =
  | 'select'
  | 'node'
  | 'pan'
  | 'shape'
  | 'eyedropper'
  | 'trench'
  | 'branch'
  | 'layer'
  | 'implant'
  | 'pen'
  | 'arrow'
  | 'callout'
  | 'calibrate'

export type WorkspaceMode = 'dock' | 'hud'
export type UiTheme = 'slate' | 'obsidian'
export type TreeViewMode = 'category' | 'zorder'
export type TraceCompareMode = 'overlay' | 'split' | 'flash'

export const BASIC_SHAPE_META: Record<BasicShapeKind, { label: string; glyph: string }> = {
  rect: { label: '矩形 (Rectangle)', glyph: '▭' },
  roundedRect: { label: '圓角矩形', glyph: '▢' },
  circle: { label: '圓形 (Circle)', glyph: '◯' },
  ellipse: { label: '橢圓 (Ellipse)', glyph: '⬭' },
  trapezoid: { label: '梯形 (Trapezoid)', glyph: '⏢' },
  triangle: { label: '三角形 (Triangle)', glyph: '△' },
  polygon: { label: '正六邊形', glyph: '⬡' },
  line: { label: '直線 / 折線', glyph: '╱' },
}

export const TOOL_META: Record<StudioTool, { label: string; short: string; key: string; hint: string; create?: boolean }> = {
  select:     { label: '選取與直接操作', short: '選取', key: 'V', hint: '點擊物件選取 · 拖曳橘色控制點調整幾何 · 滾輪縮放 · 空白鍵平移 · Ctrl+K 指令面板' },
  node:       { label: '節點 / 曲線編輯', short: '節點', key: 'A', hint: '點擊自由路徑拖曳節點與 Bézier 控制柄 · 按 Esc 還原拖曳' },
  pan:        { label: '平移畫布', short: '平移', key: 'H', hint: '按住左鍵拖曳平移畫布 · 滾輪以游標為中心縮放' },
  shape:      { label: '基本幾何形狀', short: '形狀', key: 'U', hint: '請在畫布上點擊放置基本幾何形狀，按 Esc 取消', create: true },
  eyedropper: { label: '樣式吸管工具', short: '吸管', key: 'I', hint: '點擊畫布上任一物件吸取材料並套用至已選物件，按 Esc 取消' },
  trench:     { label: '建立 U/V/斜壁溝槽', short: '溝槽', key: 'T', hint: '請在畫布上點擊放置「U-Trench 溝槽」，按 Esc 取消', create: true },
  branch:     { label: '建立斜向 Branch 分支', short: '分支', key: 'B', hint: '請在畫布上點擊放置「斜向 Branch 分支」，按 Esc 取消', create: true },
  layer:      { label: '建立 EPI / 疊層材料', short: '疊層', key: 'L', hint: '請在畫布上點擊放置「EPI 材料疊層」，按 Esc 取消', create: true },
  implant:    { label: '建立摻雜 / 屏蔽區', short: '摻雜', key: 'D', hint: '請在畫布上點擊放置「P⁺ 屏蔽植入區」，按 Esc 取消', create: true },
  pen:        { label: '自由多邊形 / Bézier 鋼筆', short: '鋼筆', key: 'P', hint: '點擊新增錨點，拖曳拉出 Bézier 控制柄 · 雙擊或按 Enter 封閉完成 · Esc 取消', create: true },
  arrow:      { label: '建立製程箭頭組', short: '箭頭', key: 'R', hint: '請在畫布上點擊放置「製程箭頭組」，按 Esc 取消', create: true },
  callout:    { label: '建立工程標註引線', short: '標註', key: 'M', hint: '請在畫布上點擊放置「工程引線標註」，按 Esc 取消', create: true },
  calibrate:  { label: '兩點比例校正', short: '校正', key: 'K', hint: '請依序在參考底圖上點擊兩個已知距離的端點進行比例校正，按 Esc 取消', create: true },
}

export function createBasicShapeNode(kind: BasicShapeKind, cx: number, cy: number): ProfileNode {
  const { anchors, closed, strokeOnly } = buildBasicShapeAnchors(kind, Math.round(cx), Math.round(cy))
  return {
    id: nextUid('shp'),
    type: 'path',
    name: BASIC_SHAPE_META[kind].label,
    anchors,
    closed,
    strokeOnly,
    mat: 'oxide',
    visible: true,
    locked: false,
    roleTag: 'Basic Shape',
  }
}

export function createNodeFromTool(tool: StudioTool, cx: number, cy: number, shapeKind: BasicShapeKind = 'rect'): ProfileNode | null {
  const x = Math.round(cx)
  const y = Math.round(cy)
  if (tool === 'shape') {
    return createBasicShapeNode(shapeKind, x, y)
  }
  if (tool === 'trench') {
    return {
      id: nextUid('tr'), type: 'trench', name: 'New Gate Trench',
      x: x - 55, y: Math.max(40, y - 70), w: 110, h: 145,
      taper: 6, radius: 14, oxideThick: 12, bottomEtch: false, splitPoly: false,
      oxideMat: 'oxide', fillMat: 'poly_n', lowerFillMat: 'poly_p', fillHeightRatio: 0.9,
      visible: true, locked: false, roleTag: 'Custom',
    }
  }
  if (tool === 'branch') {
    return {
      id: nextUid('br'), type: 'branch', name: 'Side Branch',
      originX: x, originY: y, angleDeg: 35, length: 78, entryW: 26, tipW: 16,
      lockMode: 'fixed_length', oxideThick: 6, oxideMat: 'oxide', fillMat: 'poly_n',
      visible: true, locked: false, roleTag: 'Branch',
    }
  }
  if (tool === 'layer') {
    return {
      id: nextUid('ly'), type: 'layer', name: 'New Epi Layer',
      x: 90, y: Math.max(40, y - 18), w: 560, h: 36,
      mat: 'csl', label: 'New EPI Layer', thin: false, visible: true, locked: false, roleTag: 'EPI',
    }
  }
  if (tool === 'implant') {
    return {
      id: nextUid('im'), type: 'implant', name: 'P⁺ Shielding',
      x: x - 58, y: y - 16, w: 116, h: 32, radius: 10,
      mat: 'p_shield', label: 'P⁺ Shield', visible: true, locked: false, roleTag: 'Implant',
    }
  }
  if (tool === 'arrow') {
    return {
      id: nextUid('ar'), type: 'arrowGroup', name: 'RIE Etch Arrows',
      x: x - 36, y: y - 22, w: 72, h: 44, count: 4, label: 'RIE-ICP', visible: true, locked: false,
    }
  }
  if (tool === 'callout') {
    return {
      id: nextUid('ca'), type: 'callout', name: 'Engineering Callout',
      x, y, tx: x + 88, ty: y - 28, text: 't_ox = 50 nm', visible: true, locked: false,
    }
  }
  return null
}

export function createNodeFromPreset(presetId: string, cx: number, cy: number): ProfileNode {
  const x = Math.round(cx)
  const y = Math.round(cy)
  if (presetId === 'lib_vtrench') {
    return {
      id: nextUid('tr'), type: 'trench', name: 'V-Trench', x: x - 55, y: Math.max(50, y - 70), w: 110, h: 140,
      taper: 36, radius: 6, oxideThick: 10, bottomEtch: false, splitPoly: false,
      oxideMat: 'oxide', fillMat: 'poly_n', lowerFillMat: 'poly_p', fillHeightRatio: 0.86,
      visible: true, locked: false, roleTag: 'V-Trench',
    }
  }
  if (presetId === 'lib_split') {
    return {
      id: nextUid('tr'), type: 'trench', name: 'Split-Gate Trench', x: x - 55, y: Math.max(50, y - 90), w: 110, h: 185,
      taper: 5, radius: 16, oxideThick: 13, bottomEtch: false, splitPoly: true,
      oxideMat: 'oxide', fillMat: 'poly_n', lowerFillMat: 'poly_p', fillHeightRatio: 0.9,
      visible: true, locked: false, roleTag: 'Split-Gate',
    }
  }
  if (presetId === 'lib_stepped') {
    return {
      id: nextUid('tr'), type: 'trench', name: 'Stepped Oxide Trench', x: x - 58, y: Math.max(50, y - 90), w: 116, h: 180,
      taper: 4, radius: 8, oxideThick: 11, bottomEtch: false, splitPoly: false,
      stepped: { depthRatio: 0.48, inset: 14 },
      oxideMat: 'oxide', fillMat: 'poly_n', lowerFillMat: 'poly_p', fillHeightRatio: 0.92,
      visible: true, locked: false, roleTag: 'Stepped',
    }
  }
  if (presetId === 'lib_branch') return createNodeFromTool('branch', x, y)!
  if (presetId === 'lib_layer') return createNodeFromTool('layer', x, y)!
  if (presetId === 'lib_thin') {
    return {
      id: nextUid('ly'), type: 'layer', name: '15nm Thin Barrier', x: 90, y: Math.max(60, y), w: 560, h: 7,
      mat: 'algan', label: '15nm Barrier', thin: true, physicalSpec: '15 nm', visible: true, locked: false, roleTag: 'Thin Film',
    }
  }
  if (presetId === 'lib_implant') return createNodeFromTool('implant', x, y)!
  if (presetId === 'lib_arrow') return createNodeFromTool('arrow', x, y)!
  if (presetId === 'lib_callout') return createNodeFromTool('callout', x, y)!
  if (presetId === 'lib_dimension') {
    return {
      id: nextUid('dm'), type: 'dimension', name: 'Dimension Line',
      x1: x - 110, y1: y, x2: x + 110, y2: y, label: 'Pitch = 2.5 μm', visible: true, locked: false,
    }
  }
  if (presetId === 'lib_inset') {
    return {
      id: nextUid('in'), type: 'insetZoom', name: '局部放大鏡 (Inset)',
      x: x - 34, y: y - 24, w: 68, h: 48,
      viewX: Math.min(540, x + 90), viewY: Math.max(40, y - 90), viewW: 150, viewH: 106,
      zoom: 2.2, label: 'Detail A (2.2×)', visible: true, locked: false, roleTag: 'Inset',
    }
  }
  if (presetId === 'lib_breakline') {
    return {
      id: nextUid('bk'), type: 'breakLine', name: '斷裂省略線',
      x1: x - 110, y1: y, x2: x + 110, y2: y,
      orientation: 'horizontal', amplitude: 8, visible: true, locked: false, roleTag: 'Break',
    }
  }
  if (presetId === 'lib_sectionline') {
    return {
      id: nextUid('sc'), type: 'sectionLine', name: "切面線 B–B'",
      x1: x - 130, y1: y, x2: x + 130, y2: y,
      label: "B–B'", kind: 'section', visible: true, locked: false, roleTag: 'Section',
    }
  }
  const shapeMap: Record<string, BasicShapeKind> = {
    lib_rect: 'rect', lib_rrect: 'roundedRect', lib_circle: 'circle', lib_ellipse: 'ellipse',
    lib_trapezoid: 'trapezoid', lib_triangle: 'triangle', lib_polygon: 'polygon', lib_line: 'line',
  }
  if (shapeMap[presetId]) return createBasicShapeNode(shapeMap[presetId], x, y)
  return createNodeFromTool('trench', x, y)!
}

export function createStudioStore() {
  const initialTemplate: TemplateKey = 'dtmos'
  const bus = new ProfileCommandBus(createTemplateDocument(initialTemplate))
  const version = ref(0)
  const docEpoch = ref(0)

  const ui = reactive({
    templateKey: initialTemplate as TemplateKey,
    tool: 'select' as StudioTool,
    activeShape: 'rect' as BasicShapeKind,
    sampledMat: null as string | null,
    workspace: 'dock' as WorkspaceMode,
    theme: 'slate' as UiTheme,
    leftTab: 'tree' as 'tree' | 'dimLayers',
    treeViewMode: 'category' as TreeViewMode,
    autoDimOpen: false,
    autoDimPreview: null as AutoDimensionPreview | null,
    autoDimSelectedKeys: [] as string[],
    dimSoloRestore: null as Record<string, boolean> | null,
    compareMode: false,
    traceCompareMode: 'overlay' as TraceCompareMode,
    splitRatio: 0.5,
    flashShowRef: false,
    sem: semState(),
    calibratePoints: [] as Point2D[],
    commandPaletteOpen: false,
    contextMenu: { open: false, x: 0, y: 0, nodeId: null as string | null },
    showRailLabels: false,
    leftCollapsed: false,
    rightCollapsed: false,
    libraryOpen: false,
    xray: false,
    snap: true,
    showGrid: true,
    showLegend: true,
    selectedIds: ['gate_tr'] as string[],
    editingGroupId: null as string | null,
    view: { x: 40, y: 20, scale: 1 },
    cursorWorld: { x: 0, y: 0 } as Point2D,
    pointerInCanvas: false,
    guides: [] as GuideLine[],
    toast: '',
    toastTone: 'info' as 'info' | 'warn' | 'error',
  })

  let toastTimer: ReturnType<typeof setTimeout> | undefined
  function showToast(msg: string, tone: 'info' | 'warn' | 'error' = 'info') {
    ui.toast = msg
    ui.toastTone = tone
    if (toastTimer) clearTimeout(toastTimer)
    toastTimer = setTimeout(() => { ui.toast = '' }, 2800)
  }

  const doc = computed<ProfileDocument>(() => {
    void version.value
    return bus.getDocument()
  })

  const activeArtboard = computed(() => getActiveArtboard(doc.value))
  const activeNodes = computed<ProfileNode[]>(() =>
    activeArtboard.value.nodeIds.map((id) => doc.value.nodes[id]).filter(Boolean),
  )
  const canUndo = computed(() => { void version.value; return bus.canUndo() })
  const canRedo = computed(() => { void version.value; return bus.canRedo() })
  const isDirty = computed(() => { void version.value; return bus.isDirty() })

  function dispatch(cmd: SemanticCommand, opts?: DispatchOptions): CommandResult {
    const res = bus.dispatch(cmd, opts)
    if (!res.ok) {
      showToast(res.reason, 'error')
      return res
    }
    version.value++
    const createdNodeIds = (res.createdIds ?? []).filter((id) => Boolean(bus.getDocument().nodes[id]))
    if (createdNodeIds.length && cmd.type !== 'doc.create_artboard' && cmd.type !== 'component.save') {
      ui.selectedIds = createdNodeIds
    }
    if (cmd.type === 'node.delete') {
      ui.selectedIds = ui.selectedIds.filter((id) => Boolean(bus.getDocument().nodes[id]))
    }
    return res
  }

  function dispatchBatch(cmds: SemanticCommand[], opts?: DispatchOptions): CommandResult {
    const res = bus.dispatchBatch(cmds, opts)
    if (!res.ok) {
      showToast(res.reason, 'error')
      return res
    }
    version.value++
    return res
  }

  function undo() {
    if (!bus.undo()) return
    version.value++
    ui.selectedIds = ui.selectedIds.filter((id) => Boolean(bus.getDocument().nodes[id]))
    showToast('已復原上一步')
  }

  function redo() {
    if (!bus.redo()) return
    version.value++
    showToast('已重做')
  }

  function loadTemplate(key: TemplateKey) {
    ui.templateKey = key
    const next = createTemplateDocument(key)
    bus.replaceDocument(next, false)
    version.value++
    docEpoch.value++
    ui.selectedIds = key === 'dtmos' ? ['gate_tr'] : key === 'splitgate' ? ['sg_t2'] : []
    ui.editingGroupId = null
    showToast(`已載入：${next.name}`)
  }

  function importJsonText(text: string): boolean {
    try {
      const parsed = JSON.parse(text)
      const res = validateDocument(parsed)
      if (!res.ok || !res.document) {
        showToast(`匯入失敗：${res.errors.join('；')}`, 'error')
        return false
      }
      bus.replaceDocument(res.document, false)
      version.value++
      docEpoch.value++
      ui.selectedIds = []
      showToast(res.warnings[0] ?? `已載入專案檔：${res.document.name}`)
      return true
    } catch {
      showToast('檔案不是有效的 JSON / .sprofile 格式，已保留目前畫布', 'error')
      return false
    }
  }

  function exportSprofileText(): string {
    // Exporting a local .sprofile copy must NOT clear server dirty state (HD-08 / acceptance 2.1)
    return serializeDocument(bus.getDocument())
  }

  function markSaved() {
    bus.markSaved()
    version.value++
  }

  function loadDocument(nextDoc: ProfileDocument, dirty = false) {
    bus.replaceDocument(nextDoc, dirty)
    version.value++
    docEpoch.value++
    ui.selectedIds = []
    ui.editingGroupId = null
  }

  function applySavedDocument(nextDoc: ProfileDocument) {
    bus.applySavedDocument(nextDoc)
    version.value++
    ui.selectedIds = []
    ui.editingGroupId = null
  }

  function setTheme(theme: UiTheme) {
    ui.theme = theme
    document.documentElement.dataset.theme = theme
  }

  function setWorkspace(mode: WorkspaceMode) {
    ui.workspace = mode
    showToast(mode === 'dock' ? '已切換至方案 A：精準停駐工作台' : '已切換至方案 B：畫布優先浮動 HUD')
  }

  function setTool(tool: StudioTool) {
    if (tool !== 'calibrate') {
      ui.calibratePoints = []
      ui.sem = semState()
    }
    ui.tool = tool
    if (TOOL_META[tool].create) {
      ui.libraryOpen = false
    }
  }

  function openAutoDimPreview() {
    const preview = generateAutoDimensionCandidates(doc.value, {
      artboardId: activeArtboard.value.id,
      selectedIds: [...ui.selectedIds],
      includeMissingSpec: true,
    })
    ui.autoDimPreview = preview
    ui.autoDimSelectedKeys = preview.candidates.filter((c) => c.state === 'new').map((c) => c.autoKey)
    ui.autoDimOpen = true
  }

  function closeAutoDimPreview() {
    ui.autoDimOpen = false
    ui.autoDimPreview = null
    ui.autoDimSelectedKeys = []
  }

  function setFlowView(patch: {
    sectionId?: string
    variantId?: string
    stepId?: string
    viewPhase?: 'after' | 'before' | 'delta'
  }): boolean {
    if (!bus.setFlowView(patch)) return false
    version.value++
    ui.selectedIds = ui.selectedIds.filter((id) => Boolean(bus.getDocument().nodes[id]))
    closeAutoDimPreview()
    return true
  }

  function switchArtboard(id: string) {
    if (!bus.setActiveArtboard(id)) return
    version.value++
    ui.selectedIds = []
    closeAutoDimPreview()
  }

  function resetAll() {
    loadTemplate('dtmos')
    ui.guides = []
    ui.tool = 'select'
  }

  return {
    ui,
    doc,
    docEpoch,
    activeArtboard,
    activeNodes,
    canUndo,
    canRedo,
    isDirty,
    dispatch,
    dispatchBatch,
    undo,
    redo,
    loadTemplate,
    loadDocument,
    applySavedDocument,
    importJsonText,
    exportSprofileText,
    markSaved,
    setTheme,
    setWorkspace,
    setTool,
    openAutoDimPreview,
    closeAutoDimPreview,
    switchArtboard,
    setFlowView,
    showToast,
    resetAll,
  }
}

export type StudioStore = ReturnType<typeof createStudioStore>
