# 從第一頁到獨立發布

在產品根目錄安裝 Python 3.12、Node 24 和 uv。開啟 VS Code，保留 .github。先寫下誰要做什麼、結果由誰確認。用 /feature 附上描述。找不到命令可直接提供 .github/prompts/feature.prompt.md 與其中連結的 Skill。

    python run.py doctor
    python run.py setup
    python run.py check
    python run.py start

本機開啟 http://127.0.0.1:8787/ 。doctor 只診斷工具、連接埠及已安裝的資料介面。setup 重裝依賴。check 重新建置並寫 health.json，failed 須先修正，review 要人審查，skipped 不代表成功。沒有獨立 Git 基準時先核對來源，再在新產品目錄初始化 Git 並提交已審查檔案。用 Ctrl+C 停機。企業部署另看下文。

## 與 AI 一起擴充產品

先告訴 AI 使用者怎麼工作、目前可用的 API、最麻煩的步驟和完成的判斷方式。可以直接說「已經有查詢和儲存 API。從清單打開一筆資料，左右比較後儲存，返回時保留搜尋。失敗時讓我能繼續改。請先看看現有功能，再完成並實測。」沒有選好前端套件也能開始。

### 每次改需求，先找要改的位置

| 當你想改 | AI 應先找 | 如何避免下一次更難改 |
|---|---|---|
| 新入口、改版面 | product.ts、既有頁面和樣式來源 | 導覽與頁內操作分開。切工具通常留在同一頁，切網址才需要考慮返回及重載 |
| 增加互動 | 功能內的 Vue 元件和互動狀態 | 讓選取、編輯和切換有單一狀態來源。簡單動作就地處理，多處協調才抽出 composable |
| 接現有 API | 功能的 api.ts、型別、後端契約 | 集中轉換回應，沿用錯誤與身分處理。正式結果由後端決定 |
| 加入繪圖、表格或圖表套件 | 產品功能內的元件 | 若套件需管理實例，集中處理建立、更新、事件與卸載。業務資料保持可獨立測試，別把套件物件當正式資料 |
| 變更規則 | 原有後端業務模組與測試 | 查清誰有權做、舊資料怎麼讀、失敗後怎麼繼續，避免每個畫面各算一次 |

依實際複雜度拆分。上表是尋找程式的線索，不要求每項需求新增一組檔案。單純改欄位名稱只需改原有呈現和相關測試。遇到跨功能共用時，先核對兩邊語意與生命週期是否一致。

### 同一產品可以有不同的工作方式

清單可以沿用一般導覽，編輯頁可以由產品安排整個可用空間。先試既有頁面和局部樣式，檢查寬度、捲動、鍵盤焦點及返回路徑。不要用全域 CSS 隱藏登入警示或以第二個 App 繞過 Shell。內建元件合用就沿用，產品可自行設計替代介面。新增依賴須符合部署環境、授權條件與離線要求，留下選用原因及鎖檔。

例如在比較頁加入「只看差異」，沿用同一份資料與選取狀態，在產品內切換呈現。再快速從 A 切到 B，確認晚到的 A 回應不會蓋掉 B。離開再回來，檢查舊事件不會觸發兩次。若只改顯示就得改共用登入、另做查詢或複製整頁，先重新檢查責任切分。

### 讓下一個 AI 接得下去

在既有產品索引或功能說明留下入口、資料來源、狀態由誰持有、未完成工作如何處理、如何驗證。產品決策與待確認假設分開。簡單需求只更新受影響的段落。換工具時直接請它讀本指南、.github/copilot-instructions.md 和產品索引，再追相關程式。不要假設 CLI 自動載入 IDE 指引。

## 改畫面與工作

