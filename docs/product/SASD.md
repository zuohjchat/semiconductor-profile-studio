# 系統架構設計（SASD）

## 一、總體技術棧與責任邊界
- **企業外殼**：`zuohjchat/app-starter`（Vue 3.5 + TypeScript 5.9 + Vite 7 + FastAPI + Authlib OIDC）。
- **核心原則**：Vue 負責 UI 響應與面板、純 TypeScript 負責文件模型／命令／幾何計算、SVG 負責向量渲染與輸出（**禁止從 SVG DOM 反讀為唯一資料來源**）。

```
Vue 3 工作區與面板 (panels / tools)
  └── 編輯命令與歷史交易 (commands / undo-redo)
        └── 版本化剖面文件模型 (*.sprofile / document)
              ├── 幾何與依附核心 (geometry / Clipper2 POC)
              ├── 材料與出版風格 (materials / styles)
              └── 工程標註與多畫板 (annotations / artboards)
                    └── 共用呈現視圖層
                          ├── Native SVG 主畫布（結構、紋理、標註、無損匯出）
                          ├── 點陣 / Canvas 輔助層（參考底圖、SEM、預覽）
                          └── FastAPI 企業服務（登入權限、高階輸出、未來 AI / 儲存）
```

## 二、前後端工作分配
- **瀏覽器前端（即時、離線可用）**：所有拖曳、縮放、平移、節點曲線編輯、參數聯動、Smart Guides、一般 Boolean 與等厚 Offset（必要時移至 Web Worker）、Undo/Redo、`*.sprofile` 存檔重開、純淨 SVG 與透明/白底 PNG 匯出。
- **FastAPI 後端（企業治理、知識庫與 AI 橋接）**：
  - **認證與權限**：Keycloak OIDC / 本地認證（`identity.py`），嚴格隔離個人私人專案與站台公版範例。
  - **儲存與命令**：FastAPI 在 backend/app/profile/ 管理資產與交易。介面見 [AI 與資產契約](ai-control-architecture.md)，資料語意見 [文件模型](document-model.md)。
  - **高階交付與進階運算**：V1.1 原生可編輯 `.pptx`（`python-pptx` → DrawingML）、`resvg-py` 出版級轉檔（可選）、V2.0 影像輔助描圖與 LLM 初稿編譯、V3.0 Process Flow 推演與 Impact Diff。
- **Python Shapely 定位**：僅用於開發與 CI 階段的**獨立幾何品質與拓撲驗證**，首版不作為存檔覆寫引擎，避免前後端雙套幾何規則不一致。

## 三、前端模組建議切分（於 `frontend/src/features/profile/`）
- `document/`：文件型別、序列化、版本遷移、舊版 `profile-studio-demo-v1` 轉換
- `commands/`：交易式 Command Pattern、Undo/Redo 堆疊、多選批次套用
- `geometry/`：座標轉換、參數原語建構器、Clipper2 介面封裝、拓撲防呆檢查
- `components/`：半導體元件定義、變體預設與個人組合管理
- `materials/`：17+ 語意材料、SVG `<pattern>` 定義與出版風格預設
- `canvas/`：SVG 渲染、局部更新、Smart Guides、十字準星跟隨預覽、薄層透視
- `tools/`：`setPointerCapture` 互動狀態機（選取、鋼筆、建立、縮放、平移）
- `panels/`：結構樹（含重名消歧）、浮動元件庫、語境 Inspector、多畫板列
- `annotations/`：尺寸線、引線、製程箭頭組、切面線、自動圖例
- `io/`：乾淨 SVG / PNG / 多畫板組圖匯出、剪貼簿貼圖與檔案驗證

## 四、`app-starter` 外殼擴充與機敏安全紅線
1. **向後相容的 `width: 'canvas'` 擴充**（僅限本產品副本）：
   - `shared/workspace.ts` 開放 `width?: 'default' | 'full' | 'canvas'`。
   - `shared/Shell.vue` 於 `pageCanvas` 時在 `.topbar` 提供 `#topbar-workbench` Teleport 掛載點，完整保留登入鎖定、斷線 `BannerNotice` 與 `protect` 未存離開保護。
   - `shared/styles/layout.css` 鎖定 `100dvh; overflow: hidden`、`.content { padding: 0 }`、`--topbar-h: 44px`，徹底消除 1280×720 雙頂列壓迫與雙捲軸問題。
