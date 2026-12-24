# docker build -t ghcr.io/tomorrow-ai-studio/studio-render-runner:0.1.0 modules/ai/render-runner
FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends \
      chromium fonts-noto fonts-noto-cjk fonts-noto-color-emoji ffmpeg ca-certificates \
    && rm -rf /var/lib/apt/lists/*
ENV REMOTION_CHROME_EXECUTABLE=/usr/bin/chromium
WORKDIR /runner
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY run.mjs ./
COPY project ./project
RUN chown -R 1000:1000 /runner
USER 1000
CMD ["node", "run.mjs"]
