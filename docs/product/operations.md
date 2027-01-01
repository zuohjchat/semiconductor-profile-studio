# 來源與維護（Operations）

## Studio AI 的開通、驗證與停用

網站預設關閉模型服務。RD 在畫布要求預覽時會看見未配置提示，手動編輯及儲存仍可用。企業 Gateway 協定、企業登入與實際模型品質尚待企業環境驗證。以下兩種模式均不代表企業已驗收。

### 本機驗收

完成前端建置後，在專案根目錄用新的 PowerShell 工作階段執行下列指令。使用獨立測試資料庫，避免把驗收圖寫入日常工作區。

```powershell
$env:FOUNDRY_AUTH = 'local'
$env:FOUNDRY_DEMO = 'editor'
$env:PROFILE_DB_PATH = Join-Path $env:TEMP ("studio-ai-" + [guid]::NewGuid() + ".db")
$env:PROFILE_AI_MODE = 'stub'
$env:PROFILE_AI_TIMEOUT_SECONDS = '3'
python run.py start --port 8010
```

開啟 [測試工作區](http://127.0.0.1:8010/)，點選 Studio AI。替身只辨識有限指令，不會連線或記錄估算用量。企業登入模式拒絕啟用替身。

| 操作 | 預期結果 |
|---|---|
| 清空選取，輸入「建立溝槽深200px」，再改成「建立溝槽寬100px 深200px」 | 先要求補寬度，再顯示可編輯初稿。未存稿採用後仍須自行存檔 |
| 由搜尋選定可讀模組版本後輸入「使用模組」 | 只取該版。下架後重新核對會拒絕採用 |
| 選可調溝槽，輸入「右移10px 圓角設為5px 填充材料改為oxide」或「加深20%」 | 個別顯示差異。受保護或幾何不合法時保留原稿 |
| 選單一可調溝槽，輸入「相依測試」 | 右移、依賴右移的下移、獨立圓角。取消右移後只有圓角可採用 |
| 清空選取，輸入「字級設為16」或「隱藏圖例」 | 只提議目前畫板的出版變更 |
| 輸入「模擬逾時」，等候期間取消、手改或等到逾時 | 不套用舊回應。逾時回傳 504 |
| 輸入「模擬失敗」或「模擬非法命令」 | 502，無文件變更 |
| 另一分頁更新相同雲端圖，再由舊分頁提出要求 | 409，先核對圖面 |
| 停服後執行 `Remove-Item Env:PROFILE_AI_MODE` 並重啟 | 503，仍可手動操作 |

### 企業環境的接頭邊界

只有在部署方另行提供符合 Studio 契約的 HTTPS 端點時才使用以下設定。網址與模型代碼皆為占位。由部署祕密管理系統僅向 FastAPI 執行程序注入 `PROFILE_AI_KEY`，不要放入前端建置、提示詞、診斷輸出或版本庫。

```ini
PROFILE_AI_MODE=studio-v1
PROFILE_AI_URL=https://relay.example.invalid/studio/v1/proposal
PROFILE_AI_MODEL=approved-text-model
PROFILE_AI_TIMEOUT_SECONDS=30
```

[studio_adapter](../../backend/app/profile/ai_gateway.py) 以 POST 傳送 `model`、`instructions`、`outputSchema` 與 `input`，認證標頭為 `X-Studio-Key`。只送輸入指令、選取 ID 與類型、選用模組版本和參數名稱。使用者自行輸入的指令也會送出，請勿輸入憑證。端點需直接回傳未壓縮 JSON，大小至多 64 KiB。例如 `{"operations":[{"id":"tr1","field":"h","mode":"percent","value":20}]}` 或 `{"clarification":"請提供寬度及單位"}`。可附 `usage.inputTokens`、`usage.outputTokens`，缺值表示未提供。企業協定不同時只替換該接頭並補契約測試。正式啟用前請核對憑證、受信任端點、模型識別、撤權、逾時與稽核遮罩。停用時移除模式及憑證並重啟 FastAPI，無需回復資料庫。

[FastAPI 路由](../../backend/app/profile/ai_router.py) 的 `POST /api/profile/ai-draft` 和 `POST /api/profile/ai-draft/check` 都要求寫入權限，後者只重新核對基準與來源。請求上限 8 MiB，最多 64 個目標、64 項提議，每個程序最多同時等待四筆模型請求。Gateway 等候時間可設 1 至 45 秒，前端生成限時 60 秒，其餘一般請求維持 15 秒。斷線會取消本機等待，不保證上游停止計費。維運請監看 429、502、503、504 比例，保持標頭、輸入、模型回應及工作副本不落日誌。

從 `backend` 執行 `uv run --locked python -m pytest -q tests/test_ai_gateway.py`。測試以本機替身與 HTTP 模擬傳輸檢查輸入最小化、認證、斷線、逾時、範圍及來源下架，不需企業憑證。

## Phase 3 Wave 2：SEM 成果授權、外部 Flow POC 與 Bundle 同步檢查

### 受控 SEM 成果輸出（預設關閉）

一般 SVG / PNG / PPTX 匯出及站台公版發布永遠排除參考底圖、SEM 量測線、Benchmark 與私有欄位。獨立 SEM 成果輸出（`POST /api/profile/export/sem/access` 與 `POST /api/profile/export/sem`，支援 PNG 與原生可編輯 DrawingML PPTX）預設關閉，僅當後端環境變數 `PROFILE_SEM_EXPORT_GRANTS` 明確以 JSON 對應 `owner -> [image_sha256, ...]` 且使用者具 `profile:read` 與 `profile:write` 權限時開放：

```powershell
# 範例：僅授權 local:editor 匯出合成切片 examples/sem/a.png（未列入之圖片預設拒絕）
$env:FOUNDRY_AUTH = 'local'
$env:FOUNDRY_DEMO = 'editor'
$env:PROFILE_AI_MODE = 'stub'
$env:PROFILE_DB_PATH = Join-Path $env:TEMP ("studio-wave2-" + [guid]::NewGuid() + ".db")
$env:PROFILE_SEM_EXPORT_GRANTS = '{"local:editor":["5c2fec37716df834c95bd1c1d8d37de7924e82a5b7d3a5348b8ae85ccb2086f7"]}'
python run.py start --port 8010
```

輸出端會以原始像素重建乾淨 RGB 影像（移除 EXIF／文字區塊／隱藏 Alpha），僅包含該張原圖底層與已確認正式量測線、箭頭與文字（不含設計向量、未採用候選與控制點）。若未設 `PROFILE_SEM_EXPORT_GRANTS`、影像雜湊不符、尺寸或校正不符，回傳 403 / 409。

### 合成 SEM 基準與本機測試

- 重新產生雙圖合成 SEM 切片與真值：`python examples/sem/generate.py`（操作步驟與合成誤差紀錄見 [examples/sem/readme_合成切片.md](../../examples/sem/readme_合成切片.md)）。
- 前端演算法、多點規格對照與大圖文字 AI 投影測試：`Set-Location frontend; npm test -- --run`（涵蓋 `semEdges.test.ts`、`sem.test.ts`、`aiProjection.test.ts`）。
- 後端大圖 AI、受控出版與外部 Flow 測試：`Set-Location backend; uv run --locked python -m pytest -q tests/test_sem_ai.py tests/test_sem_export.py tests/test_flow.py`。

### 外部 Excel Flow 本機解析與候選備援

- 本機顯式解析器（不對 API / MCP 開放任意路徑）：`uv run --directory backend python -m app.profile.flow_import docs/product/examples/sic-flow.xlsx`（或 `.csv`）。同時支援列向與轉置表格，拒絕公式、NaN、非正數與超過 16×16 的試驗表。
- 無 MCP 環境時，可將 [sic-flow.json](examples/sic-flow.json) 貼入頂列「匯出 ▾ → 匯入外部 AI 候選 JSON…」，於 Ghost 列點選「Flow 來源與補值」核對六站來源儲存格、補齊槽寬／開口位置／回蝕終點後重建並採用。

### Headless Core Bundle 同步檢查

`python run.py check` 的 `Headless` 階段會執行 `node frontend/scripts/build-headless.mjs --check`，直接於記憶體重新打包並比對 `backend/app/profile/core/profile-core-cli.mjs`（不覆寫原檔）。若 TypeScript 核心更新但未重新建置，檢查會以非零碼失敗；請執行 `node frontend/scripts/build-headless.mjs` 後再重跑 `python run.py check`。

### 仍待企業環境驗證事項

- 真實企業 SEM 切片（低對比、多雜訊、非理想邊界、既有儀器標線干擾）的邊界偵測與人工修正成本。
- 企業實務異質 Excel Process Flow、真實 Copilot CLI / 企業 MCP 代理身分與跨部門權限。
- 企業實際 AI Gateway 協定、反向代理請求容量上限（413 邊界）與企業 OIDC 登入撤權。
- Microsoft PowerPoint 實機開啟 SEM 可編輯 PPTX 之字型、箭頭與版面核對。

## 框架來源基準
- **框架來源**：`zuohjchat/app-starter@db3ee89546ab5ea666efef5e7a03894418978742`
- **初始化參數**：`--name "Profile Studio" --pages 剖面工作台 --layout top --theme slate --auth local`（不含清冊範例）
- **初始化日期**：2026-12-31

## 本產品對框架外殼之最小化客製清單
為支援高密度全幅專業繪圖工作台，本產品副本擴充以下共用檔案。升級前需核對原有 `default` 與 `full` 頁面。

1. `frontend/src/shared/workspace.ts`：`Page.width` 擴充為 `'default' | 'full' | 'canvas'`。
2. `frontend/src/shared/Shell.vue`：新增 `pageCanvas` 計算屬性，於 `width: 'canvas'` 時在 `.topbar` 提供 `#topbar-workbench` 掛載目標，完整保留 Foundry 登入鎖定、斷線 `BannerNotice` 與 `protect` 離開保護。
3. `frontend/src/shared/styles/layout.css`：於 `@layer layout` 新增 `.page-canvas` 樣式（鎖定 `100dvh; overflow: hidden`、`.content { padding: 0 }`、`--topbar-h: 44px`）。

4. `frontend/src/shared/workspace.ts` 的 `requestScope` 接受可選 AI 取消訊號，同時保留登入工作區的撤銷訊號。

## 上游選擇性升級方式
遵循 `docs/framework_框架指南.md` 規範，升級時於 `app-starter` 比對 `git diff db3ee89546ab5ea666efef5e7a03894418978742 <新SHA> -- frontend/src/shared backend/app/identity.py scripts .github`，在獨立分支逐項移植並執行 `python run.py check` 與實機驗證，嚴禁整包覆蓋。

## 相關研究倉
- 公開文獻、論文原圖與逐站推演研究保留於 `zuohjchat/semiconductor-profile-lab`（研究基準 Commit `061b4cb67976f91ace20088d835a7c4cb0fdacf5`）。
