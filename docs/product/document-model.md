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

## 五、多專案版本封裝與製程演進鏈擴充（V1.1 / V3.0）
- **專案與版本封裝（V1.1，存在後端索引與 `*.sprofile` 選擇性中繼資料）**：
  - `projectId` / `projectName`：歸屬專案資料夾識別碼。
  - `revision` / `revisionNote` / `parentRevisionId`：版本號（`1, 2, 3...`）、修改摘要與來源父版本，支援一鍵回溯與雙版本比對。
  - `visibility`：`private`（個人專案）｜`personal_template`（我的範本）｜`site_gallery`（站台公版範例）。
- **製程演進因果鏈（Process-Step Stack，V3.0）**：
  - 區分單畫布內的 `Z-Order` 圖層與跨站的 `stepChain[]`（`stepIndex`, `stepCode`, `artboardId`, `commands[]`, `dependsOnStepIndex`）。
  - 修改第 $k$ 站後，系統以 `parentRevisionId` 保留修改前快照，對第 $k+1 \to N$ 站重跑對應 `Command[]` 並產生可供視覺化比對的 `ImpactDiff` 結構。
