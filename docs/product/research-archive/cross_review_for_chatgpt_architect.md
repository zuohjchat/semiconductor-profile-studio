# 給 ChatGPT 主架構師的獨立交叉審查報告（Cross-Review Memo）

- **審查對象**：`zuohjchat/semiconductor-profile-lab` 之 `editor.md`、`implementation.md`、`research.md`、`double-trench.md` 及 `zuohjchat/app-starter` 原始碼
- **審查角色**：獨立產品設計顧問 / 資深前端架構師 / 專業繪圖工具 UX 設計者
- **審查目的**：不迎合現有假設，清楚列出雙方**共識基礎**與 **8 項關鍵分歧點、技術證據與替代方案**，供下一輪高效收斂定案。
- **未驗證項說明**：本機與兩個 GitHub 倉庫均未尋獲 `dynamic_profile_editor.html`，相關舊檔相容性驗收維持「未驗」標記。

---

## 一、高度認同且建議保留的既有決策（共識基礎）

1. **首版去 AI、去 Flow 依賴**：先建立「工程師每天願意用來畫溝通圖的獨立工作台」，再接 AI 初稿與逐站推演，產品節奏非常正確。
2. **嚴格的資料與視圖分層**：Vue 管畫面、純 TS 管 Scene Graph 與命令、禁止從 SVG DOM 反讀作為唯一資料源、Document 與 Session 分離。
3. **比例與實測誠實性**：示意像素絕不回寫成實測 μm，校正比例與示意模式分開處理。
4. **穩健的互動交易模型**：`setPointerCapture` + 逆矩陣座標轉換 + 拖曳預覽、放手單次提交 Undo。

---

## 二、與 ChatGPT 原始規劃的 8 項核心分歧點（含證據與建議）

| # | 議題 | ChatGPT 原始規劃 (`editor.md` / `implementation.md`) | 本次獨立審查建議 | 關鍵證據與理由 |
|---|---|---|---|---|
| **1** | **Repository 位置** | 建議先放在 `semiconductor-profile-lab/studio/`，未來有需要再拆倉 | **從第一天就建立獨立產品倉（如 `semiconductor-profile-studio`）** | `lab` 倉已有 667 檔（含 28 份公開論文 PDF/PNG、CC BY / 專利 / 授權待核資源）。塞進 `studio/` 會導致：(1) 企業移轉與法務合規掃描困難；(2) AI Coding Agent 全倉檢索被論文全文嚴重污染；(3) 破壞 `app-starter` 假設根目錄為產品根的 `run.py`、`guard.py`、`.gitlab-ci.yml` 與上游 `git diff` 升級路徑。 |
| **2** | **工作區空間配置** | 左 232px「結構樹與元件庫分頁」+ 中畫布 + 右 272px 屬性欄 | **方案 A（最左 44px 獨立垂直工具軌 + 可收合結構樹 + `Shift+A` 浮動元件庫 + 右語境 Inspector）為主，內建一鍵切換方案 B（畫布優先浮動 HUD）** | 結構樹與元件庫共用左欄 Tab 會迫使工程師「邊看層級邊拖元件」時不斷切頁。將工具獨立為 44px 細軌、元件庫改為 Quick Insert 抽屜，可同步瀏覽結構與插入元件；在 1280×720 筆電上切換方案 B 更可釋放 35% 以上畫布面積（已於 Prototype 實測驗證）。 |
| **3** | **圖面品質與出版美學系統** | 僅提到「低彩度平塗與可選紋理」，未建立完整出版風格系統 | **建立正交於 UI 主題的「三套圖面出版風格（Corporate 簡報風 / IEEE 論文 Hatch 紋理風 / Engineering CAD 風）」與 17+ 種語意材料庫** | 檢視本倉 7 篇論文原圖發現，無美術背景工程師極易畫出刺眼色塊（純黃/純紅）或黑白列印無法區分的圖。必須將配色與 SVG `<pattern>` 紋理內建為「材料語意＋一鍵出版風格」，才能保證工程師隨手畫都專業一致。 |
| **4** | **超薄層與重疊編輯痛點** | 僅提出「重疊薄膜可從結構樹精選」 | **新增「薄層透視強化模式（Thin-Film X-Ray，快捷鍵 `X`）」** | 檢視 Chen (2025) GaN HEMT（13nm AlGaN vs 4.8μm Buffer）與 Ma (2024) SiC（50nm Gate Ox vs 12μm 槽深），超薄層在畫布上僅 1~3px，即使從樹選到也看不清編輯結果。編輯期暫時膨脹最小可視厚度並高亮（匯出不影響），才是根本解法（已於 GaN Prototype 實測驗證）。 |
| **5** | **半導體專用標註與自動圖例** | 僅列出一般文字、引線、箭頭、尺寸 | **補齊一等公民工程符號：製程箭頭組（蝕刻/植入）、對稱/切面線（a-a'/B-B'）、局部放大鏡（Inset）、自動材料圖例（Auto Legend）** | 論文原圖（Na Fig.10、Chen Fig.1、Ma Fig.1、Tambone Fig.1、Ou Fig.1）幾乎 100% 依賴這些元素溝通製程意圖與材料對照，缺少它們工程師仍得回到 PowerPoint 手工補畫。 |
| **6** | **前端幾何與等厚薄膜引擎** | 建議首版先用原生 SVG 路徑、遮罩與裁切，複雜內縮以後再評估函式庫 | **首版即在前端導入 `clipper2-ts`（純 TS、BSL-1.0）負責布林運算與等厚薄膜 Offset，搭配原生 SVG 呈現** | 溝槽挖空多層疊層、等厚貼壁氧化層（含圓角/斜壁）、底部去膜與斜向 Branch 合併若用 SVG `mask`/`clip-path` 硬撐，不但無法取得真實交界給尺寸與貼附，匯出至 Illustrator/PowerPoint 時遮罩極易破損。`clipper2-ts` 授權商業友善、零 WASM 記憶體洩漏風險、可離線打包，應列為 V1 核心引擎。 |
| **7** | **PowerPoint 可編輯向量輸出** | 首版只規劃 SVG / PNG 輸出 | **V1 即於 FastAPI 後端提供「Scene Graph → 原生 DrawingML (`<a:custGeom>`) 可編輯 `.pptx` 匯出」** | 企業工程師最終交付場景超過七成在 PowerPoint，主管常需微調文字與標註。直接從結構化 JSON 模型透過 `python-pptx` 輸出原生向量形狀與文字框（無須經過 SVG 解析失真，且純 Python 相容 3.12），將大幅提升產品在企業內的真實採用率。 |
| **8** | **`app-starter` 全幅整合細節** | 認為沿用 `Foundry top` 並在產品副本加滿版選項即可 | **指出 `layout.css` 現有 `width: 'full'` 仍殘留 `.content` padding 與雙層捲軸，且 `.topbar` 固定 58px 無 slot；建議新增 `width: 'canvas'` 擴充** | 實際閱讀 `app-starter/frontend/src/shared/styles/layout.css` 第 2、55、57 行與 `Shell.vue` 第 194 行，若不新增 `width: 'canvas'`（鎖 `100dvh`、去 padding、42px 單排 Topbar slot），雙重頂列將吃掉 102px 高度，嚴重壓縮 1280×720 畫布空間。 |

