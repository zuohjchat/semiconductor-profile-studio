# ==============================================================================
# AI App Foundry - 容器建置模板（多階段建置：Vue 前端 + FastAPI 後端）
# 企業內網使用時，請透過 --build-arg 指向內網核准的基礎映像與套件鏡像來源。
# 勿在此檔案填入真實憑證、內網 IP 或企業機密。
# ==============================================================================

ARG NODE_IMAGE=node:24-slim
ARG PYTHON_IMAGE=python:3.12-slim

# ---------------- Stage 1: 前端建置 ----------------
FROM ${NODE_IMAGE} AS frontend-builder

ARG NPM_REGISTRY=
WORKDIR /build/frontend

COPY frontend/package.json frontend/package-lock.json ./
RUN if [ -n "$NPM_REGISTRY" ]; then npm config set registry "$NPM_REGISTRY"; fi \
 && npm ci --no-audit --no-fund

COPY frontend/ ./
RUN npm run build

# ---------------- Stage 2: 後端執行環境 ----------------
FROM ${PYTHON_IMAGE} AS runtime

ARG UV_DEFAULT_INDEX=
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    FOUNDRY_AUTH=enterprise \
    PATH="/app/backend/.venv/bin:$PATH"

WORKDIR /app

# 安裝 uv（內網環境若無法連外，請改由內網 PyPI 鏡像或預裝 uv 的企業基礎映像提供）
RUN if [ -n "$UV_DEFAULT_INDEX" ]; then \
      pip install --no-cache-dir --index-url "$UV_DEFAULT_INDEX" uv; \
    else \
      pip install --no-cache-dir uv; \
    fi

# 複製後端依賴鎖檔並同步虛擬環境
COPY backend/pyproject.toml backend/uv.lock /app/backend/
WORKDIR /app/backend
RUN if [ -n "$UV_DEFAULT_INDEX" ]; then \
      UV_DEFAULT_INDEX="$UV_DEFAULT_INDEX" uv sync --locked --no-dev; \
    else \
      uv sync --locked --no-dev; \
    fi

# 複製後端程式碼與前端建置產物（對齊 backend/app/main.py 的 frontend/dist 路徑）
COPY backend/app /app/backend/app
COPY --from=frontend-builder /build/frontend/dist /app/frontend/dist

# 以非 root 使用者執行，降低容器權限風險
RUN useradd --create-home --shell /usr/sbin/nologin appuser \
 && chown -R appuser:appuser /app
USER appuser

EXPOSE 8000

# 單一 worker 啟動（對應 identity.py 的單程序記憶體工作階段設計）
CMD ["uvicorn", "app.main:create_app", "--factory", "--host", "0.0.0.0", "--port", "8000", "--no-access-log", "--no-proxy-headers"]
