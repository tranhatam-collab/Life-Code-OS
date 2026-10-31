# Bắt đầu tại đây — nghiên cứu và kế hoạch sau audit

Cập nhật 30/10/2026, dựa trên audit commit a0a3bd64 ngày 29/10. Tên thư mục giữ mốc audit để nối lịch sử.

1. Đọc [báo cáo thay đổi và giới hạn](RESEARCH_AND_HANDOFF_REPORT.md).
2. Dùng [tổng kế hoạch](MASTER_PLAN.md) để điều phối cùng các bản cũ.
3. Giao việc theo [DEV handoff](execution/DEV_HANDOFF.md) và `execution/WORK_PACKAGES.json`.
4. Backend đọc [13 API L1](backend/API_AND_VERTICAL_SLICE.md), [86 API theo miền](backend/API_DOMAIN_HANDOFF.md), [quy ước nghiệp vụ](backend/DOMAIN_CONTRACT_RULES.md), [Trust Core](backend/TRUST_CORE_AND_CONTAINMENT.md), [dữ liệu](backend/DATA_JOBS_MIGRATION.md).
5. Tri thức đọc [method core](methods/METHOD_CORE_AND_RESEARCH.md), [NUM23](methods/NUM23_SPEC.md), [Bát Cực](methods/BAT_CUC_SPEC.md), [lịch và đo lường](methods/CALENDAR_AND_MEASUREMENT.md).
6. Sản phẩm đọc [report factory](product/REPORT_FACTORY_AND_L1.md), [mẫu A](product/samples/L1_SYNTHETIC_A.md), [mẫu B](product/samples/L1_SYNTHETIC_B.md), [UX](product/UX_CROSS_PLATFORM.md).

Kiểm gói từ repo root với Python có `jsonschema==4.26.0`:

```sh
python3 tools/planning/audit_followup/verify_followup.py
```

Trong delta đã giải nén chưa có checkout cũ, dùng `--portable`; chế độ này bỏ các kiểm tra cần bản nền/runtime và không chứng minh ứng dụng. Không chạy builder để kiểm: builder có thể tái tạo file; verifier mặc định chỉ đọc. `--record`/`--seal` dành cho người đang phát hành lại gói tài liệu, không cần cho reviewer.

Runtime finding vẫn OPEN. Các mẫu và schema là thiết kế synthetic, chưa là sản phẩm được phê duyệt.
