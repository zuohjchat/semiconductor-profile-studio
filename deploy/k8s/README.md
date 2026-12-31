# Kubernetes 部署模板說明（Kustomize）

本目錄提供各產品掛載 Kubernetes（K8s）時的標準起點，採 `base/` + `overlays/` 分層，讓測試環境（`test`）與正式環境（`prod`）共用主體設定、各自覆寫差異。

## 目錄結構

```text
deploy/k8s/
├─ README.md
├─ base/                      # 各環境共用的資源定義
│  ├─ kustomization.yaml
│  ├─ configmap.yaml          # 非機密設定（FOUNDRY_AUTH、OIDC_* 非機密欄位）
│  ├─ deployment.yaml         # 容器規格、/api/health 探針、安全設定
│  ├─ service.yaml            # ClusterIP 80 -> 8000
│  └─ ingress.yaml            # HTTPS 入口（保留 Origin 標頭）
└─ overlays/
   ├─ test/                   # 測試環境覆寫（namespace、網域、映像標籤）
   │  ├─ kustomization.yaml
   │  └─ patch-env.yaml
   └─ prod/                   # 正式環境覆寫（namespace、網域、資源配額）
      ├─ kustomization.yaml
      └─ patch-env.yaml
```

## 產品啟用前必改項目

1. **替換服務名稱**：將 `foundry-app` 改為該產品的專屬小寫名稱（同步更新 `.gitlab-ci.yml` 的 `APP_NAME`）。
2. **替換網域與 OIDC 設定**：將 `overlays/test/patch-env.yaml` 與 `overlays/prod/patch-env.yaml` 中的 `*.invalid` 改為企業正式 Keycloak Issuer 與產品 HTTPS 網址。
3. **建立 Secret（勿提交進 Git）**：在對應 Namespace 中透過企業機密管理系統（External Secrets / Vault / Sealed Secrets）或由維運人員建立名為 `foundry-app-secret` 的 Secret，內容包含：
   - `OIDC_CLIENT_SECRET=<由企業身分團隊提供>`
   - 若使用私有 Container Registry，另需設定 `imagePullSecrets`。
4. **確認 Ingress Class 與 TLS Secret**：依企業 K8s 叢集規範調整 `ingressClassName` 與 `tls.secretName`。

## 重要架構限制（務必核對）

- **單一副本限制**：目前 [backend/app/identity.py](../../backend/app/identity.py) 採用「單一程序記憶體工作階段」，因此 `deployment.yaml` 預設 `replicas: 1` 且策略為 `Recreate`。若未來產品需要多副本水平擴展，請先將 Session Store 改為共用儲存（例如 Redis）並完成併發與登出驗證，再調高 `replicas`。
- **禁止對外回退 `local` 模式**：`configmap.yaml` 固定宣告 `FOUNDRY_AUTH: "enterprise"`。
- **本機驗證 YAML 渲染**：可在根目錄執行 `kubectl kustomize deploy/k8s/overlays/test` 預覽實際展開的 K8s YAML。
