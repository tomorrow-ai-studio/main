# Build từ thư mục source/: docker build -f modules/ideas/server/Dockerfile .
# Một image cho api, worker, migrate; Helm chọn lệnh npm run start:*.
FROM node:22-bookworm-slim
WORKDIR /app
COPY . .
RUN npm ci --no-audit --no-fund && npm cache clean --force
ENV NODE_ENV=production
WORKDIR /app/modules/ideas/server
USER node
EXPOSE 8080
CMD ["npm", "run", "start:api"]
