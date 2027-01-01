import { ProfileCommandBus } from '../commands/bus'
import type { SemanticCommand } from '../commands/types'
import { SPROFILE_SCHEMA_VERSION, type ProvenanceSource } from '../document/types'
import { validateDocument } from '../document/validator'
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
  action: 'schema' | 'validate' | 'dispatch'
  document?: unknown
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
  if (req.action === 'dispatch') {
    const valid = validateDocument(req.document)
    if (!valid.ok || !valid.document) {
      return {
        ok: false,
        error: { ok: false, code: 'INVALID_COMMAND', reason: valid.errors.join('；') || '無效的基準文件' },
      }
    }
    if (!Array.isArray(req.commands) || req.commands.length === 0) {
      return {
        ok: false,
        error: { ok: false, code: 'INVALID_COMMAND', reason: 'commands 必須為非空陣列' },
      }
    }
    const provenance: ProvenanceSource = req.provenance ?? 'ai_candidate'
    const bus = new ProfileCommandBus(valid.document)
    const res = bus.dispatchBatch(req.commands, { provenance })
    if (!res.ok) {
      return { ok: false, error: res }
    }
    const nextDoc = bus.getDocument()
    return {
      ok: true,
      result: res,
      document: nextDoc,
      summary: {
        commandCount: req.commands.length,
        createdCount: res.createdIds?.length ?? 0,
        affectedCount: res.affectedIds?.length ?? 0,
        createdIds: res.createdIds ?? [],
        affectedIds: res.affectedIds ?? [],
        nodeCount: Object.keys(nextDoc.nodes).length,
        artboardCount: nextDoc.artboards.length,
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
