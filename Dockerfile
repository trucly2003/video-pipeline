FROM node:22-bookworm-slim

ENV DEBIAN_FRONTEND=noninteractive
WORKDIR /app

# System deps: Python 3.11+, FFmpeg, Chromium libs, git
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 python3-venv python3-pip git ffmpeg curl ca-certificates \
    libnss3 libatk1.0-0 libatk-bridge2.0-0 libcups2 libdrm2 libxkbcommon0 \
    libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libgbm1 libasound2 \
    libpango-1.0-0 libcairo2 fonts-liberation \
    && rm -rf /var/lib/apt/lists/*

# Install Node dependencies
COPY package.json package-lock.json ./
RUN npm ci

# Clone lemo-opuscar and install its Playwright Chromium + Three.js
RUN git clone --depth 1 https://github.com/lemomo-ai/lemo-opuscar.git lemo-opuscar \
    && cd lemo-opuscar \
    && npm install \
    && npx playwright-core install chromium-headless-shell

# Setup Python venv with VieNeu-TTS
RUN python3 -m venv .venv \
    && .venv/bin/pip install --no-cache-dir --upgrade pip \
    && .venv/bin/pip install --no-cache-dir vieneu

# Copy project source
COPY . .

CMD ["npm", "run", "bot:start"]
