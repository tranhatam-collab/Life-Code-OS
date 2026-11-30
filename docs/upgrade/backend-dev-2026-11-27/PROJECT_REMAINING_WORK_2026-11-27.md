# Life Code OS — Toàn bộ công việc còn lại theo tổng kế hoạch, 27/11/2026

**HOLD.** Bản thống kê hợp nhất kế hoạch r3, sổ phạm vi và board backend. Số đếm theo từng danh mục có phần giao nhau. Các bản ghi thiếu biên nhận nghiệm thu vẫn phải đối chiếu với ứng viên khi nhận việc.

## Mẫu số để điều phối

| Danh mục | Tổng | Việc còn lại và giới hạn |
| --- | --- | --- |
| Backlog lịch sử | 316 | 296 NOT_STARTED và 20 PROPOSED_NOT_DISPATCHED trong sổ. 316/316 có execution evidence NOT_CHECKED tại sổ này. Nhãn lịch sử chưa phản ánh code đã viết. |
| Gói thực thi AF | 28 | 28 gói qua 5 wave. Chưa có sổ nghiệm thu hiện hành theo từng AF. Dùng danh sách dưới đây để đối chiếu và giao việc. |
| Gói backend BE | 10 | 10 OPEN, gồm 4 P0 và 6 P1. Chưa gán người thực hiện hay reviewer. Đây là nhóm bàn giao chi tiết giao nhau với AF. |
| API | 99 | 25 Level 1 và 74 mở rộng. Board ghi 93 IMPLEMENTED_LOCAL và 6 WAITING_PROVIDER. Chưa có xác nhận nghiệm thu theo từng API trên provider. |
| Quyết định | 53 | 39 chờ Founder và review chuyên môn. 14 nằm dưới 5 khóa định hướng chặng 1–2. |
| Audit ledger | 26 | 17 mở trên ứng viên cũ, 3 chờ adapter, 5 không áp dụng runtime và 1 ghi đóng ở worktree. Giữ nguyên phạm vi của từng trạng thái. |
| Integration work order | 20 | 20 đề xuất chưa giao, đã nằm trong 316 bản ghi. |
| Trace yêu cầu | 316 | 149 có liên kết trực tiếp bảo toàn, 167 chờ rà soát ngữ nghĩa. |
| Danh mục kiến thức | 62 | 62 gói phương pháp, catalog chưa đánh dấu phương pháp nào production released. |
| Danh mục sản phẩm | 28 | 28 sản phẩm, 69 màn hình, 9 cấp báo cáo. Nghiệm thu theo hợp đồng và nhóm người dùng của từng sản phẩm. |
| Gate phát hành | 12 | 12 gate sản phẩm ánh xạ 14 gate FPOS. Chưa có quyết định phát hành hiện hành. |

## Bằng chứng runtime

