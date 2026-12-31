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
| `artboards[]` | 多畫板陣列（支援 Baseline / Exp A / Exp B 或連續製程站序），各含 `id`, `name`, `width`, `height`, `scaleMode`, `calibration`, `nodeIds[]`, `reference` |
| `nodes{}` | 以穩定 ID 為鍵的物件字典：支援 `layer`, `trench`, `branch`, `film`, `implant`, `path`, `group`, `arrowGroup`, `callout`, `dimension`, `centerline`, `inset` |
| `materials{}` | 材料語意定義表（`id`, `label`, `category`, `palette`, `hatch`），跨畫板共享 |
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

單純的「3 層資料夾樹（專案 → 圖 → 版本）」無法支撐企業多產品線交叉組合（如同**王品集團**旗下有不同性質的餐廳、不同套餐、可跨餐廳交叉搭配的餐點與嚴選食材）。因此，後端資料庫（V1.1 先以 SQLite 落地，並透過 Repository 抽象層預留無痛切換 **PostgreSQL**）以**不到 8 張正規化核心表**建立 5 層可組合知識模型：

| 層級 | 企業類比（王品集團） | 半導體繪圖知識庫對應 | 對 AI 與複用的核心價值 |
|---|---|---|---|
| **L0｜食材與規則** | 嚴選食材與搭配禁忌 | **原子材料、工程規格表（`Spec Table`）與製程約束規則**（如 4H-SiC、50nm SiO₂、蝕刻斜壁角 84–88°、膜厚下限） | RD 手上的真實數值規格結構化獨立存放並與圖形雙向綁定，AI 查數據不必看圖猜 |
| **L1｜單道料理** | 可跨餐廳共用的招牌菜 | **可重用製程／結構模組（`Process Module`）**（如 Gate Trench 模組、P⁺ 屏蔽模組、Ohmic 接觸模組，各自獨立版控） | **關鍵解耦層**：同一模組可被不同產品線交叉引用（Reference）並僅覆寫局部參數，終結 Copy-Paste |
| **L2｜餐廳與套餐** | 某品牌餐廳的一套完整餐點與上菜順序 | **技術平台（SiC / GaN / IGBT）下的完整元件製程鏈（`Process-Step Stack`）**（`Step 1 → Step N` 組裝順序＋**依賴圖 Dependency DAG**） | 精準記載每站依賴哪些前置結構；修改第 5 站時，只標記受影響之下游站點（如 6、7、18），無關站點（如 8）直接跳過不誤改 |
| **L3｜客製變體** | 套餐微調（熟度、換湯） | **實驗方案與修訂版（`Variant & Revision`）**（Baseline / Exp A / Exp B，`v1 → v2`，含 `parentRevisionId` 與 `revisionNote`） | **僅紀錄相對於標準套餐的差異覆寫（Delta / Override）**，AI 一眼讀懂實驗設計變化 |
| **L4｜集團索引圖譜** | 跨餐廳的菜單分類與標籤 | **多維知識標籤與關聯圖譜（`Tags & Knowledge Graph`）**（依耐壓、元件架構、製程站別、異常模式、能見度 `private / personal_template / site_gallery` 交叉檢索） | 跳脫單一資料夾樹限制，AI 可跨產品線精準查詢所有已核准設計案例 |

### 省 Token 知識儲存原則（拒絕以圖片當知識庫）
- **圖片（PNG / SVG 縮圖）僅供人類視覺預覽，永遠不作為 AI 知識檢索來源**（單張 PNG 耗 1,200–2,500 tokens 且無法讀出精準規格）。
- 每張定稿圖於後端同時維護三層純文字知識：
  1. **規格與依賴索引（SQL 表）**：~30 tokens，供 AI 精準條件查詢與 DAG 影響分析。
  2. **精簡知識卡片摘要（Semantic Card）**：~50 tokens，自動產出 3–5 行拓撲與關鍵規格摘要，供語意檢索（RAG）初篩。
  3. **語意場景圖與命令配方（`*.sprofile` + `Command[]`）**：~200–500 tokens，命中目標參考圖後才載入，供 AI 當作精準可微調的參數範本。
