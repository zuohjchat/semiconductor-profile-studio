---
name: feature-development
description: 在本專案新增或修改跨 Vue 與 Python 的業務功能，驗證資料相容與實際操作。
---
先讀 `docs/framework_框架指南.md` 與 `.github/skills/ui-design/SKILL.md`。變更 `product.ts` 功能時核對 `product.py`、強制授權、無權限直連、深連結、草稿保護（`protect` / `registerDraft` / `restoreDraft`）與 Loading / Empty / Error / Forbidden / Success 五種狀態。從使用者原話整理誰在什麼時候要得到什麼結果。先找既有共用元件（`shared/ui/`）與相同能力，確認唯一的正式資料來源。只在需要的層修改，先補舊資料和失敗案例，再完成新流程。執行 `python run.py check`。涉及 UI 時，以實際瀏覽器驗證桌機與手機操作。報告成功、失敗、未驗證的範圍，保留可重現步驟。

依框架指南使用 shared/workspace.ts 的 requestScope 綁定請求、檢查回應及取消訊號。用 computed 讀取權限。shared/recovery.ts 只允許核准的非機密文字，逾時不預覽，限同分頁、同帳號、同權限與原路由 30 分鐘內取回一次。驗證不重整切帳號、增撤權與舊回應。
