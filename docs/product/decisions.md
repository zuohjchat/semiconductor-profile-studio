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
| **HD-07** | 2026-12-31 | Product Owner | **雙產品層級定位與 AI 操縱邊界**：平台清楚分為「底座產品 `Profile Studio`（繪圖引擎＋圖面資產台）」與「上層應用 `Flow-to-Profile AI`（製程編譯器＋AI Agent）」；AI 透過標準 JSON Command Protocol / FastAPI Command Bridge / MCP 操縱繪圖，不依賴脆弱的 Computer Use | 確保繪圖工具底座穩定獨立，任何外部 AI（Cursor / 企業 LLM）皆能精準呼叫、收到幾何防呆錯誤碼自我修正，且產物 100% 可編輯 |
| **HD-08** | 2026-12-31 | Product Owner | **雙層資產模型（個人多版本專案 vs 站台公版範例庫）**：個人工作區以 `專案 (Project) → 圖面 (Drawing) → 版本 (Revision v1/v2/v3)` 管理並攔截 `Ctrl+S`（原地存檔）與 `Ctrl+Shift+S`（存新版本）；站台公版範例庫強制執行「發布前去底圖／去機敏化檢查」，且套用永遠為 Clone 開新檔，絕不覆寫公版 | 解決工程師長期累積數百張多版本圖檔的管理痛點，並替未來 AI 批次生成多站圖面提供標準儲存歸檔結構，同時守住企業機敏安全紅線 |
| **HD-09** | 2026-12-31 | Product Owner | **區分「畫布內圖層（Z-Order）」與「製程演進堆疊（Process-Step Stack）」**：單張畫布內為 Z-Order 圖層管理；跨站完整元件則以 `Step 1 → Step N` 製程因果鏈組織，修改第 $k$ 站時由 AI 重算第 $k+1 \to N$ 站並提供跨版本／跨站幾何差異比較（Impact Diff） | 貼合半導體實際製程演進心智，避免靜態繪圖圖層與製程站點因果模型混淆 |
| **HD-10** | 2026-12-31 | Product Owner | **2-Wave 開發節奏與「細節需求回寫＋AI 同步」治理鐵律**：每個大 Phase 固定拆為 **2 Waves** 推進；未來任何使用者回饋的細節功能，必須先回寫 `docs/product/` 規格並通過「AI 同步檢核清單（AI Parity Gate）」再實作 | 維持俐落高效的交付節奏，並確保後期持續迭代 UI/UX 細節時絕不會遺漏或破壞 AI 呼叫接口 |
