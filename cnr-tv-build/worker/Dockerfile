FROM node:22-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg fonts-dejavu-core ca-certificates tzdata && rm -rf /var/lib/apt/lists/* && mkdir -p /data /app/assets
COPY worker/package.json ./package.json
RUN npm install --omit=dev
COPY worker/worker.mjs ./
VOLUME ["/data"]
CMD ["node","worker.mjs"]
