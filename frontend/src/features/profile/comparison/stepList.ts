import type { StepDiffEntry } from './types'

export type StepDiffFilter = 'all' | 'changed' | 'manual' | 'pending'

/** Shared filter used by the comparison step list so all 356 steps remain browsable without truncation. */
export function filterStepDiffs(
  steps: StepDiffEntry[],
  search: string,
  filter: StepDiffFilter,
): StepDiffEntry[] {
  const q = search.trim().toLowerCase()
  return steps.filter((s) => {
    if (filter === 'changed' && s.status === 'unchanged') return false
    if (filter === 'manual' && !s.isManualOverride) return false
    if (filter === 'pending' && !s.isPending) return false
    if (q && !`${s.stepCode} ${s.stepName} ${s.summary}`.toLowerCase().includes(q)) return false
    return true
  })
}

/** Locate a step by exact stepCode (or normalized leading-zero prefix) within the current report. */
export function findStepDiffByCode(
  steps: StepDiffEntry[],
  code: string,
): StepDiffEntry | undefined {
  const normalized = code.trim().toLowerCase()
  if (!normalized) return undefined
  const exact = steps.find((s) => s.stepCode.trim().toLowerCase() === normalized)
  if (exact) return exact
  const num = Number(normalized.replace(/^[a-z]*/, ''))
  if (!Number.isFinite(num) || normalized.replace(/^[a-z]*/, '') === '') return undefined
  return steps.find((s) => Number(s.stepCode.replace(/^[A-Za-z]*/, '')) === num)
}
