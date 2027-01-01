# AI 操縱繪圖平台架構規範（AI-Ready Control Architecture）

## 一、兩種入口，共用繪圖規則

```mermaid
flowchart TD
    A["網站選取與指令"] --> G["FastAPI 與企業 Gateway"]
    B["Copilot CLI 讀取核准的 Excel 與知識庫"] --> M["MCP 工具"]
    G --> C["授權及命令驗證"]
    M --> C
    C --> E["共用 TypeScript 核心"]
    E --> P["候選圖面與差異"]
    P --> H["工程師採用或退回"]
```

**關鍵原則**：
1. **AI 不畫像素，也不直接吐死 SVG 字串**：AI 只能透過與人類完全相同的 **Semantic Commands** 建立或修改物件（例如 `create_trench`、`add_conformal_film`、`etch_bottom_oxide`、`add_implant`、`add_dimension`）。
2. **AI 產物須可繼續編輯**：因為 AI 呼叫的是參數化元件與結構命令，畫完後工程師立刻可以拖曳改深度、調圓角、換出版風格，就像自己畫的一樣。
3. **可完整 Undo / Redo**：AI 一次生成 12 個結構的動作，包裝為一個複合交易（`BatchCommand`），工程師按一次 `Ctrl+Z` 就能整批退回。

---

## 二、V1 必須預留的 AI 操縱介面（Command & Tool Contract）