1. 在 `frontend/src/product.ts` 把 `layout` 設為 `side`（側邊導覽）或 `top`（上方導覽），把 `theme` 設為 `warm-enterprise`（溫潤商務）、`slate`（石板精工）、`washi`（和紙暖境）或 `obsidian`（曜石深域）。頁面物件支援選用的 `group` 欄位將側選單分組，以及 `width: 'full'` 讓大面積比較或編輯工作頁使用完整可用寬度（預設為集中閱讀寬度，鎖定／登入與錯誤狀態不受影響，警示橫幅維持可見）。修改後跑 `python run.py check`，再 `python run.py start`（可用 `--port 8010` 指定連接埠）。兩版型與四主題可自由交叉組合。兩種內建版型的手機版均以覆蓋式抽屜開啟導覽，不長期占用螢幕空間。網址尾端 `#/work-1`（含可選查詢參數如 `#/compare?left=1&right=2`）對應 `path` 為 `work-1` 或 `compare` 的登錄，保留既有 path 避免書籤失效。
2. 要新增「待辦」，可請 AI「依 ui-design 規範先沿用目前示意頁加一個待辦入口，不授予正式資料權限」。已有 Preview 的產品在 `pages` 陣列加入 `{path:'todo', title:'待辦', component:Preview}`。正式頁另建 `frontend/src/features/todo/Page.vue` 並匯入替換，按需沿用 `shared/ui/` 基礎元件（`PageHeader`、`StatePanel`、`BannerNotice`、`StatusBadge`、`UiDialog`、`AppIcon`），加入 `permission` 欄位。輸入用 `shared/workspace.ts` 的 `protect` 註冊離開提醒，草稿與 API 依下方工作區規則處理。
3. 業務 API 在 `backend/app/product.py` 組裝。Router 全體加 `dependencies=[Depends(require("todo.read"))]`，寫入再加 `Depends(require("todo.write"))`。`require` 來自 `app.identity`。每條新路由均須明列保護，資料範圍另由產品執行。新增空權限、唯讀、可寫、跨範圍測試。前端隱藏功能不能代替 API 驗證。產品規則、資料來源與失敗恢復寫入 `docs/product`。
4. 請 AI「依 `.github/skills/ui-design/SKILL.md` 保留路由與操作，重設品牌、留白、字型或新增主題」。樣式採五層架構於 `frontend/src/shared/styles/`：`index.css`（宣告 `@layer` 與本機 `@import`）、`tokens.css`（設計變數）、`base.css`（基礎排版）、`themes/<名稱>.css`（只定義 `:root[data-theme="<名稱>"]` 與 `color-scheme`）、`layout.css`（雙版型與手機抽屜）、`components.css`（共用基礎控制項）。新增主題只需建立 `themes/plum.css`、在 `index.css` 匯入，再把 `product.ts` 的 `theme` 改為 `plum`。功能細節寫在 `<style scoped>`。禁止引入外網 CDN 資源或在檔尾反覆覆寫舊規則。
5. 散落獨立 CSS、未隔離樣式、主題檔撰寫元件選擇器、外部 `@import`、跨功能 `.feature-<其他>`、全域逃逸、任意 `!important` 會阻擋。高權重、重複選擇器同屬性、深入子元件會提醒。第三方例外僅接受 `scoped` 內緊接 `/* vendor: 套件與問題單及原因 */` 的 `.vendor-picker :deep(.popup)` 單一類別範圍，並須補隔離測試。靜態檢查不會計算瀏覽器全部層疊結果。

## 身分及發布界線

本機 run.py start 使用 auth-mode.txt，環境 FOUNDRY_AUTH 可明確指定模式。local 限回環、本機合成資料，禁止代理公開。FOUNDRY_DEMO 選 reader 或 editor，重啟生效。兩個名稱只對應產品 EXAMPLES，空白產品兩者無業務權限。不要混入 OIDC_ 設定。直接呼叫應用工廠預設 enterprise。

企業端先隔離測試。設定 auth-mode.txt 為 enterprise，部署系統也明訂 FOUNDRY_AUTH=enterprise。以下是環境名稱與示例，勿提交真實值。機密由受控服務注入。

    OIDC_ISSUER=https://login.invalid/realms/example
    OIDC_ORIGIN=https://work.invalid
    OIDC_CLIENT_ID=example-web
    OIDC_CLIENT_SECRET=<由企業注入>
    OIDC_ROLE_PATH=team/roles

請身分團隊核對 HTTPS 發行者與 discovery、憑證信任、機密型用戶端、授權碼與 PKCE S256、openid profile、精確回跳 https://work.invalid/api/callback 和登出返回 https://work.invalid/ 。ROLE_PATH 以斜線逐層讀取 ID token 內字串陣列。確認 sub、顯示名稱、角色來源與時效。產品負責人核准後才在 GRANTS 建立角色到權限清單的映射，未知角色無權限。未指定角色欄位、錯誤回跳或登入服務失敗不會改用示範身分。

