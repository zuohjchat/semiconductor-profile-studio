# 反重力施工交接

2027-01-01 第三輪審查已結束。從 Phase 2 Wave 1 開始，一次完成指定的一波。每段可獨立交辦。正式依據為 docs/product/README.md、decisions.md、當波 roadmap-and-workplan.md 與 acceptance.md。研究歸檔供參考。

## Phase 2 Wave 1｜讓 RD 每天能存圖、找圖、還原

請在 zuohjchat/semiconductor-profile-studio 以最新 main 為基準，保留未提交工作。先讀 docs/product/README.md、HD-16～21、roadmap-and-workplan.md 和 acceptance.md 的 2.1，再依 UIUX、SASD、document-model、ai-control-architecture 對照 V1 實作。第三輪原型只借用互動設計，資料行為以正式文件為準。這輪直接施工，只做 Phase 2 Wave 1。

從 RD 臨時開圖到下次找回舊版，一次接通前後端。空白圖零必填，頂列提供儲存與版本。Ctrl+S 首次才選專案與圖名，之後更新工作稿。Ctrl+Shift+S 留新版。檔案庫先做我的專案、基本搜尋、縮圖、歷史預覽與回溯成新版。沿用雙工作區、既有快捷鍵、底圖保護、出版風格、舊檔及本機備援。實際操作兩種筆電尺寸與明暗主題，別讓新介面擠掉畫布。

SQLite 接既有身分與授權，驗證雙分頁、重送、斷線、遲到回覆、未存修改和換帳號。先重現並同輪修好切畫板清 Undo、複製引用斷裂、匯出誤清 dirty、來源保護缺口。回溯要真的還原內容，不能只改版號。

沿用 TypeScript 核心，由 FastAPI 呼叫無狀態 Node CLI。提供 Schema 與命令批次驗證，成功只產生隔離候選，驗證錯誤、逾時與結果一致性。不新增常駐服務。本波不做外部 MCP、模型串接、公版、模組庫、Semantic Card 或製程時間軸。

依 2.1 驗收完整操作與回歸，跑 python run.py check，收斂同範圍問題並更新實作狀態。回報 commit、操作路徑、實測證據與未驗企業條件。不要自動進入下一波。

## Phase 2 Wave 2｜重用與交付

讀 docs/product 當波文件及上一波程式。依 HD-17～21 完成範本、公版白名單預覽與 Clone、固定版模組及升版覆寫、工程值和顯示分離、規格區間、文件共用變數、跨畫板樣式同步與可編輯 PPTX。用外部 Agent 透過最小 MCP 工具送候選，支援 JSON 備援及 Ghost 整批採用、捨棄與復原。實走 acceptance.md 2.2 與既有儲存旅程，跑 python run.py check，分開回報真實 Agent、PowerPoint 與替身測試。

## Phase 3 Wave 1｜網站局部精修

依 docs/product/ai-control-architecture.md 與 UIUX.md 接企業 Gateway，先用一個後端指定的文字模型。用選取情境、Ghost、逐項審查完成局部微調及單站初稿，沿用既有候選契約。補上 Semantic Card 和授權檢索。依 acceptance.md 3.1 驗證方案隔離、衝突、自修邊界、失敗後可手動工作及成本。跑 python run.py check，區分實際模型與替身結果。

## Phase 3 Wave 2｜SEM 與外部 Flow 試驗

依 docs/product/geometry.md、工程案例及當波驗收完成 SEM 校正、輪廓候選與設計量測對照。用 Copilot CLI 等核准工具讀指定 Excel 和本機知識，透過 MCP 建關鍵站候選，集中處理缺值。實測無校正、無權限與缺資料，跑 python run.py check，記錄可複用規則和人工修正量。

## Phase 4 Wave 1｜製程演進

依 docs/product/document-model.md、工程案例與 UIUX.md 完成 Flow Mapping、分站命令、實驗方案、時間軸及依賴重算。保留目標、人工站與多切面。依 acceptance.md 實測 20 站、不同流程、共用模組多次使用、插站及手動與 AI 結果一致。跑 python run.py check 並回報實際旅程。

## Phase 4 Wave 2｜看懂實驗差異

依 docs/product 當波規格打通 Step、Final Product 與 Engineering Diff，雙向定位、捲簾、並排、三態疊圖與會議輸出。依 acceptance.md 和 AI 架構第九節驗證偏差、無法對應切面、完整 Flow 候選與人工修正成本。跑 python run.py check，回報可靠範圍與限制。

## 後續回饋

先重現工作問題，更新相應權威文件。依 HD-10、13 判斷命令與授權影響，沿用既有入口，驗證原旅程與相關回歸。
