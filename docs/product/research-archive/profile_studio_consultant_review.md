# 企業級半導體製程剖面繪圖平台（Profile Studio）
## 獨立產品設計顧問、資深前端架構師與繪圖 UX 設計審查報告

> **審查基準與未驗證項聲明**
> - **研讀基準**：`zuohjchat/semiconductor-profile-lab`（最新 `main`，共 667 檔，含 `README.md`、`editor.md`、`implementation.md`、`research.md`、`double-trench.md`、`library/README.md` 及 7 篇代表論文原圖）與 `zuohjchat/app-starter`（最新 `main`，含 `Shell.vue`、`workspace.ts`、`layout.css`、`tokens.css`、`scripts/new.py`、`scripts/guard.py`、`backend/app/`）。
> - **未找到／未驗證聲明**：已搜尋本機常見磁碟目錄（`C:\Users\zuohj`、`D:\`）與兩個 Repository，**均未找到 `dynamic_profile_editor.html`**。因此舊 HTML 原型的實際操作手感與 JSON 匯出格式列為「未驗證項」，本報告所有設計判斷均不假設已驗證舊檔。
> - **隔離聲明**：本輪未修改現有正式規格、未更動 `app-starter`、未建立正式產品 Repo、未合併 `main`；所有高擬真 Prototype 均於獨立暫存目錄製作與實機驗證。

---

## 一、現有產品 Spec（`editor.md` 與 `implementation.md`）獨立 Review

### 1. 總體評價
ChatGPT 上一輪整理的 `editor.md` 與 `implementation.md` 已經做出了**方向正確的策略轉彎**（放棄先做雙溝槽逐站推演、改以「無 AI 也能獨立使用的自由拼裝剖面工作台」為首版核心，並放棄先前的彩色大方塊小畫家草圖）。在資料治理（分離交付文件與工作階段、不以 DOM 反讀當唯一資料源、嚴格區分示意像素與實測規格）上思維非常嚴謹。

然而，若以「**半導體 RD／PRS／Module 工程師每天願意取代 PowerPoint 與 Visio 來畫簡報與報告的專業繪圖產品**」標準來檢視，現有 Spec 存在 **五個結構性缺口**：

1. **只定義了「能畫出來」，沒設計「怎麼讓工程師畫得漂亮且一致」**：缺乏圖面出版風格系統（企業簡報風／IEEE 論文風／工程 CAD 風）、半導體材料語彙（低彩度色票 + 黑白列印可辨識的 Hatch 紋理）與自動圖例。沒有美術背景的工程師即使拿到自由繪圖工具，仍會畫出像部分論文原圖般刺眼（純黃、純紅、螢光綠）的圖。
2. **工作區仍停留在傳統靜態三欄（左 232px 樹/庫合頁 + 右 272px 屬性）**：在 1280×720 筆電上左右固定面板佔去近 40% 寬度；更關鍵的是將「結構樹」與「元件庫」塞進左側同一個分頁，導致工程師「邊看層級邊拖入元件」必須反覆切頁。
3. **遺漏大量半導體剖面高頻專用視覺元素**：比對本倉 7 篇論文原圖（Na 2021、Chien 2020、Ma 2024、Chen GaN 2025、Qian IGBT 2024、Ou SiC 2024、Tambone Infineon 2023），真實剖面圖必備的**製程動作箭頭組（蝕刻／離子植入）**、**對稱中心線（a–a'）與剖面切線（B–B'）**、**局部放大框（Inset Zoom）**、**超薄層視覺補償（13nm AlGaN / 50nm Gate Ox）**與**斷裂省略線（Break Line）**在現有 Spec 幾乎空白。
4. **低估前端幾何引擎的真實門檻**：`implementation.md` 建議首版先用原生 SVG 路徑、遮罩與裁切，複雜內縮以後再評估函式庫。實務上「溝槽挖空多層疊層＋等厚貼壁膜＋底部局部去膜＋斜向 Branch 合併空腔」若只靠 SVG 遮罩硬撐，會立刻面臨匯出 PowerPoint/SVG 破損與無法量測真實交界的死胡同。
5. **將正式產品放進 `semiconductor-profile-lab/studio/` 的 Repo 決策風險過高**，且未察覺 `app-starter` 的 `layout.css` 在 `.content` 留白與 `.topbar` 高度上對全幅繪圖工具的實際限制。

---

## 二、遺漏的需求、使用情境與重要產品能力

| 面向 | 遺漏的高頻工程情境 | 建議補齊的核心產品能力 |
|---|---|---|
| **超薄層編輯** | GaN HEMT 的 13nm AlGaN、SiC MOSFET 的 50nm 閘氧在真實比例下不到 2px，根本點不到也看不到 | **薄層透視強化（Thin-Film X-Ray，快捷鍵 `X`）**：編輯期暫時將超薄層膨脹至最小可視厚度（如 14px）並橘框高亮，匯出時恢復真實/示意視覺比例 |
| **多 Cell 週期重複** | Tambone (2023) 與功率元件常需畫 3~5 組重複 Cell，再單改中間一個溝槽做異常分析 | **一鍵水平陣列複製（×2 / ×3 / ×N）** + **獨立實例解耦**（每個 Cell 獨立 ID，單改中槽不影響鄰槽） |
| **圖面出版一致性** | 同一份結構圖，早上要貼企業簡報（乾淨低彩度），下午要投稿 IEEE（黑白列印也要分辨材料） | **圖面出版風格預設（Publication Style Presets）**：一鍵切換「簡報風 / 論文風（含 Hatch 紋理）/ CAD 製圖風」，且**與工具 UI 明暗主題完全獨立** |
| **製程動作與切面符號** | Na Fig.10(f)(h)、Chen Fig.1(d)–(f) 都有垂直蝕刻/植入箭頭組；Ma Fig.1 有 a–a' 中心線；Ou Fig.1(c) 有局部放大框 | 內建一等公民物件：**製程箭頭組（Arrow Group）**、**切面/對稱線（Section/Centerline）**、**雙向尺寸標註（Dimension）**、**局部放大鏡（Inset Callout）**、**自動材料圖例（Auto Legend）** |
| **簡報二次編輯** | 工程師主管常要求「把這張圖貼進 PPT，讓我自己微調字體或顏色」 | 後端提供 **原生可編輯 `.pptx` 向量匯出**（將結構模型直接轉為 PowerPoint DrawingML `<a:custGeom>` 向量形狀與文字框，而非只能貼死圖） |
| **多站點一致構圖** | 即使首版不做自動物理推演，工程師仍常畫 (a)→(b)→(c) 三到五張連續製程示意圖 | **多畫板（Multi-Artboard / Strip View）支援規劃**：同份文件共享同一套材料色票、底圖對齊線與圖例，一次匯出對齊的橫排流程圖 |

---

## 三、既有規格的處置清單（保留／修正／取消／新增）

- **值得保留**：
  1. 首版「不依賴 AI 與製程 Flow 即可獨立創造繪圖價值」的務實策略。
  2. 資料模型與檢視狀態分離（Document vs Session）、禁止從 SVG DOM 反讀為唯一資料源。
  3. 示意比例（Schematic）與校正比例（Calibrated μm）嚴格分離，禁止將像素偽裝成實測尺寸。
  4. `setPointerCapture` + 逆矩陣座標轉換 + 放手一次提交 Undo 的互動規範。
- **應該修正**：
  1. **工作區架構**：由「左樹/庫共頁＋固定三欄」改為「最左側 44px 獨立工具軌 + 可收合結構樹 + 獨立浮動 Quick Insert 元件庫（`Shift+A`）+ 右側語境 Inspector」，並提供「畫布優先浮動 HUD（方案 B）」專注切換。
  2. **前端幾何引擎**：不要等到出問題才補幾何函式庫，首版直接引入純 TS、BSL-1.0 授權的 `clipper2-ts` 處理布林運算與等厚薄膜 Offset。
  3. **Repository 位置**：從「塞在 `semiconductor-profile-lab/studio/`」改為「以 `app-starter` 建立獨立乾淨的產品倉 `semiconductor-profile-studio`」。
  4. **`app-starter` 整合方式**：不只用現有的 `width: 'full'`，需在產品副本新增 `width: 'canvas'`（去 `.content` padding、鎖 `100dvh`、44px 單排 Topbar slot）。
- **建議取消**：
  1. 取消左側結構樹與元件庫共用同一 Tab 區的設計（頻繁切換嚴重打斷工作流）。
  2. 取消首版試圖僅靠原生 SVG `mask`/`clip-path` 硬撐複雜等厚貼壁膜的作法。
- **建議新增**：
  1. **三種一鍵出版風格（Corporate / IEEE Print / Engineering CAD）**與 **17+ 種半導體語意材料庫（含 SVG Hatch 紋理）**。
  2. **薄層透視強化（Thin-Film X-Ray）**模式。
  3. **自動材料圖例（Auto Legend）**（依畫布實際使用的材料自動動態增減，不重疊主圖）。
  4. **可編輯 PowerPoint（`.pptx` DrawingML）後端匯出管線**。

---

## 四、專業繪圖產品 UX 設計方案與雙工作區實質比較

### 1. 首次進入與極速工作旅程
- **零干擾直進工作區**：首次開啟不堆疊 Dashboard 或教學卡片牆；若為新檔，畫布中央提供輕量啟動列（從範例開始 / 空白畫布 / 匯入底圖描繪 / 開啟專案檔），任點一項即刻進入編輯。
- **最少操作完成第一張專業圖**：選擇「SHG-DTMOS / Split-Gate / GaN HEMT」合成結構模板，或按 `Shift+A` 拖入基板＋溝槽，透過右側滑桿微調開口寬、深度、側壁斜角、底圓角、氧化層厚度與底部去膜，自動生成材料圖例，一鍵匯出乾淨 SVG/PNG/PPTX。

### 2. 兩種實質操作差異的工作區比較（皆已於 Prototype 實作可即時切換）

| 比較維度 | 方案 A：Precision Dock Studio（推薦預設） | 方案 B：Canvas-First Floating HUD（推薦專注模式） |
|---|---|---|
| **空間結構** | 42px 頂列 + 最左 44px 獨立垂直工具軌 + 左 230px 結構樹 + 中央畫布 + 右 272px Inspector；元件庫以 `Shift+A` 浮動滑出 | 100% 滿版畫布；底部中央懸浮工具膠囊；左右結構樹與 Inspector 為磨砂半透明浮動卡片，可獨立收合 |
| **操作特點** | 工具、樹、屬性皆有固定肌肉記憶座標，不遮擋畫布任何一角；適合高密度結構拆解與參數微調 | 畫布視覺最大化，特別適合 1280×720 筆電、寬幅多 Cell 剖面、與舊圖描繪（Tracing） |
| **1280×720 實測表現** | 畫布寬度約 778px，搭配自動縮放至 88% 仍清晰無跑版，所有控制項皆可達 | 關閉單側浮動卡時畫布可視寬度提升 **+35%**；但面板展開時需套用 Safe Area Padding 防止浮動卡遮擋圖例 |
| **最終產品決策** | **以方案 A 作為預設主工作台**，並於頂列與快捷鍵內建「一鍵切換方案 B（浮動專注模式）」，兼顧精準工程編輯與大圖描繪 | 作為內建第二視圖模式，而非取代方案 A |

---

## 五、半導體專用圖形庫與圖面美化策略

透過檢視 `semiconductor-profile-lab/library/papers/` 中 7 篇代表性論文（Na 2021、Chien 2020、Ma 2024、Chen GaN 2025、Qian IGBT 2024、Ou SiC 2024、Tambone 2023），歸納出讓無美術背景工程師也能畫出出版級圖面的四層機制：

1. **半導體材料語意庫（Semiconductor Material Grammar）**：
   - 不讓工程師每次手動挑 RGB，而是以材料語意指定（`N⁺ Substrate`、`N-Drift`、`CSL`、`P-Base`、`P⁺ Shield`、`N⁺ Source`、`Gate/Field SiO₂`、`N⁺ Poly-Si`、`P⁺ Poly / FP`、`Source Metal`、`i-GaN`、`AlGaN`、`P-GaN`、`SiNₓ` 等）。
   - 每個材料綁定三套經過視覺校準的低彩度色票（Corporate / IEEE / CAD）與專屬 SVG `<pattern>` 紋理（如 Poly 交叉網紋、P-Base 左斜線、P⁺ 右斜線、Metal 密斜線、Oxide 細橫紋、CSL 點紋）。
2. **UI 主題與圖面輸出嚴格解耦**：
   - 切換工具介面為 **Obsidian 深色主題**保護眼睛時，畫布圖紙（Artboard）與圖面色彩**永遠維持真實輸出色**，杜絕深色模式下調錯簡報配色的問題。
3. **參數化複合原語（Parametric Compound Primitives）**：
   - 溝槽（Trench）不是死多邊形，而是攜帶「開口寬、深度、側壁內縮斜角（Taper）、底圓角（Corner Radius）、貼壁氧化層厚度（Gate Ox）、底部氧化層蝕刻（Bottom Ox Etch）、Split-Gate 雙層多晶矽（上 Gate / 下 FP）」的參數化複合體；調整任一參數時，空腔、氧化層、內填 Poly 即時聯動重算。
4. **出版級自動排版與防污染匯出**：
   - 自動圖例（Auto Legend）置於圖紙右側獨立留白區，隨畫布實際使用材料動態增減；匯出時自動剝離參考底圖、網格、選取藍框、橘色控制柄與 X-Ray 高亮。

---

## 六、前端、Python 後端與幾何引擎技術研究與選型建議

### 1. 前端渲染與互動引擎比較

| 候選方案 | 核心優勢 | 本產品致命弱點 / 風險 | 授權 | 建議結論 |
|---|---|---|---|---|
| **Vue 3 + 原生 SVG DOM + 純 TS Scene Graph** | 高 DPI 無損銳利、原生 `<pattern>` 材質紋理、完美中文排版、無損 SVG 匯出、與 Vue 響應式控制面板無縫協作、零額外框架包袱 | 超過 ~3,000 個複雜 DOM 節點時效能會下降（但半導體剖面通常為 20~500 物件，完全在黃金區間內） | MIT (Vue) | **首選推薦（核心渲染層）** |
| **Paper.js** | 原生 Bézier、Path Boolean、Offset 能力最強（GitHub 2026 仍維護中） | Canvas 渲染字體銳利度與中文排版不如 SVG；自帶一套 DOM 風格 Scene Graph，與 Vue 3 Proxy 易衝突 | MIT | 替代方案（若未來轉向重度手繪插畫） |
| **Konva.js / vue-konva** | 高效能 2D Canvas、Vue 3 整合佳 | 無原生布林運算與等厚 Offset，SVG 紋理與無損 SVG 匯出需自行重寫 | MIT | 不推薦（剖面圖不需要遊戲級幀率，更重視向量輸出） |
| **Fabric.js** | 內建選框/縮放控制開箱即用 | 與 Vue 3 狀態同步常有雙向衝突；無原生幾何布林與等厚偏移 | MIT | 不推薦（偏 Canva 範本編輯，不適合精密工程幾何） |

### 2. 前端幾何布林與等厚薄膜引擎（瀏覽器端即時運算）

| 候選方案 | 能力評估 | 授權與企業部署 | 建議結論 |
|---|---|---|---|
| **`clipper2-ts`**（純 TypeScript 移植版） | 完整提供 Union / Difference / Intersection 與 `InflatePaths`（等厚薄膜 Offset，支援 Round/Miter/Square join），無 WASM 記憶體手動 `.delete()` 洩漏風險，打包進 Vite 零環境門檻 | **BSL-1.0**（商業完全友善，無 Copyleft） | **首選推薦（首版即導入）** |
| **`clipper2-wasm`** | C++ 編譯效能略高，但需嚴格手動管理 Emscripten 記憶體釋放，且部分企業內網 CSP 對 WASM 有額外審查 | **BSL-1.0** | 備選（僅當 1,000+ 複雜多邊形效能瓶頸出現時） |

> **曲線與圓角處理策略**：業務資料層保留精確的參數化曲線（Cubic/Quadratic Bézier 與圓角半徑）；僅在需要布林切割或等厚 Offset 時，以高精度弦長誤差離散化送入 `clipper2-ts`，再透過圓弧/Bézier 擬合輸出平滑 SVG Path，同時將原始參數完整保留在 Node 內以支援無損二次編輯。

### 3. Python 後端幾何與高品質匯出分工

| 任務 | 推薦套件 | 授權與 Windows 內網部署評估 | 說明 |
|---|---|---|---|
| **可編輯 `.pptx` 向量匯出** | **`python-pptx` + 自研 SceneGraph→DrawingML (`<a:custGeom>`) 轉譯器** | MIT；純 Python 零系統依賴，相容 Python 3.12 | 相比 `svg2ooxml`（需 Python 3.13+ 且經由 SVG 解析易失真），直接從結構化 JSON 模型輸出原生 PowerPoint 向量形狀、群組與可編輯文字框最乾淨可控 |
| **出版級高 DPI PNG** | **`resvg-py`** | MIT / Apache-2.0；Rust 預編譯 wheel，Windows 離線零 DLL 依賴 | 遠勝 CairoSVG（Windows 內網常卡 GTK/Cairo DLL） |
| **向量 PDF 匯出** | **`reportlab`**（或瀏覽器無損向量列印） | BSD；純 Python 離線友善 | 適合企業規格書與技術附錄 |
| **V2+ 精密幾何交叉驗證** | **`shapely` 2.1+** | BSD-3（底層 GEOS 為 LGPL-2.1 動態連結） | 用於未來逐站推演（`offset_curve` / `buffer` / 拓撲合法性驗證） |
| **V2+ 外部製程驗證插件** | **`klayout` PyPI**（可選外部模組） | GPLv2+（作者明文提供 Python 腳本匯入豁免，但修改核心觸發 GPL） | 僅作為獨立驗證插件，絕不耦合至產品核心 |

---

## 七、`app-starter` 適用性評估與 Repository 治理建議

### 1. `app-starter` 適用性深度診斷（基於實際程式碼審計）
實際檢視 `app-starter` 的 `Shell.vue`、`workspace.ts`、`layout.css`、`scripts/guard.py` 與 `backend/app/main.py` 後，結論為：**非常適合承載本產品的企業外殼（身分、權限、逾時保護、請求範圍、CI 守門），但需要一個最小化、向後相容的「全幅畫布模式」擴充**。

- **可直接沿用的高價值能力**：
  - `backend/app/identity.py`（Keycloak OIDC + local 雙模式、HttpOnly Cookie、`X-Foundry-Context` 防跨會話污染）。
  - `frontend/src/shared/workspace.ts`（`requestScope`、`protect` 未存離開保護、`can` 權限響應式檢查）。
  - 五層 CSS 架構與 `slate` / `obsidian` 設計 Token。
  - `scripts/guard.py`（循環引用檢查、單檔行數上限強制拆解、架構邊界防護）。
- **實測發現的框架限制（ChatGPT 未指出之細節）**：
  1. `layout.css` 中 `.page-full .content-inner { width: 100%; }` 雖已開放全寬，但 `.content` 仍有固定 `padding: 24px 20px 32px` 且 `.shell` 為 `min-height: 100dvh` 而非鎖定視窗高度，直接放繪圖工作台會出現雙層捲軸與 56px 垂直空間浪費。
  2. `Shell.vue` 的 `.topbar` 固定 `58px` 且沒有提供具名 slot 讓編輯器置入檔名與 Undo/Redo/匯出，若在下方硬加第二條 44px 工具列，合計吃掉 **102px 垂直高度**，在 1280×720 筆電上畫布極為壓迫。
- **不破壞主框架的解法**：
  - 僅在獨立產品倉副本的 `Shell.vue` 與 `layout.css` 新增 `width: 'canvas'` 選項（原有 `default` / `full` 頁面 100% 不受影響）：鎖定 `height: 100dvh; overflow: hidden`、`.content { padding: 0 }`、將 `.topbar` 精簡為 `42px` 並開放 `#topbar-workbench` slot，同時**完整保留** Foundry 的斷線 `BannerNotice`、登入逾時鎖定與登出保護。

