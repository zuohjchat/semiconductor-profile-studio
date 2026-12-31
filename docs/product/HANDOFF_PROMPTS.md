# 開新 Session 接續開工提示詞手冊（Handoff Prompts）

每次開啟新的 AI 對話（Antigravity / Copilot / Codex / Cursor），請先將工作區開啟在 **`D:\Code\semiconductor-profile-studio`**，再依目前進度複製對應的提示詞貼上，即可無縫接續開發、零上下文斷層。

> **2-Wave 開發節奏（HD-10）**：每個大 Phase 固定以 **2 個 Wave** 完成。每個 Wave 結束必跑單元測試、`python run.py check` 與實機驗證，並確保 **AI Parity Gate**（所有新功能皆走 `commands/bus.ts` 並同步暴露給 AI Command Bridge）。

---

## ✅ 已完成階段歸檔（Stage 0 & Phase 1 · V1.0）

- **Stage 0（地基、外殼擴充、POC 01/02/06）**：✅ 已完成（`e29dcad`, `289ac98`）
- **Phase 1 · V1.0 Wave 1（文件模型、Command Bus、雙工作區、Clipper2 幾何原語）**：✅ 已完成（`95dfcdb`）
- **Phase 1 · V1.0 Wave 2（類 Figma 結構樹、基本幾何、Pathfinder、`Ctrl+K`、4 套出版風格、工程標註、多畫板、底圖比對、個人元件庫、純淨匯出）**：✅ 已完成（`f5f6471`）

---

## 1. Phase 2（V1.1）· Wave 1 開工提示詞（FastAPI 專案多版本資產庫 + 站台範例庫 + AI Command Bridge）

> 請先閱讀以下文件建立完整上下文：
> - `docs/product/README.md`、`decisions.md`、`SASD.md`、`document-model.md`、`ai-control-architecture.md`、`roadmap-and-workplan.md`
> - `.github/copilot-instructions.md` 與目前 `backend/app/`、`frontend/src/features/profile/commands/` 程式碼
>
> 現在進入 **Phase 2（V1.1）· Wave 1**，請完成後端資產管理與 AI 操縱核心（不破壞既有 Foundry 外殼與 `identity.py` 認證機制）：
> 1. **個人多專案與多版本儲存層（`backend/app/profile/`）**：
>    - 以 SQLite 建立 `Project → Drawing → Revision (v1, v2, v3...)` 資料表，支援儲存完整 `*.sprofile` JSON、版本備註（`revisionNote`）、SVG 縮圖與帳號擁有者權限隔離（私人專案僅本人可讀寫）。
>    - 提供 `GET/POST/PATCH/DELETE /api/profile/projects` 與 `GET/POST/PUT /api/profile/drawings/{id}`（含建立新版本、讀取歷史版本列表與回溯）。
> 2. **站台公版範例庫 API（`/api/profile/templates`）**：
>    - 支援「個人範本（`personal_template`）」與「站台公版範例（`site_gallery`）」查詢、發布與一鍵 Clone 開新檔（Clone 必為獨立複本，絕不修改公版）。
>    - 發布至 `site_gallery` 時，後端強制執行**去機敏淨化閘門**（自動剝離 `referenceImage`、驗證無危險腳本／非有限數值、寫入 `provenance` 發布紀錄）。
> 3. **AI Command Bridge & Schema 自我探索（取代 Computer Use）**：
>    - 實作 `GET /api/profile/schema/commands`：輸出目前所有 `SemanticCommand` 的完整 JSON Schema，讓 Cursor / 外部 LLM 動態發現繪圖指令。
>    - 實作 `POST /api/profile/drawings/{id}/commands`：接收 `SemanticCommand[]`（帶 `provenance: 'ai_candidate'`），執行 schema 與 `PROVENANCE_PROTECTED` 檢查，將結果寫入新 Revision 並回傳結構化成功／錯誤碼供 AI 自我修正。
> 4. 補齊完整後端 `pytest` 測試（CRUD、版本遞增、權限隔離、去機敏淨化、AI Command Bridge 寫入與錯誤攔截），確保 `python run.py check` 全數通過後 commit 並 push 到 `main`。