2. **機敏圖面保護（禁用 `recovery.ts` 存剖面）**：
   - 企業剖面圖與 SEM 底圖具高度機密性，**嚴禁**寫入 `shared/recovery.ts` 的 `sessionStorage` 暫存。
   - 登入逾時立即遮蔽畫布。切換帳號、登出或權限變更時，清除工作區的文件與底圖。定時或重新聚焦的登入檢查若確認帳號、登入識別與權限相同，保留畫布、未存編輯及復原紀錄。未存離開保護由 `protect()` 提供。
3. **部署注意事項**：Foundry 現有 `identity.py` 為單程序記憶體會話，未來導入重度影像或 AI 背景工作時，需將長時間運算與登入會話分離。

## 五、V1.1 如何從工作內容產生可靠成果

**儲存。** SQLite 先支援個人與站台。需要授權、查詢、引用或版控的關係用關聯資料，完整文件及幾何可用版本化 JSON。Repository 限於已用操作，不設表數門檻。用相同測試驗證 PostgreSQL 的交易、並行更新、JSON 查詢、版本遷移及備份還原後才稱支援，未取得環境時明列未驗項目。

**寫入。** 伺服器用帳號權限和基準版本比對後原子寫入。工作內容每次成功保存都更新並行檢查值，與使用者看到的 v1、v2 分離。存新版、發布及候選套用須防止重送重複建立。過期回覆不可清掉其後的修改。失敗保留原稿；版本衝突回報目前版，提供比較或另存。歷史、縮圖、搜尋摘要、匯出、模組及候選沿用來源權限。

**執行。** 保留 TypeScript 文件、幾何與 dispatchBatch，前端渲染留在 Vue。先以同一合成文件在瀏覽器與無畫面環境測試建立溝槽、貼膜、複製依附及非法批次，對照規格、拓撲、幾何與錯誤。忽略時間及隨機 ID 字面差異，核對引用是否等價。由既有建置工具打包 profile-core-cli.mjs，FastAPI 以固定命令啟動無狀態 Node 子程序。標準輸入傳 JSON，標準輸出只回傳結構化結果。限制輸入大小、並行數及執行時間，取消或逾時回收子程序。確認 Clipper2、無 DOM 啟動、錯誤退出及 Linux 執行環境。FastAPI 驗權及提交，避免重寫 Python 幾何引擎。

**發布。** 後端依允許內容重建獨立副本，排除底圖、未選畫板、隱藏內容、未使用元件、私有引用、來源路徑、歷史與對話。拒絕腳本、外部載入、非法數值及缺失依附。必要結構若無權公開或無法安全解析則停止發布。從同一份副本產生預覽、縮圖及檢索資料，內容變動後重新預覽。本人確認可分享的輪廓、數值與文字，後端再次驗權才上架。內部留發布者與來源版，不向套用者洩漏。

## 六、知識關係如何落地

依 [HD-16 文件模型](document-model.md)辨別身分與引用。V1.1 以既有材料、物件、文件與模組實例保存能確定的關係。相同模組插入兩次，各自有穩定目標，覆寫不綁在共用定義上。平台或結構資訊可選，未知不代填。搜尋摘要由同版內容衍生。後續加入多站流程時才保存流程定義、站點依賴及各方案輸出。現階段不依概念數量新增資料表、服務、固定欄位或管理頁。

## 七、交付邊界與既有程式修正