### 2. Repository 策略：強烈建議獨立建倉（反對放在 `semiconductor-profile-lab/studio/`）
| 評估面向 | 放在 `semiconductor-profile-lab/studio/`（ChatGPT 提案） | 獨立建立 `semiconductor-profile-studio`（本報告建議） |
|---|---|---|
| **企業移轉與法務授權** | 高風險：`lab` 倉含 667 檔、28 份論文 PDF/PNG 及多種授權（CC BY / 專利 / 授權待核），難以整倉移入企業 GitLab | 極乾淨：產品倉僅含自有程式碼、合成範例與明確授權套件（MIT / BSL-1.0），可直接通過企業法務掃描 |
| **AI Coding Context 品質** | 嚴重污染：AI 搜尋與索引會不斷撈到論文全文與舊研究筆記 | 高度聚焦：AI 只看到產品程式碼、Foundry 規範與產品決策文件 |
| **Foundry 升級與 CI** | `run.py`、`guard.py`、`.gitlab-ci.yml`、`Dockerfile` 皆預設在 Repo 根目錄，放子目錄處處需魔改路徑 | 100% 原生相容 `app-starter` 的 `scripts/new.py` 與上游 `git diff` 選擇性升級機制 |
| **兩倉協作方式** | 混雜在一起 | `lab` 定位為「文獻庫、研究基準與演算法實驗場」；`studio` 定位為「正式企業產品」，以版本化 JSON Schema + 合成測試集（Fixtures）對接 |

