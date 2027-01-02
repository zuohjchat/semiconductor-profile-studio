import type { ProfileDocument, ProfileNode } from '../document/types'
import { validateDocument } from '../document/validator'
import { MATERIALS } from '../materials/catalog'
import { validateNodeGeometry } from './operations'
import type { CommandError, SemanticCommand } from './types'

const lengths = new Set(['x','y','w','h','tx','ty','x1','y1','x2','y2','labelX','labelY','radius','oxideThick','taper','length','originX','originY','entryW','tipW'])
const materials = new Set(['mat','oxideMat','fillMat','lowerFillMat'])
const textFields = new Set(['text','label','displayName','dimNumber'])
const flags = new Set(['bottomEtch','splitPoly','showName','manualLabelPos'])
const specAliases: Record<string,string[]> = {
  h: ['depth','height','thickness'], w: ['width'], oxideThick: ['oxideThickness','thickness','tox'],
}

function validValue(k: string, v: unknown): boolean {
  if (materials.has(k)) return typeof v === 'string' && Object.hasOwn(MATERIALS, v)
  if (textFields.has(k)) return typeof v === 'string' && v.length <= 512
  if (flags.has(k)) return typeof v === 'boolean'
  if (typeof v !== 'number' || !Number.isFinite(v) || Math.abs(v) > 1e6) return false
  if (k === 'fillHeightRatio') return v >= 0 && v <= 1
  if (k === 'angleDeg') return Math.abs(v) <= 360
  if (['h','w','length','entryW','tipW'].includes(k)) return v > 0
  if (['radius','oxideThick'].includes(k)) return v >= 0
  return lengths.has(k)
}

function validPoint(v: unknown): boolean {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false
  const rec = v as Record<string, unknown>
  return Object.keys(rec).every(k => k === 'x' || k === 'y') &&
    typeof rec.x === 'number' && Number.isFinite(rec.x) && Math.abs(rec.x) <= 1e6 &&
    typeof rec.y === 'number' && Number.isFinite(rec.y) && Math.abs(rec.y) <= 1e6
}

function validAnchor(v: unknown): boolean {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false
  const rec = v as Record<string, unknown>
  const allowed = new Set(['x', 'y', 'inHandle', 'outHandle', 'smooth'])
  if (!Object.keys(rec).every(k => allowed.has(k))) return false
  if (typeof rec.x !== 'number' || !Number.isFinite(rec.x) || Math.abs(rec.x) > 1e6) return false
  if (typeof rec.y !== 'number' || !Number.isFinite(rec.y) || Math.abs(rec.y) > 1e6) return false
  if (rec.smooth !== undefined && typeof rec.smooth !== 'boolean') return false
  if (rec.inHandle !== undefined && !validPoint(rec.inHandle)) return false
  if (rec.outHandle !== undefined && !validPoint(rec.outHandle)) return false
  return true
}

function checkAiPathAdd(n: ProfileNode): string | undefined {
  if (n.type !== 'path') return '新物件缺少參數或含未授權欄位'
  const allowed = new Set(['id', 'type', 'name', 'visible', 'locked', 'provenance', 'anchors', 'closed', 'mat', 'strokeOnly', 'label', 'roleTag'])
  if (Object.keys(n).some(k => !allowed.has(k))) return '新物件缺少參數或含未授權欄位'
  if (!Array.isArray(n.anchors) || n.anchors.length < 2 || n.anchors.length > 256 || !n.anchors.every(validAnchor)) return '自由路徑需包含 2–256 個有效錨點'
  if (typeof n.closed !== 'boolean' || !validValue('mat', n.mat)) return '自由路徑缺少閉合設定或有效材料'
  if (n.strokeOnly !== undefined && typeof n.strokeOnly !== 'boolean') return '無效的線條模式設定'
  if (n.label !== undefined && (typeof n.label !== 'string' || n.label.length > 512)) return '無效的路徑標註文字'
  if (n.roleTag !== undefined && (typeof n.roleTag !== 'string' || n.roleTag.length > 80)) return '無效的角色標籤'
}

function checkAiBoolean(doc: ProfileDocument, ab: ProfileDocument['artboards'][number], cmd: Extract<SemanticCommand, { type: 'node.boolean' }>): string | undefined {
  if (!['union', 'subtract', 'intersect', 'exclude'].includes(cmd.op)) return '不支援的布林運算類型'
  if (!Array.isArray(cmd.ids) || cmd.ids.length < 2 || cmd.ids.length > 32 || new Set(cmd.ids).size !== cmd.ids.length) return '布林運算需指定 2–32 個不重複節點'
  for (const id of cmd.ids) {
    const n = doc.nodes[id]
    if (!n || !ab.nodeIds.includes(id) || doc.artboards.some(a => a !== ab && a.nodeIds.includes(id))) return '布林目標不在目前畫板或跨畫板共用'
    if (n.locked || n.moduleRef || n.provenance?.lockedByUser || n.provenance?.source !== 'ai_candidate') return 'AI 布林運算僅限操作目前畫板中未鎖定的 ai_candidate 物件'
    if (doc.bindings.some(b => !b.detached && (b.sourceId === id || b.targetId === id))) return '請先確認結構依附再進行布林運算'
  }
}

