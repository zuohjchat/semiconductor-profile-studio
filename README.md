# Profile Studio

請先讀 [產品索引](docs/product/README.md)、[與 AI 一起擴充產品](docs/framework_框架指南.md#與-ai-一起擴充產品)、[開發憲法](.github/copilot-instructions.md) 與 [框架原則](docs/decisions.md)。

## 本機啟動與檢查

準備 Python 3.12、Node 24、uv，依序執行：

    python run.py doctor
    python run.py setup
    python run.py check
    python run.py start

開啟 http://127.0.0.1:8000/。企業模式先完成 HTTPS 與身分設定（見 `auth-mode.txt` 與 [框架指南](docs/framework_框架指南.md#身分及發布界線)）。示意頁無正式儲存，逾時只嘗試暫存本分頁合成文字 30 分鐘，勿輸入敏感資料。

## 換新 AI 或一般 CLI 接手

不要假設 CLI 會自動載入 IDE 規則。開啟新對話時，直接請 AI 先讀 `docs/product/README.md`、`docs/framework_框架指南.md` 與 `.github/copilot-instructions.md`，再用自然語言說明「誰要做什麼、目前有哪些 API、失敗後怎麼繼續」。

- 新增／修改功能：[feature.prompt.md](.github/prompts/feature.prompt.md)（搭配 [feature-development](.github/skills/feature-development/SKILL.md)、[ui-design](.github/skills/ui-design/SKILL.md)）
- 修復錯誤與檢查失敗：[repair.prompt.md](.github/prompts/repair.prompt.md)（搭配 [diagnose](.github/skills/diagnose/SKILL.md)）
- 唯讀審查變更：[review-changes.prompt.md](.github/prompts/review-changes.prompt.md)（搭配 [architecture-review](.github/skills/architecture-review/SKILL.md)）

## 程式入口與責任切分

- `frontend/src/product.ts`：產品名稱、版型（`side` / `top`）、主題、頁面登錄（支援 `group` 分組與 `width: 'full'` 全寬工作區）與選單權限。
- `frontend/src/features/<功能>/`：畫面（`Page.vue`）、互動狀態（`use*.ts`）、HTTP 契約（`api.ts`）；產品可自由自訂元件與 `<style scoped>` 樣式。
- `frontend/src/shared/`：共用外框、身分、請求範圍（`requestScope`）、草稿保護與五層樣式；禁止反向依賴 `features/`。
- `backend/app/product.py`：組裝業務 Router、權限映射（`GRANTS`）與健康探針；業務邏輯放 `backend/app/<功能>/`（`router.py` / `service.py` / `repository.py` / `rules.py`）。

## 健康檢查與失敗恢復

每次修改後執行 `python run.py check` 並檢視 `health.json`：`failed` 先修根因、`review` 人工核對保護檔差異、`skipped` 不代表通過、`passed` 後仍須實測受影響畫面。環境或服務異常先執行 `python run.py doctor`，版本或資料異動先在副本驗證並保留復原提交。