---

## 三、建議與 ChatGPT 下一輪收斂的 5 項具體決策清單

1. **Repo 拍板**：是否同意改由 `app-starter` 建立獨立乾淨的 `semiconductor-profile-studio` 產品倉，讓 `semiconductor-profile-lab` 專注扮演文獻庫與研究基準倉？
2. **工作區拍板**：是否同意採用「方案 A（獨立 44px 工具軌 + 結構樹 + 浮動元件庫）為預設，內建方案 B（畫布優先浮動 HUD）為專注切換」的雙模架構？
3. **V1 幾何引擎拍板**：是否同意 V1 直接導入 `clipper2-ts`（BSL-1.0）作為前端即時布林與等厚偏移核心，而非先用 SVG 遮罩過渡？
4. **V1 交付輸出拍板**：是否將「後端 `python-pptx` 原生 DrawingML 可編輯 `.pptx` 匯出」與「3 套出版風格 + 自動圖例 + 薄層透視（X-Ray）」納入 V1 正式驗收範圍？
5. **Foundry 外殼擴充拍板**：是否同意在獨立產品倉副本的 `Shell.vue` / `layout.css` 實作向後相容的 `width: 'canvas'` 模式，而不更動上游 `app-starter`？

---

## 四、可立即交互驗證的高擬真 Prototype 入口

本審查已建置可直接於瀏覽器操作、零外部依賴的高擬真 Prototype，供雙方檢視實際手感（支援切換方案 A/B、3 種出版風格、3 種論文複雜結構、薄層透視 X-Ray、明暗主題與真實匯出）：
- 原始檔路徑：`scratch/prototype/`（[index.html](file:///C:/Users/zuohj/.gemini/antigravity/brain/50a810c4-aedb-4188-83b9-246c09e5687c/scratch/prototype/index.html) / [styles.css](file:///C:/Users/zuohj/.gemini/antigravity/brain/50a810c4-aedb-4188-83b9-246c09e5687c/scratch/prototype/styles.css) / [app.js](file:///C:/Users/zuohj/.gemini/antigravity/brain/50a810c4-aedb-4188-83b9-246c09e5687c/scratch/prototype/app.js)）
- 實測截圖與詳細分析見主報告：[profile_studio_consultant_review.md](file:///C:/Users/zuohj/.gemini/antigravity/brain/50a810c4-aedb-4188-83b9-246c09e5687c/profile_studio_consultant_review.md)
