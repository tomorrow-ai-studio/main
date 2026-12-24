# Build từ thư mục source/: docker build -f modules/ideas/web/Dockerfile .
FROM node:22-alpine AS build
WORKDIR /src
COPY . .
RUN npm ci --no-audit --no-fund && npm run build -w @studio/ideas-web

FROM nginx:1.27-alpine
COPY modules/ideas/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /src/modules/ideas/web/dist /usr/share/nginx/html
EXPOSE 8080
