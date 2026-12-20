# VoiceTriage Production Dockerfile
# Multi-stage / Hardened container for 24/7 cloud execution (Railway / Render / Fly.io)

FROM python:3.10-slim

# Prevent Python from buffering stdout/stderr and writing .pyc files
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PORT=5000 \
    LLM_MODE=fallback

WORKDIR /app

# Install minimal OS dependencies for audio decoding and container health monitoring
RUN apt-get update && apt-get install -y --no-install-recommends \
    libsndfile1 \
    ffmpeg \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Install python dependencies
COPY requirements-prod.txt requirements.txt ./
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r requirements-prod.txt

# Create non-root application user for container security
RUN useradd -m -u 1000 appuser && \
    mkdir -p /app/output /app/audio && \
    chown -R appuser:appuser /app

# Copy application source code
COPY --chown=appuser:appuser . .

USER appuser

EXPOSE 5000

# Container Healthcheck targeting the DB & pipeline health endpoint
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD curl -f http://127.0.0.1:${PORT:-5000}/api/health || exit 1

# Launch production WSGI server with Gunicorn (2 workers + 2 threads per worker)
CMD ["sh", "-c", "gunicorn wsgi:app --bind 0.0.0.0:${PORT:-5000} --workers 2 --threads 2 --timeout 120 --access-logfile - --error-logfile -"]
