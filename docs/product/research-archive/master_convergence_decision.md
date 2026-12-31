# Semiconductor Profile Studio 1.0
## 雙邊（ChatGPT × Antigravity）交叉審查整合與最終收斂決策書

> **文件定位**：本文件接續並完成原本預計由 ChatGPT 執行的「雙邊交叉審查與收斂任務」，完整整合：
> 1. **ChatGPT 第二階段研究**（含舊 `dynamic_profile_editor.html` 程式碼實測、4 篇論文結構拆解、6 大工程師工作旅程、6 組必要 POC 與 `docs/product/` 文件治理）
> 2. **Antigravity 獨立審查與實機 Prototype 驗證**（含雙工作區方案 A/B 實測、3 種出版風格與 SVG Hatch 紋理、薄層透視強化 X-Ray、`app-starter` `layout.css` 原始碼審計）
> 3. **Product Owner（使用者）第一手實測回饋**（肯定視覺與出版風格質感，並指出建立工具缺少十字準星、跟隨預覽與中文引導的真實操作痛點）

---

## 一、雙邊高度共識（已直接收斂，無爭議）

在完全獨立研究的情況下，雙方對以下 **10 項核心決策達成 100% 一致**：

| # | 決策項目 | 雙方共同結論 |
|---|---|---|
| 1 | **產品與研究定位** | 正式產品定名 **`Semiconductor Profile Studio`**（中文：半導體剖面設計工作台）；研究倉維持 **`Semiconductor Profile Lab`** |
| 2 | **Repository 策略** | **立即分倉**：以 `app-starter` 建立乾淨獨立的 `semiconductor-profile-studio`；`lab` 倉保留 667 檔文獻、PDF、原圖與演算法實驗，以版本化 Schema 與合成測試集交接 |
| 3 | **第一版成功標準** | **無 AI、無企業知識庫、無 Process Flow 即可獨立創造高價值**：讓工程師願意放下 PowerPoint 改用本工具（「畫得快、畫得好、改得動」） |
| 4 | **企業框架與前後端** | 沿用 `app-starter`（Vue 3 + TypeScript + FastAPI），不把產品功能寫回框架 |
| 5 | **主畫布分層架構** | **Native SVG 為主畫布**（結構、文字、標註、無損向量輸出）＋ **點陣/Canvas 輔助層**（參考底圖、SEM、必要時高密度預覽），避免被 Konva/Fabric 雙重物件世界綁死 |
| 6 | **自有文件格式** | 建立版本化、與繪圖套件解耦的自有專案檔 **`*.sprofile`（JSON / 未來可選 ZIP）**，保留原始參數（如 Branch 角度/深度、Trench 圓角/膜厚）與來源 Provenance，並正式納入舊檔 `profile-studio-demo-v1` 回歸轉換 |
| 7 | **比例誠實性（三模式）** | 嚴格區分：**示意圖（Schematic）**、**等比例（Calibrated μm）**、**工程示意（Engineering Schematic：保留真實 50nm 規格值，允許視覺加厚並加註非等比例提示）** |
| 8 | **圖面美學與主題隔離** | 材料語意與顯示配色分離；內建一鍵切換出版風格（簡報風 / 論文 Hatch 紋理風 / CAD 風）；**UI 明暗主題（Slate / Obsidian）與圖面輸出色嚴格隔離** |
| 9 | **Python 幾何分工** | 瀏覽器負責所有即時互動、一般 Boolean 與 Offset；Python 端 **Shapely** 首版僅作為獨立幾何品質驗證與測試基準，**不在存檔時偷偷改寫前端幾何**（確保單一幾何真理來源） |
| 10 | **機敏圖面與安全紅線** | 禁用 Foundry `recovery.ts` 儲存機敏剖面或 SEM 底圖；逾時立即遮蔽畫面、換帳號清空記憶體與工作區、以本機可攜專案檔＋未存離開保護為首版主流程 |

---

## 二、雙邊互補整合與折衷收斂（吸收雙方最強洞察）

