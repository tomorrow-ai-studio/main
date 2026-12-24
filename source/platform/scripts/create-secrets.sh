#!/usr/bin/env bash
# Tạo Secret cho virture-studio. Chạy một lần (hoặc khi xoay khoá). Không commit giá trị.
#   GITHUB_CLIENT_ID=… GITHUB_CLIENT_SECRET=… ./platform/scripts/create-secrets.sh
# Key provider AI (Anthropic/OpenAI/Gemini) KHÔNG đặt ở đây: nhập trên UI AI → Provider, ai-api ghi vào Secret ai-provider-keys.
# Client ID/secret YouTube, TikTok cũng nhập trên UI Dự án → Cài đặt → Tài khoản đăng bài (mã hoá bằng ACCOUNTS_KEY).
set -euo pipefail
NS="${NS:-virture-studio}"
rand() { openssl rand -base64 "${1:-32}" | tr -d '\r\n'; }
kubectl get ns "$NS" >/dev/null 2>&1 || kubectl create ns "$NS"
apply() { kubectl -n "$NS" create secret generic "$1" "${@:2}" --dry-run=client -o yaml | kubectl apply -f -; }
exists() { kubectl -n "$NS" get secret "$1" >/dev/null 2>&1; }

MINIO_USER=studio-root
exists minio-root || apply minio-root --from-literal=rootUser="$MINIO_USER" --from-literal=rootPassword="$(rand 24)"

# Mỗi module một access key MinIO chỉ có quyền trên bucket của mình (users trong chart infra đọc các Secret này)
for m in ideas projects ai; do
  if ! exists "$m-env"; then
    extra=()
    [[ $m == projects ]] && extra+=(--from-literal=ACCOUNTS_KEY="$(rand 32)")
    [[ $m == ai ]] && extra+=(--from-literal=LITELLM_KEY="sk-$(rand 24 | tr -dc 'a-zA-Z0-9')")
    [[ $m == ideas && -n "${YOUTUBE_API_KEY:-}" ]] && extra+=(--from-literal=YOUTUBE_API_KEY="$YOUTUBE_API_KEY")
    apply "$m-env" --from-literal=S3_ACCESS_KEY="$m-svc" --from-literal=S3_SECRET_KEY="$(rand 24 | tr -dc 'a-zA-Z0-9')" "${extra[@]}"
  fi
done

: "${GITHUB_CLIENT_ID:?cần OAuth app GitHub cho oauth2-proxy (callback https://virture-studio.vodka.bid/oauth2/callback)}"
apply oauth2-proxy --from-literal=client-id="$GITHUB_CLIENT_ID" --from-literal=client-secret="${GITHUB_CLIENT_SECRET:?}" \
  --from-literal=cookie-secret="$(openssl rand -hex 16 | tr -d '\r\n')"
echo "Secrets OK trong namespace $NS"
