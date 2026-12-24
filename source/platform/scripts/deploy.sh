#!/usr/bin/env bash
# Deploy toàn bộ Studio vào một namespace: hạ tầng → 3 module → cổng vào.
#   TAG=0.1.0 ./platform/scripts/deploy.sh            # https://virture-studio.vodka.bid
# Yêu cầu: helm, kubectl (KUBECONFIG trỏ cluster), đã chạy create-secrets.sh, image đã đẩy lên ghcr.io/tomorrow-ai-studio.
set -euo pipefail
cd "$(dirname "$0")/../.."
NS="${NS:-virture-studio}"
HOST="${HOST:-virture-studio.vodka.bid}"
TAG="${TAG:-0.1.0}"
CNPG="${CNPG:-true}"   # false nếu cluster đã có CloudNativePG operator

for c in platform/helm/infra platform/helm/edge modules/ideas/helm modules/projects/helm modules/ai/helm; do helm dependency update "$c" >/dev/null; done

if [[ "$CNPG" == true ]]; then
  # Operator cài riêng trước để CRD Cluster có sẵn cho các chart sau
  helm repo add cnpg https://cloudnative-pg.github.io/charts >/dev/null 2>&1 || true
  helm upgrade --install cnpg cnpg/cloudnative-pg --version 0.24.0 -n cnpg-system --create-namespace --wait
fi
helm upgrade --install platform-infra platform/helm/infra -n "$NS" --create-namespace --set cnpg.enabled=false --wait --timeout 15m
for m in ideas projects ai; do
  helm upgrade --install "scs-$m" "modules/$m/helm" -n "$NS" \
    --set image.tag="$TAG" --set web.tag="$TAG" --set publicUrl="https://$HOST" --wait --timeout 10m
done
helm upgrade --install platform-edge platform/helm/edge -n "$NS" --set host="$HOST" --set shell.tag="$TAG" --wait
echo "=> https://$HOST"
