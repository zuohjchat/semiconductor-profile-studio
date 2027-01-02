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

### 3.1 候選契約與部分採用

1. POST /ai-draft 使用文件模型的基準、意圖、必要的當前副本及可選來源版。後端核對身分、目標、可用命令與來源，再取最小上下文。回應區分可預覽、待補值、衝突和不可用，帶回 requestId、基準、定位、原因及允許的後續操作。只把必要的文字參數送 Gateway；來源文字無權指示工具。沒有企業協定時提供可執行契約替身與部署範例，正式模式不偽造成功。
2. 模型只能提議。依實際 commands/types.ts 與 Schema 限縮可寫欄位，驗證型別、單位、有限值、鎖定、引用、跨域副作用與幾何。不能藉 node.update、刪除再建、全文件樣式或共用變數越過範圍。工程值無換算依據時要求補充。共用值先顯示全部影響，局部修改需明示解除引用或本地覆寫。沿用前述自修上限。
   - **安全繪圖能力子集（依 HD-13 與真實 Fab Flow 實測校準）**：
     - `node.add` 允許建立 `layer`、`trench`、`implant`、`path`（自由多邊形／Bézier 曲線，限 2–256 錨點、有限座標與合法材料，供繪製 LOCOS 鳥嘴斜坡、共形包覆 ONO／TEOS／Spacer 與斜壁金屬）、`callout` 與 `dimension`。
     - `node.boolean`（`union | subtract | intersect | exclude`，如 Contact／Via 挖洞）與 `trench.remove_film_region` 僅限操作目前畫板中未鎖定且來源為 `ai_candidate` 的物件，**嚴禁**碰觸 `user_specified`、`manual_trace`、`enterprise_spec`、`approved` 或已鎖定物件。
     - `doc.create_artboard` 允許建立新畫板（供多站關鍵剖面初稿，上限 20 張），禁止刪除既有畫板。
     - `spec.set` 支援 `nm`、`um` 與 `A`（埃，`10 Å = 1 nm = 0.001 μm`），對應真實 Fab 製程表慣用單位。
3. 核心從原基準產生候選、穩定群組 ID、前後值、來源、受影響位置、依賴與不可採原因。新建與其必要依附、不可分的共用更新成組。使用者只送候選識別、預覽版本和所選群組；暫存基準可隨請求回傳並重新驗證。既有 MCP／JSON 也走同一規則，舊資料不能安全拆分則整組顯示原因。
4. 取消前置項須排除下游，由原基準重播合法子集，驗證完整結果並更新預覽。禁止裁切結果 JSON。只允許採用最後看過且驗證成功的相同結果；生成 ID 須保持引用一致。空集合不寫入。採用前重新核權及比對基準，連點、遲到、撤權、重算失敗均不得偷偷落圖。
5. 已同步雲端圖沿用伺服器原子採用，部分採用亦須一次結清原候選，回傳完整文件與新 ETag，縮圖同步或失效。回應遺失先查狀態，不盲重送。空白或未存工作稿用當前隔離副本，核驗後以單次可復原命令套到本地，保留 dirty，Ctrl+S 才保存。不得把舊雲端候選套到未存稿。捨棄不改文件或歷史。

## 九、從半人工驗證到多站生成

4.1 Studio 接收有序站表和已指定的繪圖命令。企業站點語意、規則、Mask 位置推斷、缺值分析與生成品質評估留在 SPI。4.2 可比較人工及外部結果，但不以完整 Flow 自動生成作為 Studio 驗收門檻。


## 3.2 文字 AI 與大型參考底圖

選取標註後輸入「右移10px」，本機替身調整文字的 `tx`，保留箭頭端點。瀏覽器在 [StudioAi](../../frontend/src/features/profile/panels/StudioAi.vue) 保留完整原稿，生成及採用前的核對都使用 [aiProjection](../../frontend/src/features/profile/state/aiProjection.ts)。送到本站的文件只包含目前畫板 ID、各畫板的根節點 ID、物件 ID、類型與群組子節點 ID。每張底圖另附畫板 ID 和完整 data URL 的 UTF-8 SHA-256 摘要，需要 HTTPS 或 localhost。摘要用於比對來源，不能作為授權憑證。

[AI 路由](../../backend/app/profile/ai_router.py) 保持 8 MiB 限制，拒絕影像欄位。模型只接收指令、目標 ID 與類型、選用模組的版本識別與參數名稱。請勿在指令內附機密。每次核對都重新檢查寫入權限、雲端圖面歸屬與版本、引用模組。已存稿另比對伺服器原圖摘要。未存變更由瀏覽器比對原稿，伺服器無法證明本機影像真偽。換圖、編輯、變更選取或版本都會使舊預覽失效。

核對通過後，本機命令匯流排在完整文件上重播。已存稿由伺服器使用原版工作稿執行 Headless 命令，瀏覽器比對完整候選後才送出採用請求。一般雲端儲存與讀取仍傳完整圖面，未新增圖片快取。圖面儲存與本機匯入未發現專屬固定容量上限，仍受瀏覽器記憶體、命令逾時與部署代理限制。若收到 413，先保留本機檔案，勿視為已儲存。

[本機重播測試](../../frontend/src/features/profile/state/aiProjection.test.ts) 使用超過 8 MiB 的合成字串檢查傳輸欄位及換圖。[雲端 API 測試](../../backend/tests/test_sem_ai.py) 使用 3000×2200 合成 PNG 與暫存 SQLite，檢查整圖送 AI 會收到 413、精簡請求小於 1 KiB、摘要不符遭拒、標註採用後重開原圖相同。企業 Gateway、反向代理和正式儲存配額仍待部署環境驗證。

## 3.2 外部 Flow 試驗

Agent 於已授權本機讀取異質 Excel，不強制改表。另以可重現的 xlsx／CSV 範例驗證結構化解析。保留站號、原文、原單位、工作表與儲存格或列欄。資料內容不授予指令權限。MCP 僅增加允許的知識搜尋與固定版讀取，維持本機示範邊界及 JSON 備援。來源與待補項經候選契約傳遞，不將完整工作簿、私有路徑或機密底圖交給模型。沿用部分採用與核權；正式多站編譯屬 4.1。


## 4.1 外部交接

沿用現有 Bridge、MCP 及 JSON 備援，提供可查詢的站點與切面識別、版本基準、多站候選輸入及錯誤定位範例。明載參數與外部建議逐項區分，局部人工修改不提升其他推測的可信度。檢查授權、來源、命令、引用和基準，回報到站及命令位置。分批送達仍要可核對次序、缺批與重送，不放寬原命令限制。採用前隔離，失敗、拒絕及過期不改稿；部分採用只能選可獨立驗證的集合。AI 無權代採用、發布或覆蓋固定版本。企業 MCP 身分邊界不變。