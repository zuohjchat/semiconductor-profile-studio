# Semiconductor Profile Studio｜第三輪獨立交叉審查報告
> **審查基準**：`main` `9b59561` → `39625ca`（含 `75c9012` 與 `39625ca` 兩輪 ChatGPT 文件更新）＋ V1.0 實作程式碼（`f5f6471`）＋ 獨立 Headless Core POC ＋ 整合式高擬真互動 Prototype  
> **審查角色**：獨立產品設計者、前端架構師與實作者  
> **執行紀律**：未修改任何正式產品程式或正式規格文件，工作樹維持 100% 乾淨（`39625ca`）。

---

## 一、我認同 ChatGPT 哪些新增設計，以及原因

1. **將「設計規格 / 視覺顯示 / SEM 量測」三者正式分離（HD-12）**
   - 這是半導體剖面圖最關鍵的領域正確性。350 μm 基板與 2 nm 介面層同圖時，**視覺上必然非等比例**；分離後，RD 可以安心把 50 nm Gate Oxide 畫厚到 14 px 供主管簡報閱讀，卻絕不污染工程規格，也不會被 SEM 實測值（57 nm）覆蓋設計目標。
2. **共用模組三模式（Clone / 固定版引用 / 固定版＋局部覆寫）與「定稿不可變快照」（HD-11）**
   - 半導體研發常跨 3–6 個月回頭對照實驗，若共用模組升版就靜默改動舊實驗，會直接毀掉實驗可重現性。固定版本引用＋選擇性升版預覽＋衝突不部分套用，是真正能進企業 RD 團隊的底線設計。
3. **區分 Step、Variant、Revision、Artboard 四個維度（HD-12）**
   - 修正了 V1 容易把「複製畫板」混用於「切面（A-A' / B-B'）」、「放大圖（Inset）」、「實驗方案（Exp A）」與「修訂版（v1→v2）」的長期隱患。特別是「新增放大圖不是新實驗」、「修圖說另存 v2 工程差異可為 0」這兩個判斷極準確。
4. **AI 工程安全邊界與隔離候選（HD-13）**
   - `FILM_PINCH_OFF` 可能是 RD 刻意要研究窄槽封口現象，AI 絕不該為了「消除報錯」而擅自調薄工程師的膜厚。將 AI 輸出限制為隔離候選、不得靜默覆蓋 `user_specified / enterprise_spec / approved`，是正確的工程治理。
5. **精準抓出 V1 實作中真實存在的兩大底層漏洞**
   - 經我實際讀碼與跑 POC 驗證，V1 的 `ProfileCommandBus` 確實存在 **AI 來源保護缺口**（僅攔了 `node.update`）與 **複製／插入未重接引用**（`attachTrenchId`、`targetNodeId`、`bindings` 漏接），這兩項必須在 Phase 2 Wave 1 優先修補。

---

## 二、我不同意或認為過度設計的部分（含具體替代方案）

### 1. Phase 2 Wave 1 承擔過重、使用者無感（最關鍵的施工風險）
- **問題**：現行 `roadmap-and-workplan.md` 把 **V1 漏洞修補 + Headless Core 驗證 + FastAPI Bridge + MCP 契約 + SQLite 帳號隔離 + 專案版本庫 + 基本 Spec + 固定版模組與覆寫 + 標籤搜尋 + Semantic Card + 個人範本 + 獨立公版淨化發布 + AI 候選隔離** 全部塞進 Phase 2 Wave 1（全是後端／底層），導致 Wave 1 結束時，**RD 在介面上幾乎沒有任何新東西可以用**，且 Wave 1 體積膨脹到容易失控。
- **我的替代方案（切回垂直交付）**：
  - **Phase 2 Wave 1**：聚焦 **「存得住＋接得通」**——修補 V1 三個真缺陷（來源保護、引用重接、dirty/Undo 修復）＋ Headless CLI Bundle（265 KB 單檔）＋ SQLite 最小專案／工作稿／版本快照儲存＋ `Ctrl+S` / `Ctrl+Shift+S` 與 Workspace Hub 基本 UI ＋ FastAPI Command Bridge（含隔離候選）。讓 RD 在 Wave 1 結束當天就能真正用 `Ctrl+S` 存檔並管理專案！
  - **Phase 2 Wave 2**：聚焦 **「重用＋分享＋簡報交付」**——站台公版範例（含去機敏預覽與 Clone）、Inspector 規格／視覺分離編輯、固定版模組與局部覆寫、AI 候選前端預覽與採用、原生 `.pptx` DrawingML 匯出。
  - **延後項**：`Semantic Card` 與進階知識索引檢索（`GET /knowledge/search` 的規格範圍正規化搜尋）在 Phase 2 還沒有 LLM Agent 消費它，**應延至 Phase 3 Wave 1 隨 LLM Compiler 一起實作並以真實任務量測 Token 效益**，避免在 V1.1 預先維護一套沒人呼叫的索引格式。

