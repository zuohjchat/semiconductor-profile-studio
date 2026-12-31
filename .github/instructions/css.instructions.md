---
applyTo: "frontend/src/**/*.{css,vue}"
---
外觀、配色、字體、密度與整體設計可由產品自由重設。修改前先依 `.github/skills/ui-design/SKILL.md` 確認樣式來源。

樣式分層位於 `frontend/src/shared/styles/`：
- `index.css`：僅宣告 `@layer` 順序與匯入同目錄本機樣式檔（禁止外部 URL）。
- `tokens.css` / `base.css` / `layout.css` / `components.css`：依序管理設計變數、基礎排版、雙版型結構與共用控制項。
- `themes/<名稱>.css`：只定義 `:root[data-theme="<名稱>"]` 語意變數與 `color-scheme`，禁止在主題檔撰寫元件選擇器。

功能與元件樣式必須留在 `<style scoped>`，優先使用語意變數與共用類別（`.ui-surface`、`.ui-btn`、`.ui-input` 等）。禁止獨立散落 CSS、全域逃逸（`:global`）、跨功能 `.feature-<其他>`、任意 `!important` 與疊加補丁。第三方例外僅限 `scoped` 內緊接 `/* vendor: 原因與單號 */` 的單一類別 `:deep()` 範圍。驗證雙版型、三主題、長內容、焦點環、手機抽屜與無水平捲軸。
