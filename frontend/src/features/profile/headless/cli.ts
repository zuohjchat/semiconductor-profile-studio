import { ProfileCommandBus } from '../commands/bus'
import { compileAi } from '../commands/ai'
import type { SemanticCommand } from '../commands/types'
import { SPROFILE_SCHEMA_VERSION, type ProvenanceSource } from '../document/types'
import { validateDocument } from '../document/validator'
import { resolveFlowWithBus } from '../process/replayAdapter'
import { diffDesignChecks, evaluateAllDesignChecks } from '../process/specChecker'
import { compareDocuments, compareStepBeforeAfter, compareVariantsInDocument } from '../comparison/engine'
import { COMMAND_SCHEMAS } from './schema'

declare const process: {
  stdin: {
    setEncoding(enc: string): void
    on(event: 'data', cb: (chunk: string) => void): void
    on(event: 'end', cb: () => void): void
    on(event: 'error', cb: (err: Error) => void): void
  }
  stdout: { write(chunk: string): boolean }
  exitCode?: number
}

interface CliRequest {
  action: 'schema' | 'validate' | 'dispatch' | 'compile' | 'evaluate_checks' | 'compare'
  seed?: string
  artboardId?: string
  selection?: string[]
  operations?: unknown
  module?: Extract<SemanticCommand, {type:'module.insert'}>
  document?: unknown
  compareDocument?: unknown
  baselineVariantId?: string
  compareVariantId?: string
  sectionId?: string
  stepId?: string
  commands?: SemanticCommand[]
  provenance?: ProvenanceSource
}

function readStdin(): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = ''
    process.stdin.setEncoding('utf8')
    process.stdin.on('data', (chunk) => { data += chunk })
    process.stdin.on('end', () => resolve(data))
    process.stdin.on('error', reject)
  })
}

function writeOut(payload: unknown): void {
  process.stdout.write(JSON.stringify(payload))
}

function handleRequest(req: CliRequest): unknown {
  if (req.action === 'schema') {
    return {
      ok: true,
      schemaVersion: SPROFILE_SCHEMA_VERSION,
      commands: COMMAND_SCHEMAS,
    }
  }
  if (req.action === 'validate') {
    const res = validateDocument(req.document)
    return {
      ok: res.ok,
      errors: res.errors,
      warnings: res.warnings,
      document: res.document ?? null,
    }
  }
  if (req.action === 'evaluate_checks') {
    const valid = validateDocument(req.document)
    if (!valid.ok || !valid.document) {
      return { ok: false, error: { ok: false, code: 'INVALID_COMMAND', reason: valid.errors.join('；') || '無效的文件' } }
    }
    const timeline = resolveFlowWithBus(valid.document)
    const designChecks = evaluateAllDesignChecks(valid.document, timeline)
    return {
      ok: true,
      designChecks,
      finalView: timeline?.finalView ?? null,
    }
  }
  if (req.action === 'compare') {
    const valid = validateDocument(req.document)
    if (!valid.ok || !valid.document) {
      return { ok: false, error: { ok: false, code: 'INVALID_COMMAND', reason: valid.errors.join('；') || '無效的基準文件' } }
    }
    if (req.compareDocument !== undefined) {
      const validCmp = validateDocument(req.compareDocument)
      if (!validCmp.ok || !validCmp.document) {
        return { ok: false, error: { ok: false, code: 'INVALID_COMMAND', reason: validCmp.errors.join('；') || '無效的比較文件' } }
      }
      return {
        ok: true,
        comparison: compareDocuments(valid.document, validCmp.document, {
          sectionId: req.sectionId,
          baselineVariantId: req.baselineVariantId,
          compareVariantId: req.compareVariantId,
        }),
      }
    }
    if (req.stepId) {
      return {
        ok: true,
        comparison: compareStepBeforeAfter(valid.document, req.stepId, req.sectionId, req.compareVariantId ?? req.baselineVariantId),
      }
    }
    const flow = valid.document.processFlow
    const bVar = req.baselineVariantId ?? flow?.variants[0]?.id ?? ''
    const cVar = req.compareVariantId ?? flow?.activeVariantId ?? flow?.variants[flow.variants.length - 1]?.id ?? ''
    return {
      ok: true,
      comparison: compareVariantsInDocument(valid.document, bVar, cVar, req.sectionId),
    }
  }
  if (req.action === 'dispatch' || req.action === 'compile') {
    const valid = validateDocument(req.document)
    if (!valid.ok || !valid.document) {
      return {
        ok: false,
        error: { ok: false, code: 'INVALID_COMMAND', reason: valid.errors.join('；') || '無效的基準文件' },
      }
    }
    if (req.action === 'compile') {
      try {
        return { ok: true, groups: compileAi(valid.document, req.artboardId ?? '', req.selection ?? [], req.operations, req.module) }
      } catch (error) {
        return { ok: false, error: { code: 'INVALID_COMMAND', reason: error instanceof Error ? error.message : '編譯失敗' } }
      }
    }
    if (!Array.isArray(req.commands) || req.commands.length === 0) {
      return {
        ok: false,
        error: { ok: false, code: 'INVALID_COMMAND', reason: 'commands 必須為非空陣列' },
      }
    }
    const provenance: ProvenanceSource = req.provenance ?? 'ai_candidate'
    const hasChecks = Boolean((valid.document.designChecks?.length ?? 0) > 0 || valid.document.processFlow)
    const checksBefore = hasChecks
      ? evaluateAllDesignChecks(valid.document, resolveFlowWithBus(valid.document))
      : null
    const bus = new ProfileCommandBus(valid.document)
    const res = bus.dispatchBatch(req.commands, { provenance, seed: req.seed })
    if (!res.ok) {
      return { ok: false, error: res }
    }
    const nextDoc = bus.getDocument()
    const hasChecksAfter = Boolean((nextDoc.designChecks?.length ?? 0) > 0 || nextDoc.processFlow)
    const checksAfter = hasChecksAfter
      ? evaluateAllDesignChecks(nextDoc, resolveFlowWithBus(nextDoc))
      : null
    const checkDelta = checksBefore && checksAfter ? diffDesignChecks(checksBefore, checksAfter) : null
    return {
      ok: true,
      result: res,
      document: nextDoc,
      designChecks: checksAfter,
      designCheckDelta: checkDelta,
      summary: {
        commandCount: req.commands.length,
        createdCount: res.createdIds?.length ?? 0,
        affectedCount: res.affectedIds?.length ?? 0,
        createdIds: res.createdIds ?? [],
        affectedIds: res.affectedIds ?? [],
        nodeCount: Object.keys(nextDoc.nodes).length,
        artboardCount: nextDoc.artboards.length,
        ngCount: checksAfter?.ngCount ?? 0,
      },
    }
  }
  return {
    ok: false,
    error: { ok: false, code: 'INVALID_COMMAND', reason: `不支援的 action: ${String(req.action)}` },
  }
}

async function main(): Promise<void> {
  try {
    const raw = await readStdin()
    const parsed = JSON.parse(raw || '{}') as CliRequest
    writeOut(handleRequest(parsed))
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    writeOut({ ok: false, error: { ok: false, code: 'INVALID_COMMAND', reason: `CLI 解析失敗：${msg}` } })
    process.exitCode = 1
  }
}

void main()
