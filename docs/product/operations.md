# 來源與維護（Operations）

## 框架來源基準
- **框架來源**：`zuohjchat/app-starter@db3ee89546ab5ea666efef5e7a03894418978742`
- **初始化參數**：`--name "Profile Studio" --pages 剖面工作台 --layout top --theme slate --auth local`（不含清冊範例）
- **初始化日期**：2026-12-31

## 本產品對框架外殼之最小化客製清單
為支援高密度全幅專業繪圖工作台，本產品副本僅對以下 3 個共用檔案做了向後相容擴充（原有 `default` 與 `full` 頁面 100% 不受影響，不回寫上游主框架）：

1. `frontend/src/shared/workspace.ts`：`Page.width` 擴充為 `'default' | 'full' | 'canvas'`。
2. `frontend/src/shared/Shell.vue`：新增 `pageCanvas` 計算屬性，於 `width: 'canvas'` 時在 `.topbar` 提供 `#topbar-workbench` 掛載目標，完整保留 Foundry 登入鎖定、斷線 `BannerNotice` 與 `protect` 離開保護。
3. `frontend/src/shared/styles/layout.css`：於 `@layer layout` 新增 `.page-canvas` 樣式（鎖定 `100dvh; overflow: hidden`、`.content { padding: 0 }`、`--topbar-h: 44px`）。

## 上游選擇性升級方式
遵循 `docs/framework_框架指南.md` 規範，升級時於 `app-starter` 比對 `git diff db3ee89546ab5ea666efef5e7a03894418978742 <新SHA> -- frontend/src/shared backend/app/identity.py scripts .github`，在獨立分支逐項移植並執行 `python run.py check` 與實機驗證，嚴禁整包覆蓋。

## 相關研究倉
- 公開文獻、論文原圖與逐站推演研究保留於 `zuohjchat/semiconductor-profile-lab`（研究基準 Commit `061b4cb67976f91ace20088d835a7c4cb0fdacf5`）。
