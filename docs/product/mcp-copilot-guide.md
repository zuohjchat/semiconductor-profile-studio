# 外部 AI Agent 與 GitHub Copilot CLI 本機 MCP 操作指南

本指南說明如何透過 Profile Studio 的 **薄型 MCP Server**（`backend/app/profile/mcp_server.py`）讓 **GitHub Copilot CLI** 或其他相容 MCP 的外部 Agent 讀取您授權的圖面、搜尋共用模組，並提交隔離的 **AI 候選（Ghost Candidate）** 供工程師審查採用。

> **安全邊界（HD-13 / HD-19）**：MCP Server 與網站共用同一套 FastAPI 權限、Headless TypeScript 幾何核心與 Provenance 防護。外部 Agent **只能**查詢授權資料並提交隔離候選，**不可**直接改寫工作稿、**不可**代為採用候選、**不可**發布公版，也**不開放**任意檔案讀取或 SQL 存取。

## 一、前置條件與啟動本機 Profile Studio

1. 先確認專案環境與前端已建置完成：
   ```powershell
   python run.py check
   ```
2. 啟動本機 Profile Studio 服務（預設 `http://127.0.0.1:8000`）：
   ```powershell
   python run.py start --port 8000
   ```

## 二、GitHub Copilot CLI MCP 設定方式

在您的 Copilot CLI MCP 設定檔（例如 `~/.copilot/mcp-config.json` 或專案 `.vscode/mcp.json`）加入以下設定：

```json
{
  "mcpServers": {
    "profile-studio": {
      "command": "uv",
      "args": [
        "run",
        "--directory",
        "D:/Code/semiconductor-profile-studio/backend",
        "python",
        "-m",
        "app.profile.mcp_server"
      ],
      "env": {
        "PROFILE_STUDIO_URL": "http://127.0.0.1:8000"
      }
    }
  }
}
```

> 此 stdio 橋接限本機示範的 loopback HTTP。企業環境使用已登入網站內的 JSON 候選匯入。企業 MCP 連線須等代理身分、工具授權範圍與稽核流程獲核准並驗收。

## 三、提供的最小 MCP 工具清單

| MCP 工具名稱 | 對應 API | 用途 |
|---|---|---|
| `profile_search_cards` | `GET /api/profile/knowledge/search?cardsOnly=true` | 依關鍵字、平台、材料、結構、站別、耐壓搜尋授權 Semantic Card |
| `profile_search_specs` | `GET /api/profile/knowledge/search?cardsOnly=true` | 依規格欄位鍵與數值區間（自動正規化 nm / μm）搜尋授權卡片 |
| `profile_get_module_version` | `GET /api/profile/knowledge/source/module/{id}/{v}` | 讀取指定模組之固定在架版本（下架或越權自動拒絕） |
| `profile_submit_flow` | `POST /api/profile/drawings/{id}/flow` | 提交 SiC Double Trench 關鍵站結構化 Flow，產生隔離候選（缺槽寬／開口時僅先產出獨立群組） |
| `profile_list_capabilities` | `GET /api/profile/schema/commands` | 探索可用繪圖命令與 JSON Schema |
| `profile_list_drawings` | `GET /api/profile/projects`, `/drawings` | 查詢本人有權讀取的專案與圖面 |
| `profile_get_drawing` | `GET /api/profile/drawings/{id}` | 讀取指定圖面結構、工程規格與 `workingEtag` |
| `profile_search_modules` | `GET /api/profile/modules` | 搜尋可重用的共用 Process Module 與預設參數 |
| `profile_create_target_drawing` | `POST /api/profile/drawings` | 在授權專案內建立空白目標圖面 |
| `profile_submit_candidate` | `POST /api/profile/drawings/{id}/commands` | 提交 `SemanticCommand[]` 並回傳驗證結果與隔離候選 |
| `profile_get_candidate_preview` | `GET /api/profile/drawings/{id}/candidates/{cid}` | 檢視候選差異摘要與產出結果 |

## 四、用 Copilot CLI 嘗試第一張 AI 圖面（合成測試案例）

