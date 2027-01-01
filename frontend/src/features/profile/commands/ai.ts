import type { Artboard, ProfileDocument, ProfileNode } from '../document/types'
import { MATERIALS } from '../materials/catalog'
import { ProfileCommandBus } from './bus'
import { nextUid } from './operations'
import type { SemanticCommand } from './types'
import { convertUnitValue } from './wave2Handlers'

export interface AiGroup {
  id: string
  label: string
  commands: SemanticCommand[]
  dependsOn: string[]
}

function requireInput(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message)
}

function pixels(value: number, unit: unknown, ab: Artboard): number {
  if (unit === 'px') return value
  requireInput(unit === 'nm' || unit === 'um', '請指定 px、nm 或 um')
  const scale = ab.calibration?.pxPerUm
  requireInput(ab.scaleMode === 'calibrated' && scale && scale > 0, '請先校正畫板或提供 px 示意尺寸')
  return convertUnitValue(value, unit, 'um') * scale
}

function draft(ab: Artboard, width: unknown, depth: unknown, unit: unknown): SemanticCommand[] {
  requireInput(typeof width === 'number' && Number.isFinite(width) && width > 0, '請補充溝槽寬度')
  requireInput(typeof depth === 'number' && Number.isFinite(depth) && depth > 0, '請補充溝槽深度')
  requireInput(unit === 'px' || unit === 'nm' || unit === 'um', '請補充寬、深的共同單位 px、nm 或 um')
  // Schematic drafts fit the drawing without claiming to calibrate the board.
  const fit = Math.min(ab.width * 0.6 / width, ab.height * 0.6 / depth)
  const schematic = unit !== 'px' && ab.scaleMode !== 'calibrated'
  const w = schematic ? width * fit : pixels(width, unit, ab)
  const h = schematic ? depth * fit : pixels(depth, unit, ab)
  const id = nextUid('tr')
  const cmds: SemanticCommand[] = [{
    type: 'node.add', artboardId: ab.id,
    node: {
      id, type: 'trench', name: 'AI 溝槽初稿', x: (ab.width - w) / 2, y: (ab.height - h) / 2,
      visible: true, locked: false, w, h, taper: 0, radius: 0, oxideThick: 0,
      bottomEtch: false, splitPoly: false, oxideMat: 'oxide', fillMat: 'poly_n',
      lowerFillMat: 'poly_p', fillHeightRatio: 1,
    },
  }]
  if (unit !== 'px') {
    cmds.push({ type: 'spec.set', nodeId: id, paramKey: 'width', spec: { nominal: width, unit } },
      { type: 'spec.set', nodeId: id, paramKey: 'depth', spec: { nominal: depth, unit } })
  }
  return cmds
}

function computeValue(node: ProfileNode, field: string, value: unknown, mode: unknown, unit: unknown, ab: Artboard) {
  const before: unknown = Reflect.get(node, field)
  requireInput(Object.hasOwn(node, field) && typeof before === typeof value, '選取物件沒有此參數或型別不符')
  if (typeof value !== 'number') {
    requireInput(mode === 'set' && unit === undefined, '文字、材料與開關只能直接指定')
    if (['mat', 'fillMat', 'lowerFillMat', 'oxideMat'].includes(field)) {
      requireInput(typeof value === 'string' && Object.hasOwn(MATERIALS, value), '請指定材料庫中的材料代碼')
    }
    return value
  }
  requireInput(typeof before === 'number' && Number.isFinite(value), '請提供有限數值')
  if (mode === 'percent') {
    requireInput(unit === undefined, '百分比不可混用長度單位')
    return before * (100 + value) / 100
  }
  const scalar = field === 'fillHeightRatio' || field === 'angleDeg'
  requireInput(!scalar || unit === undefined, '此欄位不接受長度單位')
  const n = scalar ? value : pixels(value, unit, ab)
  return mode === 'add' ? before + n : n
}

