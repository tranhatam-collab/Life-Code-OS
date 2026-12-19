# Biên nhận tiến độ `DEC15-06` — Staging Cloudflare thật (2026-12-19)

> Phạm vi: các hạng mục `DEC15-06` có thể kiểm chứng từ máy local với quyền Cloudflare hiện có.
> Trạng thái phát hành vẫn **`HOLD`** — tài liệu này chỉ ghi nhận bằng chứng đã đạt, không mở cổng.

## 1. Commit & Deployment đã chốt

| Thành phần | Giá trị |
|---|---|
| Runtime branch | `feat/runtime-trust-core-l1` @ `7268abf` (đã push `origin`) |
| Commit vá lỗi edge-header | `deca834` — chấp nhận `X-Forwarded-Proto`, `X-Real-IP`, `Connection: keep-alive` (đều do Cloudflare edge ghi đè/chèn, đã kiểm chứng bằng echo worker) |
| Staging Worker | `life-code-api-staging` → https://life-code-api-staging.tranhatam.workers.dev |
| Worker Version ID | `f7418438-0b5d-4be4-877b-b9fffb4f2d3f` |
| Staging D1 | `life-code-db-staging` (`59c30968-a3b9-4d7c-9e60-cd3ffe6e85a0`, region APAC) |
| Migrations | **16/16** đã apply remote; `d1_migrations` = 16 bản ghi; 43 bảng sqlite |
| Secrets staging | `OPS_TOKEN`, `MONITOR_KEY` đã `wrangler secret put` (bản local lưu tại `~/.config/life-code-staging-secrets.env`, chmod 600, KHÔNG commit) |
| Cron trigger | `*/5 * * * *` đã gắn trên staging |
| Pages preview | `life-code-os` branch `preview` → https://preview.life-code-os.pages.dev (deployment `e4a3e60b`) |

## 2. Kiểm chứng trực tiếp trên Staging (curl thật)

| Probe | Kết quả |
|---|---|
| `GET /health` | `200` — `release_status: "HOLD"`, mọi gate `BLOCKED` đúng thiết kế |
| `GET /api/v2/methods` | `200` — trả method registry thật (NUM23 `2026.2.0`…) |
| `GET /api/v2/catalog` | `200` |
| `POST /api/v2/auth/login`, `GET /api/v2/auth/sessions` không token | `401` RFC 7807 đúng chuẩn, `release_status: HOLD` |
| Header gate sau vá | Không còn `400 FORWARD_HOST_NOT_ACCEPTED` trên mọi request qua workers.dev |

## 3. Diễn tập D1 Time-Travel Restore (G05) — PASS

1. `wrangler d1 time-travel info` → bookmark `00000001-00000002-00005146-1397067461af6262ecd7892d509c78ef`
2. INSERT marker `DEC15-06-RESTORE-DRILL` vào `ops_principals` → `count = 1`
3. `wrangler d1 time-travel restore --bookmark=…` → thành công
4. Verify: marker `count = 0`, `d1_migrations` vẫn `16` → **restore nguyên vẹn, không mất schema**

## 4. Phát hiện & vá lỗi production-critical trong phiên này

Worker strict header gate chặn **mọi** request đi qua Cloudflare edge vì CF tự chèn/ghi đè:
- `X-Forwarded-Proto: https` (client gửi gì cũng bị CF ghi đè — kiểm chứng bằng echo worker `lc-echo-debug`, đã xóa sau kiểm tra)
- `X-Real-IP` (CF ghi đè = IP kết nối thật)
- `Connection: Keep-Alive` (CF thêm trên mọi request)

Hậu quả nếu không vá: staging/production sau deploy code mới sẽ `400` toàn bộ traffic — kể cả health check. Đã sửa tại `deca834`, test `be-p0-security.test.mjs` cập nhật (X-Forwarded-Proto/X-Real-IP/`Connection: keep-alive` → `200`; `X-Forwarded-Host`, `X-Forwarded-For`, `Connection: Upgrade/TE` vẫn `400`), `npm run test:all` = **180/180 PASS** sau vá.

## 5. Trạng thái cổng `DEC15-06` sau phiên này

| Cổng | Trước | Sau 2026-12-19 |
|---|---|---|
| G01 CI xanh | `PENDING_PUSH` | `BLOCKED_BILLING` — GitHub Actions từ chối chạy: *"account is locked due to a billing issue"* (cần Founder xử lý billing GitHub, không phải lỗi code) |
| G02 Real OIDC | `BLOCKED_OIDC_501` | `BLOCKED_Q15` — chờ Founder chọn IdP (Q15); `IDP_MODE=oidc` đã sẵn sàng nhận `OIDC_ISSUER`/`OIDC_CLIENT_ID` |
| G03 D1 staging thật | `LOCAL_VERIFIED_ONLY` | `PARTIAL_VERIFIED` — D1 thật + migrations + secrets + cron đã chạy; CAS/revoke giữa job cần session thật (phụ thuộc G02) |
| G05 D1 restore | `LOCAL_VERIFIED_ONLY` | `VERIFIED_STAGING` — Time-Travel restore drill PASS trên D1 thật |
| G10 Deployment IDs | `NOT_CHECKED` | `PARTIAL_VERIFIED` — Worker Version `f7418438`, Pages `e4a3e60b`, digest `dist/` 25 tệp; còn rollback drill định kỳ |
| G11 Scanners | `NOT_CHECKED` | `PARTIAL` — Gitleaks `0 leaks` (commit `7268abf`); Semgrep/Trivy + live probe IDOR chờ chạy |
| G12 Firefox/thiết bị | `CHROME_WEBKIT_LOCAL_ONLY` | `CHROME_WEBKIT_FIREFOX_DESKTOP_PASS` — Firefox 162 (playwright v1586) PASS `e2e:browser` 2026-12-19; còn iOS/Android thật + WCAG + D01–D11 |
| RG10/RG13 mở HOLD | `HOLD` | **`HOLD`** — chưa đổi |

## 6. Còn lại để mở `HOLD`

1. **Founder:** xử lý GitHub billing lock (G01), ký Nhóm B `Q1–Q53` đặc biệt **Q15 IdP**, **Q14 pháp nhân** (G04).
2. **Team 1:** cấu hình `OIDC_ISSUER`/`OIDC_CLIENT_ID` thật sau khi có IdP → chạy G02; CAS/cron/revoke trên session thật (G03); Semgrep/Trivy + live probe (G11).
3. **Team 2:** iOS Safari + Android Chrome thật, WCAG 2.2 AA, trace D01–D11 (G12); nối Pages preview ↔ staging API (hiện `lc-v2.js` mặc định trỏ production worker — cần cơ chế `apiBase` theo môi trường).
4. **Lưu ý vận hành:** Worker production `life-code-api` (bản cũ) vẫn chạy song song và `/health` trả `200` — cần quyết định retire hoặc redeploy cùng code `7268abf` trước khi mở pilot.
