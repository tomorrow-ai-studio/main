# Build từ thư mục source/: docker build -f modules/ai/server/Dockerfile .
# Một image cho api, worker, render-dispatcher, migrate; Helm chọn lệnh npm run start:*.
FROM node:22-bookworm-slim
WORKDIR /app
COPY . .
RUN npm ci --no-audit --no-fund && npm cache clean --force
ENV NODE_ENV=production
WORKDIR /app/modules/ai/server
USER node
EXPOSE 8080
CMD ["npm", "run", "start:api"]