---

## 八、建議的第一版（V1）交付範圍與後續演進

- **V1（獨立高價值繪圖工作台，無 AI 即可投入日常使用）**：
  - 方案 A 主工作台 + 一鍵切換方案 B 浮動專注模式；Slate 淺色 / Obsidian 深色（圖紙色隔離）。
  - 17+ 種半導體材料語意庫 + 3 套出版風格（簡報風 / 論文風 Hatch / CAD 風）+ 自動材料圖例。
  - 參數化核心原語（基板/疊層、U/V/Split-Gate 溝槽、貼壁膜/底膜/局部去膜、摻雜區、自由多邊形/曲線、製程箭頭組、尺寸線、引線標註）+ `clipper2-ts` 真實布林與等厚偏移。
  - 直接操作控制柄、Smart Guides、薄層透視強化（X-Ray）、水平陣列複製、群組/鏡射、個人元件收藏。
  - 舊圖描繪（底圖上傳、透明度、鎖定、兩點比例校正）。
  - 完整 JSON 專案模型往返、純淨 SVG / 高解析 PNG（2×）前端匯出、以及後端原生可編輯 `.pptx`（DrawingML）匯出。
- **V2（多站點一致性與 AI 初稿接入）**：
  - 多畫板橫排製程流程視圖（共享材料與對齊基準）。
  - 接入 AI 產生結構化 JSON 初稿，標記「AI 候選 vs 工程師確認」差異比對。