1. 開啟瀏覽器連至 `http://127.0.0.1:8000/`，按左上角 **「⊞ 檔案庫」**，建立一個專案（例如 `SiC 650V Demo`）。
2. 在 Copilot CLI 中輸入以下提示詞（請使用合成規格表）：
   > 「請先呼叫 `profile_list_capabilities` 與 `profile_list_drawings` 找到 `SiC 650V Demo` 專案，用 `profile_create_target_drawing` 建立一張名為 `SiC_Trench_AI_Draft` 的目標圖面，再呼叫 `profile_submit_candidate` 新增一層 N+ Substrate、一層 N- EPI（厚度規格 10 μm）、一個 Gate Trench（閘氧工程規格 50 ± 5 nm、視覺厚度 12 px）與對應標註。」
3. 回到 Profile Studio 網頁，於檔案庫開啟 `SiC_Trench_AI_Draft`：
   - 畫布頂端自動浮現 **「✦ AI 候選」** 審查列，畫布以虛線半透明 Ghost 標出建議位置。
   - 可切換 **「👁 顯示 Ghost」** 對比原圖、按 **「✓ 整批採用」** 套用（按一次 `Ctrl+Z` 可完整復原），或按 **「✕ 捨棄」**。

## 五、真實 Fab Process Flow 繪圖建議與命令邊界

當外部 Agent 讀取真實企業 Excel（例如數百列的 Promis Flow）並透過 `profile_submit_candidate`（或直接呼叫 `POST /api/profile/drawings/{id}/commands`）繪製剖面初稿時，請遵循以下規則：

- **一般形狀與複雜輪廓**：`node.add` 除支援 `layer`、`trench`、`implant`、`callout`、`dimension` 外，亦開放 **`path`（自由多邊形／Bézier 曲線，2–256 錨點）**，適合繪製 LOCOS FOX 鳥嘴斜坡、順著 Poly 側壁爬升的共形包覆層（Conformal ONO / TEOS / Spacer）與斜壁金屬。
- **蝕刻挖洞 vs 溝槽去底膜**：
  - 對一般絕緣層（如 FOX / ILD / PSG）進行 Contact / Via 蝕刻挖洞，請先以 `node.add` 建立目標膜層與挖洞形狀，再呼叫 **`node.boolean` (`op: "subtract"`)**（僅允許操作目前畫板中未鎖定之 `ai_candidate` 物件，絕不影響人類已確認物件）。
  - `trench.remove_film_region` 僅用於移除或恢復 `trench` 內的底部貼壁氧化膜，不適用於一般膜層挖洞。
- **工程規格單位（含 `Å` 埃）**：`spec.set` 支援 `nm`、`um` 與 `A`（顯示為 `Å`，自動以 `10 Å = 1 nm = 0.001 μm` 正規化參與區間比較與搜尋）。
- **多站畫板與批次上限**：可呼叫 `doc.create_artboard` 建立多張關鍵站畫板（如關鍵製程站＋最終元件剖面，上限 20 張）；單次 `/commands` 批次上限為 **200 條指令**。若以本機腳本直接呼叫 HTTP 寫入 API，須附帶同源 `Origin` 標頭（如 `Origin: http://127.0.0.1:8000`），且所有提交均只產生隔離 Ghost 候選，須由工程師在網頁按「整批採用」才會寫入工作稿。

## 六、無 MCP 環境的 JSON 候選備援

若企業環境暫時限制 MCP 連線，可請外部 Agent 輸出標準 JSON：
```json
{
  "commands": [
    {
      "type": "node.add",
      "node": {
        "id": "ai_tr_1", "type": "trench", "name": "Gate Trench",
        "x": 340, "y": 120, "w": 96, "h": 150, "taper": 5, "radius": 10,
        "oxideThick": 12, "bottomEtch": false, "splitPoly": false,
        "oxideMat": "oxide", "fillMat": "poly_n", "lowerFillMat": "poly_p",
        "fillHeightRatio": 0.9, "visible": true, "locked": false
      }
    },
    {
      "type": "spec.set",
      "nodeId": "ai_tr_1",
      "paramKey": "oxideThick",
      "spec": { "nominal": 50, "min": 45, "max": 55, "unit": "nm" }
    }
  ]
}
```
於 Profile Studio 頂列 **「匯出 ▾ → 匯入外部 AI 候選 JSON…」** 貼上，系統會同樣透過後端共用核心驗證並以 Ghost 預覽呈現。