| 面向 | 吸收自 ChatGPT 的關鍵強化 | 吸收自 Antigravity 與實機測試的關鍵強化 | 最終收斂拍板方案 |
|---|---|---|---|
| **舊原型回歸與缺陷防堵** | 實測 `dynamic_profile_editor.html` 抓出 3 大缺陷：`pointercancel` 誤當確認、名義內縮未攔截負寬度、固定 `scale=75` 誤導 | 確認本機無舊檔時標記未驗，不假設相容 | 將 ChatGPT 抓出的 3 項缺陷與 11 物件示範案例直接列為 **V1 必過回歸測試** |
| **工作區與操作引導** | 提出 6 大完整工程旅程、結構樹重名消歧（標示所屬 Trench/Branch）、Branch 調整鎖定條件（固定長度/末端深度/水平延伸） | 實測拆出 **44px 獨立工具軌 + 結構樹 + `Shift+A` 浮動元件庫**（不搶左欄 Tab），內建**方案 B 浮動 HUD**；**並採納 PO 實測回饋補齊建立工具回饋** | 採「**方案 A 預設 + 一鍵切換方案 B 浮動專注模式**」；點擊任何建立工具時，畫布立刻切換**十字準星＋半透明跟隨預覽鬼影＋清楚中文 Tooltip／操作提示** |
| **多畫板與方案比較** | 建議 V1 即納入輕量 **Multi-Artboard**（Baseline / Exp A / Exp B 並排比較與手動複製連續製程圖） | 原本排在 V2，但實務上對 RD 價值極高且成本可控 | **拍板納入 V1**：提供多畫板複製、共用材料樣式、對齊觀察範圍與組圖匯出 |
| **超薄層與極端長寬比** | 提出「工程示意模式」（保留 50nm 實值、允許視覺加厚）與極薄 1px 擴大透明命中區 | 實作驗證 **薄層透視強化（Thin-Film X-Ray，快捷鍵 `X`）** 於 GaN HEMT（13nm AlGaN）效果極佳 | **兩者合體**：編輯期提供一鍵 `X` 薄層透視強化＋擴大點擊熱區；輸出期支援「工程示意最小可視膜厚」 |
| **前端幾何核心選型** | 查出 `Clipper2` 原作者退休、主維護移至 `PolyClipping/Clipper2`；主張 POC 同場評比 `clipper2-ts` vs `clipper2-wasm` | 主張 V1 即應導入真實幾何核心（而非僅靠 SVG 遮罩），優先看好 `clipper2-ts`（BSL-1.0、零 WASM 記憶體風險） | **Phase 0 先跑 12 題極端幾何 POC**（窄頸、封口、自交、分裂、多 Branch），以 `clipper2-ts` 為主候選、`clipper2-wasm` 為對照，驗過即鎖定納入 V1 |
| **`app-starter` 滿版整合** | 認為 Foundry 已有 `width: 'full'` 可先直接試用 | 實讀 `layout.css` 抓出 `.content` 仍殘留 56px/40px padding、非鎖定 `100dvh`、且 58px `.topbar` 無 slot | 在產品副本實作向後相容的 **`width: 'canvas'`** 模式（鎖 `100dvh`、去 padding、42px 單排 Topbar slot），不破壞 Foundry 其他頁面 |
| **PowerPoint 交付輸出** | 提醒完整 `.pptx` 原生向量轉換難度高，避免拖垮 V1 繪圖核心時程，建議先保 SVG/透明 PNG 並另做 POC | 指出企業工程師 70% 交付在 PPT，提出 `python-pptx` 直接由 SceneGraph 轉 DrawingML (`<a:custGeom>`) 路徑 | **務實分期**：**V1 必交純淨 SVG + 透明/白底高解析 PNG（前端 / `resvg-py`）+ 多畫板組圖**；**原生可編輯 `.pptx`（DrawingML）列為 POC 05b 與 V1.1 首要升級項** |

---

## 三、待你（Product Owner）確認的 4 項最終拍板

技術細節（`clipper2-ts` vs `wasm`、SVG 局部更新策略、Shapely 驗證等）交給 Phase 0 POC 用數據說話，目前只需要你確認以下 **4 個產品方向**，確認後就能正式推進：

