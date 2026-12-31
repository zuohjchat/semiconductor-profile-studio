---
name: ui-design
description: 設計或修改介面、新增元件、建立新主題、調整版型與檢視企業 UI/UX 品質時使用。
---
# AI App Foundry UI/UX 與設計系統憲法

本規範確保未來 Copilot 在未參與初版設計的情況下，仍能持續產出風格一致、可長期維護且符合企業操作效率的畫面，同時保留產品團隊全面重設外觀的自由。

## 1. 依工作選擇合適的元件

以下類別、排列和元件是內建設計的使用指南。產品可以改用自訂 CSS、元件與視覺化套件，保留可操作性、清楚的回饋、樣式隔離與身分保護。工具頁可讓主要工作物件占用完整可用區域，工具位置與數量由產品決定。

新增頁面或功能時，優先組合以下共用介面元件與樣式類別：
- **頁面標頭**：`shared/ui/PageHeader.vue`（眉標 `eyebrow`、`<h1>` 標題、簡短說明與右上角操作插槽）。
- **狀態面板**：`shared/ui/StatePanel.vue`（統一處理 Loading、Empty、Error、Forbidden 與 Session Expired）。
- **訊息回饋**：`shared/ui/BannerNotice.vue`（`info` / `success` / `warning` / `danger`，支援 inline 操作按鈕）。
- **語意狀態**：`shared/ui/StatusBadge.vue`（圓點＋文字，不單靠顏色傳達狀態）。
- **對話框**：`shared/ui/UiDialog.vue`（原生 `<dialog>` + `showModal()`，含 `Esc` 關閉與防滾動穿透）。
- **圖示**：`shared/ui/AppIcon.vue`（純離線內嵌 SVG，禁止外連 CDN 圖示庫或外部字型服務）。
- **基礎控制項類別**（定義於 `shared/styles/components.css`）：`.ui-surface`、`.ui-btn`（`primary` / `ghost` / `danger` / `sm`）、`.ui-field`、`.ui-label`、`.ui-input`、`.ui-select`、`.ui-textarea`、`.ui-chip`、`.ui-mono`。

## 2. 資訊層次與操作優先順序

- **單一主要操作**：每個區塊或工具列最多只有一個 `.ui-btn-primary`，次要動作使用預設 `.ui-btn` 或 `.ui-btn-ghost`，破壞性動作使用 `.ui-btn-danger`。
- **拒絕裝飾性雜訊**：不要為了讓畫面看起來豐富，而發明不存在的 KPI 數字、假統計卡片、假通知鈴鐺或無法操作的按鈕。
- **高密度資料閱讀**：編號、金額、筆數、時間戳使用 `.ui-mono`（等寬對齊數字 `tabular-nums`）；長名稱一律允許折行（`overflow-wrap: anywhere`）或在窄工具列以 `text-overflow: ellipsis` 搭配 `title` 呈現。

## 3. 版型與導覽選擇

- **Template A（`side` 側邊導覽）**：適合多模組、高頻切換、資料管理與長時間操作。善用 `product.ts` 的 `group` 欄位將選單分組，桌機支援收合為圖示列，手機自動切換為覆蓋式抽屜。
- **Template B（`top` 上方導覽）**：適合 2–6 個主要流程、任務導向或輕量工具。桌機整合於單一上方標頭列，內容區採集中寬度閱讀。
- **業務元件與版型解耦**：功能頁不可寫死側欄寬度或判斷目前是 `side` 還是 `top`。

## 4. 每個資料頁必須具備的五種狀態

1. **Loading**：以 `StatePanel`（`loading`）或 `:aria-busy="loading"` 呈現，避免畫面劇烈跳動。
2. **Empty**：區分「尚無資料」與「篩選無結果」，後者必須提供「清除篩選」按鈕。
3. **Error**：明確說明原因，保留使用者輸入並提供「重新載入 / 重試」動作。
4. **Forbidden**：由 `Shell.vue` 與後端 `identity.require()` 雙重保護；前端隱藏不能取代後端驗證。
5. **Success / Notice**：以 `role="status"` 或 `BannerNotice` 給出簡潔確認，不以阻塞式 `alert()` 打斷作業。

## 5. 表單、草稿與登入保護

- 所有表單輸入必須透過 `shared/workspace.ts` 的 `protect()` 註冊離開提醒。
- 依框架指南使用 shared/workspace.ts 的 requestScope 綁定請求、檢查回應及取消訊號。用 computed 讀取權限。shared/recovery.ts 只允許核准的非機密文字，逾時不預覽，限同分頁、同帳號、同權限與原路由 30 分鐘內取回一次。驗證不重整切帳號、增撤權與舊回應。使用 registerDraft 與 restoreDraft 時需明列操作權限（**禁止**將密碼、憑證、令牌或附件二進位檔寫入 `sessionStorage`）。
- 網路暫時中斷由 `Shell.vue` 以非阻塞警示橫幅提示並保留畫面；真正 401 逾時則先暫存文字草稿並隱藏受保護業務資料，避免權限失效後外洩。

## 6. 新增主題或全面重設風格

樣式採五層分層管理（`frontend/src/shared/styles/`）：
1. `tokens.css`：設計尺度、字體、圓角、陰影與預設語意變數。
2. `base.css`：元素基礎排版、`:focus-visible`、`dialog` 防穿透與 `prefers-reduced-motion`。
3. `themes/<名稱>.css`：只定義 `:root[data-theme="<名稱>"]` 的色彩、字型、圓角、密度與 `color-scheme`（`light` 或 `dark`）。
4. `layout.css`：雙版型與手機抽屜結構。
5. `components.css`：共用基礎控制項。

**新增主題步驟**：
1. 在 `frontend/src/shared/styles/themes/<新名稱>.css` 建立 `@layer themes { :root[data-theme="<新名稱>"] { ... } }`（深色主題務必設定 `color-scheme: dark`）。
2. 在 `frontend/src/shared/styles/index.css` 新增 `@import "./themes/<新名稱>.css";`。
3. 在 `frontend/src/product.ts` 將 `theme` 改為 `<新名稱>`，執行 `python run.py check` 並以桌機與手機實際檢視對比、焦點與長內容。

## 7. 行動裝置與無障礙底線

- 內建版型的手機導覽採覆蓋式抽屜（不可長期展開占據半個螢幕）。
- 清冊範例的資料表格在窄螢幕（`<= 740px`）轉為清楚的卡片列，隱藏表頭，保留編號、分類、狀態與操作按鈕，不得出現水平捲軸。
- 自訂產品依工作選擇窄螢幕呈現。密集比較可在局部捲動，保留欄位關係和返回路徑，避免整頁溢出或關鍵操作被遮住。
- 所有可互動元素維持明確 `:focus-visible` 焦點環、可由鍵盤操作，且禁止引入任何執行期外網 CDN 資源。