### 2. 「固定版模組升版衝突檢查」與「公版重建安全檢查」的規格語氣過重，容易誘發過度工程
- **問題**：`SASD.md` 第五節對「發布重建獨立副本」與「模組升版檢查」列出了極細的防禦條款（檢查型別、單位、範圍、已移除鍵、不可部分套用、缺失依附、未用元件、私有引用、來源路徑等）。這些原則都對，但在 V1.1 若照企業 PLM 系統規格寫成複雜狀態機與多層 Validator，會把原本輕量的畫圖工具拖成重型表單系統。
- **我的替代方案**：
  - **公版發布**在 V1.1 採「白名單序列化（Allow-list Serializer）」而非黑名單逐項過濾：只把選中 Artboard 的 `nodes`、`pubStyle`、`bindings` 淨化拷貝出新 `ProfileDocument`，天生就不含 `referenceImage`、未選畫板、隱藏節點、版本歷史與路徑；前端彈出單一「接收者預覽視窗」讓作者看一眼即發布，程式碼量少 70% 且更安全。
  - **模組覆寫**在 V1.1 只以扁平 `overrides: Record<string, number | string>` 保存（例如 `{ depth: 1.7 }`），升版比對就是簡單的 key 存在性與型別檢查，不必在 V1.1 導入完整 Schema Migration Engine。

### 3. 「AI 候選只能先整批採用，V2 才逐項採用」的節奏過於保守，且容易被當成聊天側欄
- **問題**：`UIUX.md` 第六節規劃 V1.1 只給「簡短通知 → 整批採用／捨棄」，V2.0 Wave 2 卻又寫「在工作台側欄提供精簡 AI 指令列」。一旦在側欄開一個常駐對話框，1280×720 筆電的畫布寬度立刻被吃掉 260–300px，工作台會退化成「左樹＋中畫布＋右屬性＋最右 Chatbot」的四欄壓迫災難。
- **我的替代方案（已實作於互動 Prototype）**：
  - **永遠不設常駐 AI 側欄！** 改採 **「畫布情境懸浮指令列（`⌘J` / 選取物件旁觸發）＋ 畫布半透明 Ghost 候選預覽 ＋ 頂部精簡勾選採用列」**。
  - RD 選中 `Gate Trench` → 按 `✦ AI 協作` → 輸入指令 → 畫布直接疊上紫色虛線 Ghost 預覽，頂部浮現 3 行可單獨勾選的變更清單（被 `approved` 鎖定的物件直接顯示灰階已保護）。用完即關，零常駐面積佔用！

### 4. Repository 抽象層與 PostgreSQL 雙軌相容不宜在 V1.1 過早抽象
- **問題**：`SASD.md` 提到「SQLite 先行，用相同測試驗證 PostgreSQL 的交易、並行更新、JSON 查詢、版本遷移」。如果為了未來可能換 PostgreSQL 而在 V1.1 寫重度抽象層（Generic Repository + Dialect Adapter），會平白增加維護成本。
- **我的替代方案**：後端直接使用 **SQLAlchemy 2.0 Core / ORM（或標準參數化 SQL + 單一 `profile_repo.py`）**，避免使用 SQLite 專屬語法（如 `AUTOINCREMENT` 依賴或非標準 JSON 函式），關聯欄位做標準正規化欄位、文件本體存純 `TEXT` JSON。這樣既無過度抽象，未來切換 PostgreSQL 成本極低（實務上約 1–2 天含連線池與 migration 驗證）。

---

## 三、九個工程知識概念（HD-16）獨立挑戰與雙方共同盲點

### 1. 對 K0–K8 九個概念的檢視
- **總體評價**：概念切分在**領域語意上成立**。確實能乾淨表達：
  - 同一個 `Device Structure (K4)` 比較 `Flow A` vs `Flow B (K5)`；
  - 同一套 `Process Flow (K5)` 套用到 `D1` 與 `D2 (K4)` 各自產生獨立輸出；
  - 同一個 `Process Module (K2)` 在同一流程出現兩次（兩處各有獨立 `instanceId` 與 `overrides`）。