const required: Record<string, string> = {
  layer: 'x y w h mat label',
  trench: 'x y w h radius taper oxideThick bottomEtch splitPoly oxideMat fillMat lowerFillMat fillHeightRatio',
  implant: 'x y w h radius mat label',
  callout: 'x y tx ty text',
  dimension: 'x1 x2 y1 y2 label',
}

export function aiRestriction(doc: ProfileDocument, cmd: SemanticCommand): string | undefined {
  const ab = doc.artboards.find(a => a.id === doc.activeArtboardId)
  if (!ab) return '請確認目前畫板'
  if (cmd.type === 'node.update') {
    const n = doc.nodes[cmd.id]
    if (!n || !ab.nodeIds.includes(n.id) || doc.artboards.some(a => a !== ab && a.nodeIds.includes(n.id))) return '目標不在目前畫板或跨畫板共用'
    if (n.locked || !cmd.patch || !Object.keys(cmd.patch).length) return '目標已鎖定或未指定變更'
    const ancestors = new Set<string>()
    let parent = n.parentId
    while (parent) {
      const p: ProfileNode = doc.nodes[parent]
      if (ancestors.has(parent) || !p || p.locked || p.provenance?.lockedByUser ||
        !['ai_candidate', 'synthetic_template'].includes(p.provenance?.source ?? 'synthetic_template')) return '所屬群組已鎖定或無效'
      ancestors.add(parent)
      parent = p.parentId
    }
    for (const [k,v] of Object.entries(cmd.patch)) {
      if (!Object.hasOwn(n,k) || typeof Reflect.get(n,k) !== typeof v || !validValue(k,v)) return '不支援此欄位、型別或數值'
      for (const key of [k, ...(specAliases[k] ?? [])]) {
        const spec = n.specs?.[key]
        if (spec?.sharedVarId) {
          const shared = Object.values(doc.nodes).filter(node => Object.values(node.specs ?? {}).some(s => s.sharedVarId === spec.sharedVarId))
          return '共用規格影響 ' + shared.map(node => node.name + '(' + node.id + ')').join('、') + '，請先手動解除引用'
        }
        if (spec) return '已有工程規格 ' + key + '，請在規格面板確認後修改'
      }
      if (n.type === 'layer' && k === 'h' && n.physicalSpec) return '已有工程層厚，請先確認規格'
      if (n.type === 'branch' && n.lockMode !== 'free' && ['angleDeg','length','originX','originY'].includes(k)) return '請先確認分支鎖定模式'
      if (k === 'radius' && n.type === 'trench' && n.stepped) return '階梯溝槽暫不支援此圓角'
      if (k === 'radius' && n.type === 'trench' && typeof v === 'number' && v > Math.min((n.w - 2 * n.taper) * 0.48, n.h * 0.45)) {
        return '底角半徑超過目前溝槽幾何上限，請縮小半徑'
      }
      if (n.type === 'dimension' && k === 'label' && n.autoSync !== false && n.targetParam) return '尺寸文字會跟隨工程值，請先解除同步'
      if (lengths.has(k) && (doc.bindings.some(b => !b.detached && [b.sourceId,b.targetId].includes(n.id)) ||
          (n.type === 'branch' && n.attachTrenchId) || Object.values(doc.nodes).some(child => child.type === 'branch' && child.attachTrenchId === n.id))) {
        return '請先確認結構依附，避免單獨移動造成錯位'
      }
    }
    return
  }
  if (cmd.type === 'node.add') {
    const n = cmd.node
    if (!n || typeof n.id !== 'string' || !n.id || n.id in Object.prototype || typeof n.name !== 'string' ||
      n.locked !== false || typeof n.visible !== 'boolean' ||
      (cmd.artboardId !== undefined && cmd.artboardId !== ab.id)) return '只允許在目前畫板新增可編輯的結構或標註'
    if (n.type === 'path') return checkAiPathAdd(n)
    if (!Object.hasOwn(required, n.type)) return '只允許在目前畫板新增可編輯的結構或標註'
    const fields = required[n.type].split(' ')
    const extraDimKeys = n.type === 'dimension'
      ? ['targetNodeId','secondaryTargetNodeId','targetParam','featureKind','location','autoSync','dimNumber','dimGroupId','labelX','labelY','displayName','showName','precision','status','statusReason','autoKey']
      : []
    if (fields.some(k => !validValue(k, Reflect.get(n,k))) ||
      Object.keys(n).some(k => !fields.includes(k) && !extraDimKeys.includes(k) && !['id','type','name','visible','locked','thin','provenance','roleTag'].includes(k)) ||
      (n.type === 'layer' && typeof n.thin !== 'boolean')) return '新物件缺少參數或含未授權欄位'
    return
  }
  if (cmd.type === 'node.boolean') return checkAiBoolean(doc, ab, cmd)
  if (cmd.type === 'trench.remove_film_region') {
    const n = doc.nodes[cmd.id]
    if (!n || n.type !== 'trench' || !ab.nodeIds.includes(n.id) || doc.artboards.some(a => a !== ab && a.nodeIds.includes(n.id))) return '目標溝槽不在目前畫板'
    if (n.locked || n.provenance?.lockedByUser || n.provenance?.source !== 'ai_candidate') return 'AI 僅可調整 ai_candidate 溝槽底膜'
    if (!['bottom', 'restore_bottom'].includes(cmd.region)) return '不支援的去膜區域'
    return
  }
  if (cmd.type === 'doc.create_artboard') {
    if (typeof cmd.name !== 'string' || !cmd.name.trim() || cmd.name.length > 120 || doc.artboards.length >= 20) return '無效的畫板名稱或超過 20 張上限'
    if (cmd.copyFromId !== undefined && !doc.artboards.some(a => a.id === cmd.copyFromId)) return '找不到要複製的來源畫板'
    if (cmd.scaleMode !== undefined && !['schematic', 'calibrated', 'engineering_schematic'].includes(cmd.scaleMode)) return '無效的比例模式'
    return
  }
  if (cmd.type === 'spec.set') {
    const n = doc.nodes[cmd.nodeId]
    const s = cmd.spec
    if (!n || !ab.nodeIds.includes(n.id) || n.locked || n.parentId || n.specs?.[cmd.paramKey] ||
      (n.type === 'layer' && n.physicalSpec && cmd.paramKey === 'thickness') ||
      doc.artboards.some(a => a !== ab && a.nodeIds.includes(n.id)) ||
      !['depth','width','height','thickness','oxideThick','length','radius'].includes(cmd.paramKey) ||
      !s || !['nm','um','A'].includes(s.unit) || Object.keys(s).some(k => !['unit','nominal','min','max'].includes(k)) ||
      Object.values(doc.nodes).some(d => d.type === 'dimension' && d.targetNodeId === n.id && d.targetParam === cmd.paramKey)) return '只允許新增未綁定的長度規格'
    return
  }
  if (cmd.type === 'module.insert') {
    if ((cmd.artboardId !== undefined && cmd.artboardId !== ab.id) || cmd.mode !== 'pinned' ||
      !Array.isArray(cmd.nodes) || !cmd.nodes.length || new Set(cmd.nodes.map(n => n.id)).size !== cmd.nodes.length ||
      !Number.isSafeInteger(cmd.versionNum) || cmd.versionNum <= 0) return '請選取目前畫板可用的固定版模組'
    return
  }
  if (cmd.type === 'artboard.sync_style') {
    const values = Object.entries(cmd.styleOverrides ?? {})
    if (cmd.sourceArtboardId !== ab.id || cmd.targetArtboardIds.length !== 1 || cmd.targetArtboardIds[0] !== ab.id ||
        cmd.syncAnnotations || cmd.pubStyle || !values.length || !values.every(([k,v]) =>
          k === 'showLegend' ? typeof v === 'boolean' : typeof v === 'number' &&
          ((k === 'fontSize' && v >= 6 && v <= 72) || (k === 'strokeWidth' && v >= 0.1 && v <= 10)))) return '只允許修改目前畫板字級、線寬和圖例'
    return
  }
  if (cmd.type === 'dim_group.create') {
    if (typeof cmd.name !== 'string' || !cmd.name.trim() || cmd.name.length > 60) return '標線群組名稱無效'
    return
  }
  if (cmd.type === 'dim.auto_generate') {
    if (cmd.artboardId !== undefined && cmd.artboardId !== ab.id) return 'AI 僅可為目前畫板提出自動標線候選'
    if (cmd.overrideSpecs && Object.keys(cmd.overrideSpecs).length > 0) return 'AI 自動標線不可直接覆寫工程規格值'
    return
  }
  return '候選不允許此命令，請在編輯器中手動操作'
}

