# AI 操縱繪圖平台架構規範（AI-Ready Control Architecture）

## 一、核心設計理念：先建超強繪圖引擎，再讓 AI 透過同一套手操縱它

本產品的長期願景是 **「人機共編（Human + AI Co-Design）」**：
- **V1（現在）**：打造工程師單靠雙手就極度好用的專業剖面繪圖工具。
- **V2/V3（未來）**：AI 進來根據自然語言、SEM 圖片或企業 Process Flow 自動畫出剖面初稿、修改指定站點或產生對照方案。

為了避免未來接 AI 時整個前端打掉重寫，V1 **從第一天就必須採用「命令驅動（Command-Driven）＋ 語意場景圖（Semantic Scene Graph）」架構**：

```
[工程師滑鼠 / 快捷鍵 / Inspector] ──┐
                                     ├──▶ 統一 Command API (JSON Actions)
[未來 AI Agent / MCP / LLM Tools] ──┘           │
                                                ▼
                                     [幾何與拓撲驗證閘門]
                                  (防自交 / 防負寬度 / 防循環)
                                                │
                                                ▼
                                   [*.sprofile 語意文件模型]
                                                │
                                                ▼
                                  [Native SVG 畫布即時渲染]
```

**關鍵原則**：
1. **AI 不畫像素，也不直接吐死 SVG 字串**：AI 只能透過與人類完全相同的 **Semantic Commands** 建立或修改物件（例如 `create_trench`、`add_conformal_film`、`etch_bottom_oxide`、`add_implant`、`add_dimension`）。
2. **所有 AI 產物天生 100% 可編輯**：因為 AI 呼叫的是參數化元件與結構命令，畫完後工程師立刻可以拖曳改深度、調圓角、換出版風格，就像自己畫的一樣。
3. **可完整 Undo / Redo**：AI 一次生成 12 個結構的動作，包裝為一個複合交易（`BatchCommand`），工程師按一次 `Ctrl+Z` 就能整批退回。

---

## 二、V1 必須預留的 AI 操縱介面（Command & Tool Contract）

V1 開發 `frontend/src/features/profile/commands/` 時，所有編輯操作都必須以可序列化的純 JSON Command 實作，使未來可直接暴露為 LLM Function Calling 或 MCP Tools：

| Command 名稱 | 語意動作 | 關鍵輸入參數（JSON Schema 概念） | 失敗保護 |
|---|---|---|---|
| `doc.create_artboard` | 建立或複製畫板 | `name`, `copyFromId?`, `scaleMode` | 名稱防重、上限檢查 |
| `layer.stack_add` | 新增基板或 EPI 疊層 | `artboardId`, `materialId`, `thickness`, `insertAtIndex` | 數值有限且 > 0 |
| `trench.create` | 在目標層挖出溝槽 | `artboardId`, `x`, `width`, `depth`, `taper`, `radius`, `style` | 超出邊界或負寬度拒收 |
| `trench.add_film` | 沿槽壁/槽底加等厚膜 | `trenchId`, `regions: ['left','right','bottom']`, `thickness`, `materialId` | 觸發窄頸封口／自交則回傳結構化錯誤碼供 AI 修正 |
| `trench.remove_film_region` | 局部去膜（如底部閘氧蝕刻） | `filmId`, `region: 'bottom'` | 記錄移除事件，不誤刪他處同材質膜 |
| `trench.fill` | 溝槽填充（單層或 Split-Gate） | `trenchId`, `materialId`, `fillHeightRatio`, `splitGate?` | 檢查填充高度範圍 `[0, 1]` |
| `branch.create_or_update` | 建立或調整斜向 Branch | `parentId`, `angle`, `length`, `entryW`, `tipW`, `lockMode` | 固定條件無解時回傳明確錯誤理由 |
| `implant.add` | 新增摻雜／屏蔽區 | `artboardId`, `x`, `y`, `width`, `height`, `radius`, `materialId` | 疊合繪製，不挖空基板 |
| `annotation.add` | 新增尺寸、引線或製程箭頭 | `type`, `targetId`, `edgeSegmentId?`, `text`, `position` | 綁定穩定邊段 ID |
| `style.set_publication` | 切換出版風格與自動圖例 | `preset: 'corporate' \| 'ieee' \| 'cad'`, `autoLegend: boolean` | 不改動工程尺寸與拓撲 |

### 給 AI 的錯誤回饋設計（Self-Correction Loop）
當未來 AI 送出不合法的幾何指令（例如：在寬 0.55μm 的窄槽填入 0.30μm 貼壁膜導致負寬度），幾何驗證閘門必須回傳**結構化錯誤訊息**：
```json
{
  "ok": false,
  "code": "FILM_PINCH_OFF",
  "targetId": "gate_tr",
  "reason": "Film thickness 0.30um exceeds half of trench bottom width 0.55um.",
  "maxValidThickness": 0.25
}
```
讓 AI 能讀懂幾何約束並自動修正參數重試，而不是畫出破圖。

---

## 三、AI 來源標記（Provenance）與人工確認機制