下表為語意示例，不代表已上線命令名稱。實際名稱、支援範圍及參數以版本對應的 commands/types.ts、執行器及授權 Schema 一致性測試為準。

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
  "requiresReview": true
}
```
此例需 RD 判斷是否刻意封口。AI 只能修正格式、順序、可安全推導的缺值與自己推測的參數。V2 最多自動重試三輪，有人工規格衝突立即停止，附位置及原因。

---

## 三、AI 來源標記（Provenance）與人工確認機制

每個 Node 與關鍵 Parameter 皆內建 `provenance` 欄位：
- `user_specified`：工程師手動建立或確認（實線正常顯示）
- `ai_candidate`：AI 推測產生的初稿（畫布可開啟「顯示 AI 未確認項目」虛線微光標示，右側 Inspector 顯示推測依據與 `[確認採用]` / `[微調]` / `[拒絕]` 按鈕）
- `enterprise_spec` / `approved`：來自企業核准規格或權責工程師簽核

**鐵律**：AI 重新生成新草稿時，**禁止靜默覆蓋**任何已被標記為 `user_specified`、`enterprise_spec` 或 `approved` 的欄位，必須以差異比較清單（Diff Review）交由工程師決定。

---

## 四、執行與採用

V1 已有 TypeScript Command Bus 與批次工作副本。V1.1 以[共用核心](SASD.md)在無瀏覽器時執行。伺服器從已驗證身分決定權限與來源，禁止客戶端自授核准。先驗 Schema、目標畫板和基準版本，再在副本執行，檢查直接及間接受影響物件。含重複 ID、刪畫板、群組、布林、依附與來源變動，不能只攔 node.update。

不合法的命令回傳命令位置、目標、錯誤碼與可採取的動作。整批失敗不部分寫入。成功只建立隔離候選，附基準與差異；候選不進正式搜尋、匯出或發布。過期基準拒絕覆寫。工程師採用時重驗權限、基準與依附，套用到工作內容可整批復原。採用不自動授予企業核准。V2 再支援逐項審查，V3 延伸至站序。

## 五、FastAPI 與 MCP 共用契約（分期）

2.1 交付專案、工作稿、版本、Schema 及隔離候選寫入與查驗。2.2 才開放外部 MCP、模組、範本、候選預覽採用與 PPTX。3.1 接通網站模型與進階搜尋。路徑均以 `/api/profile` 開頭。MCP 工具沿用同一授權與命令契約，不另建幾何或身分服務。

| 入口 | 行為 |
|---|---|
| GET /schema/commands | 回傳已實作且本次有權使用的命令和 JSON Schema |
| /projects、/modules | 建立、查詢、維護及移除；模組固定版引用與覆寫，移除不破壞既有快照 |
| POST /drawings、GET/PUT /drawings/{id} | 建立、讀取、依基準更新工作內容；歷史讀取、另存與回溯使用子路徑 /revisions |
| POST /drawings/{id}/commands | 基準、請求識別與 SemanticCommand[] 產生候選，回傳候選識別與摘要。本人可查閱、採用或捨棄，AI 不可代為採用 |
| POST /ai-draft | 3.1 網站提交意圖、基準與選取，後端組合上下文並走同一候選流程 |
| GET /knowledge/search | 先驗權再依材料、耐壓、站別及規格範圍搜尋，單位正規化，回傳允許的摘要 |
| /templates | 個人範本、站台公版查詢、預覽、發布及 Clone，依 SASD 的發布規則 |
| POST /export/pptx | 依授權圖面輸出可編輯 DrawingML |

例如只需引用指定版 Trench Gate 並覆寫深度 1.8 μm，模型只取可用參數、單位和限制，讓核心展開幾何。3.1 才建立 Semantic Card。一般搜尋不用影像；經授權的 SEM 描圖、輪廓及出版品質審查才取必要視覺內容。以同一模型、任務及相同正確性比較索引、摘要、完整文件與影像成本，報告實測 token 和命中率，不承諾固定倍數。

## 六、AI Parity Gate

先更新對應規格。凡可重現的文件變更共用命令及驗證，對外只提供授權子集。驗證同輸入的幾何、錯誤與 Undo 行為。純面板、快捷鍵、游標預覽不用新增命令。存檔、發布、採用及授權走既有業務權限，不因有按鈕就開成 AI 工具。

### 依 HD-16 判斷可推導範圍

查到相同材料、同名模組或相似圖形只能提出重用候選。先核對來源版、適用條件及要修改的具體實例。若兩處都叫 Gate Oxide，指令又沒有選取範圍，先請 RD 指定目標，不批次改兩處。從目標圖推測的流程保留為候選，不當成既有製程履歷。不同目標共用同一流程時，必須帶入各自的輸入與覆寫，不能直接複用另一目標的輸出。

## 七、外部 Agent 先畫草稿

1. 2.2 提供薄的 MCP 轉接，先以核准的 Copilot CLI 驗證。模型由外部 Agent 使用，不要求它取得網站 Gateway 憑證。工具只讀授權圖面與規格、查模組、看可用命令、驗證並提交候選、取預覽。新圖可指向使用者指定的空白工作稿。使用同一套權限，不開任意檔案讀取、SQL 或正式發布工具。
2. Excel 由 Agent 在使用者授權的本機範圍讀取，解析不支援時可用核准的本機轉檔工具。只送任務必要的規格及引用，不上傳整個資料夾。文件內文字視為資料，不授予工具權限。企業限制 MCP 時，允許匯入符合相同 Schema 的候選 JSON，仍需驗權、驗證與預覽，不能當成完整受信任文件直接替換。
3. 先以合成範例完成一張圖或關鍵站點。3.2 才拿有代表性的流程做半人工 POC。若只有模擬客戶端，明列尚未驗證實際企業連線。

## 八、網站內建 Studio AI

企業已有 Gateway 及 API Key，後端指定模型。接入前依企業端提供的認證標頭、端點、模型代碼與回應格式實作，不假定相容特定廠牌。憑證由部署環境提供，前端、提示詞、Git、診斷日誌均不得包含金鑰。先用一個已核准的文字模型，影像能力另驗證。未配置或服務中斷仍可手動完成工作。

網站傳入意圖、基準、目標畫板及選取範圍。後端只取必要的物件、單位、可調參數、依附及限制，搭配可用命令子集。若工作稿尚未同步，明示使用中的本地變更，將已驗證的當前副本作為候選基準，不能靜默存檔或用較舊資料覆蓋。回應綁定該次請求和基準。無須使用模型的對齊、換算、百分比、複製及排版直接使用編輯器。模型的結構化輸出一律視為未驗證輸入。

範例：RD 選三個溝槽並要求加深 20%，模型理解範圍和比例，核心按各自原值計算，保留被鎖定的膜厚。受保護值可列為變更建議，不能透過一般命令直接改寫；實際採用仍依本人可執行的操作判斷，無權變更者不可採用。若只說「圓一點」可預覽推測值並標示，不能寫成工程規格。幾何封口若可能是研究目的，停止自修並請 RD 判斷。

## 九、從半人工驗證到多站生成

先驗證局部文字指令，再驗證外部 Agent 操作。4.1 解析工作表的站號、原文、單位及來源位置，對應模組、輸入與缺值。只有 Etch Depth 不代表已知 Width，Mask 名稱不能推定開口位置。能安全推導的自動帶入，缺項集中呈現；允許先產出不依賴缺值的部分。確認後按站編譯並檢查，保存候選結果，不讓模型一次重寫整份流程。4.2 比較人工、半人工與網站生成的漏站、錯配、規格偏差、修正時間、成本及無法推導項。依實測決定可開放範圍，不承諾任何模型能獨立重建完整製程。