1. **獨立建倉**：確認以 `app-starter` 建立獨立乾淨的產品倉 **`semiconductor-profile-studio`**，維持 `semiconductor-profile-lab` 為研究與文獻倉？（建議：**同意**）
2. **產品名稱**：正式採用 **`Semiconductor Profile Studio`**（簡稱 `Profile Studio`）？（建議：**同意**）
3. **V1 納入輕量多畫板（Multi-Artboard）**：支援同專案複製畫板做 Baseline / Exp A / Exp B 比較與手動連續製程圖？（建議：**納入**）
4. **V1 保存與輸出策略**：
   - 保存：以本機可攜專案檔 `*.sprofile` 為主（搭配未存離開保護與逾時遮蔽，預留未來企業端儲存 API）。
   - 輸出：V1 確保 **SVG + 透明/白底高解析 PNG + 多畫板組圖** 達到出版級品質，**原生可編輯 `.pptx`** 列為緊接的 POC / V1.1 項目？（建議：**同意**）

---

## 四、確認後的正式執行藍圖（不空談，直接可施工）

一旦上述 4 點拍板，建議按以下 **三階段** 穩健推進：

### Stage 0｜關鍵技術 POC 與框架初始化（驗證後才全面寫功能）
1. 以 `app-starter` 的 `scripts/new.py` 預覽並建立 `semiconductor-profile-studio`（`--layout top --theme slate`），補上向後相容的 `width: 'canvas'` 並通過 `python run.py check` 與 `1280×720 / 1440×900`、逾時鎖定、換帳號清工作區實測（**POC 06**）。
2. 建立 `docs/product/` 正式規格骨架（`URD.md`, `UIUX.md`, `SASD.md`, `document-model.md`, `geometry.md`, `decisions.md`, `acceptance.md`），並將 `semiconductor-profile-lab` 的 `editor.md` / `implementation.md` 標記為歷史提案並指向正式產品倉。
3. 在產品倉內完成 3 項核心 POC 驗證並留下自動化測試：
   - **POC 01（畫布效能）**：Vue 3 + Native SVG 局部更新於 100 / 500 / 2,000 物件下的拖曳與縮放幀率。
   - **POC 02（幾何正確性）**：`clipper2-ts` vs `clipper2-wasm` 搭配 Python `Shapely` 交叉驗證 12 題極端結構（直壁、斜壁、圓底、V 槽、階梯、多 Branch、窄頸、封口、自交、分裂、局部底膜）。
   - **POC 05（輸出實測）**：驗證 SVG / 2× 透明 PNG / 中文與上下標（`N⁺`, `SiO₂`, `μm`）貼入企業 PowerPoint 的真實呈現，並評估 DrawingML 原生 `.pptx` POC。

### Stage 1｜Profile Studio 1.0 正式開發（獨立高價值繪圖工作台）
- **核心工作區**：方案 A 雙側停駐（44px 獨立工具軌＋十字準星跟隨預覽＋中文 Tooltip＋結構樹消歧搜尋＋`Shift+A` 浮動元件庫＋語境 Inspector）＋一鍵切換方案 B 浮動 HUD；Slate / Obsidian 雙介面主題。
- **繪圖與半導體核心**：自有 `*.sprofile` 模型、參數化原語（Substrate / Multi-EPI / U·V·Split-Gate·Stepped Trench / Branch 鎖定條件 / Conformal Film / Bottom Etch / Implant / Contact / Mesa）、自由 Bézier 鋼筆與節點編輯、參數轉自由路徑（可復原）、群組與水平陣列複製。
- **圖面美學與工程標註**：17+ 語意材料庫、3+ 套出版風格（含 SVG Hatch 紋理）、薄層透視強化（X-Ray）、一鍵「整理圖面」、製程箭頭組、尺寸線、自動材料圖例、上下標快捷輸入。
- **舊圖重建與多畫板**：剪貼簿貼圖／上傳底圖、疊合／左右比較／快速切換、兩點比例校正、輕量多畫板比較與多畫板組圖匯出、舊 `profile-studio-demo-v1` JSON 相容轉換。

### Stage 2｜V1.x → V2 → V3 演進路線
- **V1.1**：原生可編輯 `.pptx`（DrawingML）匯出、團隊共享模板發布。
- **V2.0**：OpenCV / scikit-image 輔助舊圖邊界偵測＋AI 自然語言／參考圖產生**可編輯 `*.sprofile` 初稿**（細至單一參數的來源 Provenance 標記）。
- **V3.0**：接軌 `semiconductor-profile-lab` 的 Process Flow 逐站推演研究（以 Double Trench e–g 站與多階梯氧化層驗證），並選擇性整合企業知識庫。
