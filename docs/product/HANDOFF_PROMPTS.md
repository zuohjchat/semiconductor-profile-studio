# 開新 Session 接續開工提示詞手冊（Handoff Prompts）

每次開啟新的 AI 對話（Antigravity / Copilot / Codex / Cursor），請先將工作區開啟在 **`D:\Code\semiconductor-profile-studio`**，再依目前進度複製對應的提示詞貼上，即可無縫接續開發、零上下文斷層。

---

## 1. Stage 0 開工提示詞（下一步立刻執行：POC 02 幾何引擎決選 + POC 01/06 驗證）

> 請先閱讀本專案的以下文件，建立完整上下文：
> - `docs/product/README.md`
> - `docs/product/decisions.md`
> - `docs/product/SASD.md`
> - `docs/product/geometry.md`
> - `docs/product/acceptance.md`
> - `docs/product/roadmap-and-workplan.md`
> - `.github/copilot-instructions.md`
>
> 現在進入 **Stage 0（POC 02 與 POC 01/06）**，請執行以下工作：
> 1. **POC 02（幾何核心驗證）**：在隔離測試目錄建立 `geometry.md` 所列的 12 題極端半導體幾何案例（直壁、斜壁、圓底、V 槽、階梯、單/多 Branch、窄頸、封口、自交、分裂、底部去膜），優先評估 `clipper2-ts`（並視需要對照 `clipper2-wasm`），搭配 Python `Shapely` 撰寫自動化驗證腳本檢查面積、有效拓撲與開口正確性，提出最終鎖定套件建議。
> 2. **POC 01 & 06（畫布效能與 Foundry 外殼實測）**：驗證 `width: 'canvas'` 在 1280×720 與 1440×900 下的全幅無捲軸呈現，並測試 Vue 3 + Native SVG 在 100 / 500 / 2,000 物件下的局部更新效能。
> 3. 將實測數據與決選結論寫入 `docs/product/decisions.md` 與 `docs/product/acceptance.md`，並確保 `python run.py check` 全數通過。

---

## 2. Stage 1 · Milestone 1 開工提示詞（文件模型 + AI-Ready 命令引擎 + 雙工作區 Vue 化）

> 請先閱讀 `docs/product/README.md`、`docs/product/UIUX.md`、`docs/product/document-model.md`、`docs/product/ai-control-architecture.md`、`docs/product/roadmap-and-workplan.md`，並參考 `docs/product/research-archive/prototype/` 的設計原型與視覺風格，以及 `.github/copilot-instructions.md`。
>
> 現在進入 **Stage 1 · Milestone 1**，請在 `frontend/src/features/profile/` 實作：
> 1. `document/`：`*.sprofile` 版本化 TypeScript 文件模型、輸入防禦驗證器與 3 個內建合成範例（SHG-DTMOS / Split-Gate 3-Cell / GaN HEMT）。
> 2. `commands/`：AI-Ready 統一命令引擎（`dispatchCommand` / `dispatchBatch` / Undo & Redo / Provenance 欄位預留）。
> 3. 專業雙工作區 Vue 3 介面：方案 A（44px 獨立工具軌 + 可收合結構樹 + `Shift+A` 浮動元件庫 + 語境 Inspector）與方案 B（畫布優先浮動 HUD），透過 `#topbar-workbench` 整合進 Foundry Topbar，支援 Slate / Obsidian 切換且圖紙保持輸出原色。
> 4. **務必實作建立工具視覺引導**：點選建立工具時游標變十字準星、畫布顯示半透明跟隨預覽鬼影、提供中文 Tooltip 與頂部操作引導。
> 5. 接上 `shared/workspace.ts` 的 `protect` 未存離開保護（禁用 `recovery.ts` 存機敏圖），並通過 `python run.py check` 與真實瀏覽器 1280×720 / 1440×900 驗證。

---

## 3. Stage 1 · Milestone 2 開工提示詞（參數化半導體原語 + Clipper2 真實幾何 + 自由曲線）

> 請先閱讀 `docs/product/geometry.md`、`docs/product/component-library.md`、`docs/product/ai-control-architecture.md` 與目前 `frontend/src/features/profile/` 程式碼。
>
> 現在進入 **Stage 1 · Milestone 2**，請完成：
> 1. 接入 Stage 0 鎖定的 Clipper2 幾何核心，實作溝槽真實布林挖空、等厚貼壁薄膜 Offset（左壁/右壁/底膜可獨立控制與去膜），以及窄頸封口／負寬度／自交防呆告警。
> 2. 實作 Level 1 自由多邊形與 Bézier 曲線鋼筆／節點編輯（使用 `setPointerCapture`，`Esc` 與 `pointercancel` 必還原原值）。
> 3. 實作 Level 2/3 參數原語：Multi-EPI、U/V/斜壁/Split-Gate/階梯 Trench、斜向 Branch（含固定長度／固定末端深度／固定水平延伸／自由拖曳 4 種鎖定條件）、Implant、Contact、Mesa，以及「參數元件轉自由路徑（可 Undo）」。
> 4. 實作群組／雙擊深入／Esc 返回、水平陣列複製、鏡射、Smart Guides 吸附與結構樹重名消歧搜尋，補齊單元測試並通過 `python run.py check`。

