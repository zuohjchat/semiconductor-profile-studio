---
applyTo: "frontend/src/**"
---
`features/<功能>/Page.vue` 組合畫面，`use*.ts` 管互動狀態，`api.ts` 集中 HTTP 請求與契約。正式結果由後端 API 決定；列表、詳情與匯出沿用同一資料來源。穩定重複的基礎 UI 元件放在 `shared/ui/`，禁止 `shared/` 反向依賴 `features/`。

新增頁面請依 `.github/skills/ui-design/SKILL.md` 按需沿用 `PageHeader`、`StatePanel`、`BannerNotice`、`StatusBadge`、`UiDialog` 與 `AppIcon`。可由產品選用其他元件與局部樣式，套件實例與事件在功能內管理及釋放。需要新頁時在 `product.ts` 登錄路由與選單（支援 `group` 分組）。表單以 `shared/workspace.ts` 的 `protect()` 註冊離開提醒，非機密文字草稿以 `registerDraft()` / `restoreDraft()` 支援登入逾時還原，依框架指南使用 shared/workspace.ts 的 requestScope 綁定請求、檢查回應及取消訊號。用 computed 讀取權限。shared/recovery.ts 只允許核准的非機密文字，逾時不預覽，限同分頁、同帳號、同權限與原路由 30 分鐘內取回一次。驗證不重整切帳號、增撤權與舊回應。禁止引入需連線外網的 CDN 資源。驗證空資料、長字串、暫時斷線、登入逾時、連點、手機寬度與鍵盤操作。
