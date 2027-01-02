# 開工順序與企業平台里程碑施工計畫（Roadmap & Workplan）

Studio 獨立交付繪圖、逐站演進與比較出版。依 HD-24、HD-25，本輪直接於 `main` 合併處理 4.1 未結缺陷及 4.2 比較出版（不再建立 Phase / Wave / feat / fix / review 分支）。

> **執行節奏規範（HD-10）**：每個大 Phase 固定規劃為 **2 Waves**，避免過度拆碎導致溝通成本膨脹；每個 Wave 結束皆須通過單元測試、`python run.py check` 與真實瀏覽器驗證，並嚴格遵守「**細節需求回寫＋AI 同步鐵律**」。

---

## Stage 0｜地基初始化與核心技術 POC（✅ 已完成）

| 任務 | 狀態 | 交付物 |
|---|---|---|
| **0.1 獨立建倉與外殼擴充** | ✅ 已完成 | 建立 `D:\Code\semiconductor-profile-studio`、完成 `width: 'canvas'` 擴充 (`e29dcad`) |
| **0.2 正式規格與 AI 架構歸檔** | ✅ 已完成 | 歸檔 `docs/product/` 完整規格與互動原型 (`289ac98`) |
| **0.3 POC 01/02/06 鎖版** | ✅ 已完成 | 鎖定 `clipper2-ts` 通過 12 題極端幾何驗證集、Vue 3 + Native SVG 與 `width: 'canvas'` 實機驗證 |

---

## Phase 1（V1.0）｜單機級專業剖面繪圖工作台（✅ 已完成）