---

## 4. Wave 2 合併開工提示詞（直達 Profile Studio 1.0 完整正式版！）

> 請先閱讀 `docs/product/README.md`、`UIUX.md`、`URD.md`、`component-library.md`、`roadmap-and-workplan.md`、`acceptance.md` 與目前 `frontend/src/features/profile/` 已完成的 Wave 1 程式碼（Commit `95dfcdb` 之後）。
>
> 現在進入 **Wave 2（V1.0 完整版最終衝刺）**，請依序完成以下 6 大模組，並確保所有操作都走統一的 `commands/bus.ts`（支援 Undo/Redo 與未來 AI 操縱）：
> 1. **結構樹全面升級（類 Figma/Photoshop 圖層管理）**：
>    - 在 `StructureTree.vue` 右上角加入 **`＋` 快速新增選單**（可直接新增：空白群組資料夾、材料疊層、溝槽、基本形狀、摻雜區、標註）。
>    - 支援**雙擊節點即時改名（Inline Rename）**、**拖曳調整繪製順序（Z-Order）與拖進／拖出群組**、以及「依結構分類 / 依繪製順序」視圖切換。
>    - 加入結構樹與畫布通用的**右鍵情境選單**（複製、群組／解散、上移／下移／置頂／置底、轉自由路徑、存為個人元件、刪除）。
> 2. **基本幾何小模板與類 Illustrator 專業工具**：
>    - 工具軌新增**基本形狀展開選單**（矩形、圓角矩形、圓形、橢圓、梯形、三角形、多邊形、直線／折線）與**樣式吸管工具（`I`）**；元件庫補齊「基本幾何」分類。
>    - 多選 2 個以上形狀時，右側 Inspector 顯示 **Pathfinder 布林運算按鈕**（聯集 Union / 差集挖空 Subtract / 交集 Intersect / 排除 Exclude），呼叫 `geometry/engine.ts` 的 Clipper2 產生乾淨新輪廓。
>    - 加入 **`Ctrl+K` 快速指令面板**，方便快速搜尋工具、元件、風格與動作。
> 3. **出版級美學系統與完整工程標註**：
>    - 補齊 4 套一鍵出版風格（企業簡報風 / IEEE 論文 Hatch 紋理風 / CAD 風 / **黑白列印 Monochrome 風**），新增一鍵**「整理圖面（Auto-Tidy）」**（統一線寬字級、文字避讓與更新右側獨立自動材料圖例）。
>    - 補齊工程標註與符號：**局部放大鏡（Inset Zoom）**、**斷裂省略線（Break Line）**、**切面線（B–B'）／中心對稱線（a–a'）**，以及文字編輯時的**半導體上下標快捷列**（`N⁺`, `P⁺`, `N⁻`, `SiO₂`, `Si₃N₄`, `AlGaN`, `μm`, `nm`, `°`）。
> 4. **輕量多畫板（Multi-Artboard）與方案比較**：
>    - 實作畫板分頁列：新增空白畫板、**一鍵複製目前畫板**（Baseline / Exp A / Exp B 或連續製程 Step 1→2→3）、重新命名與刪除。
>    - 支援「單畫板編輯」與「**多畫板並排比較檢視**」切換，共享材料風格。
> 5. **舊圖重建（類修圖軟體比對）與個人元件庫**：
>    - 實作參考底圖（支援 `Ctrl+V` 直接貼上截圖或上傳 PNG/JPG、透明度、旋轉、鎖定、兩點比例校正切換為 `calibrated` / `engineering_schematic`）。
>    - 提供**疊合 / 左右滑動捲簾對比（Split Comparison）/ 快速閃切（`\` 鍵）**三種比對檢視模式。
>    - 實作**個人元件庫**：框選結構 →「存為我的元件」→ 在元件庫「我的收藏」一鍵插入並配發獨立 ID。
> 6. **完整存取、乾淨匯出與 V1.0 全驗收**：
>    - 實作 `*.sprofile` 存檔與重開、舊版 `profile-studio-demo-v1` JSON 相容轉換（帶輸入防禦與錯誤保留原圖）。
>    - 實作純淨 SVG、透明 PNG、白底高解析 PNG（2× / 3×）與**多畫板並排組圖匯出**（自動剝離底圖、格線、選框、控制柄與 X-Ray 高亮）。
>    - 補齊對應單元測試，執行 `python run.py check` 全數通過，並在真實瀏覽器驗證 1280×720 / 1440×900 與明暗主題後 commit 並 push 到 `main`。
