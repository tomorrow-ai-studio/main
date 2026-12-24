# Build từ thư mục source/: docker build -f modules/projects/web/Dockerfile .
FROM node:22-alpine AS build
WORKDIR /src
COPY . .
RUN npm ci --no-audit --no-fund && npm run build -w @studio/projects-web

FROM nginx:1.27-alpine
COPY modules/projects/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /src/modules/projects/web/dist /usr/share/nginx/html
EXPOSE 8080
