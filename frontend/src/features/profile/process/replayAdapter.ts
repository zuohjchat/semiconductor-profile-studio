import { ProfileCommandBus } from '../commands/bus'
import type { ProfileDocument } from '../document/types'
import {
  resolveProcessTimeline,
  type CommandBatchReplayFn,
  type ResolvedTimeline,
} from './engine'

export const busCommandReplay: CommandBatchReplayFn = (baseDoc, _artboardId, commands) => {
  const bus = new ProfileCommandBus(baseDoc)
  const res = bus.dispatchBatch(commands, { skipHistory: true })
  if (!res.ok) return { ok: false, reason: res.reason }
  return { ok: true, doc: bus.getDocument() }
}

export function resolveFlowWithBus(
  doc: ProfileDocument,
  sectionId?: string,
  variantId?: string,
): ResolvedTimeline | null {
  return resolveProcessTimeline(doc, busCommandReplay, sectionId, variantId)
}
