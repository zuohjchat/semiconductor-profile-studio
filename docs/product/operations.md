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

## Phase 3 Wave 2a：底圖輔助描圖、外部 Flow POC 與 Bundle 同步檢查（依 HD-23）

### 純淨出版與公版淨化邊界

依 **HD-23**，所有正式工程輸出（SVG / PNG / 原生可編輯 DrawingML PPTX）與站台公版發布永遠排除參考底圖、隱藏層、未採用候選、控制點與私有欄位；不提供含真實 TEM/SEM 原圖之成果輸出。

### 合成灰階底圖輔助描圖與本機測試

- 重新產生合成灰階測試底圖：`python examples/sem/generate.py`（說明見 [examples/sem/readme_合成切片.md](../../examples/sem/readme_合成切片.md)）。
- 前端底圖校正／輪廓追蹤、規格對照與大圖文字 AI 投影測試：`Set-Location frontend; npm test -- --run`（涵蓋 `semEdges.test.ts`、`sem.test.ts`、`aiProjection.test.ts`）。
- 後端大圖 AI、公版隱私淨化與外部 Flow 測試：`Set-Location backend; uv run --locked python -m pytest -q tests/test_sem_ai.py tests/test_flow.py tests/test_wave2_features.py`。

### 外部 Excel Flow 本機解析與候選備援

- 本機顯式解析器（不對 API / MCP 開放任意路徑）：`uv run --directory backend python -m app.profile.flow_import ../docs/product/examples/sic-flow.xlsx`（或 `../docs/product/examples/sic-flow.csv`，`--directory` 會切到 backend 目錄，故路徑須以 `../` 開頭）。同時支援列向與轉置表格，拒絕公式、NaN、非正數與超過 16×16 的試驗表。
- 無 MCP 環境時，可將 [sic-flow.json](examples/sic-flow.json) 貼入頂列「匯出 ▾ → 匯入外部 AI 候選 JSON…」，於 Ghost 列點選「Flow 來源與補值」核對六站來源儲存格、補齊槽寬／開口位置／回蝕終點後重建並採用。

### Headless Core Bundle 同步檢查

`python run.py check` 的 `Headless` 階段會執行 `node frontend/scripts/build-headless.mjs --check`，直接於記憶體重新打包並比對 `backend/app/profile/core/profile-core-cli.mjs`（不覆寫原檔）。若 TypeScript 核心更新但未重新建置，檢查會以非零碼失敗；請執行 `node frontend/scripts/build-headless.mjs` 後再重跑 `python run.py check`。

### 仍待企業環境驗證事項

- 企業實務異質 Excel Process Flow、真實 Copilot CLI / 企業 MCP 代理身分與跨部門權限。
- 企業實際 AI Gateway 協定、反向代理請求容量上限（413 邊界）與企業 OIDC 登入撤權。
- Microsoft PowerPoint 實機開啟原生 DrawingML `.pptx` 之字型與版面核對。

## Phase 3 Wave 2b：卡通圖自動標線、標線分層與多筆外部實測對照

### 本機測試與驗證指令

- 前端自動標線、關聯生命週期、分層獨顯／恢復與 GOX `50 ± 5 nm` 多筆實測測試：`Set-Location frontend; npm.cmd test -- --run`（涵蓋 `annotations/specDimensions.test.ts`）。
- 後端 Headless CLI 一致性、PPTX 隱藏標線群組排除與公版淨化測試：`Set-Location backend; uv run --locked python -m pytest -q tests/test_spec_dimensions.py`。
- 完整檢查（含 Headless Bundle 同步驗證、TypeScript、Vite、治理與全套 pytest）：`python run.py check`。

### 3.2b 既有程式入口（已收斂修正）

- 自動標線核心與預覽：`frontend/src/features/profile/annotations/dimensionGeometry.ts`、`specDimensions.ts`、`autoDimension.ts`（已修正特徵量綱分離：角度特徵不再以視覺端點長度換算為 `μm`，非等比例與薄層不推算虛假物理尺寸）、`panels/AutoDimPanel.vue`、`canvas/AutoDimPreviewOverlay.vue`。
- 標線分層與獨顯切換：`frontend/src/features/profile/panels/DimensionLayerPanel.vue` 與 `panels/DimensionInspectorSection.vue`。
- 規格與多筆實測正確性：`frontend/src/features/profile/document/sem.ts`（原精度判定 `55.00004 nm` 不先四捨五入、無界限回傳 `reference_only`、量綱不符回傳 `unit_mismatch`）、`commands/wave2Handlers.ts`（`spec.set`／共用變數綁定保留既有 `measurement`/`measurements`/`designValue`）與 `panels/SpecInspectorSection.vue`。

## Phase 4 Wave 1：製程時間軸、356 站合成站表與跨 Layer 工程規格檢查（HD-24）

### 本機測試、範例與驗證指令