---

## 2. Phase 2（V1.1）· Wave 2 開工提示詞（`Ctrl+S` 存檔升級 + 專案總管／站台範例庫 UI + `.pptx` 匯出）

> 請先閱讀 `docs/product/UIUX.md`、`URD.md`、`roadmap-and-workplan.md`、`ai-control-architecture.md` 與剛完成的 V1.1 Wave 1 後端 API 及 `frontend/src/features/profile/` 程式碼。
>
> 現在進入 **Phase 2（V1.1）· Wave 2**，請完成前端資產管理體驗與企業交付升級（維持「畫布永遠是主角」，單檔上限 500 行）：
> 1. **`Ctrl+S` 存檔全面升級**：
>    - 全域攔截 `Ctrl+S`（徹底禁止觸發瀏覽器「另存網頁 `.html`」）與 `Ctrl+Shift+S`（存為新版本 `v1 → v2` 並可輸入版本備註）。
>    - 在頂列加入獨立、醒目的 **`儲存`** 按鈕與版本徽章（如 `v2`）；已歸檔圖面按 `Ctrl+S` 原地存檔，新圖則彈出選擇目標專案與檔名；同步提供 Chrome/Edge File System Access API 本機資料夾歸檔作為離線備援。
> 2. **專案總管與站台範例庫（Workspace Hub）**：
>    - 在頂列左上角新增「檔案庫」切換入口，展開三頁籤瀏覽視圖：**我的專案**（依專案資料夾分類、SVG 縮圖卡片、歷史版本列表與一鍵回溯）、**我的範本**、**站台公版範例**（取代寫死的 3 個下拉範例，支援分類搜尋與一鍵 Clone 開新檔）。
>    - 提供「發布為範例」對話框，明確顯示去底圖／去機敏檢查項目後發布為個人範本或站台公版範例。
> 3. **AI Command Bridge 即時同步與原生 `.pptx` 匯出**：
>    - 當外部 AI 透過後端寫入新 Revision 時，工作台顯示提示並支援一鍵載入最新 AI 產物。
>    - 後端實作 `POST /api/profile/export/pptx`（使用 `python-pptx` 輸出原生可編輯向量投影片），前端匯出選單新增「匯出可編輯 PowerPoint (.pptx)」。
> 4. 補齊單元測試、執行 `python run.py check` 全數通過，並在真實瀏覽器驗證 1280×720 / 1440×900 與明暗主題（包含 `Ctrl+S`、建專案、存 v2、發布範例、Clone 開新檔）後 commit 並 push 到 `main`。

---

## 3. Phase 3（V2.0）· Wave 1 開工提示詞（AI 初稿編譯器 + 自我修正迴圈 + `ai_candidate` 審核流）

> 請先閱讀 `docs/product/ai-control-architecture.md`、`decisions.md`、`roadmap-and-workplan.md` 與現行前後端程式碼。
>
> 現在進入 **Phase 3（V2.0）· Wave 1（Flow-to-Profile AI 上線）**：
> 1. **後端 AI 草稿編譯服務（`POST /api/profile/ai-draft`）**：串接可設定的企業 LLM Provider，讀取自然語言或製程描述，依據 `GET /api/profile/schema/commands` 產出 `SemanticCommand[]`，並實作最多 3 輪的「幾何驗證錯誤碼 → 自動修正重試」閉環。
> 2. **前端 `ai_candidate` 審核流**：畫布支援「標示 AI 推測項目」虛線微光開關；右側 Inspector 與審核列提供逐項／批次 `[確認採用]`（轉 `user_specified`）、`[微調]`、`[拒絕]`，嚴格驗證 AI 重算絕不覆蓋 `user_specified` / `approved` 節點。
> 3. 補齊 Mock LLM 單元測試與整合測試，通過 `python run.py check` 與瀏覽器實機驗證後 commit 並 push。

---

## 4. Phase 3（V2.0）· Wave 2 開工提示詞（SEM 智慧輔助描圖 + 對話式局部精修）