export function validateAiResult(doc: ProfileDocument): CommandError | undefined {
  const result = validateDocument(doc)
  if (!result.ok || result.warnings.length) return { ok:false, code:'INVALID_COMMAND', reason:[...result.errors,...result.warnings].join('；') }
  const exists = (id: string) => Object.hasOwn(doc.nodes,id)
  for (const n of Object.values(doc.nodes)) {
    const geometry = validateNodeGeometry(n)
    if (!geometry.ok) return geometry
    if ((n.parentId && !exists(n.parentId)) || (n.type === 'group' && !n.childIds.every(exists)) ||
        (n.type === 'branch' && n.attachTrenchId && !exists(n.attachTrenchId)) ||
        ((n.type === 'callout' || n.type === 'dimension') && n.targetNodeId && !exists(n.targetNodeId)) ||
        Object.values(n.specs ?? {}).some(s => s.sharedVarId && !doc.sharedSpecs?.[s.sharedVarId])) {
      return { ok:false, code:'INVALID_COMMAND', reason:'物件依附或共用規格已失效', targetId:n.id }
    }
  }
  if (doc.bindings.some(b => !b.detached && (!exists(b.sourceId) || !exists(b.targetId)))) {
    return { ok:false, code:'INVALID_COMMAND', reason:'結構依附已失效' }
  }
}
