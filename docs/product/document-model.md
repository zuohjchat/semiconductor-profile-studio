# 文件模型規範（Document Model · `*.sprofile`）

## 一、核心原則
1. **與繪圖套件解耦**：所有物件皆以語意與參數保存，不以 SVG Path 字串作為唯一資料來源；即使未來更換渲染引擎，仍可完整恢復原始參數與依附關係。
2. **交付文件與工作階段分離**：`Document` 僅保存結構、材料、樣式、標註與多畫板；縮放倍率、當前選取、拖曳預覽與 Undo 歷史屬於 `Session`，不寫入專案檔。
3. **細粒度來源追蹤（Provenance）**：單一物件甚至單一參數皆可標記來源，嚴格區分外部論文、公開模板、AI 推測、人工描繪、企業正式規格與核准結果。

## 二、頂層結構（`schemaVersion: "1.0"`）

| 欄位 | 必要內容與責任 |
|---|---|
| `schemaVersion` | 語意版本號（如 `"1.0.0"`），未知高版本須拒絕並保留原圖 |
| `id` / `name` / `updatedAt` | 穩定專案識別碼與基本中繼資料 |
| `artboards[]` | 多畫板陣列（可並排顯示不同方案或站點，名稱不作關聯鍵），各含 `id`, `name`, `width`, `height`, `scaleMode`, `calibration`, `nodeIds[]`, `referenceImage` |
| `nodes{}` | 以穩定 ID 為鍵的物件字典：支援 `layer`, `trench`, `branch`, `film`, `implant`, `path`, `group`, `arrowGroup`, `callout`, `dimension`, `centerline`, `inset` |
| `materials{}`（目標模型，V1 用 catalog） | 材料語意定義表（`id`, `label`, `category`, `palette`, `hatch`），跨畫板共享 |
| `pubStyle` | 目前出版風格（`corporate` / `ieee` / `cad` / `monochrome` / `custom`） |
| `bindings[]` | 結構依附與邊段綁定（`id`, `sourceId`, `targetId`, `edgeSegmentId`, `offset`, `constraint`, `detached`）；**禁止用顏色或陣列索引配對** |
| `components[]` | 專案內可重用個人元件定義（插入時深拷貝並重新指派獨立 ID 與內部綁定） |
| `provenance{}` | 來源紀錄（`external_paper` / `synthetic_template` / `ai_candidate` / `manual_trace` / `user_specified` / `enterprise_spec` / `approved`） |

## 三、參數與自由輪廓共存規則
- 每個參數化元件（如 `trench`、`branch`）保存：`kind`、`params`（寬、深、角度、圓角、膜厚、鎖定條件）、`geometryVersion` 與可選快取 `resolvedOutline`。
- 執行「轉為自由路徑（Convert to Path）」時，保留原始參數於 Undo 命令中，確保轉換可完整復原。

## 四、舊版檔案相容與安全驗證
- **舊檔回歸基準**：正式支援匯入舊 HTML 原型格式 `profile-studio-demo-v1`，自動轉換為獨立輪廓與對應材料，未提供依附欄位留空並於匯入摘要列明。
- **輸入防禦**：匯入前須驗證 Schema 版本、有限數值（拒收 `NaN` / `Infinity`）、ID 唯一性、依附圖無循環引用，並剝離任何危險外部 URL 或腳本節點；驗證失敗時**必須保持目前畫布不受破壞**。
- **參考底圖處理**：存檔時明確提示「內嵌底圖（專案檔較大）」或「僅存外部參照（重開缺圖可重新定位）」；**發布為站台公版範例時強制剝離所有參考底圖**。

## 五、企業級「5 層可組合繪圖知識模型」（V1.1 打底、V2–V3 全面活用）

五層描述重用關係，資料表按實際責任設計。見[完整示例](engineering-knowledge-model.md)。