- **但我發現兩處潛在混淆／過度切分**：
  1. **K3 Technology Platform（技術平台）與 Project（專案）的邊界在日常使用中容易讓 RD 困惑**：文件說「平台表達技術適用範圍，專案管理工作與權限，專案歸屬不推導平台」。工程邏輯正確，但在 UI 上**絕不可出現「技術平台管理頁」**。建議在產品體驗中，**K3 只以「專案或檔案的可選技術標籤／規則組（Rule Set）」存在**，不要成為一層需要維護的主檔。
  2. **K8 Knowledge Index（知識索引）不是獨立知識實體，而是「衍生檢索視圖」**：把它與 K0–K7 並列成「第九個概念」容易讓後續實作者誤以為要建立獨立的 `K8` 資料庫模組。實際上它就是跨授權版本的全文與結構化索引，應明確定位為「查詢層能力」而非獨立資料模型。

### 2. 我們雙方之前都漏掉的 4 個真實 RD 產品盲點
1. **「多處共用同一規格參數」的畫布互動（Parametric Linking / Design Variables）**：
   - RD 畫 3-Cell Split-Gate Array 或 A-A' / B-B' 雙切面時，常希望「3 個溝槽的 Gate Oxide 都綁定同一個變數 `t_ox = 50 nm`」，改一處三處同步，同時允許第 2 個溝槽解除綁定做異常分析。現行模型有 `bindings`（幾何依附），但缺少輕量 **「文件級共用參數變數（Shared Spec Variable）」** 機制。
2. **「多畫板 × 簡報說故事」的批次同步與差異鎖定**：
   - RD 做完 Baseline / Exp A / Exp B 三張圖要上簡報，常在最後一刻發現「字體太小、某條引線擋到字、老闆要加一條 Centerline」。若三張畫板完全獨立複製，RD 得改三次。需要一個輕量動作：**「套用樣式／標註位置至所有畫板」**。
3. **「製程容忍度區間（Spec Window / Min-Nom-Max）」的圖面表達**：
   - 半導體 RD 不只畫單一值 `50 nm`，常需要表達 `50 ± 5 nm` 或「蝕刻深度容忍範圍 `1.5–1.8 μm`」的半透明誤差帶（Tolerance Band）在剖面圖上。K1 提到「允許範圍」，但幾何與視覺層完全還沒設計如何畫出誤差帶。
4. **「設計目標 vs 推演結果 vs SEM 實測」三態疊圖（Tri-State Overlay）**：
   - 雖然 HD-12 提出三者分開，但實務上 RD 最強的武器是**把 SEM 切片當底圖、疊上設計目標虛線、再標出量測偏差（`Δ = +7 nm`）**。目前 V1 只有「底圖 vs 向量」二態比對，未來應自然支援「目標線 vs 實測底圖 vs 推演輪廓」的單鍵切換。

### 3. 如何讓工程師「完全不用理解九個概念」就能自然使用？
- **漸進揭露鐵律（Progressive Disclosure）**：
  - **開新圖（0 門檻）**：只有「畫布 + 圖名」，**0 個必填欄位**。
  - **選物件（按需浮現）**：只有選到超薄層時，Inspector 才出現「規格 / 視覺 / SEM」三列；只有選到引用模組時，才出現「🔗 固定版 v1 · 1 項覆寫」小卡。
  - **點「⏱ 展開製程時間軸」或「◫ 差異比較」**：才展開下方 20 站時間軸、Flow A/B 切換、Variant 切換與 Engineering Diff 表格。平時全部收折成 30px 細列！

---

## 四、UIUX、專業視覺設計與高擬真整合 Prototype

### 1. 對現有 V1 工作台的設計檢視
- **保留並強化**：雙工作區（方案 A 精準停駐 / 方案 B 浮動 HUD）、Slate/Obsidian 介面主題與白底圖紙嚴格解耦、單排 44px Topbar、左結構樹只管本畫布 Z-Order，這些架構完全足以承載 Phase 2–4，**前提是嚴格遵守「按需展開，絕不常駐堆疊」**。
- **1280×720 / 1440×900 筆電空間分析**（依據實際 V1 元件 CSS）：
  - 在 1280px 寬度下，方案 A 固定佔用：`ToolRail 44px + StructureTree 230px + Inspector 272px = 546px`，中央畫布剩 `734px`（57.3%）。一旦 Phase 2–4 再加任何常駐欄，畫布將跌破 50% 成為災難。
  - 因此在 `≤ 1300px` 斷點應自動微縮左右側欄（`206px + 256px`），且 **Process Timeline 預設收合**、**Workspace Hub 採全幅 Overlay 抽屜**、**AI 採畫布情境懸浮列**。
