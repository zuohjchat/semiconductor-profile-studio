# 開工順序與企業平台里程碑施工計畫（Roadmap & Workplan）

本文件定義 `Semiconductor Profile Studio` 企業級雙層平台（底座：`Profile Studio` 繪圖與資產工作台 ＋ 上層：`Flow-to-Profile AI` 製程編譯器）的完整演進藍圖。

> **執行節奏規範（HD-10）**：每個大 Phase 固定規劃為 **2 Waves**，避免過度拆碎導致溝通成本膨脹；每個 Wave 結束皆須通過單元測試、`python run.py check` 與真實瀏覽器驗證，並嚴格遵守「**細節需求回寫＋AI 同步鐵律**」。

---

## Stage 0｜地基初始化與核心技術 POC（✅ 已完成）

| 任務 | 狀態 | 交付物 |
|---|---|---|
| **0.1 獨立建倉與外殼擴充** | ✅ 已完成 | 建立 `D:\Code\semiconductor-profile-studio`、完成 `width: 'canvas'` 擴充 (`e29dcad`) |
| **0.2 正式規格與 AI 架構歸檔** | ✅ 已完成 | 歸檔 `docs/product/` 完整規格與互動原型 (`289ac98`) |
| **0.3 POC 01/02/06 鎖版** | ✅ 已完成 | 鎖定 `clipper2-ts` 通過 12 題極端幾何驗證集、Vue 3 + Native SVG 與 `width: 'canvas'` 實機驗證 |

---

## Phase 1（V1.0）｜單機級專業剖面繪圖工作台（✅ 已完成）

