# 半導體專用圖形庫規範（Component Library · 四層架構）

本產品不採用靜態死板的大型 SVG 圖示，而是建立**四層漸進式元件體系**，讓工程師既能快速拼裝標準半導體結構，又能自由修形且不受模板綁死。

```
Level 4｜完整元件與製程模板（SHG-DTMOS / Split-Gate / GaN HEMT / Multi-Artboard 比較組）
   ▲
Level 3｜關聯組合元件（Trench + Oxide + Poly / Split-Gate Cell / Contact + Metal）
   ▲
Level 2｜半導體參數化原語（Substrate / Multi-EPI / U·V·Stepped Trench / Branch / Film / Implant）
   ▲
Level 1｜基礎向量繪圖（矩形 / 多邊形 / 二·三次 Bézier 曲線 / 節點編輯 / 布林運算）
```

---

## Level 1｜基礎向量繪圖（無任何結構限制）
- **幾何形狀**：矩形、圓角矩形、圓／橢圓、梯形、多邊形、直線與折線。
- **路徑與曲線**：開放／封閉自由路徑、二次與三次 Bézier 曲線、圓弧、節點增刪／切開／平滑與角點轉換。
- **布林與編排**：聯集（Union）、差集（Difference）、交集（Intersection）、排除、群組、鏡射、對齊、等距分布、水平／垂直陣列。

## Level 2｜半導體參數化原語（V1 核心與後續擴充地圖）

| 元件族群 | 代表變體 | 可調核心參數 | V1 實作層級 |
|---|---|---|---|
| **Base / Epitaxy** | Substrate、Single / Double / Multi-EPI、Buffer | 寬度、各層厚度、插層／拖曳界面、材料語意 | V1 參數原語 |
| **Trench** | 直壁槽、U 型槽、V 型槽、斜壁槽、階梯槽 | 開口寬、深度、底寬、側壁斜角（Taper）、底圓角、階梯段 | V1 參數原語 |
| **Branch** | 單支、雙支、傾斜、漸縮斜分支 | 起點、中心線角度、長度、入口／末端寬度、內縮、末端圓弧、4 種鎖定條件 | V1 參數原語 |
| **Film / Spacer** | 貼壁氧化層（Gate Ox）、底膜（Bottom Ox）、Liner、Sidewall Spacer | 膜厚、作用邊段（左壁／右壁／底部可獨立選取與去膜）、材料 | V1 參數原語 |
| **Fill** | N⁺ Poly、P⁺ Poly / Field Plate、Split-Gate 雙層填充、Metal Plug | 填充高度比例、回蝕深度、層間絕緣厚、材料 | V1 參數原語 |
| **Implant** | P-Base、P-Well、N⁺ Source、P⁺ Shielding、CSL | 寬度、深度、擴散圓角曲率、區域疊合（不挖空基板） | V1 參數原語 |
| **Mesa / Contact / Mask** | Mesa 凸台、Ohmic Etch Zone、Contact/Via、Photoresist Mask | 高度、開口、斜率、保護區／開口區 | V1 參數／模板 |
| **Pillar / Defect** | Superjunction P/N Pillar、Void、Seam、Undercut、Notch | 柱寬與 Pitch；複雜缺陷 V1 先由自由輪廓＋模板支援 | V1 自由／V1.x 參數 |

## Level 3｜關聯組合元件（工程師最高頻使用）
拖入即帶入內部參數連動關係（如拉深 Trench 時貼壁 Oxide、底膜與 Poly 自動跟隨），點一下選整組、雙擊深入子件、Esc 返回上層，亦可局部「轉為自由路徑（可復原）」：
- `Trench + Conformal Oxide + Poly Fill`
- `Split-Gate Trench Cell`（上 Gate Poly + 層間 Oxide + 下 Field Plate）
- `Source Trench + Tilt P⁺ Shielding`
- `Multi-EPI Stack`（2–4 層可一鍵增刪）
- `P-Base + N⁺ Source + Source Contact Metal`
- `Branch + Liner + Fill`

## Level 4｜完整合成模板與個人元件庫
- **內建原創合成範例**（標示合成來源，不直接複製受版權限制之論文圖）：
  1. `SHG-DTMOS 4H-SiC`（雙溝槽＋屏蔽區＋雙層 Poly，參考 Na 2021 拓撲）
  2. `Split-Gate Field Plate 3-Cell Array`（週期性多 Cell 場板，參考 Tambone 2023 拓撲）
  3. `AlGaN/GaN MIS-HEMT`（超薄 13nm 異質層與 Ohmic Mesa，參考 Chen 2025 拓撲）
  4. `Multi-EPI Split-Gate`（多層 EPI 方案比較範例，參考 Chien 2020 拓撲）
- **個人元件庫（V1）**：框選自建結構 → 儲存為「我的元件」→ 保留材料與內部依附關係，插入時自動配發獨立 ID，修改模板不追改已交付舊圖。
- **企業團隊元件庫（V1.x / V2）**：透過 FastAPI 後端與權限機制發布審核後之標準元件。

### 個人元件與共用模組

個人元件插入為獨立複本。畫板與元件複製先建立完整 ID 對照，再重接群組、貼膜溝槽、標註目標和 bindings。缺少外部目標時明示解除或要求補齊必要目標，不連回原圖。需要跨產品升版才使用[固定版模組](document-model.md)，不要求將每個元件登錄為模組。
