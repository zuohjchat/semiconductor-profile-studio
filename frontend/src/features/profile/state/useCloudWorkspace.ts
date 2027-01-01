import { reactive, watch } from 'vue'
import { identity, revision as workspaceRevision } from '../../../shared/workspace'
import * as api from '../api'
import type { DrawingRecord, DrawingSummary, ProjectSummary, RevisionRecord, RevisionSummary } from '../api'
import type { SemanticCommand } from '../commands/types'
import type { StudioStore } from './studioStore'

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error'

export function createCloudWorkspace(store: StudioStore, getThumbnail: () => string) {
  let editSeq = 0
  let contextEpoch = 0
  let docEpoch = 0
  let hubSeq = 0
  let revListSeq = 0
  let previewSeq = 0

  // Document edits replace the artboards array; switching the active view keeps it.
  watch(() => store.doc.value.artboards, () => { editSeq++ }, { flush: 'sync' })

  const state = reactive({
    drawingId: null as string | null,
    projectId: null as string | null,
    projectName: '' as string,
    currentRevNum: null as number | null,
    workingEtag: null as string | null,
    saveStatus: 'idle' as SaveStatus,
    candidateApplying: false,
    saveError: '' as string,
    hubOpen: false,
    saveAsOpen: false,
    revisionOpen: false,
    focusNewRev: false,
    conflict: { open: false, detail: '', serverDrawing: null as DrawingRecord | null },
    projects: [] as ProjectSummary[],
    drawings: [] as DrawingSummary[],
    revisions: [] as RevisionSummary[],
    previewRev: null as RevisionRecord | null,
    loadingHub: false,
    loadingRev: false,
  })

  function clearBinding() {
    docEpoch++
    revListSeq++
    previewSeq++
    state.drawingId = null
    state.projectId = null
    state.projectName = ''
    state.currentRevNum = null
    state.workingEtag = null
    state.saveStatus = 'idle'
    state.saveError = ''
    state.revisions = []
    state.previewRev = null
    state.conflict = { open: false, detail: '', serverDrawing: null }
  }

  function applyDrawingMeta(rec: DrawingRecord) {
    state.drawingId = rec.id
    state.projectId = rec.projectId
    state.projectName = rec.projectName
    state.currentRevNum = rec.currentRevNum
    state.workingEtag = rec.workingEtag
  }

  // Isolate sensitive data on account switch or permission revocation
  // Read the revision through a getter so Vue compares values after an identity refresh.
  watch([() => identity.value?.owner, () => identity.value?.context, () => workspaceRevision.value], () => {
    contextEpoch++
    hubSeq++
    clearBinding()
    state.projects = []
    state.drawings = []
    state.hubOpen = false
    state.saveAsOpen = false
    state.revisionOpen = false
    store.loadTemplate('blank')
  })

  async function refreshHub(projectId?: string, query = '') {
    const ctx = contextEpoch
    const seq = ++hubSeq
    state.loadingHub = true
    try {
      const [projs, drws] = await Promise.all([api.listProjects(), api.listDrawings(projectId, query)])
      if (ctx !== contextEpoch || seq !== hubSeq) return
      state.projects = projs
      state.drawings = drws
    } catch (err) {
      if (ctx === contextEpoch && seq === hubSeq) {
        store.showToast(err instanceof Error ? err.message : '無法讀取專案列表', 'error')
      }
    } finally {
      if (ctx === contextEpoch && seq === hubSeq) state.loadingHub = false
    }
  }

  async function openHub() {
    state.hubOpen = true
    await refreshHub()
  }

  async function openDrawingById(drawingId: string, expectedEtag?: string): Promise<boolean> {
    if (store.isDirty.value && !window.confirm('目前圖面有未儲存變更，確定要切換並放棄未存修改？')) return false
    const ctx = contextEpoch
    const reqEpoch = ++docEpoch
    try {
      const rec = await api.getDrawing(drawingId)
      if (ctx !== contextEpoch || reqEpoch !== docEpoch) return false
      if (expectedEtag && rec.workingEtag !== expectedEtag) throw new Error('來源已變更，請重新搜尋')
      revListSeq++
      previewSeq++
      state.revisions = []
      state.previewRev = null
      state.conflict = { open: false, detail: '', serverDrawing: null }
      state.revisionOpen = false
      store.loadDocument(rec.document, false)
      applyDrawingMeta(rec)
      state.saveStatus = 'saved'
      state.saveError = ''
      state.hubOpen = false
      store.showToast(`已開啟「${rec.name}」(v${rec.currentRevNum})`)
      return true
    } catch (err) {
      if (ctx === contextEpoch && reqEpoch === docEpoch) {
        store.showToast(err instanceof Error ? err.message : '開啟圖面失敗', 'error')
      }
      return false
    }
  }

  function startNewBlank() {
    if (store.isDirty.value && !window.confirm('目前圖面有未儲存變更，確定要建立新空白圖？')) return
    clearBinding()
    store.loadTemplate('blank')
    state.hubOpen = false
  }

  async function saveWorking(): Promise<boolean> {
    if (state.candidateApplying) return false
    if (!state.drawingId || !state.workingEtag) {
      state.saveAsOpen = true
      await refreshHub()
      return false
    }
    const ctx = contextEpoch
    const epoch = docEpoch
    const targetId = state.drawingId
    const sentSeq = editSeq
    state.saveStatus = 'saving'
    state.saveError = ''
    try {
      const rec = await api.saveDrawingWorking(targetId, {
        expectedEtag: state.workingEtag,
        name: store.doc.value.name,
        document: store.doc.value,
        thumbnailSvg: getThumbnail(),
      })
      if (ctx !== contextEpoch || epoch !== docEpoch || state.drawingId !== targetId) return false
      applyDrawingMeta(rec)
      // Late-response guard: only mark saved if user hasn't made newer edits while request was in flight
      if (editSeq === sentSeq) {
        store.markSaved()
        state.saveStatus = 'saved'
        store.showToast(`已原地儲存「${rec.name}」(v${rec.currentRevNum})`)
      } else {
        state.saveStatus = 'idle'
        store.showToast('已儲存前一筆變更（偵測到仍有更新編輯待存）')
      }
      return true
    } catch (err) {
      if (ctx !== contextEpoch || epoch !== docEpoch || state.drawingId !== targetId) return false
      if (err instanceof api.VersionConflictError) {
        state.saveStatus = 'error'
        state.conflict = { open: true, detail: err.message, serverDrawing: err.current }
        return false
      }
      state.saveStatus = 'error'
      state.saveError = err instanceof Error ? err.message : '儲存失敗，請檢查連線後重試'
      store.showToast(state.saveError, 'error')
      return false
    }
  }

  async function saveAsNewDrawing(projectId: string, name: string, note = ''): Promise<boolean> {
    const ctx = contextEpoch
    const epoch = docEpoch
    const sentSeq = editSeq
    state.saveStatus = 'saving'
    try {
      const rec = await api.createDrawing({
        projectId,
        name,
        document: { ...store.doc.value, name },
        thumbnailSvg: getThumbnail(),
        note,
      })
      if (ctx !== contextEpoch || epoch !== docEpoch) return false
      const hadUserEditsInFlight = editSeq !== sentSeq
      if (store.doc.value.name !== rec.name) {
        store.dispatch({ type: 'doc.rename', name: rec.name }, { skipHistory: true })
      }
      revListSeq++
      previewSeq++
      state.revisions = []
      state.previewRev = null
      applyDrawingMeta(rec)
      if (!hadUserEditsInFlight) {
        store.markSaved()
        state.saveStatus = 'saved'
      } else {
        state.saveStatus = 'idle'
      }
      state.saveAsOpen = false
      state.conflict.open = false
      store.showToast(`已歸檔至專案「${rec.projectName}」(${rec.name} · v1)`)
      return true
    } catch (err) {
      if (ctx === contextEpoch && epoch === docEpoch) {
        state.saveStatus = 'error'
        store.showToast(err instanceof Error ? err.message : '歸檔儲存失敗', 'error')
      }
      return false
    }
  }

  async function openRevisions(focusNew = false) {
    if (!state.drawingId) {
      state.saveAsOpen = true
      await refreshHub()
      store.showToast('請先將此圖歸檔至專案，即可建立與管理版本歷史')
      return
    }
    state.focusNewRev = focusNew
    state.revisionOpen = true
    await refreshRevisions()
  }

  async function refreshRevisions() {
    if (!state.drawingId) return
    const ctx = contextEpoch
    const epoch = docEpoch
    const targetId = state.drawingId
    const seq = ++revListSeq
    if (state.previewRev && state.previewRev.drawingId !== targetId) {
      state.previewRev = null
    }
    state.loadingRev = true
    try {
      const items = await api.listRevisions(targetId)
      if (ctx !== contextEpoch || epoch !== docEpoch || state.drawingId !== targetId || seq !== revListSeq) return
      state.revisions = items
      if (items.length && (!state.previewRev || state.previewRev.drawingId !== targetId)) {
        await selectPreviewRevision(items[0].revNum)
      }
    } catch (err) {
      if (ctx === contextEpoch && epoch === docEpoch && state.drawingId === targetId && seq === revListSeq) {
        store.showToast(err instanceof Error ? err.message : '無法讀取版本歷史', 'error')
      }
    } finally {
      if (ctx === contextEpoch && epoch === docEpoch && state.drawingId === targetId && seq === revListSeq) {
        state.loadingRev = false
      }
    }
  }

  async function selectPreviewRevision(revNum: number) {
    if (!state.drawingId) return
    const ctx = contextEpoch
    const epoch = docEpoch
    const targetId = state.drawingId
    const seq = ++previewSeq
    try {
      const rec = await api.getRevision(targetId, revNum)
      if (ctx === contextEpoch && epoch === docEpoch && state.drawingId === targetId && seq === previewSeq) {
        state.previewRev = rec
      }
    } catch (err) {
      if (ctx === contextEpoch && epoch === docEpoch && state.drawingId === targetId && seq === previewSeq) {
        store.showToast(err instanceof Error ? err.message : '讀取歷史快照失敗', 'error')
      }
    }
  }

  async function commitNewRevision(note: string): Promise<boolean> {
    if (state.candidateApplying) return false
    if (!state.drawingId || !state.workingEtag) return false
    const ctx = contextEpoch
    const epoch = docEpoch
    const targetId = state.drawingId
    const sentSeq = editSeq
    const reqId = `rev_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
    try {
      const res = await api.createRevision(targetId, {
        expectedEtag: state.workingEtag,
        document: store.doc.value,
        note,
        thumbnailSvg: getThumbnail(),
        requestId: reqId,
      })
      if (ctx !== contextEpoch || epoch !== docEpoch || state.drawingId !== targetId) return false
      applyDrawingMeta(res.drawing)
      if (editSeq === sentSeq) {
        store.markSaved()
        state.saveStatus = 'saved'
      } else {
        state.saveStatus = 'idle'
      }
      await refreshRevisions()
      store.showToast(`已建立新版本 v${res.revision.revNum}`)
      return true
    } catch (err) {
      if (ctx !== contextEpoch || epoch !== docEpoch || state.drawingId !== targetId) return false
      if (err instanceof api.VersionConflictError) {
        state.revisionOpen = false
        state.conflict = { open: true, detail: err.message, serverDrawing: err.current }
        return false
      }
      store.showToast(err instanceof Error ? err.message : '建立新版本失敗', 'error')
      return false
    }
  }

  async function restoreFromRevision(revNum: number): Promise<boolean> {
    if (state.candidateApplying) return false
    if (!state.drawingId || !state.workingEtag) return false
    if (store.isDirty.value && !window.confirm(`目前畫布尚有未儲存修改，確定要放棄未存內容並從 v${revNum} 回溯建立新版本？`)) {
      return false
    }
    const ctx = contextEpoch
    const epoch = docEpoch
    const targetId = state.drawingId
    const reqId = `rst_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
    try {
      const res = await api.restoreRevision(targetId, revNum, {
        expectedEtag: state.workingEtag,
        note: `從 v${revNum} 快照回溯建立`,
        requestId: reqId,
      })
      if (ctx !== contextEpoch || epoch !== docEpoch || state.drawingId !== targetId) return false
      docEpoch++
      revListSeq++
      previewSeq++
      state.previewRev = null
      store.loadDocument(res.drawing.document, false)
      applyDrawingMeta(res.drawing)
      state.saveStatus = 'saved'
      state.revisionOpen = false
      store.showToast(`已從 v${revNum} 真實還原並建立新版 v${res.revision.revNum}`)
      return true
    } catch (err) {
      if (ctx !== contextEpoch || epoch !== docEpoch || state.drawingId !== targetId) return false
      if (err instanceof api.VersionConflictError) {
        state.revisionOpen = false
        state.conflict = { open: true, detail: err.message, serverDrawing: err.current }
        return false
      }
      store.showToast(err instanceof Error ? err.message : '回溯版本失敗', 'error')
      return false
    }
  }

  async function submitCandidate(commands: SemanticCommand[] | api.FlowDraft): Promise<api.CandidateDetail | null> {
    const { drawingId, workingEtag } = state
    if (!drawingId || !workingEtag) throw Error('請先將圖面歸檔至專案再匯入候選 JSON')
    const epoch = docEpoch
    const revision = workspaceRevision.value
    const candidate = Array.isArray(commands)
      ? await api.submitCandidateCommands(drawingId, { baseEtag: workingEtag, commands })
      : await api.submitFlow(drawingId, workingEtag, commands)
    if (epoch !== docEpoch || revision !== workspaceRevision.value ||
        state.drawingId !== drawingId || candidate.drawingId !== drawingId) return null
    return candidate
  }

  async function adoptCandidate(candidate: api.CandidateSummary): Promise<boolean> {
    const { drawingId, workingEtag } = state
    if (state.candidateApplying || state.saveStatus === 'saving') return false
    if (!drawingId || !workingEtag || candidate.drawingId !== drawingId ||
        candidate.baseEtag !== workingEtag || candidate.status !== 'pending') {
      store.showToast('此候選的基準已過期，請重新產生候選', 'error')
      return false
    }
    if (store.isDirty.value) {
      store.showToast('請先儲存目前的編輯，再以新基準產生候選', 'warn')
      return false
    }

    const sentSeq = editSeq
    const epoch = docEpoch
    const revision = workspaceRevision.value
    const isCurrent = () => epoch === docEpoch && revision === workspaceRevision.value && state.drawingId === drawingId
    state.candidateApplying = true
    try {
      const result = await api.applyCandidateOnServer(drawingId, candidate.id, workingEtag)
      if (!isCurrent()) return false
      const drawing = result?.drawing
      if (result?.status !== 'applied' || result.candidateId !== candidate.id ||
          drawing?.id !== drawingId || !drawing.document || !drawing.workingEtag ||
          drawing.workingEtag === workingEtag) {
        throw Error('採用回應不完整')
      }
      if (editSeq !== sentSeq || state.workingEtag !== workingEtag) {
        const detail = '候選已儲存至伺服器。此分頁已有後續操作，請載入伺服器版或另存目前圖面。'
        state.conflict = { open: true, detail, serverDrawing: drawing }
        store.showToast(detail, 'warn')
        return true
      }
      store.applySavedDocument(drawing.document)
      applyDrawingMeta(drawing)
      state.saveStatus = 'saved'
      state.saveError = ''
      state.conflict = { open: false, detail: '', serverDrawing: null }
      store.showToast('已整批採用並儲存 AI 候選（Ctrl+Z 可復原）')
      return true
    } catch (err) {
      if (isCurrent()) {
        const detail = err instanceof Error ? err.message : '採用候選失敗'
        try {
          const latest = await api.getDrawing(drawingId)
          if (isCurrent() && latest.workingEtag !== workingEtag) {
            const msg = '採用回應中斷，但伺服器版本已更新。請載入最新版本或另存目前圖面。'
            state.conflict = { open: true, detail: msg, serverDrawing: latest }
            store.showToast(msg, 'warn')
            return false
          }
        } catch {
          // Offline or still unreachable; fall through to safe local retention.
        }
        if (isCurrent()) {
          store.showToast(detail + '。目前畫布已保留，請重新開啟圖面確認伺服器結果。', 'error')
        }
      }
      return false
    } finally {
      state.candidateApplying = false
    }
  }

  function resolveConflictLoadLatest() {
    const srv = state.conflict.serverDrawing
    if (!srv) return
    docEpoch++
    revListSeq++
    previewSeq++
    state.revisions = []
    state.previewRev = null
    store.loadDocument(srv.document, false)
    applyDrawingMeta(srv)
    state.conflict = { open: false, detail: '', serverDrawing: null }
    state.saveStatus = 'saved'
    store.showToast(`已載入伺服器最新版本 v${srv.currentRevNum}`)
  }

  function resolveConflictSaveCopy() {
    state.conflict.open = false
    state.saveAsOpen = true
    void refreshHub()
  }

  return {
    state,
    clearBinding,
    refreshHub,
    openHub,
    openDrawingById,
    startNewBlank,
    saveWorking,
    saveAsNewDrawing,
    openRevisions,
    selectPreviewRevision,
    commitNewRevision,
    restoreFromRevision,
    submitCandidate,
    adoptCandidate,
    resolveConflictLoadLatest,
    resolveConflictSaveCopy,
  }
}

export type CloudWorkspace = ReturnType<typeof createCloudWorkspace>
