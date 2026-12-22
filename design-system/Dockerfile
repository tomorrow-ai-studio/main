# Trang mock / preview của Studio design system - static site trên nginx (không chạy bằng root)
FROM docker.io/nginxinc/nginx-unprivileged:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY index.html /usr/share/nginx/html/index.html
COPY dist/ /usr/share/nginx/html/dist/
COPY css/ /usr/share/nginx/html/css/
EXPOSE 8080
