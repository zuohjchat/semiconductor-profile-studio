# 開工順序與里程碑施工計畫（Roadmap & Workplan）

本文件定義 `Semiconductor Profile Studio` 從 Stage 0 到 V1.0 正式交付、再到 V2/V3 演進的明確開工順序。每個階段皆有清楚的**交付物**與**通過閘門（Gate）**，禁止跳過 POC 直接盲寫龐大繪圖程式。

---

## Stage 0｜地基初始化與核心技術 POC（目前階段）

| 任務 | 狀態 | 說明與交付物 |
|---|---|---|
| **0.1 獨立建倉與外殼擴充** | ✅ 已完成 | 建立 `D:\Code\semiconductor-profile-studio`、完成 `width: 'canvas'` 擴充、通過 `python run.py check` 並推送 GitHub `main` (`e29dcad`) |
| **0.2 正式規格與 AI 架構歸檔** | ✅ 已完成 | 歸檔 `docs/product/` 全部 12 份文件與研究原型 |
| **0.3 POC 02：幾何引擎決選** | ⏳ 下一步首發 | 於隔離測試集比較 `clipper2-ts` 與 `clipper2-wasm`（跑完 `geometry.md` 12 題極端案例＋Python Shapely 驗證），鎖定 V1 幾何套件 |
| **0.4 POC 01 & 06：Vue SVG 效能與外殼實測** | ⏳ 接著執行 | 驗證 Vue 3 + Native SVG 局部更新於 100/500/2,000 物件的拖曳幀率，並實測 `width: 'canvas'` 在 1280×720 / 1440×900 與 Foundry 逾時／換帳號行為 |

**Stage 0 過關閘門**：`clipper2` 選型拍板、12 題幾何自動化單測通過、`python run.py check` 全綠燈。

---

## Stage 1｜Profile Studio 1.0 正式開發（四個漸進 Milestone）

### Milestone 1｜文件模型、AI-Ready 命令引擎與專業雙工作區骨架
- 建立 `frontend/src/features/profile/document/`（`*.sprofile` TypeScript Schema、驗證器、舊 `profile-studio-demo-v1` 轉換器）。
- 建立 `commands/`（統一 Command Bus、Undo/Redo 堆疊、預留 AI 批次呼叫與 Provenance 欄位）。
- 將已驗證的 Prototype 雙工作區（方案 A 精準停駐＋方案 B 浮動 HUD、Slate/Obsidian 主題、#topbar-workbench Teleport）完整 Vue 3 元件化。
- **補齊 PO 實測 UX 必改項**：建立工具十字準星游標、跟隨滑鼠的半透明預覽鬼影、明確中文 Tooltip 與操作提示列。
- **閘門**：開啟頁面即可縮放、平移、切換 A/B 工作區與明暗主題、新建空白或載入合成範例，零 Console 錯誤並通過 `python run.py check`。

### Milestone 2｜半導體參數原語、真實幾何運算與自由曲線共存
- 實作 Level 1 基礎形狀與自由 Bézier 鋼筆／節點編輯（含 `setPointerCapture` 與 `pointercancel` 完整還原）。
- 實作 Level 2/3 半導體參數原語：Substrate、Multi-EPI、U/V/斜壁/Split-Gate/階梯 Trench、Branch（含 4 種鎖定條件）、Conformal Film（Clipper2 真實等厚 Offset + 底部去膜 + 封口/自交防呆）、Implant、Contact、Mesa。
- 實作「參數元件轉自由路徑（可復原）」、群組／雙擊深入／Esc 返回、水平陣列複製、鏡射、Smart Guides 吸附與結構樹重名消歧搜尋。
- **閘門**：完成 `acceptance.md` Journey 1（十分鐘雙溝槽拼裝＋3 組複製單改中槽）與 12 題幾何自動化單測。

### Wave 2（合併 Milestone 3 & 4：結構樹升級 + 類 Illustrator 工具 + 出版美學 + 多畫板 + 舊圖描繪 + 匯出驗收）
- **結構樹完整升級**：支援在結構樹直接「`＋` 自行新增物件／群組資料夾」、雙擊改名、拖曳調整 Z-Order 順序與群組嵌套、結構分類／疊層順序視圖切換、右鍵選單。
- **基本幾何小模板與類 Illustrator 工具**：工具軌與元件庫補齊矩形、圓角矩形、圓形、橢圓、梯形、三角形、多邊形、直線／折線；新增右側 Pathfinder 布林運算視覺按鈕（聯集／差集／交集／排除）、樣式吸管（`I`）與 `Ctrl+K` 快速指令面板。
- **圖面美學與工程標註大全**：17+ 語意材料與 4 套出版風格（簡報風 / IEEE 論文 Hatch 紋理風 / CAD 風 / 黑白列印風）、薄層透視強化（`X`）、工程示意模式、一鍵「整理圖面」、局部放大鏡（Inset Zoom）、斷裂省略線（Break Line）、切面／對稱線、自動材料圖例、上下標快捷輸入列。
- **輕量多畫板（Multi-Artboard）**：畫板分頁列、一鍵複製畫板（Baseline / Exp A / Exp B 或連續製程）、單畫板編輯／並排比較視圖切換、多畫板組圖匯出。
- **舊圖重建（類修圖比對）**：`Ctrl+V` 剪貼簿貼圖／上傳底圖、透明度、旋轉、鎖定、兩點比例校正、疊合／左右滑動捲簾比對／快速閃切（`\` 鍵）。
- **個人元件庫、安全存檔與高品質匯出**：框選存為「我的元件」並從元件庫重用、`*.sprofile` 存檔重開、舊版 `profile-studio-demo-v1` JSON 相容轉換、純淨 SVG / 透明 PNG / 白底 2×·3× PNG / 多畫板組圖匯出，完成 `acceptance.md` 全部 V1 驗收並通過 `python run.py check`。

---

## Stage 2｜V1.1 → V2.0 → V3.0 演進藍圖
- **V1.1（企業交付升級）**：FastAPI 後端實作 SceneGraph → `python-pptx` 原生 DrawingML 可編輯 `.pptx` 匯出（POC 05b）、`resvg-py` 出版級轉檔、團隊共享元件庫。
- **V2.0（AI 操縱繪圖與智慧描圖）**：接入企業 LLM 透過 `ai-control-architecture.md` 的 Command Protocol 自動產出可編輯初稿（含 Provenance 差異審核）；後端導入 OpenCV / scikit-image 協助舊圖與 SEM 邊界偵測。
- **V3.0（Process Flow 逐站推演）**：接軌 `semiconductor-profile-lab` 之雙溝槽與多階梯氧化層推演研究，將企業製程站序編譯為多畫板 Command 序列，支援修改前站後重算受影響下游站點。