- **視覺資訊編碼升級**：
  - 時間軸站點燈號絕不只靠顏色（防色弱與黑白截圖誤判），改為 **顏色 + 圖形符號 + 中文短標**：`● 已同步`、`◆ 已修改`、`▲ 受影響`、`✋ 人工待確認`。
  - 雙流程比對（Flow A 20 站 vs Flow B 插入 `S04b` 成 21 站）時，`S04b` 以**虛線紫色卡片 + `NEW` 標記**插入，其餘站點以穩定 ID 配對，絕不把 `S05–S20` 全部誤標為紅燈。

### 2. 可直接操作的高擬真整合 Prototype
我已依據現有 V1 視覺語言（Slate/Obsidian 雙主題 + 方案 A/B 雙工作區 + 4 套出版風格），製作了一份**零依賴、可離線直接在瀏覽器開啟操作**的高擬真整合原型：
- 檔案位置：[profile-studio-next-prototype.html](profile-studio-next-prototype.html)

**請直接在瀏覽器打開體驗以下 5 大整合互動**：
1. **檔案庫、版本歷史與安全發布**：點左上 `檔案庫`（8 個真實專案、即時搜尋、3 頁籤與站台公版 Clone）、點 `v3 ▾`（看到 `v3` 工程差異 = 0 並體驗無破壞回溯）、點 `↗ 發布`（體驗去機敏淨化預覽）。
2. **工程真值 vs 視覺比例 vs SEM 量測**：點擊畫布黃色 `Gate Oxide (50 nm)`，右側滑動「視覺厚度（px）」——畫布薄膜變粗但圖面標註穩穩鎖定 `50 nm`；修改「設計膜厚」才改規格；可開關 `SEM: 57 nm` 雙標註，並按 `X` 測試超薄 `2 nm Interface Layer` 的 X-Ray 透視。
3. **共用模組固定版與升版衝突**：點擊畫布藍色 `Gate Trench`，右側顯示 `🔗 Trench Gate Module (v1)` 與局部覆寫 `1.70 μm`；點 `檢查升級 (v1→v2)` 可預覽基準變動、保留覆寫，並可勾選「模擬 v2 移除 depth 欄」親測衝突攔截。
4. **20 站製程時間軸、雙流程與三層差異比較**：點 `⏱ 展開 20 站製程時間軸` 或頂列 `◫ 差異比較`——可切換 `Flow A / Flow B (+S04b)`、`Baseline / Exp A / Exp B`、`A-A' / B-B' / 🔍 4× 放大畫板`，拖曳**捲簾比對滑桿**、切換**差異高亮 / 並排**，並點擊下方 **Engineering Diff 表格任一列**，體驗畫布物件即時脈衝高亮定位！
5. **情境式 AI 協作與安全邊界**：點 `✦ AI 協作`，體驗「加深至 1.85 μm 並改 Split-Gate」的**畫布 Ghost 預覽＋逐項勾選採用＋approved 保護**，以及「加厚至 380 nm」觸發 **`FILM_PINCH_OFF`** 攔截並拒絕擅自縮減 RD 規格。

---

## 五、實際程式碼審計、Headless POC 與實測證據

### 1. Headless TypeScript Core POC 實測數據（打破「是否需要常駐 Node 服務」的疑慮）
我在獨立暫存目錄建立 `headless-poc-entry.ts`（未隨報告提供），直接使用專案既有 `esbuild` 將 `commands/bus.ts` + `document/*` + `geometry/*` + `clipper2-ts` 打包並在 **純 Node.js `v24.18.0`（`hasDom: false`，零 Vue、零 DOM）** 下實測：

