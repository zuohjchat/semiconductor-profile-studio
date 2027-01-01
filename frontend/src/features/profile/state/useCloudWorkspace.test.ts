import { effectScope, nextTick } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { identity, resetWorkspace } from '../../../shared/workspace'
import * as api from '../api'
import { createTemplateDocument } from '../document/templates'
import { createBasicShapeNode, createStudioStore } from './studioStore'
import { createCloudWorkspace } from './useCloudWorkspace'

function deferred<T>() {
  let resolve!: (val: T) => void
  let reject!: (err: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function makeDrawing(id: string, name: string, etag: string, revNum = 1): api.DrawingRecord {
  const doc = createTemplateDocument('blank')
  doc.id = `doc_${id}`
  doc.name = name
  return {
    id,
    projectId: 'proj_1',
    projectName: 'SiC 650V',
    techTag: 'SiC',
    name,
    currentRevNum: revNum,
    workingEtag: etag,
    thumbnailSvg: '',
    nodeCount: Object.keys(doc.nodes).length,
    artboardCount: doc.artboards.length,
    createdAt: '2027-01-01T00:00:00Z',
    updatedAt: '2027-01-01T00:00:00Z',
    document: doc,
  }
}

describe('useCloudWorkspace Wave 1 data correctness regressions', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    ;(globalThis as { window?: unknown }).window = { confirm: vi.fn(() => true) }
  })

  it('keeps unsaved components and undo history when a session heartbeat returns the same identity', async () => {
    const previousIdentity = identity.value
    const user = { owner: 'local:editor', context: 'demo-editor', name: 'editor', permissions: ['profile:read', 'profile:write'], local: true }
    const scope = effectScope()
    resetWorkspace(user)

    try {
      const store = createStudioStore()
      const cloud = scope.run(() => createCloudWorkspace(store, () => '<svg/>'))!
      cloud.startNewBlank()

      const first = createBasicShapeNode('rect', 160, 120)
      const second = createBasicShapeNode('ellipse', 300, 180)
      expect(store.dispatch({ type: 'node.add', node: first }).ok).toBe(true)
      expect(store.dispatch({ type: 'node.add', node: second }).ok).toBe(true)
      expect(store.dispatchBatch([{ type: 'node.update', id: first.id, patch: { x: 220 } }]).ok).toBe(true)

      // Shell accepts a successful heartbeat by assigning a fresh session response.
      identity.value = { ...user, permissions: [...user.permissions] }
      await nextTick()

      expect(store.doc.value.nodes[first.id]).toMatchObject({ x: 220 })
      expect(store.doc.value.nodes[second.id]).toBeDefined()
      expect(store.isDirty.value).toBe(true)
      expect(store.canUndo.value).toBe(true)

    } finally {
      scope.stop()
      resetWorkspace(previousIdentity)
    }
  })

  it.each(['account switch', 'logout', 'permission revocation'])('clears protected content on %s', async (event) => {
    const previousIdentity = identity.value
    const user = { owner: 'editor', context: 'session', name: 'editor', permissions: ['profile:read', 'profile:write'], local: false }
    const scope = effectScope()
    resetWorkspace(user)
    try {
      const store = createStudioStore()
      scope.run(() => createCloudWorkspace(store, () => '<svg/>'))
      store.loadTemplate('blank')
      const node = createBasicShapeNode('rect', 160, 120)
      expect(store.dispatch({ type: 'node.add', node }).ok).toBe(true)

      const identities = {
        'account switch': { ...user, owner: 'other', context: 'other-session' },
        logout: undefined,
        'permission revocation': { ...user, permissions: ['profile:read'] },
      }
      resetWorkspace(identities[event as keyof typeof identities])
      await nextTick()
      expect(store.doc.value.nodes[node.id]).toBeUndefined()
      expect(store.isDirty.value).toBe(false)
      expect(store.canUndo.value).toBe(false)
    } finally {
      scope.stop()
      resetWorkspace(previousIdentity)
    }
  })

  function pendingCandidate(record: api.DrawingRecord): api.CandidateDetail {
    return {
      id: 'cand_1', drawingId: record.id, baseEtag: record.workingEtag, status: 'pending',
      createdAt: record.createdAt, summary: { commandCount: 1, createdIds: [], affectedIds: [] },
      document: record.document,
    }
  }

  it('adopts the complete saved document as one undo step and saves with the returned ETag', async () => {
    const original = makeDrawing('drw_A', 'Before adoption', 'etag_before')
    const adopted = makeDrawing('drw_A', 'After adoption', 'etag_adopted')
    const node = createBasicShapeNode('rect', 160, 120)
    adopted.document.nodes = { [node.id]: node }
    adopted.document.artboards[0].nodeIds = [node.id]
    const extra = { ...adopted.document.artboards[0], id: 'ab_extra', nodeIds: [] }
    adopted.document.artboards.push(extra)
    const candidate = pendingCandidate(original)
    const store = createStudioStore()
    const cloud = createCloudWorkspace(store, () => '<svg/>')
    vi.spyOn(api, 'getDrawing').mockResolvedValue(original)
    vi.spyOn(api, 'applyCandidateOnServer').mockResolvedValue({
      drawing: adopted, candidateId: candidate.id, status: 'applied',
    })
    const save = vi.spyOn(api, 'saveDrawingWorking').mockResolvedValue({ ...adopted, workingEtag: 'etag_saved' })

    await cloud.openDrawingById(original.id)
    expect(await cloud.adoptCandidate(candidate)).toBe(true)
    expect(store.doc.value).toEqual(adopted.document)
    expect(store.isDirty.value).toBe(false)
    expect(cloud.state.workingEtag).toBe('etag_adopted')
    store.undo()
    expect(store.doc.value).toEqual(original.document)
    expect(store.isDirty.value).toBe(true)
    store.redo()
    expect(store.doc.value).toEqual(adopted.document)
    expect(await cloud.saveWorking()).toBe(true)
    expect(save).toHaveBeenCalledWith(original.id, expect.objectContaining({
      expectedEtag: 'etag_adopted', document: adopted.document,
    }))
    expect(cloud.state.workingEtag).toBe('etag_saved')
  })

  it('blocks a candidate over dirty content and leaves the canvas untouched after rejection', async () => {
    const original = makeDrawing('drw_A', 'Original', 'etag_before')
    const store = createStudioStore()
    const cloud = createCloudWorkspace(store, () => '<svg/>')
    vi.spyOn(api, 'getDrawing').mockResolvedValue(original)
    const apply = vi.spyOn(api, 'applyCandidateOnServer').mockRejectedValue(Error('Candidate conflict'))
    await cloud.openDrawingById(original.id)
    store.dispatch({ type: 'doc.rename', name: 'Unsaved' })
    expect(await cloud.adoptCandidate(pendingCandidate(original))).toBe(false)
    expect(apply).not.toHaveBeenCalled()
    expect(store.doc.value.name).toBe('Unsaved')
    store.undo()
    store.markSaved()

    expect(await cloud.adoptCandidate(pendingCandidate(original))).toBe(false)
    expect(apply).toHaveBeenCalledTimes(1)
    expect(store.doc.value).toEqual(original.document)
    expect(store.isDirty.value).toBe(false)
    expect(cloud.state.workingEtag).toBe('etag_before')
    expect(store.canRedo.value).toBe(true)
  })

  it('preserves edits made during adoption and ignores a response after switching drawings', async () => {
    const drawingA = makeDrawing('drw_A', 'A', 'etag_A')
    const drawingB = makeDrawing('drw_B', 'B', 'etag_B')
    const adopted = makeDrawing('drw_A', 'Adopted A', 'etag_adopted')
    const candidate = pendingCandidate(drawingA)
    const response = { drawing: adopted, candidateId: candidate.id, status: 'applied' as const }
    const store = createStudioStore()
    const cloud = createCloudWorkspace(store, () => '<svg/>')
    vi.spyOn(api, 'getDrawing').mockImplementation(async id => id === drawingA.id ? drawingA : drawingB)
    const apply = vi.spyOn(api, 'applyCandidateOnServer')
    await cloud.openDrawingById(drawingA.id)

    const sameDrawing = deferred<typeof response>()
    apply.mockReturnValueOnce(sameDrawing.promise)
    const first = cloud.adoptCandidate(candidate)
    store.dispatch({ type: 'doc.rename', name: 'New local edit' })
    sameDrawing.resolve(response)
    expect(await first).toBe(true)
    expect(store.doc.value.name).toBe('New local edit')
    expect(cloud.state.workingEtag).toBe('etag_A')
    expect(cloud.state.conflict.serverDrawing).toEqual(adopted)

    await cloud.openDrawingById(drawingA.id)
    const switchDrawing = deferred<typeof response>()
    apply.mockReturnValueOnce(switchDrawing.promise)
    const second = cloud.adoptCandidate(candidate)
    await cloud.openDrawingById(drawingB.id)
    switchDrawing.resolve(response)
    expect(await second).toBe(false)
    expect(store.doc.value).toEqual(drawingB.document)
    expect(cloud.state.workingEtag).toBe('etag_B')
    expect(await cloud.adoptCandidate(candidate)).toBe(false)
    expect(apply).toHaveBeenCalledTimes(2)
  })

  it('ignores a JSON candidate response that arrives after switching drawings', async () => {
    const drawingA = makeDrawing('drw_A', 'A', 'etag_A')
    const drawingB = makeDrawing('drw_B', 'B', 'etag_B')
    const submission = deferred<api.CandidateDetail>()
    const store = createStudioStore()
    const cloud = createCloudWorkspace(store, () => '<svg/>')
    vi.spyOn(api, 'getDrawing').mockImplementation(async id => id === drawingA.id ? drawingA : drawingB)
    vi.spyOn(api, 'submitCandidateCommands').mockReturnValue(submission.promise)
    await cloud.openDrawingById(drawingA.id)
    const pending = cloud.submitCandidate([{ type: 'doc.rename', name: 'Candidate A' }])
    await cloud.openDrawingById(drawingB.id)
    submission.resolve(pendingCandidate(drawingA))
    expect(await pending).toBeNull()
  })

  it('ignores late save response from Drawing A after switching to Drawing B', async () => {
    const store = createStudioStore()
    const cloud = createCloudWorkspace(store, () => '<svg/>')

    const drwA = makeDrawing('drw_A', 'Drawing_A', 'etag_A1')
    const drwB = makeDrawing('drw_B', 'Drawing_B', 'etag_B1')
    const saveA = deferred<api.DrawingRecord>()

    vi.spyOn(api, 'getDrawing').mockImplementation(async (id) => (id === 'drw_A' ? drwA : drwB))
    vi.spyOn(api, 'saveDrawingWorking').mockReturnValue(saveA.promise)

    await cloud.openDrawingById('drw_A')
    expect(cloud.state.drawingId).toBe('drw_A')

    // Start saving A, then immediately switch to B before A resolves
    const savePromise = cloud.saveWorking()
    await cloud.openDrawingById('drw_B')
    expect(cloud.state.drawingId).toBe('drw_B')
    expect(cloud.state.workingEtag).toBe('etag_B1')
    expect(store.doc.value.name).toBe('Drawing_B')

    // A's late response arrives -> MUST NOT clobber B's drawingId or etag!
    saveA.resolve(makeDrawing('drw_A', 'Drawing_A', 'etag_A2'))
    const ok = await savePromise
    expect(ok).toBe(false)
    expect(cloud.state.drawingId).toBe('drw_B')
    expect(cloud.state.workingEtag).toBe('etag_B1')
    expect(store.doc.value.name).toBe('Drawing_B')
  })

  it('clears previewRev when switching from Drawing A to Drawing B', async () => {
    const store = createStudioStore()
    const cloud = createCloudWorkspace(store, () => '<svg/>')

    const drwA = makeDrawing('drw_A', 'Drawing_A', 'etag_A1')
    const drwB = makeDrawing('drw_B', 'Drawing_B', 'etag_B1')
    vi.spyOn(api, 'getDrawing').mockImplementation(async (id) => (id === 'drw_A' ? drwA : drwB))
    vi.spyOn(api, 'listRevisions').mockImplementation(async (id) => [
      { id: `rev_${id}_1`, drawingId: id, revNum: 1, note: 'init', thumbnailSvg: '', createdAt: '2027-01-01' },
    ])
    vi.spyOn(api, 'getRevision').mockImplementation(async (id, revNum) => ({
      id: `rev_${id}_${revNum}`,
      drawingId: id,
      revNum,
      note: 'init',
      thumbnailSvg: '',
      createdAt: '2027-01-01',
      document: (id === 'drw_A' ? drwA : drwB).document,
    }))

    await cloud.openDrawingById('drw_A')
    await cloud.openRevisions(false)
    expect(cloud.state.previewRev?.drawingId).toBe('drw_A')

    await cloud.openDrawingById('drw_B')
    expect(cloud.state.previewRev).toBeNull()
    await cloud.openRevisions(false)
    expect(cloud.state.previewRev?.drawingId).toBe('drw_B')
  })

  it('keeps the current canvas when the search result was edited within the same revision', async () => {
    const store = createStudioStore()
    const cloud = createCloudWorkspace(store, () => '')
    const original = store.doc.value
    const changed = makeDrawing('drw_A', 'Other', 'changed-etag')
    vi.spyOn(api, 'getDrawing').mockResolvedValue(changed)
    expect(await cloud.openDrawingById(changed.id, 'old-etag')).toBe(false)
    expect(store.doc.value).toBe(original)
    expect(await cloud.openDrawingById(changed.id, 'changed-etag')).toBe(true)
    expect(store.doc.value.id).toBe(changed.document.id)
  })

  it('ignores out-of-order openDrawingById and refreshHub responses', async () => {
    const store = createStudioStore()
    const cloud = createCloudWorkspace(store, () => '<svg/>')

    const openA = deferred<api.DrawingRecord>()
    const openB = deferred<api.DrawingRecord>()
    vi.spyOn(api, 'getDrawing').mockImplementation((id) => (id === 'drw_A' ? openA.promise : openB.promise))

    const pA = cloud.openDrawingById('drw_A')
    const pB = cloud.openDrawingById('drw_B')
    openB.resolve(makeDrawing('drw_B', 'Drawing_B', 'etag_B1'))
    await pB
    openA.resolve(makeDrawing('drw_A', 'Drawing_A', 'etag_A1'))
    await pA
    expect(cloud.state.drawingId).toBe('drw_B')

    // Rapid search: query 1 resolves after query 2
    const q1 = deferred<api.DrawingSummary[]>()
    const q2 = deferred<api.DrawingSummary[]>()
    vi.spyOn(api, 'listProjects').mockResolvedValue([])
    vi.spyOn(api, 'listDrawings').mockImplementation((_, q) => (q === 'old' ? q1.promise : q2.promise))

    const r1 = cloud.refreshHub(undefined, 'old')
    const r2 = cloud.refreshHub(undefined, 'new')
    q2.resolve([makeDrawing('drw_B', 'New_Result', 'etag_B1')])
    await r2
    q1.resolve([makeDrawing('drw_A', 'Old_Result', 'etag_A1')])
    await r1
    expect(cloud.state.drawings.map((d) => d.name)).toEqual(['New_Result'])
  })

  it('preserves dirty state when a new drawing is edited during save within the same timestamp', async () => {
    const store = createStudioStore()
    const cloud = createCloudWorkspace(store, () => '<svg/>')

    const createDef = deferred<api.DrawingRecord>()
    vi.spyOn(api, 'createDrawing').mockReturnValue(createDef.promise)
    const p = cloud.saveAsNewDrawing('proj_1', store.doc.value.name)

    // The clock resolution cannot distinguish the original document from this edit.
    vi.spyOn(Date.prototype, 'toISOString').mockReturnValue(store.doc.value.updatedAt)
    store.dispatch({ type: 'doc.rename', name: 'Newer edit' })
    createDef.resolve(makeDrawing('drw_new', store.doc.value.name, 'etag_1'))
    await p
    expect(store.isDirty.value).toBe(true)
    expect(cloud.state.saveStatus).toBe('idle')
  })

  it('protects unsaved edits before restoring a revision', async () => {
    const store = createStudioStore()
    const cloud = createCloudWorkspace(store, () => '<svg/>')
    const confirmMock = vi.fn(() => false)
    ;(globalThis as { window?: unknown }).window = { confirm: confirmMock }

    const drwA = makeDrawing('drw_A', 'Drawing_A', 'etag_A1', 2)
    vi.spyOn(api, 'getDrawing').mockResolvedValue(drwA)
    const restoreSpy = vi.spyOn(api, 'restoreRevision')

    await cloud.openDrawingById('drw_A')
    store.dispatch({ type: 'doc.rename', name: 'Unsaved_Edit' })
    expect(store.isDirty.value).toBe(true)

    const ok = await cloud.restoreFromRevision(1)
    expect(ok).toBe(false)
    expect(confirmMock).toHaveBeenCalledTimes(1)
    expect(restoreSpy).not.toHaveBeenCalled()
  })

  it('reconciles server state safely when adoptCandidate response is lost', async () => {
    const store = createStudioStore()
    const cloud = createCloudWorkspace(store, () => '<svg/>')
    const initial = makeDrawing('drw_A', 'Drawing_A', 'etag_1')
    const updated = makeDrawing('drw_A', 'Drawing_A', 'etag_2')
    const getSpy = vi.spyOn(api, 'getDrawing')
      .mockResolvedValueOnce(initial)
      .mockResolvedValueOnce(updated)
    const applySpy = vi.spyOn(api, 'applyCandidateOnServer').mockRejectedValue(new Error('網路中斷'))

    await cloud.openDrawingById('drw_A')
    const ok = await cloud.adoptCandidate({
      id: 'cand_1', drawingId: 'drw_A', baseEtag: 'etag_1', status: 'pending',
      createdAt: '2027-01-01', summary: { commandCount: 1, createdIds: [], affectedIds: [] },
    })
    expect(ok).toBe(false)
    expect(applySpy).toHaveBeenCalledTimes(1)
    expect(getSpy).toHaveBeenCalledTimes(2)
    expect(cloud.state.conflict.open).toBe(true)
    expect(cloud.state.conflict.serverDrawing?.workingEtag).toBe('etag_2')
  })
})
