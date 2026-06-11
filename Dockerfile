FROM node:20-slim

# Puppeteerが必要とするChromiumの依存ライブラリ
RUN apt-get update && apt-get install -y \
    chromium \
    fonts-ipafont-gothic \
    fonts-wqy-zenhei \
    --no-install-recommends \
    && rm -rf /var/lib/apt/lists/*

# PuppeteerにバンドルのChromiumではなくシステムのChromiumを使わせる
ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium

WORKDIR /app

COPY package.json .
RUN npm install

COPY script.js .

# 保存先ディレクトリ
RUN mkdir -p /app/downloaded_images

CMD ["npm", "start"]
