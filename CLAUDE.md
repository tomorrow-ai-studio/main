# AI Video Creator: bộ nhớ dự án

Phòng sản xuất video bằng AI: ý tưởng (TikTok/YouTube, có người duyệt) → kịch bản → nhân vật → bối cảnh → phân cảnh → âm thanh → quay shot → dựng → xuất bản. Kiến trúc: [README.md](README.md).
Người dùng trao đổi bằng **tiếng Việt**; tài liệu, comment và nhãn UI viết tiếng Việt.

## Cấu trúc

| Đường dẫn | Nội dung |
|---|---|
| `README.md` | Kiến trúc tổng thể. File do root sở hữu, cần `sudo` để sửa |
| `infra/helm/` | Chart `studio-infra` (CNPG Postgres, MinIO, Temporal 1.10.0), `studio` (app + LiteLLM), `design-mock`. Values theo môi trường ở `environments/{dev,staging,prod}`. Xem `infra/helm/README.md` |
| `design-system/` | Tokens + CSS + trang preview. Nguồn là `tokens/tokens.json` → chạy `node scripts/build.mjs` để sinh `dist/` (không sửa tay `dist/`). Build sẽ **fail** nếu có cặp màu không đạt WCAG AA |
| `infra/rancher.md` | Chứa mật khẩu admin Rancher dạng văn bản thường. **Không commit, không đọc ra, không dùng để đăng nhập API** (login bằng API bị 403 qua Cloudflare) |
| `infra/local.yaml` | Kubeconfig Rancher (có token). Không commit |

Chưa có code app. Image `ghcr.io/your-org/studio-*` chỉ là placeholder, và máy chưa đăng nhập registry nào.

## Truy cập cluster

- Kubeconfig `infra/local.yaml` trỏ tới `https://rancher.onprem.local`, nhưng **máy này không phân giải được tên đó**. Cách làm: tạo bản sao trong scratchpad, đổi server thành `https://rancher.vodka.bid/k8s/clusters/local` và bỏ `certificate-authority-data` (sửa bằng python/yaml, không dùng sed vì CA nằm trên nhiều dòng). Không sửa file gốc.
- Cluster k3s v1.36, runtime cri-o, gồm `server-1` (control-plane, 192.168.100.18), `big-pc` (**chính là máy này**, chạy k3s-agent) và `lab-pc`.
- `kubectl` trên máy là symlink tới `k3s`; các cảnh báo `permission denied` về `/etc/rancher/k3s/config.yaml` là vô hại, lọc bỏ khi đọc output.
- Máy chưa cài `helm`; tải binary về scratchpad để dùng. Không có docker, dùng **podman** (cả buildah).

## Expose ra internet

- Domain công khai `*.vodka.bid` đi qua **Cloudflare Tunnel**: ingress class `cloudflare-tunnel` (controller strrl, tunnel `k3s-home`). Controller tự tạo và xoá CNAME/TXT khi đổi host. TLS do Cloudflare lo ở edge, ingress không khai báo `tls`. Backend phải trỏ bằng **số port**. Thêm annotation `cloudflare-tunnel-ingress-controller.strrl.dev/disable-chunked-encoding: "true"` cho giống các app khác.
- **Host chỉ được một cấp**: Universal SSL chỉ phủ `*.vodka.bid`. Tên hai cấp như `x.aivideocreator.vodka.bid` bị lỗi bắt tay TLS, còn Chrome 159+ tự nâng cấp HTTP lên HTTPS nên chế độ HTTP-only cũng không dùng được. Quy ước đặt tên: `<dịch vụ>-aivideocreator.vodka.bid`. Người dùng đã quyết định không mua Advanced Certificate Manager.
- Cluster **không có ClusterIssuer** (có cert-manager v1.21 nhưng chưa cấu hình). Traefik chỉ phục vụ host nội bộ `*.onprem.local`.

## Đang chạy

- **Trang mock design system:** https://mock-aivideocreator.vodka.bid, release `design-mock` trong namespace `studio-mock`, chế độ ConfigMap (không cần registry). Cập nhật bằng `infra/helm/scripts/deploy-mock.sh` (cần `KUBECONFIG` và `helm` trong PATH).

## Việc còn mở

- Values của `studio` / `studio-infra` vẫn dùng `className: traefik`, `clusterIssuer: letsencrypt-prod` và host `studio-dev.vodka.bid`… Trước khi deploy phải chuyển sang `cloudflare-tunnel`, tắt `tls` và đặt host theo quy ước `-aivideocreator.vodka.bid`.
- `fleet.yaml` trỏ chart bằng đường dẫn tương đối ra ngoài bundle (`../../../charts/...`). Fleet chưa xác nhận hỗ trợ cách này, cần thử trên cluster.
- MinIO và LiteLLM đang dùng tag image không cố định; cần ghim tag trước khi lên prod.
- Design system chưa có React wrapper và chưa chọn bộ icon (gợi ý Lucide).