| Wave | 狀態 | 完成內容 |
|---|---|---|
| **V1.0 · Wave 1** | ✅ 已完成 (`95dfcdb`) | `*.sprofile` 文件模型與驗證器、AI-Ready 統一 Command Bus、雙工作區（方案 A 停駐 / 方案 B 浮動 HUD）、Slate/Obsidian 主題、建立工具十字準星與鬼影預覽、Clipper2 真實溝槽與等厚膜 Offset、Branch 4 種鎖定條件、Bézier 鋼筆、陣列／鏡射／Smart Guides |
| **V1.0 · Wave 2** | ✅ 已完成 (`f5f6471`) | 類 Figma 結構樹（`＋` 新增、雙擊改名、拖曳排序與群組嵌套、分類／Z-Order 雙視圖、共用右鍵選單）、8 種基本幾何與吸管（`I`）、Pathfinder 四種布林運算、`Ctrl+K` 指令面板、4 套出版風格（含黑白列印風）與一鍵整理圖面、局部放大鏡／斷裂線／切面線／上下標快捷列、多畫板分頁與並排比較、舊圖 `Ctrl+V` 底圖與捲簾／`\` 閃切比對、個人元件庫、純淨 SVG / 透明與 2×·3× PNG / 多畫板組圖匯出 |

---

## Phase 2（V1.1）｜先讓 RD 存得下、找得回，再讓同事重用

各波以 [驗收旅程](acceptance.md) 和 [施工提示詞](HANDOFF_PROMPTS.md) 交接。K0～K8 描述知識關係，實際功能依當波需要提供。K3 可選，K8 隨授權內容衍生。

### V1.1 · Wave 1｜儲存與歷史可用（✅ 已完成）

- 已修正切畫板清 Undo、複製漏接依附、匯出誤清 dirty、命令來源保護缺口，並保留舊檔、雙工作區、出版風格與既有操作。
- SQLite 接既有 Foundry 身分與授權，完成專案、圖面、工作稿、不可變快照、回溯、雙分頁 409 衝突保護及 `requestId` 重送冪等。頂列儲存與版本、Ctrl+S、Ctrl+Shift+S、檔案庫「我的專案」、基本搜尋、預覽、歷史與本機 `.sprofile` 備援已同波交付。
- 共用 TypeScript 核心已正式打包為無狀態 Node CLI（`backend/app/profile/core/profile-core-cli.mjs`，268.7 KB）。由 FastAPI 接 Schema、批次原子驗證與隔離候選，實測逾時與並行回收。
- 嚴格遵守邊界，未提前建置公版、模組管理、語意摘要、模型服務或製程站序。PostgreSQL 待目標企業環境實測。

### V1.1 · Wave 2｜重用、外部協作與簡報交付（✅ 已完成）

- 已完成 Wave 1 資料正確性回歸收斂（同帳號跨圖 `docEpoch`／搜尋與歷史預覽序號隔離、`Ctrl+S` 更新可變工作版與 `Ctrl+Shift+S` 凍結上一版最後保存內容、`is_frozen` 自動遷移相容 Wave 1 SQLite、`requestId` 內容雜湊防誤重用）。
- 已交付我的範本、站台公版白名單重建與實際接收預覽（剝離底圖／隱藏層／私有引用／未用元件並掃描機敏關鍵字）、獨立 Clone、共用 Process Module 固定版引用／局部覆寫／升版衝突預覽與下架保護。
- Inspector 拆開視覺尺寸與工程規格真值（Min/Nominal/Max、單位檢核）、支援文件內共用規格變數與解除關聯（保留原值）、多畫板出版樣式與可配對標註同步，以及 `python-pptx` 原生可編輯 DrawingML `.pptx` 匯出。
- 登入狀態檢查在身分與權限相同時保留已編輯圖面和復原紀錄。候選採用會先核對未存內容與基準，待伺服器確認後才套用完整文件、同步工作稿版本並允許 Undo／Redo。
- 已整合四種出版風格的原生 DrawingML、工程幾何、製程箭頭、局部放大、切面／斷裂線、Hatch、上下標和材料圖例。局部非等比例會統一標示，圖例超量時提示省略數。
- 本機示範提供 7 個 stdio MCP 工具及 Copilot CLI 指南。企業端可用站內 JSON 候選。企業 MCP 的代理身分、真實 RD 驗收及 PowerPoint 版面複核仍待對應環境確認。

## Phase 3（V2.0）｜內建 AI 局部精修與半人工研究

Phase 2 功能基準為 be1441a（含 52700b0）。3.1 延續儲存、身分與出版回歸，企業 MCP 和原生 PowerPoint 實測分列。

### V2.0 · Wave 1｜先改對選取範圍（✅ 本機與契約替身驗收完成）

- 已完成企業 AI Gateway 隔離接頭（`studio-v1`）與本機契約替身（`stub`，企業登入模式拒絕啟用）、`POST /api/profile/ai-draft` 與 `/check`、輸入最小化、API Key 遮罩、1–45 秒逾時與斷線取消、並保留一般 API 15 秒逾時與工作區撤銷隔離。
- 已完成自然語言局部編輯與安全驗證（`compileAi`、`aiSafety.ts`、`aiReplay.ts`、`profile-core-cli.mjs` 確定性 seeded ID），涵蓋位置、尺寸、圓角、材料、薄膜、標註、單畫板出版呈現與單站初稿／固定版模組插入，保護人工值、鎖定物件、共用規格與幾何上限。
- 已完成情境式 Studio AI 浮動列與真實幾何 Ghost 差異疊圖（`StudioAi.vue`、`GhostOverlay.vue`、`GhostCandidateBar.vue`）：支援選取附近自動避讓（停駐／HUD 與 1280×720／1440×900 及明暗主題）、IME 組字與快捷鍵隔離、原輪廓虛線與候選實線對比、暫看原圖、差異項目雙向定位、依賴取消連動重算與部分採用、空白／未存保留 dirty 與已同步雲端原子採用＋縮圖失效＋回應遺失核對。
- 已完成授權索引、規格區間搜尋（含單位正規化）與同版 Semantic Card 卡片體驗（`semantic_cards.py`、`HubKnowledgeTab.vue`、`StudioAi.vue`），並以合成案例與實際瀏覽器 8 項旅程完成驗證。
- **仍待企業環境驗證**：企業實際 Gateway 協定、企業登入、真實文字模型品質與實際 token 成本。

### V2.0 · Wave 2a（3.2a）｜底圖輔助描圖、大圖 AI 保護與外部 Excel Flow POC（✅ 依 HD-23 收斂完成）

- 依 **HD-23** 聚焦卡通剖面主軸，移出真實 TEM/SEM 影像自動標線器、跨圖 Benchmark 重定位與「含原圖底層＋標線」的 SEM 成果輸出（由公司既有專門標線工具負責）。
- 已完成參考底圖三座標分離、兩點比例校正（換圖清校正、非等比／局部失真降回示意）、本機離線灰階 ROI 邊界輪廓追蹤與簡化（不改原始取樣）、斜角／圓角擬合與取樣不足拒算、採用為可編輯向量路徑 `path`，以及規格上下限／僅區間／nm·μm 正規化與舊檔單筆 `measurement` 相容檢視。
- 已完成大型底圖與文字 AI 相容保護（`aiProjection.ts` 僅送結構與 SHA-256 摘要、`ai_router.py` 維持 8 MiB 並拒絕影像欄位、採用保留完整底圖、換圖／改稿／失配回 409）。
- 已完成外部 Agent 與 SiC Double Trench Excel Flow POC（`flow.py`、`flow_import.py` 支援列向 CSV 與轉置 XLSX、`FlowReview.vue` 來源格位定位與缺項補值、MCP 擴充 Semantic Card／規格區間／固定版模組／Flow 提交及 JSON 備援）。
- 已強化站台公版／縮圖／索引白名單淨化，並將 Headless CLI Bundle 同步驗證（`node frontend/scripts/build-headless.mjs --check`）納入 `python run.py check`。真實企業 Excel、企業 MCP 代理身分、企業 AI Gateway 與實機 PowerPoint 仍待企業環境驗證。

### V2.0 · Wave 2b（3.2b）｜卡通圖 Spec 標線與多組標線分層切換（✅ 已收斂完成並通過回歸與瀏覽器驗證）

- 已完成離線確定性**自動標線引擎**（`annotations/dimensionGeometry.ts`、`annotations/specDimensions.ts`、`annotations/autoDimension.ts`、`panels/AutoDimPanel.vue`、`canvas/AutoDimPreviewOverlay.vue`）：支援選取結構或全畫板自動辨識層厚、溝槽深度／上下寬／圓角／側壁角／側壁與底部氧化膜厚、摻雜、分支與 Pitch／間距，不以示意像素充數，提供預覽、部分採用、去重、歧義提示與一次 Undo／Redo。
- 已完成**可靠標線關聯生命週期與多組標線分層管理**（`commands/dimensionHandlers.ts`、`panels/DimensionLayerPanel.vue`、`panels/DimensionInspectorSection.vue`）：區分規格真值、幾何端點、標線文字、獨立文字拖移位置（`labelX`/`labelY`）與群組可見性，完整處理移動、改形、規格更新／解除、複製、陣列、鏡射、刪除、轉自由路徑、模組覆寫／升版與存檔重開，並支援穩定編號、獨顯／恢復與多筆移動群組。
- 已完成**規格多筆外部實測被動對照**（`spec.add_measurement`／`spec.remove_measurement`、`document/sem.ts`、`panels/SpecInspectorSection.vue`）：支援 Å／nm／μm 換算、僅上下限不捏造標稱值、超規量與相對標稱差，且永不覆寫設計規格；並完整整合 SVG／PNG／原生可編輯 PPTX（含獨立文字引線與隱藏群組排除）與公版白名單淨化。後續由下一位 Antigravity 於同分支進行進階視覺美感與互動精修。

## Phase 4（V3.0）｜Multi-Step 製程演進推演與跨站差異比較（Impact Diff）

> **核心目標**：實現半導體專屬的「多站 Layer 卡通圖因果演進」——從基板一步步疊加／蝕刻到完整元件，改中間任一站點時依輸入結構與參數判斷影響，並以視覺化差異比較讓工程師精準把關。

### V3.0 · Wave 1｜Process-Step Stack（依賴圖 Dependency DAG）、選擇性連動與跨 Layer 工程規格檢查（✅ 已於 `feat/studio-process-timeline` 完成最終收斂、缺陷回歸與真實瀏覽器驗收）
- **雙維度製程站序模型與畫布資料一致性（`Process Timeline`）**：嚴格區分左側單畫布 `Z-Order` 圖層與下方可收合製程時間軸（`ProcessTimelineDock.vue`、`ProcessTimelineBar.vue`、`ProcessStepOpsBar.vue`），並透過 `stepBridge.ts` 將一般畫布編輯（新增／拖曳／尺寸／圓角／斜壁／材料／群組／標線／規格）統一寫回目前編輯站點、切面與實驗方案，保留 `delta_commands` 依賴而不無條件轉成 checkpoint；切站／切相／切方案改由 `setFlowView` 執行，不污染 Undo 歷史或 dirty 狀態；「本站變更」視圖透過 `StepDeltaOverlay.vue` 直接於畫布視覺標示新增、修改、移除與保持不變結構。
- **站表重新匯入保護與 356 站高效能重播**：`flow_table_import.py` 與 `/api/profile/flow-table/parse` 支援一般化 CSV／多工作表 XLSX 站表解析（拒絕公式、保留前導零、不靜默略列）；重新匯入透過 `ReimportFlowModal.vue` 先行呈現新增、修改、順序異動、未變動與含既有圖面／規格／量測／變體之未匹配站點差異預覽，未指定保留／移除策略時核心命令拒絕靜默刪除；支援 Ctrl/Shift 多選與篩選範圍「批次沿用」。實機瀏覽器上傳 356 站 XLSX 並預覽耗時 ~169 ms，套用 ~237 ms，平均跳站 ~16 ms。
- **選擇性重算與實驗隔離**：`process/engine.ts`、`process/impact.ts` 與 `process/flowHandlers.ts` 保護獨立檢查點、人工站（標示 `needs_review` 不覆寫）與獨立支線，攔截循環依賴；實驗方案（`Exp A` 等）採獨立 `stepOverrides` 不污染 Baseline；未存檔載入範例會先提示確認並清除雲端綁定，切換文件或帳號時自動重置時間軸影響與 NG 差異狀態。
- **通用跨 Layer 工程規格檢查（HD-24）**：`process/specChecker.ts`、`specValidator.ts`、`DesignCheckSection.vue` 與 `DesignCheckForm.vue` 支援一般工程師從空白畫布自行建立單圖、指定站進站／出站、跨站多運算項加減／間距與 Final 檢查（含編輯、停用、刪除與從畫布帶入選取，不猜測位置／方向）；修正進站規格讀取、未完成 Flow 禁偽造 Final PASS、不完整公式驗證與斜壁／非矩形間距防呆；Headless CLI、MCP 與前端完全一致。

### V3.0 · Wave 2｜雙層差異比較（單站 Step Diff ＋ 最終元件 Final Product Diff）、Engineering Diff、NG 追溯與專業比較出版（✅ 已直接於 `main` 完成交付並通過全套自動化與瀏覽器驗收）
- **4.1 四項重現缺陷收斂與永久回歸**：修正 `flow_table_import.py` 與 `reimportDiff.ts`/`reimportApply.ts` 之同碼不同名（`010 Etch`／`010 Clean`）來源識別碰撞與歧義「待配對」保護（絕不按出現順序猜配）；統一站表匯入預覽與套用異動（涵蓋 `100 nm → 100 μm` 工程值變化、`1000 nm → 1 μm` 表示單位變化與欄位清除）；修正 `bus.ts`／`stepBridge.ts` 混合批次（`node.update`＋`flow.set_active`）保存歸屬與原子回滾；修正 `specChecker.ts` 無 Flow 時 `step_before`/`step_after`/`final` 絕不退回畫布假 PASS。
- **雙層幾何與工程差異引擎（`comparison/`＋Headless CLI `action: 'compare'`）**：支援跨實驗方案、單站進出站、跨修訂與目標／外部推演檔案比較；提供 Step Diff、Final Product Diff（嚴格區分結構變更與純顯示／標註位置調整）、Engineering Diff（`比較−基準`，驗證 `1.50 → 1.85 μm = +0.35 μm (+23.33%)`、單位換算、零基準與未校正／非等比例／異位置防呆）與具證據鏈之 NG 上游原因追溯（完整驗證 S010 `200→170 nm` 導致 S030 `80→50 nm` 與 Final `180→150 nm` 各低於下限 `10 nm`、純規格改版與人工站保護）。
- **逐站採用與比較工作區 UIUX（`ComparisonWorkspace.vue`、`ComparisonCanvasStage.vue`、`stepAdoption.ts`）**：提供並排同步平移縮放、互動捲簾（Split Curtain）、疊圖（Overlay）與原圖切換，支援雙向定位、356 站即時搜尋篩選、逐站採用依賴與人工站保護（一次 Undo／Redo，不污染 Baseline），並於 `1440×900`／`1280×720` 及 Slate／Obsidian 雙主題通過真實 Chrome 驗證。
- **專業會議比較出版（`pptx_comparison.py`、`POST /api/profile/export/comparison-pptx`）**：提供 2× 高解析對照 PNG 與 2 頁原生可編輯 DrawingML `.pptx`（左／右向量剖面＋語意差異框＋材料圖例＋可編輯 Engineering Diff 表格＋NG 原因追溯卡，絕不降級為截圖，並嚴格剝離參考底圖、隱藏層與未採用候選）。
