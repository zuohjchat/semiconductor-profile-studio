# Profile Studio 施工交接

2027-01-01 第三輪審查已結束。目前從 Phase 3 Wave 2 開始，2.1 至 3.1 僅供歷史查考，一次完成指定的一波。每段可獨立交辦。正式依據為 docs/product/README.md、decisions.md、當波 roadmap-and-workplan.md 與 acceptance.md。研究歸檔供參考。

## Phase 2 Wave 1｜讓 RD 每天能存圖、找圖、還原

請在 zuohjchat/semiconductor-profile-studio 以最新 main 為基準，保留未提交工作。先讀 docs/product/README.md、HD-16～21、roadmap-and-workplan.md 和 acceptance.md 的 2.1，再依 UIUX、SASD、document-model、ai-control-architecture 對照 V1 實作。第三輪原型只借用互動設計，資料行為以正式文件為準。這輪直接施工，只做 Phase 2 Wave 1。

從 RD 臨時開圖到下次找回舊版，一次接通前後端。空白圖零必填，頂列提供儲存與版本。Ctrl+S 首次才選專案與圖名，之後更新工作稿。Ctrl+Shift+S 留新版。檔案庫先做我的專案、基本搜尋、縮圖、歷史預覽與回溯成新版。沿用雙工作區、既有快捷鍵、底圖保護、出版風格、舊檔及本機備援。實際操作兩種筆電尺寸與明暗主題，別讓新介面擠掉畫布。

SQLite 接既有身分與授權，驗證雙分頁、重送、斷線、遲到回覆、未存修改和換帳號。先重現並同輪修好切畫板清 Undo、複製引用斷裂、匯出誤清 dirty、來源保護缺口。回溯要真的還原內容，不能只改版號。

沿用 TypeScript 核心，由 FastAPI 呼叫無狀態 Node CLI。提供 Schema 與命令批次驗證，成功只產生隔離候選，驗證錯誤、逾時與結果一致性。不新增常駐服務。本波不做外部 MCP、模型串接、公版、模組庫、Semantic Card 或製程時間軸。

依 2.1 驗收完整操作與回歸，跑 python run.py check，收斂同範圍問題並更新實作狀態。回報 commit、操作路徑、實測證據與未驗企業條件。不要自動進入下一波。

## Phase 2 Wave 2｜重用與交付

讀 docs/product 當波文件及上一波程式。依 HD-17～21 完成範本、公版白名單預覽與 Clone、固定版模組及升版覆寫、工程值和顯示分離、規格區間、文件共用變數、跨畫板樣式同步與可編輯 PPTX。用外部 Agent 透過最小 MCP 工具送候選，支援 JSON 備援及 Ghost 整批採用、捨棄與復原。實走 acceptance.md 2.2 與既有儲存旅程，跑 python run.py check，分開回報真實 Agent、PowerPoint 與替身測試。

## Phase 3 Wave 1｜網站局部精修

同一波、同一分支，依序交接。第二段從第一段已推送的 SHA 接續。

### Codex

在 zuohjchat/semiconductor-profile-studio 最新 main 開 feat/studio-ai-wave1，先讀 docs/product/README.md、HD-16～22 與 3.1 正式文件。直接實作網站局部編輯與知識重用。依 ai-control-architecture.md 第八節把 Gateway、授權檢索、Semantic Card、選取與未存基準、依賴重播、部分採用、儲存及復原接通既有 Command Bus、Node、FastAPI 和 Ghost。提供可由現有編輯器實走的入口及共用狀態，交代元件綁定與各狀態範例，讓下一位直接完成互動。不要另建聊天頁、假業務邏輯或多站引擎。企業協定未知時隔離接頭與測試替身，不假設供應商。依 acceptance.md 第六節實跑核心、整合與瀏覽器旅程及 python run.py check，同範圍問題直接修完。更新文件並推送分支，回報 SHA、實測、限制與接手方式。

### Antigravity

接續 `feat/studio-ai-wave1` 最新提交，在同分支完成工程師從選取、下指令、看懂差異到採用及繼續畫圖的整段體驗。依 `docs/product/UIUX.md` 第九節與 `acceptance.md` 第六節直接施工。精修浮動列、實際幾何疊圖、依賴勾選、來源卡與異常恢復。沿用真實狀態與候選契約（入口元件 `frontend/src/features/profile/panels/StudioAi.vue`、候選列 `GhostCandidateBar.vue`、疊圖 `GhostOverlay.vue`、重播 `state/aiReplay.ts`、編譯與安全驗證 `commands/ai.ts` / `commands/aiSafety.ts`、知識搜尋 `HubKnowledgeTab.vue`），不在 UI 重算工程值或另造資料。本機重現成功、補值、相依部分採用、502 失敗、504 逾時、409 衝突與 503 未配置之步驟見 `docs/product/operations.md`。保留停駐、HUD、主題及既有操作。實際操作瀏覽器並修完範圍內問題，執行 `python run.py check`，更新文件、推送並附前後畫面、SHA、測試和未測項。

## Phase 3 Wave 2｜底圖描圖、卡通圖標線分層與外部 Flow（依 HD-23 收斂）

### 3.2a（已完成並合併至 `main`）

已完成底圖兩點校正、局部 ROI 邊界輔助描圖轉可編輯路徑、大圖文字 AI 保護、公版深度淨化、SiC Double Trench 雙版面 Excel/CSV 解析與 MCP 知識卡片／固定版模組／Flow 補值審查，以及 Headless Bundle 同步檢查（`python run.py check`）。依 HD-23 不做真實 TEM/SEM 標線器、Benchmark 跨圖重定位與含原圖 SEM 成果匯出。

### 3.2b（下一步施工｜卡通圖 Spec 標線分層＋互動精修）

從最新 `main` 開 `feat/spec-dimension-layers`。依 **HD-23**、`docs/product/UIUX.md` 第十節、`document-model.md` 3.2 節與 `acceptance.md` 第七節直接施工：先接通選取結構到自動標線、預覽、部分採用、更新與重跑去重，再完成卡通圖上的 **Spec 尺寸標線強化**（編號、綁定工程上下限、文字獨立拖移避讓）與 **多組標線分層切換器**（讓複雜剖面可分層開關不同組標線、避免重疊、匯出依可見組輸出）、規格面板多筆外部實測對照，以及底圖輔助描圖與 `FlowReview.vue` 在 1280×720／1440×900、停駐／HUD、明暗主題的互動精修。實跑瀏覽器驗證與 `python run.py check`，更新文件並推送。

## Phase 4 Wave 1｜製程演進

依 docs/product/document-model.md、工程案例與 UIUX.md 完成 Flow Mapping、分站命令、實驗方案、時間軸及依賴重算。保留目標、人工站與多切面。依 acceptance.md 實測 20 站、不同流程、共用模組多次使用、插站及手動與 AI 結果一致。跑 python run.py check 並回報實際旅程。

## Phase 4 Wave 2｜看懂實驗差異

依 docs/product 當波規格打通 Step、Final Product 與 Engineering Diff，雙向定位、捲簾、並排、三態疊圖與會議輸出。依 acceptance.md 和 AI 架構第九節驗證偏差、無法對應切面、完整 Flow 候選與人工修正成本。跑 python run.py check，回報可靠範圍與限制。

## 後續回饋

先重現工作問題，更新相應權威文件。依 HD-10、13 判斷命令與授權影響，沿用既有入口，驗證原旅程與相關回歸。
