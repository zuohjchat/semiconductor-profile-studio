# Profile Studio 施工交接

## 目前唯一施工任務｜Antigravity 3.2b 收斂與 Phase 4 Wave 1

從最新 main 開 feat/studio-process-timeline，保留使用者現有修改。一次完成標線正確性、現有介面精修與可操作的逐站演進。先以 acceptance.md 第七節重現並建立回歸，讓修正後的標線跟著跨站命令重播。依 HD-23、HD-24、URD、UIUX 第十及十一節、document-model、SASD 與 ai-control-architecture 的 4.1 範圍施工。Antigravity 負責前後端、介面、測試與整合，中途不另等交接。完成全套 check、真實瀏覽器與出版驗證，更新文件與 operations，推送分支並回報 SHA、實測及缺口。未授權合併 main。

同一任務須完成 URD、文件模型、UIUX、SASD、AI 與 acceptance 的 4.1 跨站設計規格檢查。先區分規格要求、設計結果及外部實測，保留實測資料，再接上逐站依賴與 Final 檢查。以 200→170 nm 案例提供可操作證據。跨方案 NG 比較出版留在 4.2。

## 歷史交接（2.1 至 3.2a，僅供回歸查考）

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

## 後續 Phase 4 Wave 2｜看懂實驗差異

依 docs/product 當波規格打通 Step、Final Product 與 Engineering Diff，雙向定位、捲簾、並排、目標與推演雙態疊圖與會議輸出。依 acceptance.md 和 AI 架構第九節驗證偏差、無法對應切面、外部候選與人工修正成本。跑 python run.py check，回報可靠範圍與限制。

## 後續回饋

先重現工作問題，更新相應權威文件。依 HD-10、13 判斷命令與授權影響，沿用既有入口，驗證原旅程與相關回歸。