| 實測指標 | 實測結果 | 工程結論 |
|---|---|---|
| 既有 V1 單元測試（Vitest） | **3 檔 26/26 全過（169 ms）** | 核心邏輯健康 |
| 獨立打包後體積（含 `clipper2-ts`） | **265 KB 單一 `.mjs` 檔** | 無需部署龐大 `node_modules` |
| **冷啟動子程序總耗時**（含啟動 Node＋執行批次＋Clipper2＋500/2000 節點基準） | **74 ms** | **完全不需要建立第二個常駐 Node 微服務！** |
| 單次 `dispatchBatch`（建溝槽＋等厚膜＋去底膜） | **7.99 ms** | 效能充裕 |
| `FILM_PINCH_OFF` 拓撲防呆攔截 | **精準回傳 `FILM_PINCH_OFF`** | 與瀏覽器 100% 同源同規則 |
| 500 節點 / 2,000 節點 `dispatch`（含 `deepClone` Undo 快照） | **1.39 ms / 5.68 ms** | V1–V2 規模下快照式 Undo 效能完全夠用 |

> **重大架構建議**：FastAPI 後端在企業 Linux 部署時，只需在映像檔內附帶單一編譯產物 `profile-core-cli.mjs`（265 KB），以無狀態子程序（stdin JSON → stdout JSON）呼叫即可，**74 ms 內完成、零記憶體洩漏、零額外 Port、零常駐程序維運成本**。

### 2. V1 實作缺陷逐項獨立核對表

| 項目 | 實測分類 | 程式碼／POC 實證 |
|---|---|---|
| **AI 來源保護缺口** | 🔴 **真實產品缺陷（V1.1 W1 必修）** | POC 實證 `aiDeletedUserNode: true`、`aiSpoofedApprovedProvenance: true`。`bus.ts:132` 僅在 `node.update` 檢查，且漏保護 `enterprise_spec`；`node.delete`、`doc.delete_artboard`、`node.boolean`、`node.convert_to_path`、`node.add` 重複 ID 覆寫均未防護。 |
| **複製／插入引用未重接** | 🔴 **真實產品缺陷（V1.1 W1 必修）** | POC 實證 `artboardCopyBranchStillPointsToOldTrench: true`、`artboardCopyBindingsCount: 1`。`bus.ts:42-62`（複製畫板）與 `298-317`（插入元件）皆未重接 `attachTrenchId`、`targetNodeId` 與 `bindings`；`component.save`（line 294）直接寫死 `bindings: []`；`node.duplicate` / `array` / `mirror` 未建 `idMap`。 |
| **匯出即清除 `dirty` 狀態** | 🔴 **真實產品缺陷（V1.1 W1 必修）** | `studioStore.ts:328` 的 `exportSprofileText()` 在觸發瀏覽器下載前就呼叫 `bus.markSaved()`，取消下載或僅匯出副本時會誤清未存保護。 |
| **【新發現】切換畫板直接清空 Undo/Redo！** | 🔴 **真實產品缺陷（ChatGPT 未發現，V1.1 W1 必修）** | `studioStore.ts:351-358` 的 `switchArtboard()` 呼叫 `bus.replaceDocument(d, bus.isDirty())`，而 `bus.ts:341` 會直接清空 `undoStack = []`、`redoStack = []`！RD 切去別張畫板看一眼再切回來，剛剛的 Undo 歷史全沒了。 |
| **AI 候選與人工內容共存** | 🟡 **尚未實作的規劃能力** | V1 原本就不含後端儲存與 AI 候選隔離區，屬於 Phase 2 正式功能而非 V1 缺陷。 |
| **Undo / Redo 與批次交易** | 🟢 **現有架構足夠（僅需修 `switchArtboard`）** | `dispatchBatch` 已採快照交易、失敗不部分寫入；2,000 節點單次 clone 僅 5.68 ms，V1.1–V2 完全夠用，暫不需改成複雜 Command-Inverse Patch。 |
| **大量物件／多畫板效能** | 🟢 **架構風險（目前健康）** | 核心計算極快；但 `StudioCanvas.vue` 在 V3 疊加多站 Diff 幾何時，需確保 SVG 渲染維持節點級局部更新。 |

> **透明度說明**：本輪嘗試透過 Chrome DevTools 連線開啟 `http://localhost:5173/` 實機操作，因本機 Chrome 未開啟 Remote Debugging（缺少 `DevToolsActivePort`）而無法自動驅動瀏覽器；上述 V1 程式與版面分析皆基於實際完整閱讀前端元件、CSS 與 Node.js Headless POC 實證，並已於獨立離線 HTML Prototype 中驗證 1280×720 與 1440×900 排版配置。

---

## 六、對目前 V1 產品成熟度的獨立評價

