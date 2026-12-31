# 交接提示詞

在產品倉根目錄選一段交辦。先讀 docs/product/README.md，依 decisions.md、roadmap-and-workplan.md 對照當波規格、工程案例與 acceptance.md。V1 基準 f5f6471。未經交辦不要提前開下一波。

## 交叉審查｜反重力

> 請先看本次從 9b59561 到目前 main 的完整文件差異，特別是 HD-16 與九個知識概念的關係與 V1 實作。從 RD 趕簡報、重用別案結構、比較實驗三條路徑挑戰設計。哪些動作能省掉？哪些資訊應直接看見？用現有雙工作區實測；尚未實作的關鍵互動可做最小可操作原型，分開說明證據。試著推翻需要新服務或額外資料層的假設。指出最值得刪除、合併或改變的設計與理由。挑戰同目標多流程、跨目標重用與一模組多次使用是否有歧義。先回報，不開工。

## Phase 2 Wave 1｜安全保存與重用

> 請依 docs/product/SASD.md、document-model.md 及 ai-control-architecture.md 完成 V1.1 第一波。從一張含貼膜、標註的舊圖出發，修好複製引用、未存與來源保護，讓 RD 可存回、另存新版、固定引用模組、局部覆寫、搜尋及安全分享副本。同一模組放兩次只改第二處，重開後確認互不影響。不要預建九套管理功能。用 SQLite 和現有身分權限做完當波 API。先在瀏覽器與無畫面環境驗證同一套命令與幾何，接通 Bridge 及 MCP 契約，AI 只寫候選。不要另寫幾何引擎。依 acceptance.md 驗證跨帳號、衝突、整批失敗與舊版重現。跑 python run.py check 及既有工作台回歸，列出實測與部署限制。新常駐服務另議。

## Phase 2 Wave 2｜從畫圖到交付

> 請依 docs/product/UIUX.md 與第一波實際 API 完成 V1.1 第二波。保留雙工作區的畫布面積與快捷鍵，讓 RD 能從空白直接開畫，在 Inspector 調外觀或規格，重用及升版模組，Ctrl+S 存工作稿、Ctrl+Shift+S 存新版，找回舊圖，處理 AI 候選，預覽並發布公版，Clone 後匯出可編輯 PPTX。保留本機備援。依 acceptance.md 實走大量圖面、雙分頁、斷線及跨帳號旅程，收斂同範圍的操作退化。跑 python run.py check 並交代實際簡報驗證結果。

## Phase 3 Wave 1｜可採用的 AI 初稿

> 依 docs/product/ai-control-architecture.md 將自然語言或單站 Flow 編譯成可編輯候選，沿用 Bridge 與現有差異預覽。讓 RD 能逐項理解、微調、採用、拒絕並復原。測試有意封口、規格衝突與過期基準。依 roadmap-and-workplan.md、acceptance.md 實機驗收並跑 python run.py check，區分模型實測與替身測試。

## Phase 3 Wave 2｜SEM 與局部精修

> 依 docs/product/geometry.md 和 UIUX.md 延伸現有校正、疊合及捲簾，從授權影像建可修改輪廓，讓 RD 用一句話微調局部並預覽、復原。保留量測依據，無校正不填物理尺寸。用合成影像依 acceptance.md 實測、跑 python run.py check，說明不能可靠判讀的情境。

## Phase 4 Wave 1｜製程演進

> 依 docs/product/engineering-knowledge-model.md 的 S4 案例完成多站 Flow 編譯、實驗、時間軸與依賴重算。沿用模組、工作版本及畫板，分清參數、輸入結構、呈現。保留人工站與獨立分支，測同目標多流程、同流程跨目標、重複站點、多切面、回溯及下游未確認。依 acceptance.md 實走流程並跑 python run.py check。

## Phase 4 Wave 2｜看懂實驗差異

> 依 docs/product/UIUX.md 完成單站與最終元件比較，重用捲簾及並排視圖，從工程差額直接定位結構，交付 PNG 與可編輯 PPTX。驗證跨方案、跨版、缺切面與僅視覺變化。依 acceptance.md 實機比較操作成本並跑 python run.py check，勿增加簽核流程。

## 後續回饋

> 先重現使用者的實際問題，回寫對應產品規格。依 HD-10、HD-13 判斷是否涉及可重現文件命令。沿用既有入口完成修改，驗證原工作路徑與相關回歸，提供操作證據與尚未驗證項目。