| 層級 | 企業類比（王品集團） | 半導體繪圖知識庫對應 | 對 AI 與複用的核心價值 |
|---|---|---|---|
| **L0｜食材與規則** | 嚴選食材與搭配禁忌 | **原子材料、工程規格表（`Spec Table`）與製程約束規則**（如 4H-SiC、50nm SiO₂、蝕刻斜壁角 84–88°、膜厚下限） | RD 手上的真實數值規格結構化獨立存放並與圖形依比例模式連動，AI 查數據不必看圖猜 |
| **L1｜單道料理** | 可跨餐廳共用的招牌菜 | **可重用製程／結構模組（`Process Module`）**（如 Gate Trench 模組、P⁺ 屏蔽模組、Ohmic 接觸模組，各自獨立版控） | **關鍵解耦層**：同一模組可被不同產品線交叉引用（Reference）並僅覆寫局部參數，終結 Copy-Paste |
| **L2｜餐廳與套餐** | 某品牌餐廳的一套完整餐點與上菜順序 | **技術平台（SiC / GaN / IGBT）下的完整元件製程鏈（`Process-Step Stack`）**（`Step 1 → Step N` 組裝順序＋**依賴圖 Dependency DAG**） | 依輸入結構與參數判斷影響，規格相同仍可能需重繪 |
| **L3｜客製變體** | 套餐微調（熟度、換湯） | **實驗方案與修訂版（`Variant & Revision`）**（Baseline / Exp A / Exp B，`v1 → v2`，含 `parentRevisionId` 與 `revisionNote`） | **記錄固定基準及差異覆寫（Delta / Override）**，AI 一眼讀懂實驗設計變化 |
| **L4｜集團索引圖譜** | 跨餐廳的菜單分類與標籤 | **多維知識標籤與關聯圖譜（`Tags & Knowledge Graph`）**（依耐壓、元件架構、製程站別、異常模式 交叉檢索） | 跳脫單一資料夾樹限制，AI 可跨產品線精準查詢有權讀取的已核准設計案例 |

## 六、最小可重現單位

- V1 的實際格式以 `frontend/src/features/profile/document/types.ts` 及序列化結果為準。上表為語意目標，勿直接把規劃欄位當作舊檔必填。匯入保留既有 ID 和校正，沒有工程值就留空，不從像素補值。新增不相容欄位才升格式版本並驗證舊檔。
- 圖面有一份可更新工作內容。第一次保存建立 v1 工作版本，另存新版凍結原版，當前內容成為新工作版本，備註可空白。若有未存修改，原版保留最後成功儲存內容。回溯以舊快照建立新版，不改寫歷史。被發布、引用或作為基準的內容固定到不可變快照，不指向可變工作內容。
- Clone 重配物件與內部引用後獨立使用。引用保存模組 ID、固定修訂和以穩定參數鍵表示的可選覆寫。套用順序為固定版預設再套局部覆寫；移除覆寫回到該版預設。升版檢查型別、單位、範圍及已移除鍵，有衝突不部分套用。定稿保存解析後文件、必要材料與幾何結果、相關引擎版本及來源，或等價不可變依賴。不可只靠 Delta 串或重播最新命令還原。
- Spec 以物件與參數鍵關聯數值、單位及來源。量測另記來源及有效校正，顯示厚度與視覺偏移獨立。多視圖共用同一規格時只更新可確定的依附。轉自由路徑後無法連動的關係標示解除，不再自動回寫。
- 後續製程鏈中 Variant 指實驗方案，Revision 指一次保存的版本，Step 指製程位置，Artboard 指切面或視圖。方案固定基準修訂，同一站可有多畫板；獨立圖不必有站點。V1.1 不建空白站序與實驗流程。
- 用途（一般圖、範本、模組）與可見範圍（本期個人、站台）分開，定稿為版本屬性。標籤不能授權。個人範本與站台公版都複製開新檔，僅公版對站台授權者可見。

檢索先取有權讀取的規格及依賴索引，再看由同一快照產生的 Semantic Card，命中後按需讀參數、命令或文件。詳細限制見 [AI 接口](ai-control-architecture.md)。
