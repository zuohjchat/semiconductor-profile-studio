# Semiconductor Profile Studio（半導體剖面設計工作台）

**產品定位**：企業級半導體製程剖面向量設計工具。讓 RD、PRS、Module 與製程工程師即使在沒有 AI 與 Process Flow 的情況下，也能「畫得快、畫得好、改得動」，獨立產出出版級品質且可重開修改的半導體剖面圖。

- **目前階段**：**Phase 3（V2.0）Wave 1 已完成（分支 `feat/studio-ai-wave1`）**，已交付企業 AI Gateway 隔離接頭與本機契約替身、自然語言局部編輯與安全驗證（`compileAi` / `aiSafety` / 確定性 seeded 重播）、畫布情境式浮動 AI 列（自動避讓、雙工作區與明暗主題、IME/快捷鍵隔離與完整狀態恢復）、真實幾何 Ghost 差異疊圖（原輪廓虛線＋候選實線＋雙向定位＋暫看原圖＋出版呈現預覽）、候選依賴分組與部分採用（空白／未存本地套用保留 dirty、已同步雲端原子採用與縮圖失效／回應遺失核對）、以及授權工程知識搜尋與同版 Semantic Card 卡片體驗；企業 Gateway 實際協定、企業登入與真實模型 token 品質尚待企業環境驗證（見 [operations.md](operations.md)）。下一步依 [HANDOFF_PROMPTS.md](HANDOFF_PROMPTS.md) 進入 **Phase 3 Wave 2（SEM 與外部 Flow 試驗）**。
- **與研究倉之邊界**：公開論文、PDF、研究筆記與演算法實驗保留於 `zuohjchat/semiconductor-profile-lab`；本倉僅包含正式產品程式、合成範例、測試基準與產品文件，確保企業移轉合規與乾淨的 AI Coding Context。

## 2027-01-01 交付基準

先看 [HD-17～22](decisions.md) 與[當波範圍](roadmap-and-workplan.md)。目前施工以 3.1 為準，2.1、2.2 交接只供回歸查考。網站微調與外部 Agent 共用命令，實作時點不同。各波驗收見 [acceptance.md](acceptance.md)。

[反重力第三輪報告](research-archive/2027-01-01-round3/round3-independent-review.md) · [離線 Demo HTML](research-archive/2027-01-01-round3/profile-studio-next-prototype.html) · [採納結果與模擬限制](research-archive/2027-01-01-round3/README.md)。下載 HTML 後直接以瀏覽器開啟。歷史建議有不同時，以正式決策與當波規劃為準。

## 正式產品文件索引

| 文件 | 說明 |
|---|---|
| [產品決策紀錄 (decisions.md)](decisions.md) | 經 Product Owner 正式拍板的產品與架構決策、生效日與影響範圍 |
| [工程知識與案例](engineering-knowledge-model.md) | HD-16 九個知識概念、跨層關係與 RD 實驗案例 |
| [使用者需求規格 (URD.md)](URD.md) | 服務對象、8 大工程師工作旅程、V1 必交範圍、不承諾項目與 V2/V3 路線 |
| [介面與操作規範 (UIUX.md)](UIUX.md) | 雙工作區模式（方案 A 停駐 / 方案 B 浮動 HUD）、工具引導、出版風格與快捷鍵 |
| [系統架構設計 (SASD.md)](SASD.md) | Vue 3 + FastAPI 分工、SVG 分層、幾何引擎選型、Foundry 外殼擴充與機敏資料紅線 |
| [文件模型規範 (document-model.md)](document-model.md) | 自有 `*.sprofile` 版本化結構模型、來源 Provenance 與舊版 JSON 回歸相容 |
| [幾何與比例規範 (geometry.md)](geometry.md) | L1–L7 幾何分級、等厚薄膜與 Branch 鎖定條件、三種比例模式與極端測試集 |
| [半導體圖形庫規範 (component-library.md)](component-library.md) | 四層元件體系（自由向量 → 參數原語 → 關聯組合 → 個人/合成模板） |
| [AI 操縱架構規範 (ai-control-architecture.md)](ai-control-architecture.md) | 統一 Command API、JSON Schema、Provenance 審核流與未來 V2/V3 AI 接入設計 |
| [外部 Agent 與 Copilot CLI MCP 操作指南 (mcp-copilot-guide.md)](mcp-copilot-guide.md) | 薄型 MCP Server 本機設定、工具清單、Copilot CLI 試跑案例與 JSON 備援 |
| [開工順序與施工計畫 (roadmap-and-workplan.md)](roadmap-and-workplan.md) | Stage 0 POC → V1.0 → V1.1 → V2/V3 的明確開工順序與過關閘門 |
| [開新 Session 提示詞手冊 (HANDOFF_PROMPTS.md)](HANDOFF_PROMPTS.md) | 各階段開新對話直接複製貼上即可接續開工的標準提示詞 |
| [POC 與驗收基準 (acceptance.md)](acceptance.md) | Stage 0 六組必要技術 POC 與 V1 端對端驗收條件 |
| [來源與維護 (operations.md)](operations.md) | `app-starter` 基準 SHA、框架客製清單、部署與選擇性升級指引 |
| [研究收斂與原型歸檔](research-archive/) | 雙邊交叉審查紀錄、可離線開啟的互動式設計原型與實機渲染截圖 |

## 實際程式入口

- 前端產品登錄：`frontend/src/product.ts`（`layout: 'top'`, `theme: 'slate'`, `width: 'canvas'`）
- 前端業務功能：`frontend/src/features/`（V1 於 `features/profile/` 依職責模組化開發）
- 前端共用外殼：`frontend/src/shared/`（含 `Shell.vue`、`workspace.ts`、`layout.css`）
- 後端產品組裝：`backend/app/product.py`

## 換新 AI 對話接手時

1. 請先依序閱讀本頁、[decisions.md](decisions.md)、[SASD.md](SASD.md)、[roadmap-and-workplan.md](roadmap-and-workplan.md)、[ai-control-architecture.md](ai-control-architecture.md)、[框架指南](../framework_框架指南.md) 與 [開發憲法](../../.github/copilot-instructions.md)，再開始設計或修改程式。
2. 依 HD-16 先讀[工程案例](engineering-knowledge-model.md)與當波[驗收旅程](acceptance.md)。需求先回寫權威文件。文件操作依 HD-10、HD-13 檢查命令一致性，純介面互動不必增加 API。階段紀錄不代表本次重新驗證。