/** Only the application may supply the separately authorized, version-pinned module. */
export function compileAi(
  doc: ProfileDocument, artboardId: string, selection: string[], operations: unknown,
  module?: Extract<SemanticCommand, {type: 'module.insert'}>,
  onBlocked?: (reason: string) => void,
): AiGroup[] {
  const ab = doc.artboards.find(a => a.id === artboardId)
  requireInput(ab && doc.activeArtboardId === ab.id, '請切回指定畫板再提出要求')
  requireInput(Array.isArray(selection) && selection.every(id => ab.nodeIds.includes(id) && Object.hasOwn(doc.nodes, id)), '選取範圍已失效')
  requireInput(Array.isArray(operations) && operations.length > 0 && operations.length <= 100, '請提供 1 至 100 項操作')
  const groups: AiGroup[] = []
  const blocked = new Map<string,string>()
  const seen = new Set<string>()
  for (const op of operations) {
    requireInput(op && typeof op === 'object' && !Array.isArray(op), '操作格式錯誤')
    const { id, field, value, mode = 'set', unit, dependsOn = [] } = op
    requireInput(typeof id === 'string' && typeof field === 'string' && ['set', 'add', 'percent'].includes(mode), '操作格式錯誤')
    const keys = ['id', 'field', 'value', 'mode', 'unit', 'dependsOn']
    if (id === '@new' && field === 'trench') keys.push('width')
    requireInput(Object.keys(op).every(k => keys.includes(k)), '拒絕未授權的命令欄位')
    requireInput(Array.isArray(dependsOn) && dependsOn.length <= groups.length &&
      dependsOn.every(d => groups.some(g => g.id === d)), '依賴必須指向已列出的群組')
    const key = JSON.stringify([id, field])
    requireInput(!seen.has(key), '同一欄位有多個建議，請合併為一次變更')
    seen.add(key)
    let label: string
    let commands: SemanticCommand[]
    if (id === '@new') {
      requireInput(!selection.length && mode === 'set', '請清除選取後再新增初稿')
      if (field === 'module') {
        requireInput(module && module.type === 'module.insert' && module.moduleId === value && !unit, '請先選取已授權的模組版本')
        label = `插入 ${module.moduleName} v${module.versionNum}`
        commands = [{ ...module, artboardId, mode: 'pinned' }]
      } else {
        requireInput(field === 'trench', '請指定溝槽或模組')
        commands = draft(ab, op.width, value, unit)
        label = `新增溝槽 寬 ${op.width} × 深 ${value} ${unit}（預設多晶矽、無氧化層）`
      }
    } else if (id === '@board') {
      requireInput(!selection.length && mode === 'set' && !unit && ['fontSize', 'strokeWidth', 'showLegend'].includes(field), '請清除選取並指定單一畫板的出版呈現')
      commands = [{ type: 'artboard.sync_style', sourceArtboardId: ab.id, targetArtboardIds: [ab.id], styleOverrides: { [field]: value } }]
      label = `${ab.name} · ${field} ${Reflect.get(ab.styleOverrides ?? {}, field) ?? '預設'} → ${value}`
    } else {
      requireInput(selection.includes(id), '操作超出本次選取範圍，請重新選取')
      const node = doc.nodes[id]
      let next: unknown
      try {
        next = computeValue(node, field, value, mode, unit, ab)
      } catch (error) {
        if (!onBlocked || !(error instanceof Error)) throw error
        blocked.set('g' + (groups.length + 1), `${node.name} · ${field}：${error.message}`)
      }
      commands = [{ type: 'node.update', id, patch: { [field]: next } }]
      label = `${node.name} (${id}) · ${field} ${Reflect.get(node, field)} → ${next}${node.moduleRef ? '（本處覆寫）' : ''}`
    }
    groups.push({ id: 'g' + (groups.length + 1), label, commands, dependsOn })
  }
  // Never slice a failed document. Remove the failed command's entire group
  // and every dependent, then retry from the same baseline.
  const bus = new ProfileCommandBus(doc)
  for (;;) {
    const active = groups.filter(g => {
      if (g.dependsOn.some(id => blocked.has(id))) blocked.set(g.id, g.label + ' 缺少前置項')
      return !blocked.has(g.id)
    })
    requireInput(active.length, [...blocked.values()].join('；'))
    const commands = active.flatMap(g => g.commands)
    const result = bus.dispatchBatch(commands, { provenance: 'ai_candidate' })
    if (result.ok) {
      if (blocked.size) onBlocked?.([...blocked.values()].join('；'))
      return active
    }
    const failed = result.commandIndex === undefined ? undefined : commands[result.commandIndex]
    const group = failed && active.find(g => g.commands.includes(failed))
    requireInput(onBlocked && group, result.reason)
    blocked.set(group.id, group.label + '：' + result.reason)
  }
}
