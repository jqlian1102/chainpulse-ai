# syntax=docker/dockerfile:1.7

FROM python:3.13-slim AS builder
WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    UV_LINK_MODE=copy \
    UV_PROJECT_ENVIRONMENT=/app/.venv

RUN apt-get update \
  && apt-get install -y --no-install-recommends build-essential curl \
  && rm -rf /var/lib/apt/lists/* \
  && pip install --no-cache-dir uv

COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project

COPY src ./src
RUN uv sync --frozen --no-dev

FROM python:3.13-slim AS runner
WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PATH="/app/.venv/bin:$PATH" \
    ANALYSIS_HOST=0.0.0.0 \
    ANALYSIS_PORT=8100

RUN apt-get update \
  && apt-get install -y --no-install-recommends tini curl \
  && rm -rf /var/lib/apt/lists/* \
  && groupadd -r analysis -g 1001 \
  && useradd -r -u 1001 -g analysis analysis

COPY --from=builder --chown=analysis:analysis /app/.venv /app/.venv
COPY --from=builder --chown=analysis:analysis /app/src /app/src
COPY --from=builder --chown=analysis:analysis /app/pyproject.toml /app/pyproject.toml

USER analysis
EXPOSE 8100

HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=5 \
  CMD curl -fsS http://127.0.0.1:${ANALYSIS_PORT}/health || exit 1

ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["sh", "-c", "uvicorn src.api:app --host ${ANALYSIS_HOST} --port ${ANALYSIS_PORT}"]