> 請先閱讀 `docs/product/ai-control-architecture.md`、`URD.md`、`roadmap-and-workplan.md` 與 V2.0 Wave 1 程式碼。
>
> 現在進入 **Phase 3（V2.0）· Wave 2**：
> 1. **舊圖 / SEM 智慧輔助描圖**：後端實作輕量邊界偵測服務，從使用者上傳的參考底圖偵測主要疊層界面與溝槽輪廓，轉為 `ai_candidate` 參數初稿疊合於底圖上，供工程師透過捲簾比對微調。
> 2. **工作台對話式局部精修**：在畫布側邊／`Ctrl+K` 面板整合精簡 AI 精修輸入框（例如「將中間溝槽加深 20% 並改為 Split-Gate」），編譯為單一可 Undo 的 `BatchCommand` 並完整保留人工鎖定節點。
> 3. 完成測試、`python run.py check` 與真實瀏覽器驗證後 commit 並 push。

---

## 5. Phase 4（V3.0）· Wave 1 開工提示詞（Process-Step Stack 多站演進鏈 + 改前站下游連動重算）

> 請先閱讀 `docs/product/decisions.md`（HD-09）、`document-model.md`（第五節）、`roadmap-and-workplan.md` 與現行程式碼。
>
> 現在進入 **Phase 4（V3.0）· Wave 1（多層製程演進推演）**：
> 1. **Process-Step Stack 模型與 UI**：區分單畫布 `Z-Order` 圖層與跨站 `stepChain`（`Step 1 基板 → Step 2 EPI → … → Step N 完整元件`），實作製程站序時間軸列，讓每一站皆有獨立卡通圖且可依序累加演進。
> 2. **Process Flow 編譯器與上游變更連動重算**：支援匯入結構化 Process Flow 展開多站 `Command[]`；當工程師修改第 $k$ 站參數時，保留修改前快照（`Rev 1`），自動標記受影響的第 $k+1 \to N$ 站並透過幾何引擎＋AI Compiler 連動重算產生 `Rev 2`。
> 3. 補齊多站演進與連動重算單元測試，通過 `python run.py check` 與瀏覽器驗證後 commit 並 push。

---

## 6. Phase 4（V3.0）· Wave 2 開工提示詞（跨版本／跨站幾何差異比較 Impact Diff + 簽核交付）

> 請先閱讀 `docs/product/UIUX.md`（第五節）、`decisions.md`（HD-09）、`roadmap-and-workplan.md` 與 V3.0 Wave 1 程式碼。
>
> 現在進入 **Phase 4（V3.0）· Wave 2（差異比對與簽核交付）**：
> 1. **幾何差異比對引擎（Impact Diff）**：比對 `Rev 1 vs Rev 2`（或改第 $k$ 站後的受影響下游站點），計算新增／變動／移除的節點與幾何輪廓。
> 2. **視覺化 Diff 檢視與審核**：複用捲簾滑動比對（Split Curtain）與並排檢視，以語意色高亮新增（綠）、尺寸／位置變動（橘）、移除（紅虛線），右側提供差異清單逐站確認採用、回溯或匯出「變更前後對照組圖（PNG / PPTX）」。
> 3. 完成全套測試、`python run.py check` 與瀏覽器實機驗證後 commit 並 push。

---

## 7. 通用模板｜使用者細節需求回寫與 AI 同步變更提示詞（HD-10）

> 當真實使用者提出新的細節需求或體驗優化時，請複製以下提示詞，確保**先回寫規格、同步 AI 接口、再改程式**：
>
> 「使用者回饋了以下細節需求：`<在此貼上具體需求>`。
> 請嚴格遵守 `docs/product/decisions.md`（HD-10）與 `ai-control-architecture.md` 第六節的 **AI Parity Gate**：
> 1. 先將此細節需求回寫至對應的 `docs/product/` 文件（`UIUX.md` / `URD.md` / `document-model.md` / `ai-control-architecture.md`）。
> 2. 評估並實作對應的 `SemanticCommand`（走 `commands/bus.ts`，支援 Undo/Redo 與 Provenance），並同步更新後端 AI Command Bridge Schema，確保人類與 AI 操作能力 100% 對齊。
> 3. 完成實作與單元測試，執行 `python run.py check` 全數通過並在真實瀏覽器驗證後 commit 與 push。」