- **V3（Process Flow 逐站推演與物理驗證）**：
  - 依 `research.md` 與 `double-trench.md` 建立製程事件鏈、上游改動觸發受影響站點重算、以及可選的 Shapely / KLayout 幾何交叉驗證。

---

## 九、高擬真互動式 Prototype 實作與真實瀏覽器驗證紀錄

本輪已於獨立暫存目錄建置零外部依賴的高擬真網頁 Prototype（[index.html](file:///C:/Users/zuohj/.gemini/antigravity/brain/50a810c4-aedb-4188-83b9-246c09e5687c/scratch/prototype/index.html)、[styles.css](file:///C:/Users/zuohj/.gemini/antigravity/brain/50a810c4-aedb-4188-83b9-246c09e5687c/scratch/prototype/styles.css)、[app.js](file:///C:/Users/zuohj/.gemini/antigravity/brain/50a810c4-aedb-4188-83b9-246c09e5687c/scratch/prototype/app.js)），並以真實 Chrome 瀏覽器進行 **1440×900 與 1280×720**、**方案 A / 方案 B**、**Slate 淺色 / Obsidian 深色**、**3 種出版風格**與 **3 種論文複雜結構範本**的實機渲染驗證。

### 實測發現並於本輪主動修正的 4 項問題
1. **薄層透視提示膠囊折行**：初版在 GaN HEMT 開啟 X-Ray 時上方橘色提示折成兩行，已修正為單行並於開啟時自動隱藏一般操作提示避免互擠。
2. **方案 B 浮動面板遮擋圖紙邊緣**：初版 `zoomFit()` 未扣除浮動卡片寬度，導致右側自動圖例被 Inspector 遮住；已改為動態 Safe Area Padding 計算，面板開合皆完美居中。
3. **自動圖例壓迫主圖邊線**：將圖紙寬度擴展至 840px 預留右側獨立圖例欄，圖例不再覆蓋基板。
4. **製程箭頭與尺寸線間距過近**：微調 `Dry Ox / Poly` 箭頭與 `Cell Pitch` 尺寸線垂直間距，提升出版美觀度。

### 實機渲染截圖驗收（Chrome 真實渲染）

````carousel
![方案 A（精準雙側停駐）· 1440×900 · Slate 淺色 · SHG-DTMOS 雙溝槽企業簡報風](C:\Users\zuohj\.gemini\antigravity\brain\50a810c4-aedb-4188-83b9-246c09e5687c\01_dock_slate_1440.png)
<!-- slide -->
![方案 A · IEEE 論文出版風（含材料 Hatch 紋理）與獨立浮動半導體元件庫（Shift+A）](C:\Users\zuohj\.gemini\antigravity\brain\50a810c4-aedb-4188-83b9-246c09e5687c\02_dock_ieee_lib_1440.png)
<!-- slide -->
![AlGaN/GaN MIS-HEMT · 薄層透視強化（X-Ray）高亮放大 13nm 超薄 AlGaN 障壁層](C:\Users\zuohj\.gemini\antigravity\brain\50a810c4-aedb-4188-83b9-246c09e5687c\03_ganhemt_xray_1440.png)
<!-- slide -->
![方案 B（畫布優先浮動 HUD）· Obsidian 深色介面與白底出版圖紙嚴格隔離](C:\Users\zuohj\.gemini\antigravity\brain\50a810c4-aedb-4188-83b9-246c09e5687c\04_hud_obsidian_1440.png)
<!-- slide -->
![Split-Gate Field Plate 3-Cell 陣列 · CAD 工程製圖風（含中心對稱線與多 Cell 結構）](C:\Users\zuohj\.gemini\antigravity\brain\50a810c4-aedb-4188-83b9-246c09e5687c\06_splitgate_cad_1440.png)
<!-- slide -->
![1280×720 筆電解析度實測 · 方案 A 無換行、無溢位、完整操作](C:\Users\zuohj\.gemini\antigravity\brain\50a810c4-aedb-4188-83b9-246c09e5687c\05_dock_1280x720.png)
````

### 明確邊界：Prototype 已實作 vs 正式工程仍需實作
- **Prototype 已實作並驗證**：雙工作區即時切換（方案 A/B）、Slate/Obsidian 介面主題與白底圖紙隔離、3 套出版風格（含 SVG Hatch 紋理）、3 種論文級複雜結構範本、結構樹搜尋/顯隱/鎖定、獨立浮動元件庫、參數化溝槽即時聯動（斜角/圓角/氧化層厚/底部去膜/Split-Gate）、直接操作縮放柄與拖曳、Smart Guides 中心吸附、薄層透視強化（X-Ray）、Undo/Redo、水平陣列 ×3、水平鏡射、參考底圖載入調透、純淨 SVG / 2× PNG / JSON 匯出匯入。
- **後續正式工程（Vue 3 + FastAPI）仍需實作**：整合 `clipper2-ts` 真實布林挖空與任意分支等厚 Offset、自由貝茲鋼筆與頂點編輯、群組/雙擊深入編輯與邊段依賴綁定（Binding Graph）、兩點底圖比例校正、個人自訂模板持久化、後端 `python-pptx` 原生 DrawingML 可編輯 PPTX 匯出、以及 `app-starter` `width: 'canvas'` 外殼與企業 OIDC 實機驗收。
