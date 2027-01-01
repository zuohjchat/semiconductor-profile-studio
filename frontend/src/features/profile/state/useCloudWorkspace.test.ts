import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as api from '../api'
import { createTemplateDocument } from '../document/templates'
import { createStudioStore } from './studioStore'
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

  it('preserves dirty state if user edits while saveAsNewDrawing or commitNewRevision is in flight', async () => {
    const store = createStudioStore()
    const cloud = createCloudWorkspace(store, () => '<svg/>')

    const createDef = deferred<api.DrawingRecord>()
    vi.spyOn(api, 'createDrawing').mockReturnValue(createDef.promise)
    const p = cloud.saveAsNewDrawing('proj_1', store.doc.value.name)

    // User makes an edit while saveAsNewDrawing is in flight (name unchanged!)
    store.dispatch({ type: 'doc.rename', name: store.doc.value.name })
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
})
