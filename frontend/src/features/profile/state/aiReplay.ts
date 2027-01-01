import { ProfileCommandBus } from '../commands/bus'
import type { SemanticCommand } from '../commands/types'
import { validateNodeGeometry } from '../commands/operations'
import { validateDocument } from '../document/validator'
import type { ProfileDocument } from '../document/types'

export interface ReviewGroup {
  id: string
  label: string
  dependsOn: string[]
  commands: SemanticCommand[]
}

export function replay(base: ProfileDocument, groups: ReviewGroup[], selected: string[], seed: string) {
  const enabled = new Set<string>()
  const commands: SemanticCommand[] = []
  for (const group of groups) {
    if (!selected.includes(group.id) || !group.dependsOn.every(id => enabled.has(id))) continue
    enabled.add(group.id)
    commands.push(...group.commands)
  }
  if (!commands.length) throw Error('請選擇可採用的項目')
  const bus = new ProfileCommandBus(base)
  const result = bus.dispatchBatch(commands, { provenance: 'ai_candidate', seed })
  if (!result.ok) throw Error(result.reason)
  const document = bus.getDocument()
  const checked = validateDocument(document)
  if (!checked.ok) throw Error(checked.errors.join('、'))
  for (const node of Object.values(document.nodes)) {
    const geometry = validateNodeGeometry(node)
    if (!geometry.ok) throw Error(node.name + ' · ' + geometry.reason)
  }
  return { document, commands, enabled: [...enabled], result }
}

// Provenance timestamps are assigned separately by Node and the browser.
export function contentKey(value: unknown): string {
  return JSON.stringify(value, (key, item) => {
    if (key === 'updatedAt') return undefined
    if (!item || typeof item !== 'object' || Array.isArray(item)) return item
    return Object.fromEntries(Object.keys(item).sort().map(k => [k, item[k]]))
  })
}
