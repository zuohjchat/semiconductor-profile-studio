# 系統架構設計（SASD）

## 一、總體技術棧與責任邊界
- **企業外殼**：`zuohjchat/app-starter`（Vue 3.5 + TypeScript 5.9 + Vite 7 + FastAPI + Authlib OIDC）。
- **核心原則**：Vue 負責 UI 響應與面板、純 TypeScript 負責文件模型／命令／幾何計算、SVG 負責向量渲染與輸出（**禁止從 SVG DOM 反讀為唯一資料來源**）。

```
Vue 3 工作區與面板 (panels / tools)
  └── 編輯命令與歷史交易 (commands / undo-redo)
        └── 版本化剖面文件模型 (*.sprofile / document)
              ├── 幾何與依附核心 (geometry / Clipper2 POC)
              ├── 材料與出版風格 (materials / styles)
              └── 工程標註與多畫板 (annotations / artboards)
                    └── 共用呈現視圖層
                          ├── Native SVG 主畫布（結構、紋理、標註、無損匯出）
                          ├── 點陣 / Canvas 輔助層（參考底圖、SEM、預覽）
                          └── FastAPI 企業服務（登入權限、高階輸出、未來 AI / 儲存）
```

## 二、前後端工作分配
- **瀏覽器前端（即時、離線可用）**：所有拖曳、縮放、平移、節點曲線編輯、參數聯動、Smart Guides、一般 Boolean 與等厚 Offset（必要時移至 Web Worker）、Undo/Redo、`*.sprofile` 存檔重開、純淨 SVG 與透明/白底 PNG 匯出。
- **FastAPI 後端（企業治理、知識庫與 AI 橋接）**：
  - **認證與權限**：Keycloak OIDC / 本地認證（`identity.py`），嚴格隔離個人私人專案與站台公版範例。
  - **5 層知識儲存層（`backend/app/profile/`）**：實作 `L0–L4` 正規化核心表（`< 8` 張表：Platforms/Projects、Modules、Drawings/Steps/DAG、Revisions/Deltas、Specs、Tags/Templates），透過 Repository 抽象層於開發期使用 **SQLite**、企業多部門部署無痛切換 **PostgreSQL**。
  - **AI Command Bridge & 去機敏閘門**：暴露 `/api/profile/schema/commands`、`/api/profile/drawings/{id}/commands` 與 `/api/profile/knowledge/search`，讓外部 AI（Cursor / 企業 LLM）以純 JSON 查規格與驅動畫圖；發布至站台公版範例時強制剝離參考底圖與危險內容。
  - **高階交付與進階運算**：V1.1 原生可編輯 `.pptx`（`python-pptx` → DrawingML）、`resvg-py` 出版級轉檔（可選）、V2.0 影像輔助描圖與 LLM 初稿編譯、V3.0 Process Flow 推演與 Impact Diff。
- **Python Shapely 定位**：僅用於開發與 CI 階段的**獨立幾何品質與拓撲驗證**，首版不作為存檔覆寫引擎，避免前後端雙套幾何規則不一致。

## 三、前端模組建議切分（於 `frontend/src/features/profile/`）
- `document/`：文件型別、序列化、版本遷移、舊版 `profile-studio-demo-v1` 轉換
- `commands/`：交易式 Command Pattern、Undo/Redo 堆疊、多選批次套用
- `geometry/`：座標轉換、參數原語建構器、Clipper2 介面封裝、拓撲防呆檢查
- `components/`：半導體元件定義、變體預設與個人組合管理
- `materials/`：17+ 語意材料、SVG `<pattern>` 定義與出版風格預設
- `canvas/`：SVG 渲染、局部更新、Smart Guides、十字準星跟隨預覽、薄層透視
- `tools/`：`setPointerCapture` 互動狀態機（選取、鋼筆、建立、縮放、平移）
- `panels/`：結構樹（含重名消歧）、浮動元件庫、語境 Inspector、多畫板列
- `annotations/`：尺寸線、引線、製程箭頭組、切面線、自動圖例
- `io/`：乾淨 SVG / PNG / 多畫板組圖匯出、剪貼簿貼圖與檔案驗證

## 四、`app-starter` 外殼擴充與機敏安全紅線
1. **向後相容的 `width: 'canvas'` 擴充**（僅限本產品副本）：
   - `shared/workspace.ts` 開放 `width?: 'default' | 'full' | 'canvas'`。
   - `shared/Shell.vue` 於 `pageCanvas` 時在 `.topbar` 提供 `#topbar-workbench` Teleport 掛載點，完整保留登入鎖定、斷線 `BannerNotice` 與 `protect` 未存離開保護。
   - `shared/styles/layout.css` 鎖定 `100dvh; overflow: hidden`、`.content { padding: 0 }`、`--topbar-h: 44px`，徹底消除 1280×720 雙頂列壓迫與雙捲軸問題。
2. **機敏圖面保護（禁用 `recovery.ts` 存剖面）**：
   - 企業剖面圖與 SEM 底圖具高度機密性，**嚴禁**寫入 `shared/recovery.ts` 的 `sessionStorage` 暫存。
   - 登入逾時立即遮蔽畫布；切換帳號或權限變更立即清空記憶體內的文件與底圖 Blob URL；所有未存狀態經由 `protect()` 攔截離開。
3. **部署注意事項**：Foundry 現有 `identity.py` 為單程序記憶體會話，未來導入重度影像或 AI 背景工作時，需將長時間運算與登入會話分離。
