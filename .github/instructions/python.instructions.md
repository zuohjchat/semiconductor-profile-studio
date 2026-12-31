---
applyTo: "backend/**/*.py"
---
main.py 組裝依賴。app/<功能>/router.py 轉換 HTTP，service.py 決定業務結果，repository.py 存取資料。規則放 rules，輸入和輸出只用值。需要拆分時沿用角色目錄或 read_service.py 這類名稱，讓工具能辨識。簡單功能不預建空層。

接近 60 行先查是否混合驗證、計算及寫入。單一工作決定交易，避免逐筆提交。資料表變更先設計舊資料相容、備份和回復測試。不得刪除 SQLite 重建。測試使用 tmp_path。錯誤不得透露 SQL 或憑證。API 變動核對前端型別、錯誤與所有呼叫端。

框架與健康檢查不綁個別產品資料。共用身分機制和產品權限映射分開，在 product.py 組裝 Router，由 identity.require 核對登入識別及權限，禁止將 owner、context 或顯示名稱當作授權證明，逐一驗證允許與拒絕。無需資料庫的產品不可因移除範例而被迫建立資料庫。
