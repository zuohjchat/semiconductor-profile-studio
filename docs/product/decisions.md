# 產品決策紀錄（Human Decisions）

所有影響產品定位、Repository 治理、核心範圍與資料安全的重大決策皆記錄於此。未經 Product Owner 核准，AI 不得擅自推翻已拍板決策。

| 編號 | 日期 | 決定人 | 決策內容 | 理由與影響 |
|---|---|---|---|---|
| **HD-01** | 2026-12-31 | Product Owner | **研究與產品正式分倉**：從 `app-starter` 建立獨立產品倉 `zuohjchat/semiconductor-profile-studio` | 避免研究倉（667 檔、28 份多授權公開論文）污染 AI Context、阻礙企業移轉與法務審查，並維持 `app-starter` 根目錄工具鏈與上游升級能力 |
| **HD-02** | 2026-12-31 | Product Owner | **正式產品定名**：`Semiconductor Profile Studio`（簡稱 `Profile Studio`） | 清楚區隔「研究倉 Lab」與「正式繪圖工具 Studio」 |
| **HD-03** | 2026-12-31 | Product Owner | **V1 納入輕量多畫板（Multi-Artboard）** | 讓 RD 在無 AI 情況下即可製作 Baseline / Exp A / Exp B 方案比較與手動連續製程圖，直接創造超越 PowerPoint 的日常價值 |
| **HD-04** | 2026-12-31 | Product Owner | **V1 保存與輸出策略**：本機可攜專案檔 `*.sprofile` 為主（預留企業儲存服務）；V1 必交出版級 SVG + 透明/白底高解析 PNG + 多畫板組圖；原生可編輯 `.pptx` 列為緊接 POC / V1.1 | 避免 PowerPoint DrawingML 轉換複雜度拖慢 V1 繪圖核心落地，同時確保機敏剖面不誤存於 Foundry 分頁快取 |
| **HD-05** | 2026-12-31 | Product Owner | **採用雙工作區與出版風格架構**：方案 A（精準雙側停駐＋獨立工具軌＋浮動元件庫）為預設，內建方案 B（畫布優先浮動 HUD）；建立工具須具十字準星、跟隨預覽與清楚中文提示 | 經高擬真 Prototype 實機驗證與 PO 親身試用確認，兼顧專業視覺密度、1280×720 筆電可用空間與首次操作直覺性 |
| **HD-06** | 2026-12-31 | Product Owner | **技術選型依 Stage 0 POC 實測定案**：前端以 Vue 3 + Native SVG + Clipper2 為主候選、Python Shapely 僅作獨立幾何品質驗證，實測通過後正式鎖版 | 確保複雜溝槽、等厚薄膜與 100–2,000 物件效能具備客觀實測證據 |
| **HD-07** | 2026-12-31 | Product Owner | **雙產品層級定位與 AI 操縱邊界**：平台清楚分為「底座產品 `Profile Studio`（繪圖引擎＋圖面資產台）」與「上層應用 `Flow-to-Profile AI`（製程編譯器＋AI Agent）」；AI 透過標準 JSON Command Protocol / FastAPI Command Bridge / MCP 操縱繪圖，不依賴脆弱的 Computer Use | 確保繪圖工具底座穩定獨立，任何外部 AI（Cursor / 企業 LLM）皆能精準呼叫、收到幾何防呆錯誤碼自我修正，且產物 可回到編輯器修改 |
| **HD-08** | 2026-12-31 | Product Owner | **雙層資產與「5 層可組合知識模型（L0–L4）」**：個人工作區支援 `Ctrl+S` 原地存檔與 `Ctrl+Shift+S` 版本遞增，站台公版範例強制去底圖／去機敏化且 Clone 開新檔；底層放棄死板 3 層資料夾樹，改採 **L0 食材規格 → L1 跨線共用模組 → L2 技術平台與製程鏈 → L3 客製變體 Delta → L4 多維知識圖譜**（類王品集團架構），以 Repository 抽象層支援 **SQLite（開發/單機）經相容性測試後切換 PostgreSQL（企業多部門）** | 撐住企業多產品線、多套餐交叉搭配的組合複雜度，避免 Copy-Paste 地獄，並讓 AI 查規格／找模組零圖片、節省量以實測為準 |
| **HD-09** | 2026-12-31 | Product Owner | **畫布圖層 vs 製程演進依賴圖（Dependency DAG）與雙層差異視角**：嚴格區分單畫布 `Z-Order` 圖層（左側結構樹）與跨站 `Process-Step Stack` 時間軸（下方橫列，含 🟢已同步 / 🟡受影響 / 🟠待審核燈號）；修改第 $k$ 站時依 DAG 只重算真正受影響之下游站點（無關站點跳過），並同時提供「單站差異（Step Diff）」與固定 `★ 最終元件（Final Product Diff）` 視角 | 貼合真實半導體製程因果關係，避免無關站點被誤改，且讓工程師能一眼掌握局部與最終元件的完整衝擊 |
| **HD-10** | 2026-12-31 | Product Owner | **2-Wave 開發節奏與「細節需求回寫＋AI 同步」治理鐵律**：每個大 Phase 固定拆為 **2 Waves** 推進；未來任何使用者回饋的細節功能，必須先回寫 `docs/product/` 規格並通過「AI 同步檢核清單（AI Parity Gate）」再實作 | 維持俐落高效的交付節奏，並確保後期持續迭代 UI/UX 細節時絕不會遺漏或破壞 AI 呼叫接口 |
| HD-11 | 2026-12-31 | Product Owner | 共用模組可複製、固定版引用或固定版加覆寫。定稿可重現，升版由使用者選擇。 | 實驗差異不能因共用庫更新而改變。 |
| HD-12 | 2026-12-31 | Product Owner | 設計規格、量測、顯示分開。Step、Variant、Revision、Artboard 分開識別。 | 放大薄膜不改規格，同一站容納多個視角。 |
| HD-13 | 2026-12-31 | Product Owner | AI 共用繪圖規則，僅提交候選。人決定採用；保護人工值與企業規格。 | HD-10 同步可重現的文件操作，純 UI、核准及授權不開給 AI。 |
| HD-14 | 2026-12-31 | Product Owner | 資產用途與可見範圍分開。公版發布獨立副本。以資料責任決定表數。 | 個人與站台先行。專案、部門共用保留擴充方向。 |
| HD-15 | 2026-12-31 | Product Owner | HD-09 依輸入結構、本站參數及呈現判斷影響。單站和最終元件均可查工程差異。 | 無法推導時留下人工判斷，不讓模型猜測。 |

以上為現行決策，沿用 HD-07～10 的產品方向與兩波節奏。實作以[各波範圍](roadmap-and-workplan.md)為準。尚未決定 headless 執行載體，未核准新增常駐服務。RLib、TEN 串接屬遠期構想。每項新增操作應能說明 RD 哪個工作因此更容易完成，無須為追溯每次點擊建立流程或狀態。