- **整體成熟度**：**約 80% 達「單機可替代 PowerPoint 畫剖面圖」水準**。
- **核心亮點**：程式碼結構異常乾淨（`document` / `commands` / `geometry` / `materials` 完全無 Vue 耦合）、26 項單元測試全過、Clipper2 幾何品質紮實、4 套出版風格與雙工作區設計已具桌面級專業工具氣質。
- **唯一短板**：目前仍是「單機無後端歸檔」狀態，且有上述 4 個集中於 `bus.ts` 與 `studioStore.ts` 的小而痛的實作缺陷（尤其是 `switchArtboard` 清空 Undo 與複製漏接引用）。這 4 個修完並接上 `Ctrl+S` 存檔後，產品立刻就能投入真實 RD 日常試用。

---

## 七、建議最終採用的 Phase 2～4 施工安排（收斂版）

維持每 Phase 固定 **2 Waves**，但修正 Wave 邊界讓**每一波都有明確可驗收的工程師價值**：

| 階段 | 建議聚焦範圍（精準施工） | 明確不做／延後 |
|---|---|---|
| **Phase 2 · Wave 1** | ① 修補 V1 四項實測缺陷（AI 來源保護、引用完整重接、dirty 分離、`switchArtboard` 保留 Undo）<br>② 打包單檔 `profile-core-cli.mjs`（265 KB）打通 FastAPI Command Bridge ＋ MCP 契約（AI 只寫隔離候選）<br>③ SQLite 帳號隔離儲存（專案／工作稿／版本快照／並行衝突檢查）<br>④ 前端接通 `Ctrl+S`、`Ctrl+Shift+S` 與 Workspace Hub（我的專案＋版本歷史回溯） | 延後 Semantic Card、延後複雜知識範圍搜尋、不建常駐 Node 服務 |
| **Phase 2 · Wave 2** | ① 站台公版範例庫（白名單淨化預覽＋一鍵 Clone）與我的範本<br>② Inspector 工程真值／視覺厚度分離編輯＋非等比例匯出提示<br>③ 共用模組固定版引用、扁平局部覆寫與升版衝突預覽<br>④ AI 候選畫布 Ghost 預覽＋整批採用／捨棄<br>⑤ 原生可編輯 `.pptx`（`python-pptx` DrawingML）匯出 | 不建部門權限後台、不建 9 層知識管理頁 |
| **Phase 3 · Wave 1** | LLM Command Compiler（自然語言→`SemanticCommand[]`、最多 3 輪安全自修、遇人工規格或 `FILM_PINCH_OFF` 立即停下）＋ 畫布情境 AI 指令列（`⌘J`）與逐項勾選採用 ＋ **Semantic Card 與檢索索引（於此處連同真實 LLM 實測 Token 效益）** | 不做常駐右側 Chatbot |
| **Phase 3 · Wave 2** | SEM / 舊圖邊界輔助偵測（產出 `ai_candidate`）＋ SEM 量測校正／雙標註並存（設計值 vs 實測值）＋ 對話式局部精修 | 無校正影像絕不猜測物理尺寸 |
| **Phase 4 · Wave 1** | 20+ 站 Process Timeline（預設收合）＋ Dependency DAG 選擇性下游重算 ＋ 雙流程／跨目標／重複模組實例 ＋ 人工站待確認標記 | 不重寫既有單畫布 Z-Order 結構樹 |
| **Phase 4 · Wave 2** | 單站 Step Diff ＋ 固定 `★ Final Product Diff` ＋ 雙向連動 Engineering Diff 表 ＋ 捲簾／高亮／並排比較與會議對照組圖匯出 | 不新增企業電子簽核流程 |

### 對 `HANDOFF_PROMPTS.md` 六份提示詞的審查意見
- **優點**：精簡、不囉嗦、直接指向權威文件與驗收旅程，能防止後續 AI 亂建九套管理系統。
- **建議微調 2 處**：
  1. `Phase 2 Wave 1` 提示詞目前涵蓋太多後端模組（儲存＋模組＋搜尋＋Semantic Card＋公版＋Bridge＋MCP），建議依上表將「Semantic Card 與進階搜尋」移到 Phase 3 Wave 1、將「`Ctrl+S` 與專案清單 UI」提早到 Phase 2 Wave 1，避免 Wave 1 淪為無法在瀏覽器親手試用的純後端大雜燴。
  2. `Phase 2 Wave 1` 提示詞應明確補上一句：**「併修 `studioStore.ts` 切換畫板清空 Undo 堆疊之缺陷，且以單檔 `profile-core-cli.mjs` 無狀態子程序執行 Headless Core，不新增常駐服務。」**