- **2.1 工作台。** 由 StudioPage.vue、state/studioStore.ts、commands/bus.ts 追查實際行為。切板只換視圖，不以 replaceDocument 清歷史；跨板復原讓使用者看見受影響的畫板。匯出序列化不呼叫 markSaved。儲存成功只清除對應的文件與編輯版本。依 Foundry 的 requestScope 處理換帳號、權限撤銷和延遲回應。
- **2.1 核心。** 複製與插入時重接完整引用與內部 bindings。從所有會改動文件的路徑驗證來源、鎖定、重複 ID 及跨畫板關係。禁止透過刪除、群組、布林、整份 PUT 或重送偽造授權。依既有身分判斷操作範圍。先讓已授權工作台及測試呼叫 Bridge，外部連接待 2.2。
- **2.2 候選採用。** 畫布有未存編輯時暫停採用。伺服器以授權、候選狀態和基準 `workingEtag` 在同一交易保存完整文件。畫布收到成功回應後才套入完整文件、同步新 `workingEtag`，並保留一筆可復原的操作。請求遭拒時保留原稿。若回應遺失，重新開啟圖面確認伺服器結果。請求期間若同圖出現新編輯，保留現場並提供載入伺服器版或另存。切換圖面後捨棄延遲的回應。
- **2.2 可編輯簡報。** 投影片使用原生 DrawingML。已校正的畫板若包含局部非等比例呈現，頁首和側欄都標為非等比例示意。材料圖例列出最多 17 項，超出時顯示省略數量，圖面幾何仍完整輸出。
- **2.2 外部工具。** stdio MCP 橋接僅供本機示範，使用 loopback HTTP 與同一 FastAPI 的授權和繪圖核心。企業站內仍可在使用者登入後使用 JSON 候選。企業 MCP 的代理身分、工具範圍與部署驗收待核准。瀏覽器 Cookie、共用管理帳號或 Gateway Key 不可充當代理身分。
- **3.1 網站模型。** 先完成一個企業 Gateway 接頭，後端設定端點、指定模型、憑證來源與逾時。第一版可只設定文字模型，不預建供應商管理頁。模型不接觸資料庫。具體上下文與失敗處理見 [AI 架構](ai-control-architecture.md)。


## 3.1 實作邊界（設計）

StudioPage 沿用 activeCandidate、GhostCandidateBar、GhostOverlay 與 useCloudWorkspace。由同一候選狀態管理請求、待補、預覽、重算、過期、採用與錯誤，元件不自行改文件。既有外部 pending 與網站新請求不得互相覆蓋或代為捨棄。對接契約見 [AI 架構第八節](ai-control-architecture.md)。

FastAPI 在現有產品路由逐項驗權。沿用 requestScope 的身分撤銷及取消；AI 逾時預算涵蓋 Gateway、重試與核心驗證，處理現有 15 秒前端限制，勿全域放寬。限制輸入大小、命令數和並行量。僅記去識別請求編號、結果碼、耗時及用量。不得將未存圖寫入瀏覽器 recovery、日誌或過期可查的候選。

## 3.2 大圖相容、純淨出版及建置

文字 AI 生成、核對與採用共用不含影像位元的工作副本及來源識別。檢查 StudioAi.snapshot、請求大小、回放比對及雲端保存，不能只在前端刪除 dataUrl。來源未變時在可信端保留原底圖，換圖、改稿、撤權或失配時拒絕舊結果。確認本機與雲端各自的容量限制，超限保留原稿並提示。不得全域放寬 8 MiB 限制或送圖到文字 Gateway。

依 HD-23，所有正式工程輸出（SVG、PNG、原生 DrawingML PPTX）維持不含參考底圖、未採用候選、控制點與輔助預覽；不提供含真實 TEM/SEM 原圖之成果輸出。站台公版及衍生縮圖、索引強制執行白名單淨化與敏感欄位剝離。

將 headless 重建比對納入既有 check，避免先覆寫產物再檢查。驗證瀏覽器與 CLI 對同一批命令的結果一致。

### 3.2b 標線一致性

延伸 DimensionNode、既有規格同步與 Command Bus。工程值取自有效規格，端點由目標實例和幾何特徵定位。以畫板、實例、參數與位置區別同名標線。移動、複製、鏡射、改形、刪除或解除規格時更新引用，失去可靠對應就顯示待定位或待補值，不保留誤導數字。相容未綁定舊線。自動建線可離線用，批次一次復原。人工與授權 Agent 共用可重播命令，預覽及選取只屬 UI。