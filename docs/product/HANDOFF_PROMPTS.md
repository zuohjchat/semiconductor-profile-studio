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

## 4. Stage 1 · Milestone 3 & 4 開工提示詞（出版美學 + 多畫板 + 舊圖描繪 + 匯出驗收）

> 請先閱讀 `docs/product/URD.md`、`docs/product/UIUX.md`、`docs/product/acceptance.md` 與目前 `frontend/src/features/profile/` 程式碼。
>
> 現在進入 **Stage 1 · Milestone 3 & 4（V1 完整收尾）**，請完成：
> 1. 17+ 語意材料庫與 3+ 套出版風格（企業簡報風 / IEEE 論文 Hatch 紋理風 / CAD 風）、薄層透視強化（`X`）、工程示意模式與一鍵「整理圖面」。
> 2. 完整工程標註（水平/垂直/斜向尺寸、角度、引線、製程箭頭組、切面/對稱線、自動材料圖例、上下標快捷輸入）。
> 3. 輕量多畫板（Multi-Artboard）：複製畫板、Baseline vs Exp A/B 比較與多畫板組圖匯出。
> 4. 舊圖描繪（剪貼簿貼圖／上傳、透明度、旋轉、鎖定、兩點校正、疊合／左右比較／快速切換）、個人元件收藏、`*.sprofile` 存取、舊版 `profile-studio-demo-v1` JSON 相容轉換，以及純淨 SVG / 透明 PNG / 白底 2× PNG 匯出。
> 5. 逐項執行 `acceptance.md` 全部 V1 驗收旅程與 `python run.py check`，整理 V1.0 交付驗收報告。
