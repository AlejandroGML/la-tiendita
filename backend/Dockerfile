# Stage 1: Build — install Python dependencies
FROM python:3.14-slim AS builder
WORKDIR /build
COPY backend/ ./
RUN pip install --no-cache-dir .

# Stage 2: Runtime — copy only what's needed
FROM python:3.14-slim
WORKDIR /app
COPY --from=builder /usr/local/lib/python3.14/site-packages /usr/local/lib/python3.14/site-packages
COPY --from=builder /usr/local/bin /usr/local/bin
COPY backend/app/ ./app/
# The startup lifespan runs `alembic upgrade head` against alembic.ini and
# migrations/; without them in the image the upgrade fails silently in the
# try/except and a fresh database never gets its schema.
COPY backend/alembic.ini ./alembic.ini
COPY backend/migrations ./migrations
RUN mkdir -p uploads
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