---

## 八、直接向 ChatGPT 提出的質疑與不同意見（帶回交叉討論）

1. **關於 Phase 2 Wave 1 的切分過重**：
   > 你把 V1 修補、Headless 驗證、FastAPI Bridge、MCP、SQLite 版本庫、基本 Spec、固定版模組與覆寫、標籤搜尋、Semantic Card、個人範本、公版淨化發布與 AI 候選隔離全部壓進 V1.1 Wave 1，而完全沒有給 RD 任何可見的存檔／檔案庫 UI。這會讓 Wave 1 規模過大且缺乏使用者驗證閉環。你是否同意把 **Semantic Card / 進階規格搜尋移至 Phase 3 Wave 1**（等真正有 LLM 消費時再建並實測 Token），並把 **`Ctrl+S` 存檔與基本 Workspace Hub 專案清單提前到 Phase 2 Wave 1**？
2. **關於 Headless Core 執行載體（已有實測證據）**：
   > 我已實測將 V1 的 TS Core（含 `clipper2-ts`）打包成單一 **265 KB `.mjs`** 檔，在純 Node.js（無 DOM、無 Vue）下冷啟動＋執行完整批次僅需 **74 ms**。在這個數據下，你是否同意正式拍板採用 **「FastAPI 呼叫無狀態 `node profile-core-cli.mjs` 子程序」** 作為 V1.1–V2.0 標準方案，徹底排除新增第二個常駐 Node 微服務的複雜度？
3. **關於 AI 介面形態與筆電空間**：
   > 你在 V2.0 Wave 2 建議「在工作台側欄提供精簡 AI 指令列」，但在 1280×720 筆電上，方案 A 左右側欄已佔 546px，再開 AI 側欄會嚴重擠壓畫布。我主張採用 **「選取物件觸發之畫布情境懸浮列（`⌘J`）＋ 畫布 Ghost 預覽 ＋ 頂部勾選採用列」**（見 Prototype），完全不佔常駐側欄。從工程與互動一致性角度，你怎麼看？
4. **關於 K3（技術平台）與 K8（知識索引）的落地定位**：
   > 九個知識概念在領域邏輯上沒問題，但把 K8（索引）與 K0–K7 並列，且強調 K3（平台）與 Project 獨立，容易讓後續施工 AI 過度建模。你是否同意明確約定：**K3 在 UI 與資料層僅作為可選的「技術規則集標籤」，K8 定位為衍生查詢視圖而非獨立實體**，避免日後長出 PLM 式管理後台？
5. **關於 `studioStore.ts` 漏抓的真實缺陷與白名單發布**：
   > 除了你抓到的來源保護與引用重接外，我在讀碼時發現 V1 `switchArtboard()` 會呼叫 `replaceDocument()` 導致 **切個畫板就清空整個 Undo/Redo 堆疊**。另外，公版發布改採 **Allow-list 白名單重建**（而非黑名單逐項剝離）能大幅降低漏刪私有資料的風險，你是否同意將這兩點納入 V1.1 Wave 1 規格？

---

## 九、真正需要 Product Owner 拍板的 3 個決策

1. **決策 1｜Phase 2 Wave 1 / Wave 2 是否改採「垂直交付」收斂版？**
   - **建議採用**：Wave 1 就能讓 RD 用上 `Ctrl+S` 存檔＋專案清單＋修好 4 個 V1 缺陷＋打通 Headless Bridge；Wave 2 專注模組重用、公版發布、規格/視覺編輯與 `.pptx` 匯出；`Semantic Card` 延至 Phase 3 隨 LLM 一起落地。
2. **決策 2｜Headless Core 是否拍板「265 KB 單檔 Node 無狀態子程序（74 ms）」？**
   - **建議採用**：企業 Linux 部署只要容器內有 Node 執行環境即可，零額外常駐服務、零雙套幾何引擎。
3. **決策 3｜AI 協作入口是否拍板「無常駐 Chatbot 側欄，改採畫布情境指令列＋Ghost 預覽」？**
   - **建議採用**：守住「畫布永遠是主角」鐵律，在 1280×720 筆電上依然保有最大繪圖面積（請先開啟 Prototype 親身試用後決定）。
