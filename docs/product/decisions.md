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
| **HD-08** | 2026-12-31 | Product Owner | 個人工作區支援 Ctrl+S 與 Ctrl+Shift+S，公版以獨立副本發布並 Clone 使用。原五層分類已由 HD-16 取代。 | 保留跨產品重用與規格檢索。SQLite 先行，PostgreSQL 相容性與 Token 成本以實測為準。 |
| **HD-09** | 2026-12-31 | Product Owner | **畫布圖層 vs 製程演進依賴圖（Dependency DAG）與雙層差異視角**：嚴格區分單畫布 `Z-Order` 圖層（左側結構樹）與跨站 `Process-Step Stack` 時間軸（下方橫列，含 🟢已同步 / 🟡受影響 / 🟠待審核燈號）；修改第 $k$ 站時依 DAG 只重算真正受影響之下游站點（無關站點跳過），並同時提供「單站差異（Step Diff）」與固定 `★ 最終元件（Final Product Diff）` 視角 | 貼合真實半導體製程因果關係，避免無關站點被誤改，且讓工程師能一眼掌握局部與最終元件的完整衝擊 |
| **HD-10** | 2026-12-31 | Product Owner | **2-Wave 開發節奏與「細節需求回寫＋AI 同步」治理鐵律**：每個大 Phase 固定拆為 **2 Waves** 推進；未來任何使用者回饋的細節功能，必須先回寫 `docs/product/` 規格並通過「AI 同步檢核清單（AI Parity Gate）」再實作 | 維持俐落高效的交付節奏，並確保後期持續迭代 UI/UX 細節時絕不會遺漏或破壞 AI 呼叫接口 |
| HD-11 | 2026-12-31 | Product Owner | 共用模組可複製、固定版引用或固定版加覆寫。定稿可重現，升版由使用者選擇。 | 實驗差異不能因共用庫更新而改變。 |
| HD-12 | 2026-12-31 | Product Owner | 設計規格、量測、顯示分開。Step、Variant、Revision、Artboard 分開識別。 | 放大薄膜不改規格，同一站容納多個視角。 |
| HD-13 | 2026-12-31 | Product Owner | AI 共用繪圖規則，僅提交候選。人決定採用；保護人工值與企業規格。 | HD-10 同步可重現的文件操作，純 UI、核准及授權不開給 AI。 |
| HD-14 | 2026-12-31 | Product Owner | 資產用途與可見範圍分開。公版發布獨立副本。以資料責任決定表數。 | 個人與站台先行。專案、部門共用保留擴充方向。 |
| HD-15 | 2026-12-31 | Product Owner | HD-09 依輸入結構、本站參數及呈現判斷影響。單站和最終元件均可查工程差異。 | 無法推導時留下人工判斷，不讓模型猜測。 |
| HD-16 | 2026-12-31 | Product Owner | 採用[九個知識概念](engineering-knowledge-model.md)及跨概念關係。技術平台、目標結構、製程流程各自識別，方案與版本獨立。 | 同一目標可比較不同流程，同一流程可重用於不同結構。依各波工作需求實作，不預建九層管理系統。 |
| HD-17 | 2027-01-01 | Product Owner | 調整為每波都能實際使用。2.1 先存、找、還原；2.2 重用與交付。Semantic Card 與進階搜尋到 3.1 再配合模型驗證。 | K3 先用可選技術分類，必要時連到規則集；K8 由授權內容衍生，不設管理頁。 |
| HD-18 | 2027-01-01 | Product Owner | FastAPI 呼叫無狀態 Node 子程序，與 Vue 重用 TypeScript 核心。 | 不另建常駐服務；部署相容性與資源用量仍須實測。 |
| HD-19 | 2027-01-01 | Product Owner | 網站透過企業 Gateway 做局部協作。外部 Copilot CLI 等 Agent 透過 MCP 讀取允許的繪圖資訊、提交候選，優先實驗 Excel 與本機知識重用。 | 兩條路共用驗證與採用流程。先半人工驗證，完整 Flow 自動生成保留到 Phase 4 驗證。 |
| HD-20 | 2027-01-01 | Product Owner | AI 使用畫布情境列及 Ghost 預覽。工程師可明確共用參數、同步選定畫板的出版樣式，後續加入規格區間、校正量測與三態疊圖。 | 不增加常駐聊天欄，數值相同不代表共用。 |
| HD-21 | 2027-01-01 | Product Owner | 程式負責幾何、依附、製程重算與數值差異。AI 理解意圖、提出候選並說明缺漏。 | 人工與 AI 發起的同一動作產生一致結果；不以猜測補齊缺失的工程事實。 |
| HD-22 | 2027-01-01 | Product Owner | 網站與外部 Agent 共用候選。畫布上看清作用範圍，允許全選、部分採用、拒絕及復原。不可拆壞依賴、無聲覆蓋手改或已確認的工程規格。 | 保留空白起畫、雙工作區與手動操作。Excel 用於 Flow 輸入；3.1 不提前做多站推演。 |

以上為現行決策，沿用 HD-07～10 的產品方向與兩波節奏。實作以[各波範圍](roadmap-and-workplan.md)為準。技術方向已定，企業環境可用性依實測。RLib、TEN 串接屬遠期構想。每項新增操作應能說明 RD 哪個工作因此更容易完成，無須為追溯每次點擊建立流程或狀態。