每個 Node 與關鍵 Parameter 皆內建 `provenance` 欄位：
- `user_specified`：工程師手動建立或確認（實線正常顯示）
- `ai_candidate`：AI 推測產生的初稿（畫布可開啟「顯示 AI 未確認項目」虛線微光標示，右側 Inspector 顯示推測依據與 `[確認採用]` / `[微調]` / `[拒絕]` 按鈕）
- `enterprise_spec` / `approved`：來自企業核准規格或權責工程師簽核

**鐵律**：AI 重新生成新草稿時，**禁止靜默覆蓋**任何已被標記為 `user_specified` 或 `approved` 的欄位，必須以差異比較清單（Diff Review）交由工程師決定。

---

## 四、對接未來 V2（AI 初稿）與 V3（Process Flow 推演）的無縫路徑
1. **V1.0 實作（✅ 已完成）**：把上述 Command Pattern 作為人類 UI 操作的唯一入口（`frontend/src/features/profile/commands/bus.ts`），實作 28 種 `SemanticCommand`、`dispatchBatch`、幾何錯誤碼與 `PROVENANCE_PROTECTED` 保護。
2. **V1.1 接通 FastAPI Command Bridge（取代 Computer Use）**：後端 FastAPI 開出標準專案儲存與 Command 橋接端點，讓 Cursor 或外部企業 Agent 不需點滑鼠，直接以 JSON 驅動繪圖引擎並寫入指定專案圖面。
3. **V2.0 接入 AI 初稿與人機共編**：後端 `/api/profile/ai-draft` 串接企業核准 LLM，輸出 `Command[]` 陣列 → 前端預覽並以 `ai_candidate` 虛線微光渲染 → 工程師逐項「確認／微調／拒絕」。
4. **V3.0 接入 Process Flow 逐站演進與差異比較**：站點編譯器將每一站製程動作（Litho / Etch / Dep / Implant）編譯為同一套 `Command[]` 序列，依序作用於 `Step 1 → Step N`；修改第 $k$ 站時自動重算第 $k+1 \to N$ 站並提供 `Impact Diff` 視覺化審核。

---

## 五、FastAPI AI Command Bridge & MCP 接口規格（V1.1 必交）

為讓 Cursor、Antigravity 或企業內部 LLM 能直接讀寫圖面而無需脆弱的 Computer Use，V1.1 後端提供統一 REST + Schema 自我探索端點（皆受 `identity.py` 權限保護）：

| 端點 | 用途 | 說明 |
|---|---|---|
| `GET /api/profile/schema/commands` | 取得完整 `SemanticCommand` JSON Schema | 讓 AI / MCP Client 動態發現最新支援的所有繪圖指令與參數規範 |
| `GET/POST /api/profile/projects` | 列出／建立技術平台與個人專案 | 管理 `L2 平台/專案 → 圖面 → L3 Revision/Delta` |
| `GET/POST /api/profile/modules` | 跨產品線標準製程模組庫（`L1`） | 獨立版控可重用結構模組（如 Gate Trench、P⁺ Shield），供不同專案交叉引用與覆寫參數 |
| `GET/PUT /api/profile/drawings/{id}` | 讀取／儲存圖面、`Spec Table` 與新版本（`v1 → v2`） | `Ctrl+S` 原地更新、`Ctrl+Shift+S` 寫入新 Revision 與 Delta 備註 |
| `POST /api/profile/drawings/{id}/commands` | **AI Command Bridge 核心入口** | 接收 `SemanticCommand[]`（帶 `provenance: 'ai_candidate'`），執行驗證並寫入新 Revision；違規時回傳結構化錯誤碼供 AI 重試 |
| `GET /api/profile/knowledge/search` | **省 Token 知識檢索入口（`L0 + L4`）** | 依多維標籤（耐壓、材料、架構、規格範圍）回傳精簡 **Semantic Card（~50 tokens）與 Spec Table（~30 tokens）**，零圖片消耗；AI 命中後再載入 `*.sprofile` 配方 |
| `GET/POST /api/profile/templates` | 站台公版範例庫查詢／發布／Clone | 發布時後端強制執行**去機敏淨化**（剝離 `referenceImage`、驗證無危險字串） |

---

## 六、細節需求回寫與 AI 同步鐵律（AI Parity Gate · HD-10）

未來系統進入真實使用階段後，任何來自使用者的細節優化或新功能需求，**嚴禁只改前端畫面而忽略 AI 呼叫能力**。每次變更必須通過以下 4 關檢核：

1. **規格先回寫**：將新細節補進對應的 `docs/product/*.md`（`UIUX.md` / `document-model.md` / `ai-control-architecture.md` / `decisions.md`）。
2. **單一命令口徑**：所有會改動圖面或資產狀態的操作，一律走 `commands/bus.ts` 的 `SemanticCommand`（支援 Undo/Redo 與 `Provenance`）。
3. **AI 接口同步**：若新增了節點類型、屬性、樣式或批次動作，必須同步更新 `GET /api/profile/schema/commands`（及 MCP Tool 定義），確保人類能按的功能，AI 也同樣能呼叫。
4. **回歸測試護航**：補齊對應單元測試與 `python run.py check` 全綠燈。
