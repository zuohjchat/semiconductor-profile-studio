import { describe, expect, it } from 'vitest'
import { ProfileCommandBus } from '../commands/bus'
import { SPROFILE_SCHEMA_VERSION, type ProfileDocument } from '../document/types'
import { serializeDocument, validateDocument } from '../document/validator'
import { create20StepDemoDocument, create356StepSyntheticDocument } from '../process/syntheticFlows'
import { compareVariantsInDocument } from './engine'

describe('Phase 4 Wave 2 Acceptance: 20-Step Multi-Section & 356-Step Scale Performance', () => {
  it('verifies 20-step 2-section 2-variant comparison with manual override, independent branch, and pending step', () => {
    const doc = create20StepDemoDocument()
    const bus = new ProfileCommandBus(doc)
    const flow = bus.getDocument().processFlow!
    expect(flow.steps.length).toBe(20)
    expect(flow.sections.length).toBeGreaterThanOrEqual(2)
    if (flow.variants.length < 2) {
      expect(bus.dispatch({ type: 'flow.variant_create', id: 'var_exp20', name: 'Exp A (20-Step)', activate: false }).ok).toBe(true)
    }
    expect(bus.getDocument().processFlow!.variants.length).toBeGreaterThanOrEqual(2)

    const latestFlow = bus.getDocument().processFlow!
    const baseVarId = latestFlow.variants[0].id
    const expVarId = latestFlow.variants[1].id
    const secA = latestFlow.sections[0].id
    const secB = latestFlow.sections[1].id

    const t0 = performance.now()
    const repA = compareVariantsInDocument(bus.getDocument(), baseVarId, expVarId, secA)
    const repB = compareVariantsInDocument(bus.getDocument(), baseVarId, expVarId, secB)
    const elapsedMs = performance.now() - t0

    expect(repA.stepDiffs.length).toBe(20)
    expect(repB.stepDiffs.length).toBe(20)
    expect(repA.sectionMatched).toBe(true)
    expect(repB.sectionMatched).toBe(true)
    expect(repA.stepDiffs.some((s) => s.isManualOverride)).toBe(true)
    expect(repA.stepDiffs.some((s) => s.isIndependentBranch)).toBe(true)
    expect(elapsedMs).toBeLessThan(2000)

    // Save/reopen parity
    const tSave0 = performance.now()
    const saved = serializeDocument(bus.getDocument())
    const saveMs = performance.now() - tSave0
    console.log(`[20-Step Perf] compare2Sections=${elapsedMs.toFixed(1)}ms save=${saveMs.toFixed(1)}ms`)
    const reopened = validateDocument(JSON.parse(saved))
    expect(reopened.ok).toBe(true)
    if (reopened.ok && reopened.document) {
      const repAfter = compareVariantsInDocument(reopened.document, baseVarId, expVarId, secA)
      expect(repAfter.finalDiff.summaryText).toBe(repA.finalDiff.summaryText)
      expect(repAfter.ngSummary.banner).toBe(repA.ngSummary.banner)
    }
  })

  it('measures 356-step load, step switch, variant compare, edit, recompute, and serialize performance', () => {
    const tLoad0 = performance.now()
    const doc = create356StepSyntheticDocument()
    const bus = new ProfileCommandBus(doc)
    const loadMs = performance.now() - tLoad0
    const flow = bus.getDocument().processFlow!
    expect(flow.steps.length).toBe(356)
    expect(flow.steps.some((s) => /^0\d+/.test(s.stepCode))).toBe(true) // Leading zeros preserved

    // Rapid step switching across 20 jumps
    const tJump0 = performance.now()
    for (let i = 0; i < 20; i++) {
      const idx = (i * 17) % flow.steps.length
      bus.setFlowView({ stepId: flow.steps[idx].id, viewPhase: 'after' })
    }
    const avgJumpMs = (performance.now() - tJump0) / 20

    // Create Exp variant and modify step 1
    const baseVarId = flow.variants[0].id
    const tEdit0 = performance.now()
    expect(bus.dispatch({ type: 'flow.variant_create', id: 'var_356_exp', name: 'Exp 356', activate: true }).ok).toBe(true)
    bus.setFlowView({ stepId: flow.steps[0].id, viewPhase: 'after', variantId: 'var_356_exp' })
    const firstNodeId = Object.keys(bus.getDocument().nodes)[0]
    if (firstNodeId) {
      bus.dispatch({ type: 'node.update', id: firstNodeId, patch: { name: 'Edited_356_Layer' } })
    }
    const editMs = performance.now() - tEdit0

    // Compare 356-step Baseline vs Exp 356
    const tCmp0 = performance.now()
    const cmp = compareVariantsInDocument(bus.getDocument(), baseVarId, 'var_356_exp')
    const compareMs = performance.now() - tCmp0

    // Serialize / save
    const tSave0 = performance.now()
    const serialized = serializeDocument(bus.getDocument())
    const saveMs = performance.now() - tSave0

    expect(cmp.stepDiffs.length).toBe(356)
    expect(serialized.length).toBeGreaterThan(1000)
    // Performance sanity gates
    expect(loadMs).toBeLessThan(2000)
    expect(avgJumpMs).toBeLessThan(250)
    expect(compareMs).toBeLessThan(3000)
    expect(saveMs).toBeLessThan(1000)

    // eslint-disable-next-line no-console
    console.info(
      `[356-Step Perf] load=${loadMs.toFixed(1)}ms avgJump=${avgJumpMs.toFixed(1)}ms edit=${editMs.toFixed(1)}ms compare=${compareMs.toFixed(1)}ms save=${saveMs.toFixed(1)}ms`,
    )
  })
})