Repo tranhatam-collab/Life-Code-OS. Kế hoạch tại 3b2c8a935edaf3761fbd815ba0af95e8a5c38f9f, runtime tại 031f7e0fdc84721dd828ebd390343bf2b6b8ab5d cộng worktree chưa commit. Chạy lại node --test workers/life-code-api/tests/*.test.mjs trên snapshot tạm, 41 đạt, 0 lỗi, 0 skip, exit 0. Worker handler chạy qua SQLite trong bộ nhớ. Hash manifest: fb4f2683f6f30afde3175cb16fae178d46855805013bb82c1b5bd953974d221c. Kết quả áp dụng cho snapshot này. Worker/D1 provider, IdP thật, CI trên đúng ứng viên, staging và restore provider chưa được tái kiểm. [Log](independent-evidence/project-inventory/tests.txt) · [Hash từng tệp](independent-evidence/project-inventory/runtime.sha256)

## Đường găng

1. Tech Lead gán owner và reviewer, khóa ứng viên và truy xuất ca test theo ID. Security ưu tiên BE-02, BE-03, BE-06 và BE-08. Kiểm xác thực thật, quyền trước khi phát lại, quyền và lease lúc commit, xóa/restore theo từng kho.

2. Backend + Data đối chiếu CAS, schema và migration trên D1. Kiểm hành vi khi ghi dở, chạy trùng, revoke và xung đột. Hiện có scheduled handler và code xóa artifact trong bảng local. Các thao tác dựa trên db.raw cần bằng chứng trên binding D1 đã chọn.

3. Method, Report và Frontend nghiệm thu A/B theo oracle, kiểm provenance và giới hạn nội dung. Chạy đủ 14 mục, sửa và so hai phiên bản, tối đa ba hành động. Kiểm web/PWA trên điện thoại và desktop, accessibility, export và quyền tải.

4. QA/SRE kiểm 25 API Level 1 bằng request/response thật theo OpenAPI và 12 demo D01–D12. Chuẩn bị CI, staging, kiểm tải, rollback và khôi phục trên cùng ứng viên.

5. API Lead hoàn tất 74 API theo lượt A–D. Product mở rộng Level 2–9, Practice, Family, Organization, Academy, lãnh thổ/licensing, thanh toán và support theo từng gate. Sáu API thương mại chờ merchant sandbox và chính sách tiền tệ để tích hợp.

6. Founder và các vai trò phụ trách chốt 39 quyết định còn thiếu, đối chiếu nguồn/quyền, thương mại, vận hành và phê duyệt từng môi trường. Chỉ đóng gate có biên nhận.

## 28 gói điều phối theo Wave

| Wave | Số gói | Phạm vi |
| --- | --- | --- |
| 0 · Nền tảng | 3 | AF-01, AF-10, AF-28 |
| 1 · Containment | 5 | AF-02, AF-03, AF-04, AF-05, AF-06 |
| 2 · Trust, dữ liệu, phương pháp | 8 | AF-07, AF-08, AF-09, AF-11, AF-12, AF-13, AF-14, AF-15 |
| 3 · Báo cáo, UX và E2E | 6 | AF-16, AF-17, AF-18, AF-19, AF-20, AF-21 |
| 4 · Mở rộng | 6 | AF-22, AF-23, AF-24, AF-25, AF-26, AF-27 |

| Gói | Việc | Chủ trì | Đợi gói | Nghiệm thu từ kế hoạch |
| --- | --- | --- | --- | --- |
| AF-01 | Chốt candidate và audit trace | Tech Lead + QA |  | Full SHA/tree và mọi nguồn có hash; intake lịch sử không đổi |
| AF-02 | Session digest-only và legacy cutover | Security + Backend | AF-01 | raw token pass; stored digest/invalid expiry fail; denied requests zero writes |
| AF-03 | Intake có quyền và profile version | Backend + Data | AF-02 | anonymous/invalid bearer zero persistence; omitted khác null; CAS conflict không mất dữ liệu |
| AF-04 | Cách ly LCI/timeline legacy | Backend + Method reviewer | AF-01 | legacy default disabled; client score không tạo personal analysis |
| AF-05 | Public artifact allowlist | Frontend + Security | AF-01 | marker ngoài manifest không lọt; asset links hoạt động |
| AF-06 | Deployment gates và rollback | DevOps + Reviewer | AF-02, AF-03, AF-04, AF-05 | dispatch sai ref/SHA/digest không tới deploy; Pages/Worker receipts riêng |
| AF-07 | IdP và Trust Core | Backend + Security | AF-02 | issuer/audience/session/tenant/subject/purpose được resolve ở server |
| AF-08 | Mô hình dữ liệu và migration rehearsal | Data + QA | AF-03, AF-07 | source valid=migrated+quarantine+excluded; restore không hồi sinh dữ liệu đã xóa |
| AF-09 | Registry method và runtime schema | Method Engineer + QA | AF-04, AF-07 | constructor/toString/__proto__/array/99:99/unknown fields bị từ chối |
| AF-10 | Nguồn và variant NUM23 | Method Council + Native reviewer | AF-01 | 23 component phân biệt value/root/path; source chưa đọc không được approve |
| AF-11 | Adapter NUM23 mới | Method Engineer | AF-09, AF-10 | hai oracle số tay khớp; Y/missing names/biên tuổi không tự điền |
| AF-12 | Bát Cực base/0/5/tổ hợp | Method Council + Backend | AF-09 | 100 cặp digit phân loại đúng; bridges không sửa coverage; no unsupported intensity |
| AF-13 | API lát cắt L1 (25 theo r3) | Backend + Frontend + QA | AF-07, AF-08, AF-09 | request/response/errors/idempotency và semantic constraints được kiểm trên adapter thật |
| AF-14 | Queue DAG/cancel/retry/cache | Backend + SRE | AF-08, AF-13 | duplicate effects=0; cancel/revoke/freeze chặn late publish; no cross-subject cache |
| AF-15 | Provenance và HNH rules | Knowledge + AI + QA | AF-10, AF-13 | mọi personal statement có claim refs; no independent evidence double count |
| AF-16 | Report L1 14 mục | Report + Method reviewer | AF-11, AF-14, AF-15 | 14 sections; 0 unsupported numbers; different inputs change dependent text; ≤3 actions |
| AF-17 | UI responsive L1 | UX + Frontend + A11y | AF-13, AF-16 | complete/error/partial/revoked/version conflict đều dùng được bằng bàn phím |
| AF-18 | Revision và semantic diff | Backend + Frontend | AF-16, AF-17 | report cũ bất biến; field đổi chỉ cập nhật phần phụ thuộc; quyền hai bản rechecked |
| AF-19 | Exports và quyền tải | Report + Security | AF-16 | cùng content tree; arbitrary fetch blocked; grant revoke ngừng tải |
| AF-20 | Xóa, restore và offline | Privacy + SRE + Frontend | AF-08, AF-14, AF-19 | cache/vector/object/queue covered; restore áp tombstones; offline limitation rõ |
| AF-21 | Demos E2E và performance | QA + SRE | AF-06, AF-17, AF-18, AF-19, AF-20 | same candidate; wrong-owner negatives; p95/cost measured with stated load |
| AF-22 | API còn lại và hợp đồng miền | API owners | AF-13 | mọi operation có owner/action/resource; SDK generation chỉ cho contract được review |
| AF-23 | L2–L9 và 62 method research | Method Council + Report | AF-16 | từng method qua source-to-report; level chưa đủ dữ liệu không được đánh generated |
| AF-24 | Practice/Family/Organization | Product + Privacy | AF-07, AF-20 | revoke người thứ2 ngừng mọi derivative share; không hiring score |
| AF-25 | Academy và licensing | Education + Legal reviewer | AF-10, AF-23 | học liệu có quyền; certificate scope/expiry/revoke; country approval riêng |
| AF-26 | Commerce và unit economics | Product + Finance + Backend | AF-07, AF-21 | signed webhook/dedupe/reconcile; no currency coercion; entitlement server-owned |
| AF-27 | Support và pilot acceptance | Support + Product + QA | AF-21 | user sửa/xóa dễ dùng; blockers có owner; review không đổi thành release approval |
| AF-28 | Artifact distribution và preservation | Tech Lead | AF-01 | old source hashes intact; no recursive ZIP growth; new candidate receipt after commit |

## 10 gói backend đang mở

| Gói | Ưu tiên | Vai trò | Việc nghiệm thu tiếp |
| --- | --- | --- | --- |
| BE-01 | P1 | Tech Lead + QA | Biên nhận ứng viên và D1 rehearsal với dữ liệu legacy có sẵn. |
| BE-02 | P0 | Backend Identity | Từ chối cấu hình không được hỗ trợ. Xác minh IdP và tiêu thụ state có điều kiện. |
| BE-03 | P0 | Backend Policy | Kiểm quyền trước replay. Ràng buộc idempotency theo actor, tài nguyên và mục đích. |
| BE-04 | P1 | Backend Data | Commit profile/head nguyên tử, tương thích If-Match và kiểm lỗi giữa giao dịch. |
| BE-05 | P1 | Method Engineer | Oracle A/B chính xác theo thành phần và nguồn đã review. |
| BE-06 | P0 | Backend Jobs + SRE | Consumer, xác định consent đúng mục đích, commit có ràng buộc lease và quyền. |
| BE-07 | P1 | Backend Report + Product | Kiểm nội dung A/B, provenance lưu bền vững và bỏ confidence thiếu căn cứ. |
| BE-08 | P0 | Data + Privacy + SRE | Xóa và kiểm lại toàn inventory. Receipt, retry, chạy đồng thời và provider restore. |
| BE-09 | P1 | QA + SRE | Dùng status và payload thật theo OpenAPI cho 25 ID tại staging. |
| BE-10 | P1 | Chủ trì từng miền | Rà migration 013 và adapter mới. Hoàn tất hợp đồng và handler theo từng ID. Thay số finding gán sẵn bằng trạng thái có nguồn. Phân xử ca BE-10 waves smoke 401/200 theo chính sách truy cập và hợp đồng trước khi đóng. |

## 99 API theo operation ID

BA/Backend dùng hợp đồng gốc và đối chiếu từng route. Các nhãn local sao từ board. Trạng thái chờ provider tập trung ở thương mại. Ngoài L1, lần lượt A 13, B 21, C 18, D 22.

| API | HTTP | Route | Gói | Lượt | Trạng thái board |
| --- | --- | --- | --- | --- | --- |
| health | GET | /health | BE-01 | L1 | IMPLEMENTED_LOCAL |
| catalog | GET | /catalog | BE-10 | A | IMPLEMENTED_LOCAL |
| methods | GET | /methods | BE-05 | L1 | IMPLEMENTED_LOCAL |
| methodDetail | GET | /methods/{methodId} | BE-10 | A | IMPLEMENTED_LOCAL |
| login | GET | /auth/login | BE-02 | L1 | IMPLEMENTED_LOCAL |
| authCallback | GET | /auth/callback | BE-02 | L1 | IMPLEMENTED_LOCAL |
| logout | POST | /auth/logout | BE-02 | L1 | IMPLEMENTED_LOCAL |
| subjects | GET | /subjects | BE-03 | L1 | IMPLEMENTED_LOCAL |
| createSubject | POST | /subjects | BE-03 | L1 | IMPLEMENTED_LOCAL |
| subject | GET | /subjects/{subjectId} | BE-10 | A | IMPLEMENTED_LOCAL |
| overview | GET | /subjects/{subjectId}/overview | BE-10 | A | IMPLEMENTED_LOCAL |
| newProfileVersion | POST | /subjects/{subjectId}/profile-versions | BE-04 | L1 | IMPLEMENTED_LOCAL |
| profileVersion | GET | /subjects/{subjectId}/profile-versions/{versionId} | BE-04 | L1 | IMPLEMENTED_LOCAL |
| newHypothesis | POST | /subjects/{subjectId}/hypotheses | BE-04 | L1 | IMPLEMENTED_LOCAL |
| listHypotheses | GET | /subjects/{subjectId}/hypotheses | BE-04 | L1 | IMPLEMENTED_LOCAL |
| consents | GET | /subjects/{subjectId}/consents | BE-03 | L1 | IMPLEMENTED_LOCAL |
| consentDecision | POST | /subjects/{subjectId}/consents | BE-03 | L1 | IMPLEMENTED_LOCAL |
| grants | GET | /subjects/{subjectId}/grants | BE-10 | A | IMPLEMENTED_LOCAL |
| grant | POST | /subjects/{subjectId}/grants | BE-10 | A | IMPLEMENTED_LOCAL |
| revokeGrant | DELETE | /grants/{grantId} | BE-03 | L1 | IMPLEMENTED_LOCAL |
| observations | GET | /subjects/{subjectId}/observations | BE-10 | A | IMPLEMENTED_LOCAL |
| observation | POST | /subjects/{subjectId}/observations | BE-10 | A | IMPLEMENTED_LOCAL |
| questionnaireResponse | POST | /subjects/{subjectId}/questionnaire-responses | BE-10 | A | IMPLEMENTED_LOCAL |
| createPlan | POST | /subjects/{subjectId}/plans | BE-07 | L1 | IMPLEMENTED_LOCAL |
| plans | GET | /subjects/{subjectId}/plans | BE-10 | A | IMPLEMENTED_LOCAL |
| checkin | POST | /actions/{actionId}/check-ins | BE-07 | L1 | IMPLEMENTED_LOCAL |
| timeline | GET | /subjects/{subjectId}/timeline | BE-10 | A | IMPLEMENTED_LOCAL |
| analyze | POST | /analysis-runs | BE-06 | L1 | IMPLEMENTED_LOCAL |
| analysisStatus | GET | /analysis-runs/{runId} | BE-06 | L1 | IMPLEMENTED_LOCAL |
| cancelAnalysis | POST | /analysis-runs/{runId}/cancel | BE-06 | L1 | IMPLEMENTED_LOCAL |
| analysisResults | GET | /analysis-runs/{runId}/results | BE-06 | L1 | IMPLEMENTED_LOCAL |
| methodResult | GET | /results/{resultId} | BE-10 | B | IMPLEMENTED_LOCAL |
| createReport | POST | /reports | BE-07 | L1 | IMPLEMENTED_LOCAL |
| reports | GET | /subjects/{subjectId}/reports | BE-10 | B | IMPLEMENTED_LOCAL |
| report | GET | /reports/{reportId} | BE-07 | L1 | IMPLEMENTED_LOCAL |
| reportRevisions | GET | /reports/{reportId}/revisions | BE-10 | B | IMPLEMENTED_LOCAL |
| review | POST | /reports/{reportId}/reviews | BE-10 | B | IMPLEMENTED_LOCAL |
| publish | POST | /reports/{reportId}/publish | BE-10 | B | IMPLEMENTED_LOCAL |
| exportReport | POST | /reports/{reportId}/exports | BE-10 | B | IMPLEMENTED_LOCAL |
| downloadArtifact | GET | /artifacts/{artifactId}/download | BE-10 | B | IMPLEMENTED_LOCAL |
| order | POST | /orders | BE-10 | D | WAITING_PROVIDER |
| orderStatus | GET | /orders/{orderId} | BE-10 | D | WAITING_PROVIDER |
| checkout | POST | /orders/{orderId}/checkout | BE-10 | D | WAITING_PROVIDER |
| requestRefund | POST | /orders/{orderId}/refund-requests | BE-10 | D | WAITING_PROVIDER |
| paymentWebhook | POST | /webhooks/payments/{providerId} | BE-10 | D | WAITING_PROVIDER |
| entitlements | GET | /entitlements | BE-10 | D | WAITING_PROVIDER |
| ticket | POST | /support/tickets | BE-10 | D | IMPLEMENTED_LOCAL |
| ticketStatus | GET | /support/tickets/{ticketId} | BE-10 | D | IMPLEMENTED_LOCAL |
| privacyExport | POST | /subjects/{subjectId}/data-exports | BE-10 | B | IMPLEMENTED_LOCAL |
| deleteSubject | POST | /subjects/{subjectId}/deletion-jobs | BE-08 | L1 | IMPLEMENTED_LOCAL |
| deletionStatus | GET | /deletion-jobs/{jobId} | BE-08 | L1 | IMPLEMENTED_LOCAL |
| jobStatus | GET | /jobs/{jobId} | BE-10 | B | IMPLEMENTED_LOCAL |
| newAutomation | POST | /automations | BE-10 | D | IMPLEMENTED_LOCAL |
| stopAutomation | DELETE | /automations/{automationId} | BE-10 | D | IMPLEMENTED_LOCAL |
| cases | GET | /practice/cases | BE-10 | D | IMPLEMENTED_LOCAL |
| caseDetail | GET | /practice/cases/{caseId} | BE-10 | D | IMPLEMENTED_LOCAL |
| courses | GET | /academy/courses | BE-10 | D | IMPLEMENTED_LOCAL |
| assignment | POST | /academy/assignments | BE-10 | D | IMPLEMENTED_LOCAL |
| verifyCertificate | GET | /certificates/{certificateId} | BE-10 | D | IMPLEMENTED_LOCAL |
| organizationOverview | GET | /organizations/{organizationId}/overview | BE-10 | D | IMPLEMENTED_LOCAL |
| partner | GET | /partners/{partnerId} | BE-10 | D | IMPLEMENTED_LOCAL |
| methodReleaseDraft | POST | /admin/method-releases | BE-10 | C | IMPLEMENTED_LOCAL |
| countryPackReview | POST | /admin/country-packs | BE-10 | D | IMPLEMENTED_LOCAL |
| quality | GET | /admin/quality | BE-10 | C | IMPLEMENTED_LOCAL |
| operations | GET | /admin/operations | BE-10 | C | IMPLEMENTED_LOCAL |
| compareRuns | POST | /analysis-runs/compare | BE-10 | B | IMPLEMENTED_LOCAL |
| previewMethod | POST | /methods/{methodId}/preview | BE-10 | C | IMPLEMENTED_LOCAL |
| methodDependencies | GET | /methods/{methodId}/dependencies | BE-10 | C | IMPLEMENTED_LOCAL |
| methodTestVectors | GET | /methods/{methodId}/test-vectors | BE-10 | C | IMPLEMENTED_LOCAL |
| resolveHypotheses | POST | /subjects/{subjectId}/hypotheses/resolve | BE-10 | A | IMPLEMENTED_LOCAL |
| runTrace | GET | /analysis-runs/{runId}/trace | BE-10 | B | IMPLEMENTED_LOCAL |
| runDependencies | GET | /analysis-runs/{runId}/dependencies | BE-10 | B | IMPLEMENTED_LOCAL |
| claimProvenance | GET | /claims/{claimId}/provenance | BE-10 | B | IMPLEMENTED_LOCAL |
| reviewReportV2 | POST | /reports/{reportId}/review | BE-10 | B | IMPLEMENTED_LOCAL |
| withdrawReportV2 | POST | /reports/{reportId}/withdraw | BE-10 | B | IMPLEMENTED_LOCAL |
| reportDiff | GET | /reports/{reportId}/diff/{previousId} | BE-07 | L1 | IMPLEMENTED_LOCAL |
| newDeletionV2 | POST | /privacy/deletion-requests | BE-10 | B | IMPLEMENTED_LOCAL |
| deletionStatusV2 | GET | /privacy/deletion-requests/{requestId} | BE-10 | B | IMPLEMENTED_LOCAL |
| countryEligibility | GET | /country-packs/{countryId}/eligibility | BE-10 | D | IMPLEMENTED_LOCAL |
| releaseImpact | GET | /operations/method-releases/{releaseId}/impact | BE-10 | C | IMPLEMENTED_LOCAL |
| freezeMethod | POST | /operations/method-releases/{releaseId}/freeze | BE-10 | C | IMPLEMENTED_LOCAL |
| resonanceSummaryV2 | GET | /subjects/{subjectId}/resonance/summary | BE-10 | C | IMPLEMENTED_LOCAL |
| syncOfflineBatch | POST | /subjects/{subjectId}/offline-batches | BE-10 | B | IMPLEMENTED_LOCAL |
| computeNumerologyFull | POST | /numbers/numerology-full | BE-10 | C | IMPLEMENTED_LOCAL |
| computeBatCuc | POST | /numbers/bat-cuc | BE-10 | C | IMPLEMENTED_LOCAL |
| computePsychomatrix | POST | /numbers/psychomatrix | BE-10 | C | IMPLEMENTED_LOCAL |
| compareNumberAssets | POST | /numbers/compare | BE-10 | C | IMPLEMENTED_LOCAL |
| compareNameVariants | POST | /names/compare | BE-10 | C | IMPLEMENTED_LOCAL |
| composeLifetime | POST | /lifetime/compose | BE-10 | C | IMPLEMENTED_LOCAL |
| createAnalysisBundle | POST | /analysis-bundles | BE-10 | B | IMPLEMENTED_LOCAL |
| getAnalysisBundle | GET | /analysis-bundles/{bundle_id} | BE-10 | B | IMPLEMENTED_LOCAL |
| cancelAnalysisBundle | POST | /analysis-bundles/{bundle_id}/cancel | BE-10 | B | IMPLEMENTED_LOCAL |
| getMethodSourceConflicts | GET | /methods/{method_id}/source-conflicts | BE-10 | C | IMPLEMENTED_LOCAL |
| getBatCucTable | GET | /numbers/bat-cuc/table | BE-10 | C | IMPLEMENTED_LOCAL |
| getLifeDomains | GET | /lifetime/domains | BE-10 | A | IMPLEMENTED_LOCAL |
| getScopedProductEligibility | GET | /products/{product_id}/eligibility | BE-10 | D | IMPLEMENTED_LOCAL |
| createKnowledgeLegacyTransfer | POST | /legacy-transfers | BE-10 | D | IMPLEMENTED_LOCAL |
| getTerritoryReleaseGates | GET | /territories/{territory_id}/release-gates | BE-10 | D | IMPLEMENTED_LOCAL |
| getMethodVersionHistory | GET | /methods/{method_id}/versions | BE-10 | C | IMPLEMENTED_LOCAL |

## 316 công việc theo workstream

| Workstream | Số việc |
| --- | --- |
| P0 | 10 |
| GOV | 20 |
| TRUST | 11 |
| DATA | 13 |
| METHOD | 11 |
| WEB | 13 |
| API | 14 |
| AI | 21 |
| REPORT | 11 |
| COMMERCE | 10 |
| OPS | 19 |
| ACADEMY | 10 |
| EXPAND | 10 |
| GLOBAL | 10 |
| BE | 16 |
| SEC | 10 |
| JOB | 8 |
| FE | 12 |
| K01 | 3 |
| K02 | 3 |
| K03 | 3 |
| K04 | 3 |
| K05 | 3 |
| K06 | 3 |
| K07 | 3 |
| K08 | 3 |
| K09 | 3 |
| K10 | 4 |
| K11 | 5 |
| K12 | 3 |
| K13 | 3 |
| K14 | 3 |
| K15 | 2 |
| K16 | 2 |
| K17 | 3 |
| K18 | 3 |
| K19 | 3 |
| K20 | 4 |
| UX | 1 |
| MOBILE | 1 |
| LIC | 1 |
| EDU | 1 |
| QUALITY | 1 |
| INTEGRATION_2026_10_29 | 20 |

| Mã | Việc | Vai trò | Ưu tiên | Trạng thái kế hoạch | Trace |
| --- | --- | --- | --- | --- | --- |
| P0-01 | Chốt scope containment và người chỉ huy | Security + Platform | P0 | NOT_STARTED | Chờ rà ngữ nghĩa |
| P0-02 | Lập surface inventory và lưu evidence riêng tư | Security + Platform | P0 | NOT_STARTED | Chờ rà ngữ nghĩa |
| P0-03 | Khóa intake/profile/report/session legacy server-side | Security + Platform | P0 | NOT_STARTED | Chờ rà ngữ nghĩa |
| P0-04 | Thu hồi token legacy và chặn cấp theo client ID | Security + Platform | P0 | NOT_STARTED | Chờ rà ngữ nghĩa |
| P0-05 | Ẩn và khóa Engine Lab mọi môi trường public | Security + Platform | P0 | NOT_STARTED | Chờ rà ngữ nghĩa |
| P0-06 | Cách ly LCI/timeline/risk legacy | Security + Platform | P0 | NOT_STARTED | Chờ rà ngữ nghĩa |
| P0-07 | Bảo toàn và phân loại hồ sơ legacy | Security + Platform | P0 | NOT_STARTED | Chờ rà ngữ nghĩa |
| P0-08 | Xác minh clean clone ngoài thư mục iCloud | Security + Platform | P0 | NOT_STARTED | Chờ rà ngữ nghĩa |
| P0-09 | Build allowlist và quét artifact tĩnh | Security + Platform | P0 | NOT_STARTED | Chờ rà ngữ nghĩa |
| P0-10 | Deploy containment có approval và receipt | Security + Platform | P0 | NOT_STARTED | Chờ rà ngữ nghĩa |
| GOV-01 | Khóa Q1–Q12 và Q13–Q20 | Founder + Product + Legal | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| GOV-02 | Chốt thuật ngữ VI/EN và claim taxonomy | Founder + Product + Legal | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| GOV-03 | Chọn pháp nhân dịch vụ và data roles | Founder + Product + Legal | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| GOV-04 | Phê duyệt privacy purposes và notices | Founder + Product + Legal | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| GOV-05 | Rà soát luật Việt Nam2026 theo chức năng | Founder + Product + Legal | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| GOV-06 | Đánh giá IdP/DB/payment/AI vendors | Founder + Product + Legal | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| GOV-07 | Thiết kế quyền nguồn và học liệu | Founder + Product + Legal | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| GOV-08 | Lập release policy và change authority | Founder + Product + Legal | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| GOV-09 | Chốt first pilot adults/self và scope loại trừ | Founder + Product + Legal | P1 | NOT_STARTED | Liên kết trực tiếp |
| GOV-10 | Chốt phương án xử lý báo cáo sai legacy | Founder + Product + Legal | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| TRUST-01 | Tích hợp OIDC/BFF session chuẩn | Backend + Security | P1 | NOT_STARTED | Liên kết trực tiếp |
| TRUST-02 | Session digest, expiry, rotation, recovery | Backend + Security | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| TRUST-03 | Schema account/subject/grant/purpose | Backend + Security | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| TRUST-04 | Owner/object authorization middleware | Backend + Security | P1 | NOT_STARTED | Liên kết trực tiếp |
| TRUST-05 | RLS tenant/subject với trusted context | Backend + Security | P1 | NOT_STARTED | Liên kết trực tiếp |
| TRUST-06 | CSRF, Origin và CORS đúng vai trò | Backend + Security | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| TRUST-07 | Field/section sharing và grant expiry | Backend + Security | P1 | NOT_STARTED | Liên kết trực tiếp |
| TRUST-08 | Intake consent và purpose versioning | Backend + Security | P1 | NOT_STARTED | Liên kết trực tiếp |
| TRUST-09 | Private media staging và authorized download | Backend + Security | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| TRUST-10 | Break-glass có dual review và expiry | Backend + Security | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| DATA-01 | Triển khai profile version và hypotheses | Data Lead + QA | P1 | NOT_STARTED | Liên kết trực tiếp |
| DATA-02 | Định nghĩa120field và mức cần thu | Data Lead + QA | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| DATA-03 | D1 inventory và ownership quarantine | Data Lead + QA | P1 | NOT_STARTED | Liên kết trực tiếp |
| DATA-04 | Dry-run D1→PostgreSQL bằng synthetic | Data Lead + QA | P1 | NOT_STARTED | Liên kết trực tiếp |
| DATA-05 | Migration rehearsal với quyền được cấp riêng | Data Lead + QA | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| DATA-06 | Outbox và job receipt schema | Data Lead + QA | P1 | NOT_STARTED | Liên kết trực tiếp |
| DATA-07 | Deletion orchestrator xuyên hệ | Data Lead + QA | P1 | NOT_STARTED | Liên kết trực tiếp |
| DATA-08 | Legal hold và backup tombstones | Data Lead + QA | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| DATA-09 | Export/correction self-service | Data Lead + QA | P1 | NOT_STARTED | Liên kết trực tiếp |
| DATA-10 | Cutover single writer và revert plan | Data Lead + QA | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| METHOD-01 | NFC/transliteration/name-cycle passport | Method Council + Engineer | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| METHOD-02 | Birth sums và calendar-year policy | Method Council + Engineer | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| METHOD-03 | Timezone/date precision và leap rules | Method Council + Engineer | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| METHOD-04 | Mã đuôi80 với zero policy | Method Council + Engineer | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| METHOD-05 | Registry80 label/source/editorial riêng | Method Council + Engineer | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| METHOD-06 | 64cặp số và unresolved0/5 | Method Council + Engineer | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| METHOD-07 | Server-required coverage và nullable metrics | Method Council + Engineer | P1 | NOT_STARTED | Liên kết trực tiếp |
| METHOD-08 | Age intervals0–99 và4timeline tracks | Method Council + Engineer | P1 | NOT_STARTED | Liên kết trực tiếp |
| METHOD-09 | Goal progress metric từ observation | Method Council + Engineer | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| METHOD-10 | Method release registry và revoke impact | Method Council + Engineer | P1 | NOT_STARTED | Liên kết trực tiếp |
| WEB-01 | Chỉnh home/levels claims và giữ URL | Frontend + UX | P1 | NOT_STARTED | Liên kết trực tiếp |
| WEB-02 | Guest deterministic tools không tài khoản | Frontend + UX | P1 | NOT_STARTED | Liên kết trực tiếp |
| WEB-03 | Needs-first onboarding và save-draft | Frontend + UX | P1 | NOT_STARTED | Liên kết trực tiếp |
| WEB-04 | Profile/hypothesis editor | Frontend + UX | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| WEB-05 | Consent center/access grants UI | Frontend + UX | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| WEB-06 | Dashboard goals/actions/data completeness | Frontend + UX | P1 | NOT_STARTED | Liên kết trực tiếp |
| WEB-07 | Journal/resonance check-in | Frontend + UX | P1 | NOT_STARTED | Liên kết trực tiếp |
| WEB-08 | Report reader/diff/revision/withdrawn | Frontend + UX | P1 | NOT_STARTED | Liên kết trực tiếp |
| WEB-09 | Responsive/i18n/date/RTL foundation | Frontend + UX | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| WEB-10 | WCAG2.2AA kiểm thử flow chính | Frontend + UX | P1 | NOT_STARTED | Liên kết trực tiếp |
| API-01 | OpenAPI3.1 contract generation | Backend + QA | P1 | NOT_STARTED | Liên kết trực tiếp |
| API-02 | Subject/profile/observation CRUD | Backend + QA | P1 | NOT_STARTED | Liên kết trực tiếp |
| API-03 | Analysis run create/status/cancel | Backend + QA | P1 | NOT_STARTED | Liên kết trực tiếp |
| API-04 | Claim/result scoped retrieval | Backend + QA | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| API-05 | Plan/action/check-in APIs | Backend + QA | P1 | NOT_STARTED | Liên kết trực tiếp |
| API-06 | Report snapshot/review/export/download | Backend + QA | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| API-07 | Catalog/order/entitlement APIs | Backend + QA | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| API-08 | Practice case/sharing APIs | Backend + QA | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| API-09 | Legacy route410/adapter migration | Backend + QA | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| API-10 | Contract-to-E2E negative suite | Backend + QA | P1 | NOT_STARTED | Liên kết trực tiếp |
| AI-01 | Provider gateway và per-purpose policy | AI Lead + Editorial | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| AI-02 | Source ingestion với ACL và rights | AI Lead + Editorial | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| AI-03 | Retriever subject/tenant trước và sau search | AI Lead + Editorial | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| AI-04 | Claim-driven synthesis tool contract | AI Lead + Editorial | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| AI-05 | Writer VI và glossary | AI Lead + Editorial | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| AI-06 | Reviewer deterministic số liệu và sources | AI Lead + Editorial | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| AI-07 | Prompt injection regression multilang | AI Lead + Editorial | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| AI-08 | Budget/quota/circuitbreaker/degrade | AI Lead + Editorial | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| AI-09 | AI tutor/support scope tools | AI Lead + Editorial | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| AI-10 | Autonomy center và opt-in reminders | AI Lead + Editorial | P1 | NOT_STARTED | Liên kết trực tiếp |
| REPORT-01 | Structured content tree và snapshot schema | Report Lead + Editorial | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| REPORT-02 | Template L1 chuẩn đọc và30dayactions | Report Lead + Editorial | P1 | NOT_STARTED | Liên kết trực tiếp |
| REPORT-03 | Templates L2–L5 dữ liệu thực | Report Lead + Editorial | P1 | NOT_STARTED | Liên kết trực tiếp |
| REPORT-04 | Templates L6–L9 và dedup book | Report Lead + Editorial | P1 | NOT_STARTED | Liên kết trực tiếp |
| REPORT-05 | HTML/Web renderer accessible | Report Lead + Editorial | P1 | NOT_STARTED | Liên kết trực tiếp |
| REPORT-06 | PDF render sandbox font/link/bookmark | Report Lead + Editorial | P1 | NOT_STARTED | Liên kết trực tiếp |
| REPORT-07 | DOCX exporter headings/TOC/table | Report Lead + Editorial | P1 | NOT_STARTED | Liên kết trực tiếp |
| REPORT-08 | Visual regression và a11y review | Report Lead + Editorial | P1 | NOT_STARTED | Liên kết trực tiếp |
| REPORT-09 | Withdrawal/correction impact workflow | Report Lead + Editorial | P1 | NOT_STARTED | Liên kết trực tiếp |
| REPORT-10 | Pilot editorial capacity tracking | Report Lead + Editorial | P1 | NOT_STARTED | Liên kết trực tiếp |
| COMMERCE-01 | SKU/pricing/quotes từ server | Commerce + Finance + QA | P1 | NOT_STARTED | Liên kết trực tiếp |
| COMMERCE-02 | Payment provider legal merchant approval | Commerce + Finance + QA | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| COMMERCE-03 | Webhook signature và raw-body check | Commerce + Finance + QA | P1 | NOT_STARTED | Liên kết trực tiếp |
| COMMERCE-04 | Event replay/out-of-order/idempotency | Commerce + Finance + QA | P1 | NOT_STARTED | Liên kết trực tiếp |
| COMMERCE-05 | Entitlement ledger/expiry/revoke | Commerce + Finance + QA | P1 | NOT_STARTED | Liên kết trực tiếp |
| COMMERCE-06 | Refund/cancel/dispute state machine | Commerce + Finance + QA | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| COMMERCE-07 | Invoice/receipt/consumer disclosures | Commerce + Finance + QA | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| COMMERCE-08 | Support ticket/status/escalation | Commerce + Finance + QA | P1 | NOT_STARTED | Liên kết trực tiếp |
| COMMERCE-09 | Free/paid unit economics load pilot | Commerce + Finance + QA | P1 | NOT_STARTED | Liên kết trực tiếp |
| COMMERCE-10 | Payment-to-report complete staging flow | Commerce + Finance + QA | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| OPS-01 | CI required tests/secret/dependency scans | SRE + Security + QA | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| OPS-02 | Pages allowlist/artifact integrity | SRE + Security + QA | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| OPS-03 | Worker/Pages deployment receipts | SRE + Security + QA | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| OPS-04 | Observability privacy-safe | SRE + Security + QA | P1 | NOT_STARTED | Liên kết trực tiếp |
| OPS-05 | Load/fault tests queue and AI providers | SRE + Security + QA | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| OPS-06 | Backup restore drill và RPO/RTO | SRE + Security + QA | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| OPS-07 | Incident tabletop và breach decision path | SRE + Security + QA | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| OPS-08 | Independent security test/retest | SRE + Security + QA | P1 | NOT_STARTED | Liên kết trực tiếp |
| OPS-09 | Canary rollout và safe rollback | SRE + Security + QA | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| OPS-10 | GO/NO_GO packet paid pilot | SRE + Security + QA | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| ACADEMY-01 | Curriculum9buổi120phút và outcomes | Academic + Practice Lead | P2 | NOT_STARTED | Liên kết trực tiếp |
| ACADEMY-02 | Course content licensing và locale review | Academic + Practice Lead | P2 | NOT_STARTED | Chờ rà ngữ nghĩa |
| ACADEMY-03 | Enrollment/schedule/learning UI | Academic + Practice Lead | P2 | NOT_STARTED | Liên kết trực tiếp |
| ACADEMY-04 | Assessment/calculation/ethics rubric | Academic + Practice Lead | P2 | NOT_STARTED | Chờ rà ngữ nghĩa |
| ACADEMY-05 | Supervised practitioner case workflow | Academic + Practice Lead | P2 | NOT_STARTED | Liên kết trực tiếp |
| ACADEMY-06 | Internal certificate issue/revoke/verify | Academic + Practice Lead | P2 | NOT_STARTED | Liên kết trực tiếp |
| ACADEMY-07 | Practitioner billing and calendar adapter | Academic + Practice Lead | P2 | NOT_STARTED | Chờ rà ngữ nghĩa |
| ACADEMY-08 | Trainer approval và updates by version | Academic + Practice Lead | P2 | NOT_STARTED | Chờ rà ngữ nghĩa |
| ACADEMY-09 | Complaint and practitioner suspension | Academic + Practice Lead | P2 | NOT_STARTED | Chờ rà ngữ nghĩa |
| ACADEMY-10 | Educational pilot evaluation | Academic + Practice Lead | P2 | NOT_STARTED | Chờ rà ngữ nghĩa |
| EXPAND-01 | Levels2–3 observation-driven launch | Product + Data + Privacy | P2 | NOT_STARTED | Liên kết trực tiếp |
| EXPAND-02 | Work/wealth scenario governance | Product + Data + Privacy | P2 | NOT_STARTED | Chờ rà ngữ nghĩa |
| EXPAND-03 | Relationship dual-subject consent | Product + Data + Privacy | P2 | NOT_STARTED | Chờ rà ngữ nghĩa |
| EXPAND-04 | Resonance experiments reversible | Product + Data + Privacy | P2 | NOT_STARTED | Liên kết trực tiếp |
| EXPAND-05 | Adult family sharing foundation | Product + Data + Privacy | P2 | NOT_STARTED | Liên kết trực tiếp |
| EXPAND-06 | Minor/guardian country policy design | Product + Data + Privacy | P2 | NOT_STARTED | Chờ rà ngữ nghĩa |
| EXPAND-07 | Body intake specialist/dpia gate | Product + Data + Privacy | P2 | NOT_STARTED | Chờ rà ngữ nghĩa |
| EXPAND-08 | Organization work-profile separation | Product + Data + Privacy | P2 | NOT_STARTED | Liên kết trực tiếp |
| EXPAND-09 | Aggregates reidentification tests | Product + Data + Privacy | P2 | NOT_STARTED | Chờ rà ngữ nghĩa |
| EXPAND-10 | Mobile value assessment and offline design | Product + Data + Privacy | P2 | NOT_STARTED | Chờ rà ngữ nghĩa |
| GLOBAL-01 | Country packs VN/EU/US/AU/SG | Partnerships + Legal + Platform | P2 | NOT_STARTED | Liên kết trực tiếp |
| GLOBAL-02 | License-vs-franchise classification | Partnerships + Legal + Platform | P2 | NOT_STARTED | Chờ rà ngữ nghĩa |
| GLOBAL-03 | Trademark/translation/source rights clearance | Partnerships + Legal + Platform | P2 | NOT_STARTED | Chờ rà ngữ nghĩa |
| GLOBAL-04 | Regional partner term sheet and economics | Partnerships + Legal + Platform | P2 | NOT_STARTED | Chờ rà ngữ nghĩa |
| GLOBAL-05 | Tenantbrand policy intersection | Partnerships + Legal + Platform | P2 | NOT_STARTED | Liên kết trực tiếp |
| GLOBAL-06 | Trainer country qualification and audits | Partnerships + Legal + Platform | P2 | NOT_STARTED | Chờ rà ngữ nghĩa |
| GLOBAL-07 | Partner API OAuth/scopes/quota | Partnerships + Legal + Platform | P2 | NOT_STARTED | Chờ rà ngữ nghĩa |
| GLOBAL-08 | Data residency/subprocessor routing | Partnerships + Legal + Platform | P2 | NOT_STARTED | Chờ rà ngữ nghĩa |
| GLOBAL-09 | Partner exit/revocation/client continuity | Partnerships + Legal + Platform | P2 | NOT_STARTED | Chờ rà ngữ nghĩa |
| GLOBAL-10 | International pilot release decision | Partnerships + Legal + Platform | P2 | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-GOV-01 | Khóa phạm vi V2 và baseline không mất tệp | Governance | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-GOV-02 | Phê duyệt nguồn và quyền từng phương pháp | Governance | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-GOV-03 | Khóa loại claim và từ điển ngôn ngữ | Governance | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-GOV-04 | Chốt số dư 0 và phiên bản bảng 80 | Governance | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-GOV-05 | Rà phạm vi pháp lý theo quốc gia | Governance | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-GOV-06 | Chọn provider và legal entity | Governance | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-BE-01 | Áp dụng snapshot đầu vào và hypothesis | Backend | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-BE-02 | Triển khai normalizer Unicode và tên | Backend | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-BE-03 | Triển khai time adapter có DST fold/gap | Backend | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-BE-04 | Triển khai tuổi ngày nhuận 0–99 | Backend | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-BE-05 | Tích hợp bảng 64 cặp và unresolved 0/5 | Backend | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-BE-06 | Tích hợp mãđuôi 80 với integer | Backend | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-BE-07 | Tạo DAG và impact analysis | Backend | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-BE-08 | Khóa cache tenant/subject/purpose/version | Backend | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-BE-09 | Tích hợp metrics theo cửa sổ | Backend | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-BE-10 | Tạo schema claims và provenance | Backend | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-BE-11 | Tạo validation method-specific | Backend | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-BE-12 | Tách calculation/symbolic sections | Backend | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-BE-13 | Triển khai optimistic concurrency | Backend | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-BE-14 | Tạo method release freeze/rollback | Backend | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-BE-15 | Tạo run trace theo quyền | Backend | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-BE-16 | Tích hợp API compare/hypotheses | Backend | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-SEC-01 | Thay identity/session legacy | Security | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-SEC-02 | Khóa object authorization | Security | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-SEC-03 | Chạy RLS runtime role | Security | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-SEC-04 | Chặn xử lý sau thu hồi quyền | Security | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-SEC-05 | Thiết kế deletion xuyên hệ | Security | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-SEC-06 | Kiểm soát report download | Security | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-SEC-07 | Chặn prompt injection/RAG cross-tenant | Security | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-SEC-08 | Thiết kế sandbox render không egress | Security | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-SEC-09 | Kiểm tra secrets/buildallowlist | Security | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-SEC-10 | Đánh giá bảo mật độc lập | Security | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-JOB-01 | Triển khai outbox transaction | Jobs | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-JOB-02 | Triển khai lease/retry/DLQ | Jobs | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-JOB-03 | Idempotency bền vững đa worker | Jobs | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-JOB-04 | Reconcile provider result | Jobs | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-JOB-05 | Webhook đúng số tiền và chữ ký | Jobs | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-JOB-06 | Tách paid/entitlement/fulfilled | Jobs | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-JOB-07 | Refund và cancel rules | Jobs | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-JOB-08 | Backup restore có tombstone | Jobs | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-FE-01 | Triển khai nhu cầu-first onboarding | Frontend | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-FE-02 | Form dữ liệu thiếu/mâu thuẫn | Frontend | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-FE-03 | Demo drawer trong app | Frontend | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-FE-04 | Trace đọc được bằng người dùng | Frontend | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-FE-05 | Timeline nhiều đường riêng | Frontend | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-FE-06 | State errors/empty/partial toàn diện | Frontend | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-FE-07 | Mobile layout 360 px | Frontend | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-FE-08 | Keyboard/a 11 y flow | Frontend | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-FE-09 | Offline conflict dialog | Frontend | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-FE-10 | Consent và sharing console | Frontend | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-FE-11 | Report outline và PDF download | Frontend | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-FE-12 | Đa ngôn ngữ không đổi claim | Frontend | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-AI-01 | Tạo approved claims assembler | AI/Content | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-AI-02 | Tạo writer dựa claim IDs | AI/Content | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-AI-03 | Tạo reviewer số liệu/nguồn | AI/Content | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-AI-04 | Tạo 9 template nội dung riêng | AI/Content | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-AI-05 | Tạo 3 case Level 1 đủ/thiếu/hypothesis | AI/Content | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-AI-06 | Tạo budget/quota/circuit breaker | AI/Content | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-AI-07 | Biên tập VI và nguồn đa ngôn ngữ | AI/Content | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-AI-08 | Theo dõi correction/outcome | AI/Content | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-OPS-01 | Khóa source/artifact/runtime receipt | Operations | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-OPS-02 | CI kiểm schema/code/report | Operations | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-OPS-03 | Load test staging | Operations | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-OPS-04 | SLO/alert/runbook | Operations | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-OPS-05 | Diễn tập rollback về safe mode | Operations | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-OPS-06 | Pilot người lớn có đồng ý | Operations | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-OPS-07 | Đào tạo chuyên gia và reviewer | Operations | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V2-OPS-08 | Thử partner không độc quyền | Operations | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V3-MTH-001 | Đặc tả, đối chiếu và duyệt Lịch và múi giờ | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-002 | Đặc tả, đối chiếu và duyệt 24 tiết khí | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-003 | Đặc tả, đối chiếu và duyệt Âm–dương lịch | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-004 | Đặc tả, đối chiếu và duyệt Bốn trụ | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-005 | Đặc tả, đối chiếu và duyệt Tàng can, thập thần, quan hệ | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-006 | Đặc tả, đối chiếu và duyệt Khởi vận và đại vận | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-007 | Đặc tả, đối chiếu và duyệt An cung và sao | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-008 | Đặc tả, đối chiếu và duyệt Tứ hóa và hạn | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-009 | Đặc tả, đối chiếu và duyệt Hà Lạc/Thiết Bản | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-010 | Đặc tả, đối chiếu và duyệt Sáu hào và quẻ biến | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-011 | Đặc tả, đối chiếu và duyệt Quẻ/hào và văn bản | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-012 | Đặc tả, đối chiếu và duyệt Lục Hào/Mai Hoa | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-013 | Đặc tả, đối chiếu và duyệt Kỳ Môn | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-014 | Đặc tả, đối chiếu và duyệt Đại Lục Nhâm | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-015 | Đặc tả, đối chiếu và duyệt Thái Ất | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-016 | Đặc tả, đối chiếu và duyệt Phong thủy không gian | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-017 | Đặc tả, đối chiếu và duyệt Vastu | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-018 | Đặc tả, đối chiếu và duyệt Không gian thực tế | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-019 | Đặc tả, đối chiếu và duyệt Jyotish lá số | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-020 | Đặc tả, đối chiếu và duyệt Daśā và quá cảnh | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-021 | Đặc tả, đối chiếu và duyệt Nadi văn bản | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-022 | Đặc tả, đối chiếu và duyệt Thiên thể và hệ nhà | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-023 | Đặc tả, đối chiếu và duyệt Quá cảnh/tiến triển | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-024 | Đặc tả, đối chiếu và duyệt Hy Lạp/Latin/Ả Rập | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-025 | Đặc tả, đối chiếu và duyệt Saju, Shichū Suimei, Tây Tạng | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-026 | Đặc tả, đối chiếu và duyệt Thái, Myanmar, Weton/Pawukon | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-027 | Đặc tả, đối chiếu và duyệt Lịch Maya | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-028 | Đặc tả, đối chiếu và duyệt 23 chỉ số số–tên | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-029 | Đặc tả, đối chiếu và duyệt Psychomatrix 17 vị trí | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-030 | Đặc tả, đối chiếu và duyệt Chu kỳ, đỉnh cao và thử thách | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-031 | Đặc tả, đối chiếu và duyệt Gematria/Abjad/Isopsephy | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-032 | Đặc tả, đối chiếu và duyệt Bát Cực 64 cặp | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-033 | Đặc tả, đối chiếu và duyệt Số 0 và 5 | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-034 | Đặc tả, đối chiếu và duyệt Tổ hợp và chế hóa | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-035 | Đặc tả, đối chiếu và duyệt Mã đuôi 80 | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-036 | Đặc tả, đối chiếu và duyệt SIM/serial/biển/địa chỉ | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-037 | Đặc tả, đối chiếu và duyệt Tên và Unicode | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-038 | Đặc tả, đối chiếu và duyệt Ngữ nghĩa tên | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-039 | Đặc tả, đối chiếu và duyệt Tên thường dùng/doanh nghiệp | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-040 | Đặc tả, đối chiếu và duyệt Bàn tay | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-041 | Đặc tả, đối chiếu và duyệt Khuôn mặt | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-042 | Đặc tả, đối chiếu và duyệt Chân, giọng và dáng | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-043 | Đặc tả, đối chiếu và duyệt Tarot/Lenormand/Oracle | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-044 | Đặc tả, đối chiếu và duyệt Rune/geomancy | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-045 | Đặc tả, đối chiếu và duyệt Ifá và giấc mơ | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-046 | Đặc tả, đối chiếu và duyệt Human Design | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-047 | Đặc tả, đối chiếu và duyệt Gene Keys | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-048 | Đặc tả, đối chiếu và duyệt Ngữ pháp HNH | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-049 | Đặc tả, đối chiếu và duyệt Tu tập và thực hành nội tâm | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-050 | Đặc tả, đối chiếu và duyệt Nhân cách và bảng hỏi | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-051 | Đặc tả, đối chiếu và duyệt Giá trị/hứng thú | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-052 | Đặc tả, đối chiếu và duyệt Đánh giá đo lường | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-053 | Đặc tả, đối chiếu và duyệt Nghề, vai trò và kỹ năng | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-054 | Đặc tả, đối chiếu và duyệt Nguồn lực và dòng tiền | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-055 | Đặc tả, đối chiếu và duyệt Quan hệ nhiều chủ thể | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-056 | Đặc tả, đối chiếu và duyệt 12 trường đồng nhịp | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-057 | Đặc tả, đối chiếu và duyệt Ăn gần nguồn, lịch sinh hoạt | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-058 | Đặc tả, đối chiếu và duyệt 30/90 ngày và chuyển giao | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-059 | Đặc tả, đối chiếu và duyệt Đồ thị nguồn và nhận định | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-060 | Đặc tả, đối chiếu và duyệt Quyền và tự động hóa | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-061 | Đặc tả, đối chiếu và duyệt Báo cáo và bản sách | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-MTH-062 | Đặc tả, đối chiếu và duyệt Kiểm thử và hiệu chỉnh | Method Engineer + Native Reviewer + QA | — | NOT_STARTED | Liên kết trực tiếp |
| V3-INT-01 | Một luồng nhập dữ liệu; chọn sản phẩm và chỉ thu trường cần thiết | UX Lead + QA | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V3-INT-02 | Dòng đời có nhiều giả thuyết và phiên bản | DATA Lead + QA | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V3-INT-03 | Bộ biên tập sử dụng nhận định được phép truy cập | AI Lead + QA | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V3-INT-04 | Tích hợp API V3 với nhà cung cấp danh tính thực tế | API Lead + QA | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V3-INT-05 | Chín báo cáo dùng chung cấu trúc nội dung | REPORT Lead + QA | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V3-INT-06 | PWA đồng bộ và quyền ngoại tuyến | MOBILE Lead + QA | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V3-INT-07 | Mỗi lãnh thổ có điều kiện phát hành riêng | LIC Lead + QA | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V3-INT-08 | Chín buổi, mỗi buổi 120 phút; đánh giá thực hành | EDU Lead + QA | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V3-INT-09 | Công cụ nhập gói không ghi đè | OPS Lead + QA | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| V3-INT-10 | Đối chiếu bản nền, kế hoạch và triển khai thực tế | QUALITY Lead + QA | — | NOT_STARTED | Chờ rà ngữ nghĩa |
| UPG-PRD-001 | Chốt product execution charter và metric success/kill | Product Lead | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| UPG-PRD-002 | Đóng contract stage và evidence cho đủ 23 sản phẩm | Product Lead | P1 | NOT_STARTED | Liên kết trực tiếp |
| UPG-UX-001 | Triển khai contract responsive/PWA và trạng thái đủ 45 màn hình | Frontend/UX Lead | P1 | NOT_STARTED | Liên kết trực tiếp |
| UPG-UX-002 | Chạy demo usability tổng hợp bằng dữ liệu synthetic | UX Research + QA | P1 | NOT_STARTED | Liên kết trực tiếp |
| UPG-UX-003 | Xác minh WCAG 2.2 AA cho critical flows và PWA lifecycle | Accessibility QA | P1 | NOT_STARTED | Liên kết trực tiếp |
| UPG-AI-001 | Đóng 9 hợp đồng AI/report khác biệt theo cấp | AI + Editorial Lead | P1 | NOT_STARTED | Liên kết trực tiếp |
| UPG-AI-002 | Xây evaluation, injection, lineage, cost và failure suite cho 9 cấp | AI QA + Security | P1 | NOT_STARTED | Liên kết trực tiếp |
| UPG-PM-001 | Duy trì requirement-to-screen-API-task-test-evidence trace | Program Lead + QA | P1 | NOT_STARTED | Chờ rà ngữ nghĩa |
| UPG-PM-002 | Chốt capacity, rate inputs, cost scenarios và estimate variance | Program Lead + Finance | P1 | NOT_STARTED | Liên kết trực tiếp |
| UPG-BE-001 | Triển khai method/source/rights release registry | Backend + Method | P1 | NOT_STARTED | Liên kết trực tiếp |
| UPG-BE-002 | Triển khai typed formula/result/null-decimal-time contract | Backend + Data | P1 | NOT_STARTED | Liên kết trực tiếp |
| UPG-BE-003 | Triển khai object/tenant/subject authorization và RLS design | Backend + Security | P0 | NOT_STARTED | Liên kết trực tiếp |
| UPG-BE-004 | Triển khai jobs/outbox/idempotency/payment consistency | Backend + Commerce | P0 | NOT_STARTED | Liên kết trực tiếp |
| UPG-BE-005 | Chạy D1→Postgres dry-run, reconcile và rollback bằng synthetic | Data Lead | P0 | NOT_STARTED | Liên kết trực tiếp |
| UPG-BE-006 | Tạo OpenAPI overlay và contract/negative tests cho 64 operation | API Lead + QA | P1 | NOT_STARTED | Liên kết trực tiếp |
| UPG-BE-007 | Xây synthetic demo suite và offline trace explorer | Backend + AI QA | P1 | NOT_STARTED | Liên kết trực tiếp |
| INT29-001 | Bảo toàn nguồn và nối biên nhận nhập liệu | Governance + Documentation | — | PROPOSED_NOT_DISPATCHED | Liên kết trực tiếp |
| INT29-002 | Khóa đúng repository và phân biệt source/runtime | Tech Lead + Release Lead | — | PROPOSED_NOT_DISPATCHED | Liên kết trực tiếp |
| INT29-003 | Hợp nhất namespace, DAG có kiểu và estimate rollup | Program Manager + Data/QA | — | PROPOSED_NOT_DISPATCHED | Liên kết trực tiếp |
| INT29-004 | Mở 45 decision packet và phân quyền duyệt | Founder Office + Functional Leads | — | PROPOSED_NOT_DISPATCHED | Liên kết trực tiếp |
| INT29-005 | Cấp hộ chiếu nguồn/quyền cho 62 adapter phương pháp | Method Lead + Rights/Legal + Native Reviewer | — | PROPOSED_NOT_DISPATCHED | Liên kết trực tiếp |
| INT29-006 | Chốt hợp đồng tên, lịch, thời gian và giả thuyết | Backend Method Engineer + Domain QA | — | PROPOSED_NOT_DISPATCHED | Liên kết trực tiếp |
| INT29-007 | Đặc tả và kiểm thử 23 thành phần Numerology | Method Engineer + Native Reviewer + Independent QA | — | PROPOSED_NOT_DISPATCHED | Liên kết trực tiếp |
| INT29-008 | Đóng hợp đồng Bát Cực, đuôi 80, Psychomatrix | Method Engineer + Source Reviewer + QA | — | PROPOSED_NOT_DISPATCHED | Liên kết trực tiếp |
| INT29-009 | Đặc tả 18 lĩnh vực, chín giai đoạn và timeline | Product + Method + UX + Privacy | — | PROPOSED_NOT_DISPATCHED | Liên kết trực tiếp |
| INT29-010 | Đóng schema dữ liệu và 99 thao tác API đích | Backend Architect + API QA | — | PROPOSED_NOT_DISPATCHED | Liên kết trực tiếp |
| INT29-011 | Thiết kế và xác minh identity, quyền và riêng tư | Security + Backend + Privacy | — | PROPOSED_NOT_DISPATCHED | Liên kết trực tiếp |
| INT29-012 | Thiết kế durable jobs, cache và idempotency | Backend + Platform + Reliability QA | — | PROPOSED_NOT_DISPATCHED | Chờ rà ngữ nghĩa |
| INT29-013 | Nhận 167 demo vào ma trận kiểm thử có phân hạng | QA Lead + Method + UX | — | PROPOSED_NOT_DISPATCHED | Liên kết trực tiếp |
| INT29-014 | Đóng chín template báo cáo và shared content tree | Editorial + AI Lead + Report Engineer | — | PROPOSED_NOT_DISPATCHED | Liên kết trực tiếp |
| INT29-015 | Thiết kế 69 màn hình và mobile/web/desktop web | Product UX + Frontend + Accessibility QA | — | PROPOSED_NOT_DISPATCHED | Liên kết trực tiếp |
| INT29-016 | Đóng hợp đồng AI theo claim, quyền và ngân sách | AI Lead + Security + Editorial | — | PROPOSED_NOT_DISPATCHED | Liên kết trực tiếp |
| INT29-017 | Đóng thương mại và quyền dùng độc lập | Commerce Lead + Finance + Backend | — | PROPOSED_NOT_DISPATCHED | Liên kết trực tiếp |
| INT29-018 | Lập kế hoạch staging, kiểm thử độc lập và phục hồi | Release Lead + SRE + Independent Security/QA | — | PROPOSED_NOT_DISPATCHED | Chờ rà ngữ nghĩa |
| INT29-019 | Đóng điều kiện lãnh thổ, Academy và đối tác | Legal/Privacy + Academy + Partnerships | — | PROPOSED_NOT_DISPATCHED | Liên kết trực tiếp |
| INT29-020 | Bàn giao trace hai chiều và quyết định pilot | Program Manager + Product + Independent QA | — | PROPOSED_NOT_DISPATCHED | Liên kết trực tiếp |

## 20 gói integration chưa giao

| Mã | Việc | Chủ trì | Trạng thái | Nguồn yêu cầu |
| --- | --- | --- | --- | --- |
| INT29-001 | Bảo toàn nguồn và nối biên nhận nhập liệu | Governance + Documentation | PROPOSED_NOT_DISPATCHED | V2-GOV-01, V3-INT-09 |
| INT29-002 | Khóa đúng repository và phân biệt source/runtime | Tech Lead + Release Lead | PROPOSED_NOT_DISPATCHED | P0-01, P0-02, P0-08, V2-OPS-01, V3-INT-10 |
| INT29-003 | Hợp nhất namespace, DAG có kiểu và estimate rollup | Program Manager + Data/QA | PROPOSED_NOT_DISPATCHED | UPG-PM-001, UPG-PM-002, V2-GOV-01 |
| INT29-004 | Mở 45 decision packet và phân quyền duyệt | Founder Office + Functional Leads | PROPOSED_NOT_DISPATCHED | V2-GOV-01, V3-INT-10 |
| INT29-005 | Cấp hộ chiếu nguồn/quyền cho 62 adapter phương pháp | Method Lead + Rights/Legal + Native Reviewer | PROPOSED_NOT_DISPATCHED | V2-GOV-02, V2-BE-14 |
| INT29-006 | Chốt hợp đồng tên, lịch, thời gian và giả thuyết | Backend Method Engineer + Domain QA | PROPOSED_NOT_DISPATCHED | V2-BE-01, V2-BE-02, V2-BE-03, V2-BE-04, V3-MTH-001, V3-MTH-037, V3-INT-02 |
| INT29-007 | Đặc tả và kiểm thử 23 thành phần Numerology | Method Engineer + Native Reviewer + Independent QA | PROPOSED_NOT_DISPATCHED | V3-MTH-028, V3-MTH-030, V2-BE-07, V2-BE-11 |
| INT29-008 | Đóng hợp đồng Bát Cực, đuôi 80, Psychomatrix | Method Engineer + Source Reviewer + QA | PROPOSED_NOT_DISPATCHED | V2-BE-05, V2-BE-06, V3-MTH-029, V3-MTH-032, V3-MTH-033, V3-MTH-034, V3-MTH-035 |
| INT29-009 | Đặc tả 18 lĩnh vực, chín giai đoạn và timeline | Product + Method + UX + Privacy | PROPOSED_NOT_DISPATCHED | V3-INT-02, V3-MTH-056, V3-MTH-058 |
| INT29-010 | Đóng schema dữ liệu và 99 thao tác API đích | Backend Architect + API QA | PROPOSED_NOT_DISPATCHED | UPG-BE-001, UPG-BE-002, V2-BE-10, V2-BE-15, V2-BE-16, V3-INT-04 |
| INT29-011 | Thiết kế và xác minh identity, quyền và riêng tư | Security + Backend + Privacy | PROPOSED_NOT_DISPATCHED | V2-SEC-01, V2-SEC-02, V2-SEC-03, V2-SEC-04, V2-SEC-05, V2-SEC-06, V3-MTH-060 |
| INT29-012 | Thiết kế durable jobs, cache và idempotency | Backend + Platform + Reliability QA | PROPOSED_NOT_DISPATCHED | UPG-BE-005, V2-JOB-01, V2-JOB-02, V2-JOB-03, V2-JOB-08, V2-BE-07, V2-BE-08, V2-BE-13 |
| INT29-013 | Nhận 167 demo vào ma trận kiểm thử có phân hạng | QA Lead + Method + UX | PROPOSED_NOT_DISPATCHED | V2-FE-03, V3-MTH-062 |
| INT29-014 | Đóng chín template báo cáo và shared content tree | Editorial + AI Lead + Report Engineer | PROPOSED_NOT_DISPATCHED | UPG-AI-001, UPG-AI-002, V2-AI-03, V2-AI-04, V2-AI-05, V3-INT-05, V3-MTH-061 |
| INT29-015 | Thiết kế 69 màn hình và mobile/web/desktop web | Product UX + Frontend + Accessibility QA | PROPOSED_NOT_DISPATCHED | UPG-UX-001, UPG-UX-002, UPG-UX-003, V2-FE-06, V2-FE-07, V2-FE-08, V2-FE-09, V2-FE-10, V2-FE-11, V2-FE-12, V3-INT-01, V3-INT-06 |
| INT29-016 | Đóng hợp đồng AI theo claim, quyền và ngân sách | AI Lead + Security + Editorial | PROPOSED_NOT_DISPATCHED | V2-SEC-07, V2-AI-01, V2-AI-02, V2-AI-03, V2-AI-06, V2-AI-07, V2-AI-08, V3-INT-03, V3-MTH-059 |
| INT29-017 | Đóng thương mại và quyền dùng độc lập | Commerce Lead + Finance + Backend | PROPOSED_NOT_DISPATCHED | V2-GOV-06, V2-JOB-04, V2-JOB-05, V2-JOB-06, V2-JOB-07 |
| INT29-018 | Lập kế hoạch staging, kiểm thử độc lập và phục hồi | Release Lead + SRE + Independent Security/QA | PROPOSED_NOT_DISPATCHED | V2-SEC-08, V2-SEC-09, V2-SEC-10, V2-OPS-01, V2-OPS-02, V2-OPS-03, V2-OPS-04, V2-OPS-05 |
| INT29-019 | Đóng điều kiện lãnh thổ, Academy và đối tác | Legal/Privacy + Academy + Partnerships | PROPOSED_NOT_DISPATCHED | V2-GOV-05, V2-OPS-07, V2-OPS-08, V3-INT-07, V3-INT-08 |
| INT29-020 | Bàn giao trace hai chiều và quyết định pilot | Program Manager + Product + Independent QA | PROPOSED_NOT_DISPATCHED | UPG-PM-001, UPG-PM-002, V2-OPS-06, V3-INT-10 |

## 53 quyết định

| Mã | Quyết định | Tình trạng | Vai trò duyệt |
| --- | --- | --- | --- |
| Q1 | Định vị tự hiểu và thiết kế đời sống | Chờ Founder và review chức năng | Founder, Product Lead, Method Lead, Editorial Lead, Privacy/Legal |
| Q2 | 9 cấp/12 lớp/4 phần/12 trường/K01–20 | Chờ Founder và review chức năng | Founder, Product Lead, Method Lead, Data Architect, AI/Editorial Lead |
| Q3 | Method độc lập theo nguồn và phiên bản | Chờ Founder và review chức năng | Founder, Method Council, Data Lead, Legal/Rights Reviewer, QA |
| Q4 | Entitlement khác quyền và đủ dữ liệu | Chờ Founder và review chức năng | Founder, Product Lead, Security Lead, Privacy/Data Owner, Commerce Lead |
| Q5 | Dừng điểm giả và cho null | LOCK-01 | Founder, Data Lead, Method Lead, AI/Editorial Lead, QA |
| Q6 | Numbers là tham chiếu không đo số phận | LOCK-02 | Founder, Method Lead, Editorial Lead, Privacy/Legal, QA |
| Q7 | Báo cáo cấu trúc không filler | Chờ Founder và review chức năng | Founder, AI Lead, Editorial Lead, Method Lead, Privacy, QA |
| Q8 | Dòng sản phẩm mở theo gates | Chờ Founder và review chức năng | Founder, Product Lead, Release Owner, Privacy/Legal, Security/SRE, QA |
| Q9 | Privacy, auth, delete từ đầu | Chờ Founder và review chức năng | Founder, Privacy/Data Owner, Security Lead, Backend Lead, Legal, QA |
| Q10 | Tám bộ nền từ source/runtime khóa | Chờ Founder và review chức năng | Founder, Program Lead, Tech Lead, Evidence Reviewer, Release Owner |
| Q11 | Quarantine experimental_legacy | Chờ Founder và review chức năng | Founder, Tech Lead, Security Lead, Data Owner, Method Lead, QA |
| Q12 | Passport/rights/tests/limits/approver | Chờ Founder và review chức năng | Founder, Method Council, Legal/Rights Reviewer, Data Lead, QA |
| Q13 | Free Essentials và quota minh bạch | Chờ Founder và review chức năng | Founder, Product Lead, Commerce/Finance Owner, SRE, Privacy, Support |
| Q14 | Pháp nhân/merchant/controller | Chờ Founder và review chức năng | Founder, Legal Counsel, Privacy/Data Owner, Finance/Commerce Owner |
| Q15 | IdP/PG/payment/AI provider selection | Chờ Founder và review chức năng | Founder, Tech Lead, Security/SRE, Privacy/Legal, Finance/Commerce Owner |
| Q16 | Autonomy A0–A3 và kill switches | Chờ Founder và review chức năng | Founder, AI Lead, Security/SRE, Privacy, Product Lead, QA |
| Q17 | Academy/practitioner scope | Chờ Founder và review chức năng | Founder, Academic Lead, Method Council, Legal, Privacy, QA |
| Q18 | Organization privacy boundary | Chờ Founder và review chức năng | Founder, Product Lead, Privacy/Data Owner, Security Lead, Legal, Enterprise Support |
| Q19 | Country pack và license/franchise | Chờ Founder và review chức năng | Founder, Global/Partnerships Lead, Legal/Tax, Privacy, Finance, Support/SRE |
| Q20 | Budget/team/roadmap có điều kiện | Chờ Founder và review chức năng | Founder, Program Lead, Finance Owner, Product Lead, Tech Lead |
| Q21 | Bảo toàn 149 tệp gốc bằng overlay và hash | Chờ Founder và review chức năng | Founder, Governance, Documentation, Independent QA |
| Q22 | 16 họ công thức V2 là reference cần admission | LOCK-03 | Founder, Method Lead, Rights/Legal, Independent Method QA |
| Q23 | Canonical digest và dữ liệu có thể nhận dạng | Chờ Founder và review chức năng | Founder, Backend Architect, Privacy, Security |
| Q24 | Thời gian, timezone, ngày nhuận và giả thuyết | LOCK-03 | Founder, Method Lead, Calendar/Timezone Reviewer, Backend QA |
| Q25 | Demo local và API nghiệp vụ đích là hai lớp bằng chứng | Chờ Founder và review chức năng | Founder, Tech Lead, API QA, Security |
| Q26 | 144 câu hỏi đồng nhịp là khung suy ngẫm | Chờ Founder và review chức năng | Founder, Product, Editorial, Method, Privacy |
| Q27 | Preview thiếu dữ liệu cho chín level | LOCK-03 | Founder, Editorial Lead, Product, Method QA |
| Q28 | Responsive mobile, PWA và offline trước native | LOCK-05 | Founder, Product UX, Frontend, Privacy, Accessibility QA |
| Q29 | Contract review, migration và RLS staging thực | LOCK-01 | Founder, Backend Architect, Security, Data/Release QA |
| Q30 | Nhập add-only trên nhánh review phù hợp | LOCK-05 | Founder, Tech Lead, Repository Maintainer, Independent QA |
| Q31 | Manifest authority và thứ tự hiệu lực V3 | Chờ Founder và review chức năng | Founder, Program Manager, Tech Lead, Founder, Independent QA |
| Q32 | 23 chỉ số và chính sách tên, Y, reduction | Chờ Founder và review chức năng | Founder, Method Lead, Native Numerology Reviewer, Independent QA |
| Q33 | Bát Cực strict và diagnostic 0/5 | Chờ Founder và review chức năng | Founder, Method Lead, Native Reviewer, Rights/Legal |
| Q34 | Tách symbolic calculation và quan sát đời thực | Chờ Founder và review chức năng | Founder, Method Lead, Editorial, Product Research, Privacy |
| Q35 | Đuôi 80: quyền bảng nguồn và zero policy | Chờ Founder và review chức năng | Founder, Method Lead, Source/Rights Reviewer, QA |
| Q36 | Psychomatrix 17 ô/trục chỉ là quy ước đếm | Chờ Founder và review chức năng | Founder, Method Lead, Source Reviewer, Privacy |
| Q37 | 18 lĩnh vực và chín giai đoạn có thể tùy chỉnh | Chờ Founder và review chức năng | Founder, Product, Editorial, Privacy, User Research |
| Q38 | Pinnacle, Challenge, Period có boundary riêng | Chờ Founder và review chức năng | Founder, Method Lead, Independent Method QA |
| Q39 | Một profile, nhiều workspace và purpose grant | Chờ Founder và review chức năng | Founder, Privacy, Backend Security, Product |
| Q40 | 23 sản phẩm cũ và năm mới ở trạng thái planned | Chờ Founder và review chức năng | Founder, Founder, Product, Finance, Legal |
| Q41 | Bốn khối báo cáo, chín level và snapshot bất biến | Chờ Founder và review chức năng | Founder, Editorial Lead, Method, Report/Accessibility QA |
| Q42 | Academy chín buổi120 phút và certificate có phạm vi | Chờ Founder và review chức năng | Founder, Academy Lead, Method, Legal, Independent Assessor |
| Q43 | Phát hành và cấp phép theo lãnh thổ | Chờ Founder và review chức năng | Founder, Local Legal Counsel, Privacy, Finance, Partnerships |
| Q44 | AI A0–A3, chi phí, ngoại lệ và human release | Chờ Founder và review chức năng | Founder, AI Lead, Security, Finance, Editorial/Release Authority |
| Q45 | Nhập V3 bổ sung và bàn giao phát hành riêng | Chờ Founder và review chức năng | Founder, Tech Lead, Repository Maintainer, Release Authority, Independent QA |
| Q46 | Digest-only scheme; re-auth legacy lacking trusted provenance | LOCK-02 | Founder, Security Lead |
| Q47 | Keep Worker/D1 containment before deciding PostgreSQL migration | LOCK-01 | Founder, Architecture + Data |
| Q48 | Idempotency 16–128 ASCII, no truncation; operation namespace | Chờ Founder và review chức năng | Founder, API Lead |
| Q49 | PWA first; native/mobile wrapper after measured pilot | LOCK-05 | Founder, Product |
| Q50 | NUM23 explicit policy per run; no universal reduction/Y defaults | LOCK-03 | Founder, Method Council |
| Q51 | BCLC0/5 diagnostic pending source | LOCK-04 | Founder, Method Council |
| Q52 | Delta bundle + previous commit manifest; artifact storage later | LOCK-05 | Founder, Tech Lead |
| Q53 | Pilot capacity/SLO/cost measured before external promise | Chờ Founder và review chức năng | Founder, Founder + SRE |

## 26 finding trong ledger r3

| ID | Mức độ | Vấn đề | Trạng thái theo nguồn |
| --- | --- | --- | --- |
| LC-AUD-01 | P1_RELEASE_BLOCKER | Hash trong session_token có thể được dùng trực tiếp như bearer do fallback so khớp token thô. | OPEN_ON_CANDIDATE_A0A3BD64 |
| LC-AUD-02 | P1_RELEASE_BLOCKER | POST /api/v1/life-code-data vẫn tạo và lưu hồ sơ mới khi không có session nhưng có name. | OPEN_ON_CANDIDATE_A0A3BD64 |
| LC-AUD-03 | P1_RELEASE_BLOCKER | Endpoint vẫn trả LCI từ score/weight client và timeline Math.sin; một lớp đạt full, điểm vượt 100 vẫn được nhận. | OPEN_ON_CANDIDATE_A0A3BD64 |
| LC-AUD-04 | P1_MERGE_RELEASE_BLOCKER | Nhánh review không auto-deploy bởi push nhưng workflow_dispatch và merge main có thể triển khai không qua gates. Pages luôn --branch=main, commit-dirty=true. | OPEN_ON_CANDIDATE_A0A3BD64 |
| LC-AUD-05 | P1_RELEASE_BLOCKER | prepare-pages.sh dùng denylist; tools/, api/, engine/ và .env marker lọt dist trong thử nghiệm synthetic. | OPEN_ON_CANDIDATE_A0A3BD64 |
| LC-AUD-06 | P1_INTEGRATION_BLOCKER | Dispatcher V3 tra property trên object thường nên constructor/toString bị coi là method; constructor trả nguyên score/probability client. | OPEN_ON_CANDIDATE_A0A3BD64 |
| LC-AUD-07 | P2_INTEGRATION_BLOCKER | Demo nhận profile là array, birth_time 99:99 và trường ngoài schema; lifetime giữ trường tùy ý rồi gắn self_report. | OPEN_ON_CANDIDATE_A0A3BD64 |
| LC-AUD-08 | P2_PRODUCT_ACCEPTANCE_GAP | Bốn đoạn đọc của hai hồ sơ synthetic khác nhau giống nhau khi cùng số module; L2–L9 được code đánh NOT_GENERATED. | OPEN_ON_CANDIDATE_A0A3BD64 |
| LC-AUD-09 | P2_DESIGN_BLOCKER | 81/99 API đích còn blockers:65 generic success,10 thiếu typed success,6 ReferenceResult;16 V3 operations thiếu action/resource cụ thể. | OPEN_ON_CANDIDATE_A0A3BD64 |
| LC-AUD-10 | P2_AUDIT_PORTABILITY | --portable bỏ kiểm tra Git và protected runtime; non-portable lại so HEAD với intake 336ef35a, không phải commit mới a0a3bd64. | OPEN_ON_CANDIDATE_A0A3BD64 |
| LC-AUD-11 | P2_METHOD_COMPLETENESS | 62 adapter là phạm vi tích hợp; source_reference_flag_count=11, production_released_count=0. | OPEN_ON_CANDIDATE_A0A3BD64 |
| LC-AUD-12 | P2_SESSION_ROBUSTNESS | expires_at rỗng/null/không parse được được nhận; fallback có thể cập nhật hàng trước kiểm revoked/expiry. | OPEN_ON_CANDIDATE_A0A3BD64 |
| LC-AUD-13 | P2_DATA_INTEGRITY | Session start hoặc life-code-data upsert profile dùng payload.birth_* \|\| null, có thể thay dữ kiện đang có bằng null khi không gửi lại. | OPEN_ON_CANDIDATE_A0A3BD64 |
| LC-AUD-14 | P2_DELIVERY_MAINTAINABILITY | ZIP 82,721,403 byte được commit, cùng nhiều archive/snapshot lồng nhau. | OPEN_ON_CANDIDATE_A0A3BD64 |
| V2-AUD-01 | P3 | Running npm run demo overwrites tracked 06_DEMO_LAB/receipts/demo-results.json, breaking MANIFEST hash. | NOT_APPLICABLE_REFERENCE_ONLY |
| V2-AUD-02 | P2 | V2 importer hardcodes plural docs/upgrades/2026-10-20-v2/ colliding with canonical docs/upgrade/ and duplicating V1. | NOT_APPLICABLE_PLANNING_ONLY |
| V2-AUD-03 | P2 | 70/83 operations in V2 openapi.target.v2.json return untyped generic Resource or empty 2xx schemas. | OPEN_ON_CANDIDATE_A0A3BD64 |
| V2-AUD-04 | P1 | V2 pairAnalysis bridge5_diagnostic strips all 5s globally (5555 -> 0 pairs, 15559 -> 19), shifting indices and violating single-bridge rules. | OPEN_PENDING_NEW_ADAPTER |
| V2-AUD-05 | P2 | V2 profilePipeline hardcodes y_policy='exclude' on Vietnamese names and canonical.mjs crashes on non-integers. | OPEN_PENDING_NEW_ADAPTER |
| V2-AUD-06 | P3 | V2 localTimeCandidates scans offsets in 3-hour increments, risking missed sub-3h historical zone transitions. | OPEN_PENDING_NEW_ADAPTER |
| V2-AUD-07 | P3 | V2 Q21-Q30 omit 4 governance columns, store string dependencies, map 68 tasks to 7 coarse parents, and contain spacing typos. | NOT_APPLICABLE_PLANNING_ONLY |
| NEW-AUD-01 | P1 | Worker /api/v1/session/start mints PII profiles without AuthN and silently creates orphan user on expired Bearer; sessionView leaks token_tail of SHA-256 digest; corsHeaders returns ACAO: * without Vary: Origin. | OPEN_ON_CANDIDATE_A0A3BD64 |
| NEW-AUD-02 | P1 | 13-op OPENAPI_L1_DESIGN lacked typed Auth/PKCE, Consent/Purpose receipt, Eligible Methods, Cancel, Grant Revoke, and Deletion endpoints. | OPEN_ON_CANDIDATE_A0A3BD64 |
| NEW-AUD-03 | P2 | BACKLOG_UNIFIED mixed str/list/null dependencies and DECISION_ADDENDUM opened a separate AD-01..08 namespace. | NOT_APPLICABLE_PLANNING_ONLY |
| NEW-AUD-04 | P2 | Untracked tools/planning/node_modules host symlink escaped .gitignore (node_modules/) alongside 133.78 MiB nested ZIP archives. | CLOSED_IN_WORKTREE |
| NEW-AUD-05 | P2 | Five overlapping plan generations and three task namespaces (316 tasks, 20 INT, 28 AF) risked duplicate scoping. | NOT_APPLICABLE_PLANNING_ONLY |

## 12 gate sản phẩm và ánh xạ FPOS

| Gate | Điều kiện | Chủ trì | FPOS | Trạng thái nguồn |
| --- | --- | --- | --- | --- |
| G01 | SHA/artifact/deployed receipt/schema/rollback | Tech Lead | RG0, RG2, RG4, RG5, RG9, RG10, RG11, RG13 | NOT_CHECKED |
| G02 | Client không quyết danh tính; session/recovery tests | Backend + Security | RG7, RG8, RG11 | NOT_CHECKED |
| G03 | Object/tenant/field/grant negative tests | Security + QA | RG7, RG8, RG11 | NOT_CHECKED |
| G04 | Pháp nhân/scope/country/basis/notices | Legal + Privacy | RG1, RG6, RG10, RG13 | NOT_CHECKED |
| G05 | Xóa DB/R2/cache/index/queue/provider; backup restore | Data + Privacy | RG7, RG12 | NOT_CHECKED |
| G06 | Passport/rights/tests/null/approved rules | Method Council | RG1, RG2, RG3, RG6, RG7 | NOT_CHECKED |
| G07 | Quarantine, ownership, reconciliation | Data Lead | RG7, RG9, RG12 | NOT_CHECKED |
| G08 | Claim lineage, policy, render quality | Editorial + AI | RG2, RG3, RG8 | NOT_CHECKED |
| G09 | Signature/replay/refund/entitlement tests | Commerce + QA | RG7, RG9 | NOT_CHECKED |
| G10 | Load/retry/DLQ/restore/RPO/RTO | SRE | RG4, RG9, RG11 | NOT_CHECKED |
| G11 | Review/retest/no unresolved blockers | Independent Security | RG5, RG8 | NOT_CHECKED |
| G12 | Support/economics/incident/pilot/release decision | Program + Founder | RG1, RG6, RG10, RG12, RG13 | NOT_CHECKED |

| FPOS | Gate | Chủ trì | Bằng chứng | Trạng thái nguồn |
| --- | --- | --- | --- | --- |
| RG0 | Source and baseline | Tech Lead | Path/remote/branch/full SHA/clean-tree; artifact digest; exact environment | NOT_CHECKED |
| RG1 | Governance product and business | Founder + Product + Legal | Charter; requirement acceptance; Q decisions; rights; scope/budget/service entity | NOT_CHECKED |
| RG2 | Architecture design and brand | Architect + UX + Founder | Approved ADRs; data flow; accessibility; brand and public claim review | NOT_CHECKED |
| RG3 | AI system | AI Lead + Method Lead + Security | Model/prompt/source versions; evals; ACL retrieval; costs; kill switch; human escalation | NOT_CHECKED |
| RG4 | Infrastructure and environments | Platform + SRE | Resource/account/region/bindings; isolation; secrets controls; backup; cost caps | NOT_CHECKED |
| RG5 | Development and DevOps | Tech Lead + QA | Protected branch; required checks; pinned build; artifact allowlist; no dirty deploy | NOT_CHECKED |
| RG6 | Documentation | Product + Docs Owner | Authority/supersession; runbooks; API/schema; user/support docs; read coverage | NOT_CHECKED |
| RG7 | Implementation data integration | Backend + Data + QA | Object/tenant grants; method golden cases; migrations/reconciliation; payment and deletion | NOT_CHECKED |
| RG8 | Verification and security | Independent QA + Security | Unit/property/contract/browser/e2e; negative auth; pentest/retest; counts and skips | NOT_CHECKED |
| RG9 | Staging and rehearsal | Release Lead + SRE | Staging RC; auth/payment sandbox; load; restore/rollback; immutable rehearsal receipt | NOT_CHECKED |
| RG10 | Production authorization | Founder + Release Authority | Exact RC and scope; functional approvals; authorized operator/change window | NOT_CHECKED |
| RG11 | Post deploy verification | SRE + QA | Provider deployment IDs map digest; domain routes; allowlisted smoke and failure paths | NOT_CHECKED |
| RG12 | Cleanup and handoff | SRE + Support + Privacy | Temporary access removed; legacy disposition; support/escalation; cost/monitor/DR ownership | NOT_CHECKED |
| RG13 | Founder domain sign off | Founder | Domain + exact release/capabilities + environment receipt + explicit decision | NOT_CHECKED |

## Danh mục sản phẩm, giao diện và phương pháp

| Sản phẩm | Tên | Vai trò | Gate |
| --- | --- | --- | --- |
| LC-L1 | Tín hiệu nền | Product Lead | G03, G05, G06, G08, G10, G12 |
| LC-L2 | Cấu trúc nội tâm | Product Lead | G03, G05, G06, G08 |
| LC-L3 | Cách hành động | Product Lead | G03, G05, G06, G08 |
| LC-L4 | Công việc và nguồn lực | Product Lead | G03, G05, G06, G08 |
| LC-L5 | Quan hệ và ranh giới | Product Lead | G02, G03, G05, G06, G08 |
| LC-L6 | Dòng thời gian | Product Lead | G03, G05, G06, G08 |
| LC-L7 | Cơ thể và môi trường | Product Lead | G02, G04, G05, G06, G08, G12 |
| LC-L8 | Hướng sống và phụng sự | Product Lead | G03, G05, G06, G08 |
| LC-L9 | Hồ sơ đời sống hợp nhất | Product Lead | G02, G03, G05, G06, G08, G10, G12 |
| LC-GUEST | Công cụ không tài khoản | Product Lead | G03, G06, G08, G12 |
| LC-FREE | Hồ sơ căn bản miễn phí | Product Lead | G02, G03, G05, G08, G10, G12 |
| LC-COMPANION | AI đồng hành | Product Lead | G02, G03, G05, G06, G08, G10, G12 |
| LC-NUMBERS | Bộ số và tên | Method Lead | G03, G06, G08 |
| LC-EXPERT | Phiên chuyên gia | Practice Lead | G02, G03, G05, G08, G09, G12 |
| LC-PRACTICE | Không gian chuyên gia | Practice Lead | G02, G03, G05, G06, G08, G10, G12 |
| LC-ACADEMY-FOUNDATION | Khóa nền HNH chín buổi | Academic Lead | G03, G04, G06, G08, G12 |
| LC-ACADEMY-PRO | Đào tạo thực hành có giám sát | Academic Lead | G02, G03, G04, G05, G06, G08, G12 |
| LC-ACADEMY-TRAINER | Đào tạo giảng viên | Academic Lead | G03, G04, G06, G08, G12 |
| LC-FAMILY | Gia đình có quyền riêng | Product Lead | G02, G03, G04, G05, G08, G12 |
| LC-ORG | Tổ chức và doanh nghiệp | Enterprise Lead | G02, G03, G04, G05, G08, G09, G10, G12 |
| LC-API | API cấp phép | Platform Lead | G01, G02, G03, G05, G06, G09, G10, G11, G12 |
| LC-PUBLISH | Xuất bản và bộ sách | Editorial Lead | G02, G03, G04, G06, G08, G10, G12 |
| LC-REGIONAL | Cấp phép quốc gia/nhượng quyền | Global Lead | G01, G02, G03, G04, G05, G06, G08, G09, G10, G11, G12 |
| LC-NUM-ATLAS | Bộ số–tên hoàn chỉnh | Product + Method |  |
| LC-LIFE-MAP | Bản đồ một đời sống | Product + Timeline/Method |  |
| LC-LEGACY | Di sản tri thức | Product + Privacy + Editorial |  |
| LC-REGION-KIT | Bộ triển khai lãnh thổ | Partner + Legal + Localization |  |
| LC-RESEARCH-STUDIO | Xưởng phương pháp | Method + Rights + QA |  |

| Màn hình | Route đích | Nhóm |
| --- | --- | --- |
| UI-01 | / | public |
| UI-02 | /gioi-thieu | public |
| UI-03 | /9-levels-life-code | public |
| UI-04 | /research/methods | public |
| UI-05 | /numbers | public |
| UI-06 | /pricing | public |
| UI-07 | /app/start | onboarding_profile_privacy |
| UI-08 | /app/login | authentication |
| UI-09 | /app/dashboard | onboarding_profile_privacy |
| UI-10 | /app/profiles | onboarding_profile_privacy |
| UI-11 | /app/profiles/:id | onboarding_profile_privacy |
| UI-12 | /app/profiles/:id/hypotheses | onboarding_profile_privacy |
| UI-13 | /app/privacy | onboarding_profile_privacy |
| UI-14 | /app/sharing | onboarding_profile_privacy |
| UI-15 | /app/journal | action_form |
| UI-16 | /app/resonance | action_form |
| UI-17 | /app/goals | action_form |
| UI-18 | /app/actions/:id | action_form |
| UI-19 | /app/timeline | action_form |
| UI-20 | /app/questionnaires/:code | action_form |
| UI-21 | /app/analysis/new | async_job |
| UI-22 | /app/analysis/:id | async_job |
| UI-23 | /app/reports | report |
| UI-24 | /app/reports/:id | report |
| UI-25 | /app/reports/:id/versions | report |
| UI-26 | /app/reports/:id/export | report |
| UI-27 | /app/orders | commerce_support |
| UI-28 | /app/checkout/:id | commerce_support |
| UI-29 | /app/subscription | commerce_support |
| UI-30 | /app/support | commerce_support |
| UI-31 | /app/privacy/export | privacy_job |
| UI-32 | /app/privacy/delete | privacy_job |
| UI-33 | /app/automations | automation |
| UI-34 | /family | family |
| UI-35 | /practice/cases | practice |
| UI-36 | /practice/reviews/:id | practice |
| UI-37 | /academy | academy |
| UI-38 | /academy/learn/:id | academy |
| UI-39 | /academy/verify/:id | academy |
| UI-40 | /workspace | workspace_partner |
| UI-41 | /partner | workspace_partner |
| UI-42 | /admin/methods | admin |
| UI-43 | /admin/quality | admin |
| UI-44 | /admin/operations | admin |
| UI-45 | /admin/rights | admin |
| V2-S01 | /lab/cases | proposed_extension |
| V2-S02 | /app/profiles/:id/hypotheses | proposed_extension |
| V2-S03 | /app/runs/:id/trace | proposed_extension |
| V2-S04 | /app/runs/compare | proposed_extension |
| V2-S05 | /app/sync/conflicts | proposed_extension |
| V2-S06 | /practice/methods/:id/dependencies | proposed_extension |
| V2-S07 | /ops/methods/review | proposed_extension |
| V2-S08 | /ops/releases/:id/impact | proposed_extension |
| V2-S09 | /app/privacy/sharing | proposed_extension |
| V2-S10 | /app/privacy/deletions/:id | proposed_extension |
| V2-S11 | /partners/countries/:code | proposed_extension |
| V2-S12 | /lab/reports | proposed_extension |
| V3-UI-058 | /app/home | proposed_extension |
| V3-UI-059 | /app/numbers/numerology | proposed_extension |
| V3-UI-060 | /app/names/variants | proposed_extension |
| V3-UI-061 | /app/numbers/bat-cuc/segments | proposed_extension |
| V3-UI-062 | /app/numbers/bat-cuc/transitions | proposed_extension |
| V3-UI-063 | /app/numbers/bat-cuc/policies | proposed_extension |
| V3-UI-064 | /app/numbers/tail80 | proposed_extension |
| V3-UI-065 | /app/numbers/psychomatrix | proposed_extension |
| V3-UI-066 | /app/life/domains | proposed_extension |
| V3-UI-067 | /app/life/tracks | proposed_extension |
| V3-UI-068 | /app/legacy/sharing | proposed_extension |
| V3-UI-069 | /practice/methods/:id/source-conflicts | proposed_extension |

| Cấp | Báo cáo | Sản phẩm |
| --- | --- | --- |
| 1 | Self Signal | LC-L1 |
| 2 | Inner Architecture | LC-L2 |
| 3 | Behavior Code | LC-L3 |
| 4 | Work & Wealth | LC-L4 |
| 5 | Relationship Field | LC-L5 |
| 6 | Life Timeline | LC-L6 |
| 7 | Body Intelligence | LC-L7 |
| 8 | Mission Path | LC-L8 |
| 9 | Full Life Code | LC-L9 |

| Method | Tên | Gói nghiên cứu |
| --- | --- | --- |
| CAL-CIVIL | Lịch và múi giờ | AF-23 |
| CAL-TERMS | 24 tiết khí | AF-23 |
| CAL-LUNAR | Âm–dương lịch | AF-23 |
| BAZI-PILLARS | Bốn trụ | AF-23 |
| BAZI-RELATIONS | Tàng can, thập thần, quan hệ | AF-23 |
| BAZI-LUCK | Khởi vận và đại vận | AF-23 |
| ZIWEI-CHART | An cung và sao | AF-23 |
| ZIWEI-TRANSFORM | Tứ hóa và hạn | AF-23 |
| HELAC-IRON | Hà Lạc/Thiết Bản | AF-23 |
| ICHING-LINES | Sáu hào và quẻ biến | AF-23 |
| ICHING-TEXT | Quẻ/hào và văn bản | AF-23 |
| LIUYAO-MAIHOA | Lục Hào/Mai Hoa | AF-23 |
| QIMEN | Kỳ Môn | AF-23 |
| LIUREN | Đại Lục Nhâm | AF-23 |
| TAIYI | Thái Ất | AF-23 |
| FENGSHUI | Phong thủy không gian | AF-23 |
| VASTU | Vastu | AF-23 |
| PLACE-OBSERVE | Không gian thực tế | AF-23 |
| JYOTISH | Jyotish lá số | AF-23 |
| DASHA | Daśā và quá cảnh | AF-23 |
| NADI | Nadi văn bản | AF-23 |
| ASTRO-EPHEMERIS | Thiên thể và hệ nhà | AF-23 |
| ASTRO-CYCLES | Quá cảnh/tiến triển | AF-23 |
| ASTRO-HISTORICAL | Hy Lạp/Latin/Ả Rập | AF-23 |
| REGIONAL-ASIAN | Saju, Shichū Suimei, Tây Tạng | AF-23 |
| REGIONAL-SEA | Thái, Myanmar, Weton/Pawukon | AF-23 |
| MAYA | Lịch Maya | AF-23 |
| NUM23 | 23 chỉ số số–tên | AF-10 |
| PSYCHO17 | Psychomatrix 17 vị trí | AF-23 |
| NUM-LIFE-CYCLES | Chu kỳ, đỉnh cao và thử thách | AF-23 |
| LETTER-NONLATIN | Gematria/Abjad/Isopsephy | AF-23 |
| BCLC64 | Bát Cực 64 cặp | AF-12 |
| BCLC-MODIFIERS | Số 0 và 5 | AF-12 |
| BCLC-COMBINATION | Tổ hợp và chế hóa | AF-12 |
| TAIL80 | Mã đuôi 80 | AF-23 |
| NUMBER-CONTEXT | SIM/serial/biển/địa chỉ | AF-23 |
| NAME-UNICODE | Tên và Unicode | AF-23 |
| NAME-SEMANTICS | Ngữ nghĩa tên | AF-23 |
| NAME-BRAND | Tên thường dùng/doanh nghiệp | AF-23 |
| HAND | Bàn tay | AF-23 |
| FACE | Khuôn mặt | AF-23 |
| FOOT-VOICE | Chân, giọng và dáng | AF-23 |
| TAROT | Tarot/Lenormand/Oracle | AF-23 |
| RUNE-GEOMANCY | Rune/geomancy | AF-23 |
| IFA-DREAM | Ifá và giấc mơ | AF-23 |
| HUMAN-DESIGN | Human Design | AF-23 |
| GENE-KEYS | Gene Keys | AF-23 |
| HNH-REFLECTION | Ngữ pháp HNH | AF-23 |
| CONTEMPLATION | Tu tập và thực hành nội tâm | AF-23 |
| IPIP | Nhân cách và bảng hỏi | AF-23 |
| VALUES-INTEREST | Giá trị/hứng thú | AF-23 |
| PSYCHOMETRIC | Đánh giá đo lường | AF-23 |
| CAREER | Nghề, vai trò và kỹ năng | AF-23 |
| CASHFLOW | Nguồn lực và dòng tiền | AF-23 |
| RELATIONSHIPS | Quan hệ nhiều chủ thể | AF-23 |
| RESONANCE | 12 trường đồng nhịp | AF-23 |
| NUTRITION-LIFESTYLE | Ăn gần nguồn, lịch sinh hoạt | AF-23 |
| LIFE-DESIGN | 30/90 ngày và chuyển giao | AF-23 |
| LINEAGE | Đồ thị nguồn và nhận định | AF-23 |
| POLICY | Quyền và tự động hóa | AF-23 |
| REPORT | Báo cáo và bản sách | AF-23 |
| EVALUATION | Kiểm thử và hiệu chỉnh | AF-23 |

## Nguồn chuẩn

- [Tổng kế hoạch r3](../2026-10-30-r3/MASTER_PLAN_RECONCILED.md)
- [Backlog 316](../2026-10-30-r3/execution/BACKLOG_316_NORMALIZED.json) và [Hàng đợi 28 AF](../2026-10-30-r3/execution/SPRINT_EXECUTION_QUEUE.json)
- [Board backend](INDEPENDENT_COMPLETION_BOARD.json) và [kiểm chứng vòng vá](REMEDIATION_INDEPENDENT_RECHECK.md)
- [Kế hoạch DEV và 12 demo](../2026-10-29-r2/execution/DEV_HANDOFF.md)