| Wave | 狀態 | 完成內容 |
|---|---|---|
| **V1.0 · Wave 1** | ✅ 已完成 (`95dfcdb`) | `*.sprofile` 文件模型與驗證器、AI-Ready 統一 Command Bus、雙工作區（方案 A 停駐 / 方案 B 浮動 HUD）、Slate/Obsidian 主題、建立工具十字準星與鬼影預覽、Clipper2 真實溝槽與等厚膜 Offset、Branch 4 種鎖定條件、Bézier 鋼筆、陣列／鏡射／Smart Guides |
| **V1.0 · Wave 2** | ✅ 已完成 (`f5f6471`) | 類 Figma 結構樹（`＋` 新增、雙擊改名、拖曳排序與群組嵌套、分類／Z-Order 雙視圖、共用右鍵選單）、8 種基本幾何與吸管（`I`）、Pathfinder 四種布林運算、`Ctrl+K` 指令面板、4 套出版風格（含黑白列印風）與一鍵整理圖面、局部放大鏡／斷裂線／切面線／上下標快捷列、多畫板分頁與並排比較、舊圖 `Ctrl+V` 底圖與捲簾／`\` 閃切比對、個人元件庫、純淨 SVG / 透明與 2×·3× PNG / 多畫板組圖匯出 |

---

## Phase 2（V1.1）｜多專案多版本資產庫、站台範例庫與 AI Command Bridge（⏳ 下一步）

> **核心目標**：徹底解決「10 專案 × 20 張圖 × 多版本」歸檔與 `Ctrl+S` 存檔體驗、建立「站台公版範例庫（含去機敏發布）」、並打通 **FastAPI AI Command Bridge**，讓 Cursor / 外部 AI 不需 Computer Use 即可直接送 JSON 驅動畫圖。

### V1.1 · Wave 1｜5 層可組合知識庫核心（SQLite/PostgreSQL 就緒）、站台範例庫 API 與 AI Command Bridge
- **後端 5 層知識儲存層（`backend/app/profile/`）**：透過 Repository 抽象層（開發期用 **SQLite**、企業部署可無痛切換 **PostgreSQL**），以 `< 8` 張正規化表打好 **L0 規格表（`Spec Table`）→ L1 跨線共用模組（`Process Module`）→ L2 平台／專案／站序（含依賴 DAG 欄位預留）→ L3 版本與差異覆寫（`Revision / Delta`）→ L4 多維知識標籤（`Tags`）** 的資料地基，並接軌 `identity.py` 帳號權限隔離。
- **省 Token 知識檢索與自動摘要**：每次定稿存檔自動產生純文字 **Semantic Card（~50 tokens）** 與結構化 **Spec 索引（~30 tokens）**，開放 `GET /api/profile/knowledge/search`（零圖片檢索），為未來 AI 複用與 RAG 打底。
- **站台公版範例庫 API**：實作 `GET/POST /api/profile/templates`（含個人範本與站台公版）與 Clone 端點；發布為站台範例時，後端強制執行**去機敏淨化閘門**（自動剝離 `referenceImage`、驗證無危險腳本、標記發布者與版本）。
- **AI Command Bridge & Schema 探索**：實作 `GET /api/profile/schema/commands` 與 `POST /api/profile/drawings/{id}/commands`（接收 `SemanticCommand[]`，執行 schema 驗證與 `PROVENANCE_PROTECTED` 保護，寫入新 Revision 並回傳結構化結果），讓 Cursor / 外部 Agent 立即具備程式化畫圖能力。
- **閘門**：後端 pytest 覆蓋全部 L0–L4 CRUD、版本遞增、模組交叉引用、省 Token 知識搜尋、權限隔離、去機敏發布與 AI Command 寫入測試，`python run.py check` 全綠燈。

### V1.1 · Wave 2｜`Ctrl+S` 存檔升級、專案總管／站台範例庫 UI 與 `.pptx` 匯出
- **存檔快捷鍵與體驗全面升級**：全域攔截 `Ctrl+S`（不再存成 `.html`）與頂列獨立 **`儲存`** 按鈕；支援原地覆寫目前版本、`Ctrl+Shift+S` 存為新版本（自動遞增 `v1 → v2` 並可填備註），同時相容 Chrome/Edge 本機資料夾歸檔（File System Access API）作為離線備援。
- **專案總管與站台範例庫介面（Workspace Hub）**：左上角入口開啟三頁籤瀏覽視圖——**我的專案**（含 SVG 縮圖、版本歷史回溯）、**我的範本**、**站台公版範例**（取代寫死下拉選單，支援「發布目前圖面為範例」淨化確認彈窗與一鍵 Clone 開新檔）。
- **AI 即時同步預覽**：當外部 AI 透過 Command Bridge 更新目前開啟的圖面時，前端可一鍵重新載入最新 Revision 並查看 AI 變更摘要。
- **企業簡報交付（POC 05b）**：後端實作 `POST /api/profile/export/pptx`（`python-pptx` 原生 DrawingML 可編輯向量簡報匯出）。
- **閘門**：補齊前後端測試、`python run.py check` 全數通過、真實瀏覽器驗證 1280×720 / 1440×900 與明暗主題。

---

## Phase 3（V2.0）｜Flow-to-Profile AI 應用與人機共編（雙產品上層落地）

> **核心目標**：接通企業核准 LLM 與 Cursor Compiler，實現「自然語言／製程描述／舊圖 → AI 自動產出可編輯初稿 → 工程師審核微調」的人機共編閉環。

### V2.0 · Wave 1｜LLM Command Compiler、自我修正迴圈與 `ai_candidate` 審核流
- **後端 AI 草稿編譯服務**：實作 `POST /api/profile/ai-draft`，將自然語言／單站製程描述編譯為 `SemanticCommand[]`，若幾何閘門回傳錯誤（如 `FILM_PINCH_OFF`、`NEGATIVE_WIDTH`），自動將結構化錯誤回饋給 LLM 進行最多 3 輪自我修正。
- **前端 AI 預覽與 Provenance 審核流**：畫布支援「顯示 AI 推測項目」虛線微光標示；右側 Inspector 提供逐項 `[確認採用]` / `[微調]` / `[拒絕]`，並嚴格執行鐵律：AI 重算絕不靜默覆蓋 `user_specified` 與 `approved` 節點。

### V2.0 · Wave 2｜舊圖 / SEM 智慧輔助描圖與對話式局部修改
- **SEM / 舊圖邊界偵測輔助**：後端導入輕量影像處理（OpenCV / scikit-image）從上傳底圖偵測主要疊層界面與溝槽開口，產出可編輯的 `ai_candidate` 參數初稿。
- **對話式局部精修**：在工作台側欄提供精簡 AI 指令列（如「把中間溝槽加深 20% 並改成 Split-Gate」），直接轉為單一可 Undo 的 `BatchCommand`。

---

## Phase 4（V3.0）｜Multi-Step 製程演進推演與跨站差異比較（Impact Diff）

> **核心目標**：實現半導體專屬的「多站 Layer 卡通圖因果演進」——從基板一步步疊加／蝕刻到完整元件，改中間任一站點時由 AI 連動重算後續站點，並以視覺化差異比較讓工程師精準把關。

### V3.0 · Wave 1｜Process-Step Stack（依賴圖 Dependency DAG）與選擇性下游連動重算
- **雙維度製程站序模型與時間軸（`Process Timeline`）**：嚴格區分左側單畫布 `Z-Order` 圖層與下方橫向製程時間軸（`Step 1 基板 → Step 2 EPI → … → Step N` ＋ 固定 `★ 最終元件 Final Product`）；每站記載明確前置依賴（Dependency DAG）與規格綁定（`Spec Table`）。
- **企業 Process Flow 編譯器**：接軌 `semiconductor-profile-lab` 之雙溝槽與多階梯氧化層推演研究，將 Process Flow 批次編譯為多站 `Command[]` 序列並複用 L1 標準模組。
- **精準選擇性下游重算**：修改第 $k$ 站參數（或 Spec 規格數字）時，保留修改前完整快照（`Rev 1`），依 Dependency DAG **僅標記真正受影響之下游站點為 🟡 待重算（無關站點維持 🟢 跳過不誤改）**，交由幾何引擎＋AI Compiler 連動重算產生 `Rev 2`。

### V3.0 · Wave 2｜雙層差異比較（單站 Step Diff ＋ 最終元件 Final Product Diff）與簽核交付
- **雙層幾何與規格差異引擎（Impact Diff）**：同時支援「**單站 Layer 前後差異**（點任一受影響站看 `Rev 1 vs Rev 2`）」與「**最終合成元件總覽差異**（`★ 最終元件` 頁籤看全部站點疊完後的完整長相與規格變化總表）」。
- **視覺化 Diff 檢視與審核**：複用捲簾滑動比對（Split Curtain）與並排比較模式，在畫布上以語意色高亮「新增區域（綠）、幾何／膜厚變動（橘）、移除區域（紅虛線）」，工程師可逐站確認採用、保留原站或匯出「變更前後對照組圖（PNG / PPTX）」供製程審查會議簽核。