使用者登入時由 Authlib 在後端換取並驗證身分，瀏覽器只收 HttpOnly、Secure、SameSite=Lax 的隨機識別 Cookie。登入流程限五分鐘。工作階段最長三十分鐘且不超過 ID token 到期時間，逾時需重新登入。登出先撤銷本站工作階段，再導至供應者。企業需確認是否出現登出確認頁、跨站單一登出、撤權時效及稽核要求。本版沒有後台登出通知、跨程序共享或自動續期。

限單一程序、同源 HTTPS 反向代理，保留 Origin，避免記錄 query、Cookie、授權碼與令牌。測試機以外先核准網路、資料範圍、速率限制及記錄遮罩。監看 /api/health、401、403、登入 503 及回跳失敗率，健康檢查不保證 SSO 可用。容量為 4096 個登入中及已登入工作階段，重啟全數失效。異常時關閉入口、回復上一個已核准企業版本與設定，要求重新登入。切勿對外回退 local。

## 身分變更時，哪些工作還在？

Shell 在載入、視窗取得焦點、每 60 秒與瀏覽器回復快取頁面時確認身分。切換帳號、登入階段或權限集合會銷毀頁面與對話框、取消舊請求並重新取資料。只改顯示名稱或調整權限順序會保留編輯。身分檢查斷線時保留畫面、暫停新寫入，可按「重新連線」。403 或無效身分格式會清空工作區，重試前不能操作。已送達後端的寫入可能成功，請重查後才決定是否再送。

只有收到 401 才嘗試將登錄欄位寫進本分頁 sessionStorage。登入頁不顯示原文。30 分鐘內同一帳號、相同有效權限、原頁面可取回一次。儲存受限或逾期無法恢復。計時器可能受休眠影響，讀取仍檢查時間並刪除過期內容。切換帳號、權限改變、確認登出時清除。一般重整與離開不會替你備份。瀏覽器可讀取本機明文，不可存放敏感內容。請用獨立來源部署各產品。

- 後端 `GET /api/session` 回傳 `name`、`local`、`permissions`、`owner`、`context`。企業 owner 由已驗證的發行者與 sub 產生，context 是每次登入另建的公開識別，兩者都不能授權。角色取自登入時的 ID token。背景檢查只讀本站工作階段，Keycloak 管理端改角色要等重新登入才會反映。
- 功能 `api.ts` 送出前呼叫 `shared/workspace.ts` 的 `requestScope(write)`，寫入傳 true。帶入回傳的 signal 和 headers（X-Foundry-Context），回應先經同一物件的 checkAccess，非同步讀完資料後用 signal.throwIfAborted() 再更新畫面或下載。後端 require 比對有帶入的登入識別，舊客戶端仍須通過原有 Cookie 與權限檢查。不可記錄識別值。
- 權限用 computed 讀 can。用 protect 登錄所有未完成工作。只在產品核准後使用 `shared/recovery.ts` 的 registerDraft，get 逐欄回傳非機密文字，restoreDraft 傳相同鍵與操作權限。明細恢復前重新讀取原紀錄，讓使用者核對差異。查詢條件用 queryState，限非敏感篩選與頁碼，綁定本次登入、權限及路由。不可存回應、密碼、個資、令牌、檔名或附件。
- 驗收時在同頁切換同名帳號、降權再升權，延後舊查詢及下載。確認舊內容消失，逾時頁無原文，同帳號仍有操作權才能還原。後端另測直接請求遭拒。

## 選擇性更新

以 docs/product/operations.md 的來源 SHA 及初始提交為基準。在框架 clone 執行 git diff 舊SHA 新SHA -- frontend/src/shared backend/app/identity.py scripts .github，再比較產品的 git diff 初始提交 HEAD。請 AI 列出上游修正、產品客製、衝突與缺少測試。在獨立分支逐項採納，先重跑 check 與實際操作，再記錄採納原因、新基準、回復提交及資料備份。不可整包覆蓋。
