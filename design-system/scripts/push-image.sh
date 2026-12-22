#!/usr/bin/env bash
# Build + push image trang mock. Cần đăng nhập registry trước: podman login ghcr.io
#   IMAGE=ghcr.io/<org>/studio-design-mock:0.1.0 ./scripts/push-image.sh
set -euo pipefail
cd "$(dirname "$0")/.."
: "${IMAGE:?Đặt IMAGE=registry/repo:tag}"
node scripts/build.mjs
podman build --platform linux/amd64 -t "$IMAGE" .
podman push "$IMAGE"