- 重新產生 356 站合成 CSV 與多工作表 XLSX：`uv run --directory backend python ../docs/product/examples/generate_356_flow.py`（輸出 `docs/product/examples/fab-356-steps.csv` 與 `fab-356-steps.xlsx`）。
- 前端 3.2b 回歸與 4.1 製程時間軸／四項缺陷收斂／跨 Layer 規格檢查測試：`Set-Location frontend; npm.cmd test -- --run`（涵蓋 `wave2bRegressions.test.ts`、`processTimeline.test.ts`、`p4w1Defects.test.ts`、`p4w1DataFlow.test.ts`，共 15 檔 77 項測試）。
- 後端 356 站解析、公式拒絕、公版剝離與 Headless CLI 跨層／四項缺陷回歸測試：`Set-Location backend; uv run --locked python -m pytest -q tests/test_process_timeline.py`。
- 完整健康檢查（架構、17 項治理回歸、Headless Bundle 同步、TypeScript、Vite、全套 54 項 pytest）：`python run.py check`。

### 4.1 核心程式入口

- 製程模型、畫布同步與選擇性連動：`frontend/src/features/profile/process/types.ts`、`engine.ts`、`impact.ts`、`flowHandlers.ts`、`stepBridge.ts`（統一將一般畫布命令寫回目前製程站／切面／變體，並分離檢視切換與文件編輯）、`replayAdapter.ts`、`syntheticFlows.ts`。
- 跨 Layer 工程規格檢查：`frontend/src/features/profile/process/specChecker.ts`、`specValidator.ts`、`panels/DesignCheckSection.vue`、`panels/DesignCheckForm.vue`。
- 底部可收合製程時間軸、本站變更疊圖與站表重新匯入保護：`frontend/src/features/profile/state/useProcessTimeline.ts`、`panels/ProcessTimelineDock.vue`、`panels/ProcessTimelineBar.vue`、`panels/ProcessStepOpsBar.vue`、`panels/ReimportFlowModal.vue`、`canvas/StepDeltaOverlay.vue`（整合於 `StudioPage.vue`、`StatusBar.vue` 與 `InspectorPanel.vue`）。
- 後端站表匯入、淨化與 MCP：`backend/app/profile/flow_table_import.py`、`wave2_router.py`（`POST /api/profile/flow-table/parse`）、`sanitizer.py`（公版強制剝離 `processFlow` 與 `designChecks`）、`mcp_server.py`（`profile_get_flow_context`）。

## Phase 4 Wave 2：工程方案比較、NG 追溯與原生可編輯比較 PPTX（HD-24、HD-25）

### 本機測試與驗證指令

- 前端 4.1 四項重現回歸、4.2 比較引擎（Step / Final / Engineering Diff / NG 追溯 / 逐站採用）與 20／356 站規模效能測試：`Set-Location frontend; npm.cmd test -- --run`（涵蓋 `p4w1ArchitectRegressions.test.ts`、`comparison.test.ts`、`scaleAcceptance.test.ts`，共 18 檔 86 項測試）。
- 後端 Headless CLI 比較一致性與原生可編輯比較 PPTX 測試：`Set-Location backend; uv run --locked python -m pytest -q tests/test_process_timeline.py tests/test_comparison_publishing.py`。
- 完整健康檢查（架構、保護檔、17 項治理回歸、Headless Bundle 同步、TypeScript、Vite、全套 57 項 pytest）：`python run.py check`。

### 4.2 核心程式入口

- 比較引擎、NG 追溯與逐站採用：`frontend/src/features/profile/comparison/types.ts`、`engineeringDiff.ts`、`ngTrace.ts`、`engine.ts`、`stepAdoption.ts`、`headless/cli.ts`（`action: 'compare'`）。
- 4.1 站表重匯入身分消歧與單位差異：`frontend/src/features/profile/process/reimportDiff.ts`、`reimportApply.ts`、`backend/app/profile/flow_table_import.py`。
- 比較工作區 UIUX：`frontend/src/features/profile/panels/ComparisonWorkspace.vue`、`ComparisonCanvasStage.vue`（整合於 `TopbarWorkbench.vue` 與 `StudioPage.vue`）。
- 原生可編輯比較 PPTX 出版：`backend/app/profile/pptx_comparison.py`、`wave2_router.py`（`POST /api/profile/export/comparison-pptx`）、`frontend/src/features/profile/api.ts`（`exportComparisonPptxBlob`）。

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

## 開發與版本控管流程（HD-25）

- 本專案統一直接於 `main` 開發、測試、Commit 與 Push，不為 Phase、Wave、功能、修復或 Review 建立額外分支。
- 透過多個清楚且具邏輯意義的 Commit、Tag 與版本紀錄維持可追溯性；禁止 force push `main`，不得使用破壞性 reset 掩蓋差異或覆蓋未提交之合法修改。

## 上游選擇性升級方式
遵循 `docs/framework_框架指南.md` 規範，升級時於 `app-starter` 比對 `git diff db3ee89546ab5ea666efef5e7a03894418978742 <新SHA> -- frontend/src/shared backend/app/identity.py scripts .github`，直接於 `main` 逐項移植並執行 `python run.py check` 與實機驗證，嚴禁整包覆蓋。

## 相關研究倉
- 公開文獻、論文原圖與逐站推演研究保留於 `zuohjchat/semiconductor-profile-lab`（研究基準 Commit `061b4cb67976f91ace20088d835a7c4cb0fdacf5`）。
