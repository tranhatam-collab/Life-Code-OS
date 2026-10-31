# Hợp đồng nghiệp vụ cho 86 API ngoài Level 1

Bản đề xuất ngày 30/10/2026. Mỗi operation giữ nguyên ID và đường dẫn trong catalog cũ. Bảng này bổ sung đầu vào, đầu ra, điều kiện nghiệp vụ và một ca nghiệm thu riêng; **chưa phải JSON Schema hoàn chỉnh và chưa được chạy qua ứng dụng**. AF-22 điều phối; vai trò và gói triển khai theo từng miền được ghi bên dưới.

Đọc [quy ước và nghiên cứu nền](DOMAIN_CONTRACT_RULES.md) trước khi triển khai. Bản máy đọc: [API_DOMAIN_CONTRACT_MATRIX.json](API_DOMAIN_CONTRACT_MATRIX.json). Mọi ca bên dưới phải bổ sung kiểm quyền, lỗi, schema, retry và race theo quy ước chung; một ca riêng không thay bộ kiểm đầy đủ.

## catalog

Chủ trì: Knowledge + API. Gói: AF-09, AF-22.

### health — `GET /health`

- **Đầu vào:** Không nhận dữ liệu người dùng

- **Đầu ra đề xuất:** 200 {status:ok}; 503 {status:degraded}

- **Điều kiện nghiệp vụ:** Public chỉ trả liveness; readiness có dependency details thuộc đường vận hành riêng

- **Ca nghiệm thu riêng chưa chạy:** DB lỗi không lộ binding, stack hoặc secret trong response



### catalog — `GET /catalog`

- **Đầu vào:** locale; cursor; limit 1..100

- **Đầu ra đề xuất:** 200 items {product_id,release_id,title,availability}; next_cursor

- **Điều kiện nghiệp vụ:** Chỉ catalog đã công bố; giá phải gắn price_version và currency nếu đã duyệt, chưa duyệt để unavailable

- **Ca nghiệm thu riêng chưa chạy:** Catalog locale chưa có bản dịch không tự ghép nội dung từ bản draft



### methods — `GET /methods`

- **Đầu vào:** locale; cursor; limit 1..100

- **Đầu ra đề xuất:** 200 items {method_id,release_id,state,input_requirements}; next_cursor

- **Điều kiện nghiệp vụ:** Public DTO chỉ metadata được phép; entitlement và rights quyết định chi tiết

- **Ca nghiệm thu riêng chưa chạy:** Method frozen không còn xuất hiện như available_to_compute



### methodDetail — `GET /methods/{methodId}`

- **Đầu vào:** methodId; release_id tùy chọn

- **Đầu ra đề xuất:** 200 {method_id,release_id,input_requirements,limitations,source_summary}

- **Điều kiện nghiệp vụ:** Resolve một version cụ thể; không trả toàn văn có bản quyền từ metadata endpoint

- **Ca nghiệm thu riêng chưa chạy:** release_id không thuộc methodId bị từ chối



### getLifeDomains — `GET /lifetime/domains`

- **Đầu vào:** locale; catalog_release_id

- **Đầu ra đề xuất:** 200 {release_id,domains:[{domain_id,label,description}]}

- **Điều kiện nghiệp vụ:** Catalog public không chứa điểm, tên hay trạng thái người dùng

- **Ca nghiệm thu riêng chưa chạy:** So sánh hai session cho cùng catalog không phát sinh dữ liệu cá nhân



## identity

Chủ trì: Security + Backend. Gói: AF-02, AF-07, AF-22.

### login — `GET /auth/login`

- **Đầu vào:** return_path thuộc allowlist; client_kind web/mobile/desktop

- **Đầu ra đề xuất:** 302 redirect đến issuer đã cấu hình; cookie giao dịch ngắn hạn

- **Điều kiện nghiệp vụ:** Authorization code + PKCE S256; transaction gắn browser/client và issuer; không nhận issuer URL tùy ý

- **Ca nghiệm thu riêng chưa chạy:** return_path sang domain lạ và scheme tự chọn bị từ chối trước redirect



### authCallback — `GET /auth/callback`

- **Đầu vào:** code; state; issuer response theo adapter

- **Đầu ra đề xuất:** 303 về return_path đã lưu; tạo session mới bằng Set-Cookie

- **Điều kiện nghiệp vụ:** Consume transaction một lần, kiểm state/PKCE/issuer và OIDC token qua thư viện; xoay session, không log code

- **Ca nghiệm thu riêng chưa chạy:** Replay callback, sai issuer hoặc sai verifier không tạo account/session



### logout — `POST /auth/logout`

- **Đầu vào:** Body rỗng; CSRF header; session cookie

- **Đầu ra đề xuất:** 204 và cookie hết hạn

- **Điều kiện nghiệp vụ:** Thu hồi session hiện tại trước response; IdP global logout là năng lực riêng, không ngầm hứa đăng xuất mọi thiết bị

- **Ca nghiệm thu riêng chưa chạy:** Tab khác dùng session đã logout nhận 401 kể cả cache hit



## subject_and_observation

Chủ trì: Data + Backend. Gói: AF-03, AF-08, AF-22.

### subjects — `GET /subjects`

- **Đầu vào:** cursor; limit 1..100; filter theo quyền

- **Đầu ra đề xuất:** 200 items {subject_id,display_name,subject_kind,status,head_profile_version_id}; next_cursor

- **Điều kiện nghiệp vụ:** Account chỉ thấy subject có quyền; field projection không mở rộng qua list

- **Ca nghiệm thu riêng chưa chạy:** Cursor của account A không đọc trang subject của B



### subject — `GET /subjects/{subjectId}`

- **Đầu vào:** subjectId

- **Đầu ra đề xuất:** 200 Subject cùng ETag current head

- **Điều kiện nghiệp vụ:** Quyền subject.read; status deleting vẫn chỉ trả trạng thái tối thiểu cho chủ thể có quyền

- **Ca nghiệm thu riêng chưa chạy:** Thu hồi grant giữa list và detail làm detail bị từ chối



### overview — `GET /subjects/{subjectId}/overview`

- **Đầu vào:** subjectId; product_scope

- **Đầu ra đề xuất:** 200 {profile_version_id,available_sections,coverage,latest_visible_report_ids}

- **Điều kiện nghiệp vụ:** Overview là projection có provenance; không tạo điểm LCI từ số trường đã điền

- **Ca nghiệm thu riêng chưa chạy:** Thiếu dữ liệu không tự trở thành coverage 100 hoặc điểm tâm lý



### observations — `GET /subjects/{subjectId}/observations`

- **Đầu vào:** subjectId; from/to date; cursor; limit 1..100

- **Đầu ra đề xuất:** 200 observation items và next_cursor

- **Điều kiện nghiệp vụ:** Gắn source_kind, observed_at, recorded_at, field scope; không trộn self_report với verified observation

- **Ca nghiệm thu riêng chưa chạy:** Hai quan sát mâu thuẫn vẫn được giữ cùng nguồn và thời điểm



### observation — `POST /subjects/{subjectId}/observations`

- **Đầu vào:** observed_at ISO; observation_type thuộc registry; value theo type; source_note tối đa 1000 ký tự

- **Đầu ra đề xuất:** 201 {observation_id,subject_id,source_kind,observed_at,recorded_at,version}

- **Điều kiện nghiệp vụ:** Source kind do server xác định từ kênh; sửa sai tạo superseding record, không sửa lịch sử im lặng

- **Ca nghiệm thu riêng chưa chạy:** Client gửi verified_source flag không nâng cấp nguồn tự khai



### questionnaireResponse — `POST /subjects/{subjectId}/questionnaire-responses`

- **Đầu vào:** instrument_release_id; answers [{item_id,value}]; completed_at; purpose_id

- **Đầu ra đề xuất:** 201 {response_id,instrument_release_id,missing_item_ids,scoring_state}

- **Điều kiện nghiệp vụ:** Quyền instrument/translation; item IDs duy nhất, range theo release; thiếu item theo manual, không tự bù trung bình

- **Ca nghiệm thu riêng chưa chạy:** Item đảo chiều và item thiếu có expected score độc lập; sai locale release bị từ chối



### plans — `GET /subjects/{subjectId}/plans`

- **Đầu vào:** subjectId; cursor; limit 1..100; status filter

- **Đầu ra đề xuất:** 200 plan summaries {plan_id,report_id,goal_text,action_counts}; next_cursor

- **Điều kiện nghiệp vụ:** Chỉ plan cùng subject và quyền hiện tại; không suy done từ số ngày đã trôi

- **Ca nghiệm thu riêng chưa chạy:** Report bị withdraw không xóa nhật ký hành động nhưng đánh dấu nguồn không còn hiệu lực



### timeline — `GET /subjects/{subjectId}/timeline`

- **Đầu vào:** subjectId; from/to; cursor; limit 1..100

- **Đầu ra đề xuất:** 200 events {event_id,event_kind,observed_at,source_ref,uncertainty}; next_cursor

- **Điều kiện nghiệp vụ:** Timeline v2 là sự kiện có nguồn, phân biệt dự kiến với đã xảy ra; không gọi legacy score path

- **Ca nghiệm thu riêng chưa chạy:** Ngày sinh không đầy đủ không tạo ngày sự kiện hoặc dự báo giả



### resolveHypotheses — `POST /subjects/{subjectId}/hypotheses/resolve`

- **Đầu vào:** subjectId; selected_hypothesis_id; base_version_id; evidence_refs; reason

- **Đầu ra đề xuất:** 201 {profile_version_id,resolution_id,supersedes}

- **Điều kiện nghiệp vụ:** Quyền sửa hồ sơ, CAS current head; giả thuyết đã chọn vẫn giữ nguồn và alternatives; không chọn bằng độ hấp dẫn report

- **Ca nghiệm thu riêng chưa chạy:** Concurrent resolution chỉ một CAS thắng, lần thua không tạo version mồ côi



## consent_and_policy

Chủ trì: Privacy + Security + Backend. Gói: AF-07, AF-20, AF-22.

### consents — `GET /subjects/{subjectId}/consents`

- **Đầu vào:** subjectId; purpose_id tùy chọn; cursor

- **Đầu ra đề xuất:** 200 consent decisions {decision_id,purpose_id,notice_version,decision,recorded_at}; next_cursor

- **Điều kiện nghiệp vụ:** Hiển thị lịch sử và effective state riêng; mua hàng không đồng nghĩa chấp thuận mọi mục đích

- **Ca nghiệm thu riêng chưa chạy:** Notice version mới không sửa decision lịch sử



### consentDecision — `POST /subjects/{subjectId}/consents`

- **Đầu vào:** purpose_id; notice_version; decision grant/withdraw; locale

- **Đầu ra đề xuất:** 201 {decision_id,effective_state,recorded_at}

- **Điều kiện nghiệp vụ:** Actor đủ tư cách quyết định cho subject; withdrawal tạo event và vô hiệu hóa tác vụ liên quan

- **Ca nghiệm thu riêng chưa chạy:** Retry withdrawal không tạo hai hiệu ứng; job đang chờ phải recheck



### grants — `GET /subjects/{subjectId}/grants`

- **Đầu vào:** subjectId; cursor; limit 1..100

- **Đầu ra đề xuất:** 200 grants {grant_id,grantee_id,purpose_id,field_ids,expires_at,state}; next_cursor

- **Điều kiện nghiệp vụ:** Danh sách grant chỉ owner hoặc người quản trị có phạm vi; không lộ grant của subject khác

- **Ca nghiệm thu riêng chưa chạy:** Delegate không đọc được toàn bộ danh bạ người nhận nếu chỉ có quyền một trường



### grant — `POST /subjects/{subjectId}/grants`

- **Đầu vào:** grantee_id; purpose_id; field_ids không trùng; actions; expires_at bắt buộc

- **Đầu ra đề xuất:** 201 {grant_id,state,expires_at,authorization_version}

- **Điều kiện nghiệp vụ:** Grantor chỉ cấp tập con quyền mình có; deny unknown field/action; expiry tương lai, hữu hạn theo policy

- **Ca nghiệm thu riêng chưa chạy:** Field wildcard, ngày hết hạn sai và quyền vượt grantor đều bị từ chối



### revokeGrant — `DELETE /grants/{grantId}`

- **Đầu vào:** grantId; If-Match version

- **Đầu ra đề xuất:** 204

- **Điều kiện nghiệp vụ:** Revoke idempotent cho actor có quyền; transaction tăng authorization version và outbox invalidation

- **Ca nghiệm thu riêng chưa chạy:** URL tải đã tạo trước revoke không còn cho tải tại proxy kiểm quyền



## analysis_jobs_and_provenance

Chủ trì: Method Engineer + Backend + SRE. Gói: AF-09, AF-14, AF-15, AF-22.

### cancelAnalysis — `POST /analysis-runs/{runId}/cancel`

- **Đầu vào:** runId; reason_code user_cancel/superseded

- **Đầu ra đề xuất:** 200 {run_id,status,cancellation_requested_at}

- **Điều kiện nghiệp vụ:** queued chuyển cancelled; running đặt cancellation_requested; terminal giữ terminal và trả no-op; không hứa đã dừng ngay

- **Ca nghiệm thu riêng chưa chạy:** Cancel đua worker completion không publish kết quả sau khi quyền bị thu hồi



### methodResult — `GET /results/{resultId}`

- **Đầu vào:** resultId

- **Đầu ra đề xuất:** 200 MethodResult với calculation theo method release

- **Điều kiện nghiệp vụ:** Recheck subject/profile/result ownership và release state; output validate canonical schema

- **Ca nghiệm thu riêng chưa chạy:** Result thuộc subject B không được đọc bằng run của A



### jobStatus — `GET /jobs/{jobId}`

- **Đầu vào:** jobId

- **Đầu ra đề xuất:** 200 {job_id,job_type,state,progress_stage,failure_code,updated_at}

- **Điều kiện nghiệp vụ:** Ánh xạ owner từ job server; progress stage không giả phần trăm; bỏ payload riêng tư khỏi error

- **Ca nghiệm thu riêng chưa chạy:** Worker exception chứa DOB/SQL được thay bằng failure_code



### compareRuns — `POST /analysis-runs/compare`

- **Đầu vào:** run_ids đúng 2; comparison_scope; purpose_id

- **Đầu ra đề xuất:** 200 {left_run_id,right_run_id,input_changes,release_changes,result_differences,limitations}

- **Điều kiện nghiệp vụ:** Quyền cả hai run; cùng subject, không đổi unit/variant ngầm

- **Ca nghiệm thu riêng chưa chạy:** Hai method releases không tương thích trả incomparable thay vì một điểm chênh lệch



### runTrace — `GET /analysis-runs/{runId}/trace`

- **Đầu vào:** runId; cursor; limit 1..100

- **Đầu ra đề xuất:** 200 steps {step_id,rule_id,input_refs,output_refs,version}; next_cursor

- **Điều kiện nghiệp vụ:** Trace lọc theo field grants và rights; không trả raw prompt/secret

- **Ca nghiệm thu riêng chưa chạy:** Quyền result summary không tự cho xem mọi input trong trace



### runDependencies — `GET /analysis-runs/{runId}/dependencies`

- **Đầu vào:** runId

- **Đầu ra đề xuất:** 200 {run_id,nodes,edges,blocked_nodes}

- **Điều kiện nghiệp vụ:** DAG có version/hash, chỉ dependency liên quan và được phép; cycle là lỗi thiết kế

- **Ca nghiệm thu riêng chưa chạy:** Release bị freeze khiến node phụ thuộc hiện blocked, không chạy fallback khác variant



### claimProvenance — `GET /claims/{claimId}/provenance`

- **Đầu vào:** claimId

- **Đầu ra đề xuất:** 200 {claim_id,source_refs,rule_refs,input_refs,review_state,limitations}

- **Điều kiện nghiệp vụ:** Citation không là quyền xem tài liệu gốc; mọi reference phải resolve có scope

- **Ca nghiệm thu riêng chưa chạy:** Reference bị xóa trả redacted/tombstone hợp lệ, không dereference tài nguyên khác tenant



### createAnalysisBundle — `POST /analysis-bundles`

- **Đầu vào:** subject_id; profile_version_id; method_release_ids 1..20; purpose_id; configuration_by_method

- **Đầu ra đề xuất:** 202 {bundle_id,state:queued,job_id,child_run_ids}

- **Điều kiện nghiệp vụ:** Server dựng DAG từ releases đã duyệt, quota dựa tổng child jobs; bundle không vượt quyền từng method

- **Ca nghiệm thu riêng chưa chạy:** Một method không đủ quyền làm request bị từ chối toàn bộ trước enqueue



### getAnalysisBundle — `GET /analysis-bundles/{bundle_id}`

- **Đầu vào:** bundle_id

- **Đầu ra đề xuất:** 200 {bundle_id,state,children:[{run_id,state}],partial_reasons}

- **Điều kiện nghiệp vụ:** Partial không được báo succeeded; result link recheck quyền từng child

- **Ca nghiệm thu riêng chưa chạy:** Một child thất bại không bị thay bằng output mẫu



### cancelAnalysisBundle — `POST /analysis-bundles/{bundle_id}/cancel`

- **Đầu vào:** bundle_id; reason_code

- **Đầu ra đề xuất:** 200 {bundle_id,state,cancellation_requested_at}

- **Điều kiện nghiệp vụ:** Propagate cancel tới child chưa terminal; outbox dedupe theo bundle và child

- **Ca nghiệm thu riêng chưa chạy:** Retry cancel sau crash không enqueue thêm child hoặc tính phí lần hai



## reports_and_artifacts

Chủ trì: Report + Security + Backend. Gói: AF-16, AF-18, AF-19, AF-22.

### reports — `GET /subjects/{subjectId}/reports`

- **Đầu vào:** subjectId; product_id tùy chọn; cursor; limit 1..100

- **Đầu ra đề xuất:** 200 report summaries {report_id,revision_id,review_state,created_at}; next_cursor

- **Điều kiện nghiệp vụ:** Chỉ report có quyền; draft/published/withdrawn tách rõ trong list

- **Ca nghiệm thu riêng chưa chạy:** Người được chia sẻ published không nhìn thấy draft mới chưa review



### reportRevisions — `GET /reports/{reportId}/revisions`

- **Đầu vào:** reportId; cursor; limit 1..100

- **Đầu ra đề xuất:** 200 revisions {revision_id,snapshot_digest,supersedes,review_state}; next_cursor

- **Điều kiện nghiệp vụ:** Revision bất biến; historical access vẫn cần quyền hiện tại

- **Ca nghiệm thu riêng chưa chạy:** Revision trước revoke không trở thành đường vòng xem dữ liệu đã thu hồi



### review — `POST /reports/{reportId}/reviews`

- **Đầu vào:** reportId; snapshot_digest; decision approve/request_changes; findings

- **Đầu ra đề xuất:** 201 {review_id,snapshot_digest,reviewer_id,decision}

- **Điều kiện nghiệp vụ:** Reviewer lấy từ actor; không tự review khi policy cần độc lập; review gắn đúng digest

- **Ca nghiệm thu riêng chưa chạy:** Sửa snapshot sau review làm publish từ chối digest cũ



### reviewReportV2 — `POST /reports/{reportId}/review`

- **Đầu vào:** reportId; snapshot_digest; decision approve/request_changes; findings

- **Đầu ra đề xuất:** 201 cùng review receipt của endpoint reviews

- **Điều kiện nghiệp vụ:** Hai đường review là alias có cùng policy/service; namespace idempotency chung theo hành động

- **Ca nghiệm thu riêng chưa chạy:** Cùng key gửi qua cả hai alias chỉ tạo một review event



### publish — `POST /reports/{reportId}/publish`

- **Đầu vào:** reportId; snapshot_digest; review_ids; If-Match

- **Đầu ra đề xuất:** 200 {report_id,published_revision_id,published_at}

- **Điều kiện nghiệp vụ:** CAS draft đã review đúng digest; recheck grants/releases/content rights trước publish; không nhận approved=true

- **Ca nghiệm thu riêng chưa chạy:** Freeze method giữa review và publish làm publish bị từ chối



### withdrawReportV2 — `POST /reports/{reportId}/withdraw`

- **Đầu vào:** reportId; reason_code; affected_revision_ids; If-Match

- **Đầu ra đề xuất:** 200 {report_id,state:withdrawn,withdrawal_receipt_id}

- **Điều kiện nghiệp vụ:** Người có quyền withdraw; lưu lý do có kiểm soát, hủy access artifact và thông báo qua queue

- **Ca nghiệm thu riêng chưa chạy:** Published link sau withdrawal trả trạng thái an toàn, không bản cache cũ



### exportReport — `POST /reports/{reportId}/exports`

- **Đầu vào:** reportId; revision_id; format pdf/docx/json; locale

- **Đầu ra đề xuất:** 202 {job_id,artifact_id,state:queued}

- **Điều kiện nghiệp vụ:** Render chỉ từ snapshot đã cho phép; content-type và escape đúng renderer; locale phải thuộc revision

- **Ca nghiệm thu riêng chưa chạy:** Payload HTML/script trong note không thực thi khi render/export



### downloadArtifact — `GET /artifacts/{artifactId}/download`

- **Đầu vào:** artifactId

- **Đầu ra đề xuất:** 200 stream với Content-Type, Content-Disposition và Cache-Control private/no-store

- **Điều kiện nghiệp vụ:** Proxy kiểm quyền, artifact state, expiry và withdrawal trước stream; đường object storage không public

- **Ca nghiệm thu riêng chưa chạy:** Replay URL sau revoke, đổi artifactId và HEAD/Range đều chịu cùng policy



## commerce

Chủ trì: Finance + Backend + Security. Gói: AF-26, AF-22.

### order — `POST /orders`

- **Đầu vào:** product_release_id; price_version_id; quantity 1; territory_id

- **Đầu ra đề xuất:** 201 {order_id,amount_minor,currency,price_version_id,state:pending,expires_at}

- **Điều kiện nghiệp vụ:** Số tiền nguyên do server chốt theo price version; currency được hỗ trợ chính xác; eligibility chưa đủ thì deny

- **Ca nghiệm thu riêng chưa chạy:** Client gửi amount/currency/discount tùy ý bị từ chối hoặc không được dùng làm authority



### orderStatus — `GET /orders/{orderId}`

- **Đầu vào:** orderId

- **Đầu ra đề xuất:** 200 {order_id,state,amount_minor,currency,payment_state,entitlement_state}

- **Điều kiện nghiệp vụ:** Owner order; payment và entitlement có trạng thái riêng; chưa đối soát không gọi settled

- **Ca nghiệm thu riêng chưa chạy:** Return URL success giả không đổi pending thành paid



### checkout — `POST /orders/{orderId}/checkout`

- **Đầu vào:** orderId; payment_method_id thuộc allowlist

- **Đầu ra đề xuất:** 201 {checkout_id,provider_id,redirect_url,expires_at}

- **Điều kiện nghiệp vụ:** Một checkout còn hiệu lực cho order/key; endpoint provider do server cấu hình; không nhận arbitrary callback URL

- **Ca nghiệm thu riêng chưa chạy:** Double-click không tạo hai payment intents; stale price order yêu cầu đặt lại



### requestRefund — `POST /orders/{orderId}/refund-requests`

- **Đầu vào:** orderId; amount_minor; reason_code; note tối đa 1000 ký tự

- **Đầu ra đề xuất:** 202 {refund_request_id,state:requested}

- **Điều kiện nghiệp vụ:** Refund request không đồng nghĩa refunded; khóa tổng pending+completed không vượt captured refundable balance

- **Ca nghiệm thu riêng chưa chạy:** Hai refund đồng thời không hoàn tiền vượt số đã thu; chargeback xử lý bằng trạng thái riêng



### paymentWebhook — `POST /webhooks/payments/{providerId}`

- **Đầu vào:** providerId allowlist; raw body; signature và timestamp theo provider adapter

- **Đầu ra đề xuất:** 200 sau durable inbox; 400 chữ ký/payload sai; 503 nếu không lưu được

- **Điều kiện nghiệp vụ:** Unique provider/account/event_id; kiểm số tiền, currency, order và trạng thái tại reducer; không dùng cookie/CSRF người dùng

- **Ca nghiệm thu riêng chưa chạy:** Duplicate, sai thứ tự, sai merchant, chữ ký sai và inbox commit fail không cấp entitlement sai



### entitlements — `GET /entitlements`

- **Đầu vào:** product_id tùy chọn; cursor; limit 1..100

- **Đầu ra đề xuất:** 200 {items:[{entitlement_id,product_release_id,state,valid_until}],next_cursor}

- **Điều kiện nghiệp vụ:** Chỉ account hiện tại; entitlement không cấp grant đọc subject; refund/revoke được phản ánh

- **Ca nghiệm thu riêng chưa chạy:** Có quyền sản phẩm nhưng không có subject grant vẫn không đọc report người khác



## privacy_and_offline

Chủ trì: Privacy + Backend + SRE. Gói: AF-20, AF-22.

### privacyExport — `POST /subjects/{subjectId}/data-exports`

- **Đầu vào:** subjectId; scope field IDs; format json; reauth_reference

- **Đầu ra đề xuất:** 202 {request_id,job_id,state:queued}

- **Điều kiện nghiệp vụ:** Reauth gần đây, minimization theo quyền và nguồn; không gộp ghi chú riêng của người khác

- **Ca nghiệm thu riêng chưa chạy:** Export đang chờ gặp revoke phải recompute scope hoặc hủy



### deleteSubject — `POST /subjects/{subjectId}/deletion-jobs`

- **Đầu vào:** subjectId; scope whole_subject; reauth_reference; confirmation_digest

- **Đầu ra đề xuất:** 202 {request_id,job_id,state:queued}

- **Điều kiện nghiệp vụ:** Tombstone/deny reads trước purge; retention hold minh bạch theo dữ liệu cụ thể, không silently mark complete

- **Ca nghiệm thu riêng chưa chạy:** Restore backup phải áp tombstone trước mở traffic; thử đọc subject sau restore



### deletionStatus — `GET /deletion-jobs/{jobId}`

- **Đầu vào:** jobId

- **Đầu ra đề xuất:** 200 {request_id,job_id,state,completed_stores,pending_processors,retention_exceptions}

- **Điều kiện nghiệp vụ:** completed chỉ khi receipts đủ theo graph; không chỉ do xóa bảng chính

- **Ca nghiệm thu riêng chưa chạy:** Processor thất bại khiến state partial hoặc blocked, không completed



### newDeletionV2 — `POST /privacy/deletion-requests`

- **Đầu vào:** subject_id; scope; reauth_reference; confirmation_digest

- **Đầu ra đề xuất:** 202 cùng request/job của deleteSubject

- **Điều kiện nghiệp vụ:** Hai route deletion dùng cùng coordinator và idempotency scope; schema scope cần chốt trước mở rộng field deletion

- **Ca nghiệm thu riêng chưa chạy:** Gọi hai route cho cùng subject/key không tạo hai purge graphs



### deletionStatusV2 — `GET /privacy/deletion-requests/{requestId}`

- **Đầu vào:** requestId

- **Đầu ra đề xuất:** 200 cùng public status projection của deletionStatus

- **Điều kiện nghiệp vụ:** Resolve request→job server; owner kiểm ở request và job

- **Ca nghiệm thu riêng chưa chạy:** Request A không được dùng để đọc status job của B



### syncOfflineBatch — `POST /subjects/{subjectId}/offline-batches`

- **Đầu vào:** subjectId; device_id; batch_id; operations 1..100 mỗi op có op_id,base_version_id,type,payload

- **Đầu ra đề xuất:** 200 {batch_id,results:[{op_id,status,server_version_id,error_code}],server_cursor}

- **Điều kiện nghiệp vụ:** Private offline tắt ở v1; khi bật chỉ allowlisted observation/check-in, per-item atomic và dedupe; không last-write-wins cho hồ sơ

- **Ca nghiệm thu riêng chưa chạy:** Replay batch, local clock sai, stale version và revoke giữa batch đều có kết quả riêng không double-write



## automation_and_support

Chủ trì: Support + Backend + SRE. Gói: AF-14, AF-27, AF-22.

### newAutomation — `POST /automations`

- **Đầu vào:** subject_id; template_id; schedule; timezone_id; purpose_id; delivery_channel; consent_reference

- **Đầu ra đề xuất:** 201 {automation_id,state:active,next_run_at}

- **Điều kiện nghiệp vụ:** Opt-in riêng; allowlisted template/channel, quota; DST policy rõ và occurrence key ổn định; message gửi chỉ theo quyền đã cấp

- **Ca nghiệm thu riêng chưa chạy:** DST fold không gửi hai lần ngoài policy; job quá hạn không phát hàng loạt khi resume



### stopAutomation — `DELETE /automations/{automationId}`

- **Đầu vào:** automationId

- **Đầu ra đề xuất:** 204

- **Điều kiện nghiệp vụ:** Stop idempotent, tăng generation để job đã enqueue không còn gửi; không hứa thu hồi thông báo đã gửi

- **Ca nghiệm thu riêng chưa chạy:** Worker claim trước stop nhưng gửi sau stop phải recheck generation



### ticket — `POST /support/tickets`

- **Đầu vào:** subject_id tùy chọn; category; message tối đa 4000 ký tự; artifact_refs đã kiểm quyền

- **Đầu ra đề xuất:** 201 {ticket_id,state:open,created_at}

- **Điều kiện nghiệp vụ:** Support không mặc định được xem hồ sơ/report; attachment malware/content policy trước hiển thị

- **Ca nghiệm thu riêng chưa chạy:** Ticket chứa token/DOB không bị ghi toàn bộ vào log hoặc analytics



### ticketStatus — `GET /support/tickets/{ticketId}`

- **Đầu vào:** ticketId

- **Đầu ra đề xuất:** 200 {ticket_id,state,public_updates,updated_at}

- **Điều kiện nghiệp vụ:** Requester và support được phân công; internal notes tách khỏi public projection

- **Ca nghiệm thu riêng chưa chạy:** Người dùng không đọc được internal notes qua include hoặc field selection



## practice_academy_organization

Chủ trì: Product + Education + Privacy. Gói: AF-24, AF-25, AF-22.

### cases — `GET /practice/cases`

- **Đầu vào:** cursor; limit 1..100; case_state

- **Đầu ra đề xuất:** 200 cases {case_id,display_label,state,grant_summary}; next_cursor

- **Điều kiện nghiệp vụ:** Practitioner chỉ thấy case được cấp; credential chuyên gia không thay subject grant

- **Ca nghiệm thu riêng chưa chạy:** Expired case grant loại case khỏi list và chặn detail



### caseDetail — `GET /practice/cases/{caseId}`

- **Đầu vào:** caseId

- **Đầu ra đề xuất:** 200 {case_id,visible_subject_fields,report_refs,case_notes_projection}

- **Điều kiện nghiệp vụ:** Phân biệt ghi chú practitioner và dữ liệu chia sẻ; quyền từng field/purpose còn hiệu lực

- **Ca nghiệm thu riêng chưa chạy:** Practitioner A không xem note riêng của B trên cùng subject



### courses — `GET /academy/courses`

- **Đầu vào:** locale; cursor; limit 1..100

- **Đầu ra đề xuất:** 200 {items:[{course_id,course_release_id,title,level,availability}],next_cursor}

- **Điều kiện nghiệp vụ:** Catalog công bố khác nội dung bài học có license; không bắt mua mọi cấp trước để dùng cấp cao

- **Ca nghiệm thu riêng chưa chạy:** Bản course draft và answer key không lọt vào catalog



### assignment — `POST /academy/assignments`

- **Đầu vào:** course_release_id; assignment_id; submission_artifact_id; attempt_key

- **Đầu ra đề xuất:** 201 {submission_id,state:submitted,attempt_number}

- **Điều kiện nghiệp vụ:** Enrollment, deadline và rubric cùng release; grader không nhận client score

- **Ca nghiệm thu riêng chưa chạy:** Retry upload/submit không tăng attempt; artifact của học viên khác bị từ chối



### verifyCertificate — `GET /certificates/{certificateId}`

- **Đầu vào:** certificateId dạng token ngẫu nhiên không tuần tự

- **Đầu ra đề xuất:** 200 {validity,course_release_id,issued_at,holder_display_opt_in}; 404 không public

- **Điều kiện nghiệp vụ:** Verification metadata tối thiểu theo opt-in, trạng thái revoked/expired rõ; rate limit chống enumeration

- **Ca nghiệm thu riêng chưa chạy:** Withdraw public display xóa tên khỏi verify response và cache



### organizationOverview — `GET /organizations/{organizationId}/overview`

- **Đầu vào:** organizationId; period; allowed_dimension filters

- **Đầu ra đề xuất:** 200 {aggregate_release_id,metrics,suppressed_groups,limitations}

- **Điều kiện nghiệp vụ:** Không xếp hạng cá nhân từ phương pháp biểu tượng; cohort threshold và chống differencing phải được review trước enable

- **Ca nghiệm thu riêng chưa chạy:** Hai query chỉ khác một người không làm lộ giá trị cá nhân; nếu chưa có policy thì endpoint disabled



### partner — `GET /partners/{partnerId}`

- **Đầu vào:** partnerId

- **Đầu ra đề xuất:** 200 {partner_id,public_profile,territories,credential_state}

- **Điều kiện nghiệp vụ:** Public profile có consent; hợp đồng/commission/secret chỉ ở admin projection khác

- **Ca nghiệm thu riêng chưa chạy:** Revoked credential không còn hiển thị như active dù cache còn bản trước



## method_governance

Chủ trì: Method Council + API + SRE. Gói: AF-09, AF-10, AF-12, AF-15, AF-22.

### methodReleaseDraft — `POST /admin/method-releases`

- **Đầu vào:** method_id; source_refs; rule_bundle_digest; configuration_schema_ref; fixtures_digest; license_refs

- **Đầu ra đề xuất:** 201 {release_id,state:draft}

- **Điều kiện nghiệp vụ:** Chỉ role author; source rights/test/reviewer receipt cần riêng; tạo draft không cho phép compute production

- **Ca nghiệm thu riêng chưa chạy:** Client gửi state=released bị từ chối



### quality — `GET /admin/quality`

- **Đầu vào:** period; method_release_id tùy chọn; cursor

- **Đầu ra đề xuất:** 200 {quality_counts,unresolved_findings,receipt_refs}; next_cursor

- **Điều kiện nghiệp vụ:** Metrics phân biệt sampled/not_run/pass/fail; admin scope, không trả dữ liệu cá nhân trong samples

- **Ca nghiệm thu riêng chưa chạy:** Không có test receipt thì quality là unknown, không 100%



### operations — `GET /admin/operations`

- **Đầu vào:** period; service_scope

- **Đầu ra đề xuất:** 200 {queue_health,incident_counts,restore_receipt_refs,release_refs}

- **Điều kiện nghiệp vụ:** SRE scope; summary không chứa credentials, raw user payload hoặc tự tạo quyền deploy

- **Ca nghiệm thu riêng chưa chạy:** Caller support role không xem privileged runtime config



### previewMethod — `POST /methods/{methodId}/preview`

- **Đầu vào:** methodId; fixture_id thuộc curated synthetic set; release_id

- **Đầu ra đề xuất:** 200 {preview_result,synthetic:true,limitations}

- **Điều kiện nghiệp vụ:** Preview không nhận dữ liệu thật tự do; resource quotas, nonproduction release rõ

- **Ca nghiệm thu riêng chưa chạy:** Đưa tên/DOB người thật vào extra field bị từ chối và không lưu



### methodDependencies — `GET /methods/{methodId}/dependencies`

- **Đầu vào:** methodId; release_id

- **Đầu ra đề xuất:** 200 {nodes:[{release_id,state}],edges,unresolved_dependencies}

- **Điều kiện nghiệp vụ:** Version-pinned DAG; không tự lấy latest thay dependency bị thiếu

- **Ca nghiệm thu riêng chưa chạy:** Cycle hoặc missing release giữ blocked, không flatten làm mất node



### methodTestVectors — `GET /methods/{methodId}/test-vectors`

- **Đầu vào:** methodId; release_id; cursor; limit 1..100

- **Đầu ra đề xuất:** 200 {items:[{fixture_id,input,expected,source_ref}],next_cursor}

- **Điều kiện nghiệp vụ:** Chỉ fixture có quyền phân phối và synthetic/deidentified đã review

- **Ca nghiệm thu riêng chưa chạy:** Fixture nhập từ nguồn hạn chế không được public dù method metadata public



### releaseImpact — `GET /operations/method-releases/{releaseId}/impact`

- **Đầu vào:** releaseId; cursor; limit 1..100

- **Đầu ra đề xuất:** 200 {affected_run_count,affected_report_count,visible_refs,next_cursor}

- **Điều kiện nghiệp vụ:** Operator scope; phân trang IDs có kiểm quyền, tính closure dependencies không chỉ direct method

- **Ca nghiệm thu riêng chưa chạy:** Freeze dependency cấp hai tìm được report phụ thuộc qua adapter



### freezeMethod — `POST /operations/method-releases/{releaseId}/freeze`

- **Đầu vào:** releaseId; reason_code; incident_ref; If-Match

- **Đầu ra đề xuất:** 200 {release_id,state:frozen,impact_job_id}

- **Điều kiện nghiệp vụ:** Operator có quyền, append audit, block new compute và queue impact; unfreeze là quy trình riêng

- **Ca nghiệm thu riêng chưa chạy:** Concurrent publish/compute sau freeze commit bị từ chối theo authorization/release version



### getMethodSourceConflicts — `GET /methods/{method_id}/source-conflicts`

- **Đầu vào:** method_id; release_id; cursor

- **Đầu ra đề xuất:** 200 {items:[{conflict_id,rule_key,variants,status,source_refs}],next_cursor}

- **Điều kiện nghiệp vụ:** Conflict chưa resolve giữ nhiều variant; không hợp thức hóa bằng đa số website

- **Ca nghiệm thu riêng chưa chạy:** Hai edition khác nhau không bị gộp thành một rule không nguồn



### getMethodVersionHistory — `GET /methods/{method_id}/versions`

- **Đầu vào:** method_id; cursor; limit 1..100

- **Đầu ra đề xuất:** 200 {items:[{release_id,state,source_digest,change_summary}],next_cursor}

- **Điều kiện nghiệp vụ:** Append-only lịch sử; version rollback không xóa nguồn/cảnh báo cũ

- **Ca nghiệm thu riêng chưa chạy:** Frozen release vẫn có lịch sử nhưng không được coi usable



## symbolic_methods_and_comparison

Chủ trì: Method Engineer + Method Council. Gói: AF-10, AF-11, AF-12, AF-23, AF-22.

### computeNumerologyFull — `POST /numbers/numerology-full`

- **Đầu vào:** subject_id; profile_version_id; method_release_id; NumerologyConfig

- **Đầu ra đề xuất:** 202 {run_id,state:queued}; result qua canonical analysis API

- **Điều kiện nghiệp vụ:** Adapter của analyze, cùng idempotency/action/quota; không dùng demo dispatcher trực tiếp

- **Ca nghiệm thu riêng chưa chạy:** all_digits và reduced_components của 1990-01-02 khác compound dưới master policy



### computeBatCuc — `POST /numbers/bat-cuc`

- **Đầu vào:** number_asset_id; asset_version_id; method_release_id; zero_five_policy strict/diagnostic_bridge

- **Đầu ra đề xuất:** 202 {run_id,state:queued}; output giữ pairs/spans/coverage/missing_rules

- **Điều kiện nghiệp vụ:** Giữ số dạng string, không bỏ leading zero; bridge là chẩn đoán, không nâng lên luận đoán đủ nguồn

- **Ca nghiệm thu riêng chưa chạy:** 12034 có coverage 2/4 trong base-pair mode; 150034 không âm thầm thành 134



### computePsychomatrix — `POST /numbers/psychomatrix`

- **Đầu vào:** subject_id; profile_version_id; method_release_id; variant_id

- **Đầu ra đề xuất:** 202 {run_id,state:queued}; result {counts,derived_steps,variant_id,limitations}

- **Điều kiện nghiệp vụ:** Mỗi variant có rule source và oracle riêng; label không thành chẩn đoán tâm lý

- **Ca nghiệm thu riêng chưa chạy:** Count zero và missing ngày sinh khác nhau; variant chưa đủ nguồn trả unavailable



### compareNumberAssets — `POST /numbers/compare`

- **Đầu vào:** asset_version_ids 2..10; method_release_id; comparison_dimensions

- **Đầu ra đề xuất:** 202 {run_id,state:queued}; pairwise results và comparability reasons

- **Điều kiện nghiệp vụ:** Quyền từng asset; same release/policy; không xuất best-number hoặc tỷ lệ thành công thiếu evidence

- **Ca nghiệm thu riêng chưa chạy:** Asset khác độ dài/coverage hiển thị hạn chế, không xếp hạng bằng tổng cặp thô



### compareNameVariants — `POST /names/compare`

- **Đầu vào:** subject_id; profile_version_id; candidates 2..10 có name_text và confirmed_mapping; method_release_id

- **Đầu ra đề xuất:** 202 {run_id,state:queued}; per-variant traces và differences

- **Điều kiện nghiệp vụ:** Cùng subject, DOB và policy; tên phương án không tự ghi đè tên hồ sơ

- **Ca nghiệm thu riêng chưa chạy:** Đổi dấu/Unicode tương đương không làm tăng điểm do lỗi normalization



### composeLifetime — `POST /lifetime/compose`

- **Đầu vào:** subject_id; profile_version_id; run_ids; observation_ids; domain_ids; as_of_date

- **Đầu ra đề xuất:** 202 {job_id,composition_id,state:queued}

- **Điều kiện nghiệp vụ:** Tách sự kiện, chu kỳ theo quy ước và kế hoạch; không dự đoán tuổi thọ, bệnh hay chắc chắn sự kiện

- **Ca nghiệm thu riêng chưa chạy:** Thiếu span policy trả partial với lý do, không tạo đủ timeline bằng text AI



### getBatCucTable — `GET /numbers/bat-cuc/table`

- **Đầu vào:** release_id; locale

- **Đầu ra đề xuất:** 200 {table_release_id,pairs,zero_five_policy,source_refs,limitations}

- **Điều kiện nghiệp vụ:** Quyền nguồn/release; 64 base pairs đủ identity, không chèn hai hệ mâu thuẫn vào một bảng

- **Ca nghiệm thu riêng chưa chạy:** Toàn bộ 100 cặp chữ số có trạng thái defined/unmapped tường minh



### resonanceSummaryV2 — `GET /subjects/{subjectId}/resonance/summary`

- **Đầu vào:** subjectId; profile_version_id; method_release_ids

- **Đầu ra đề xuất:** 200 {supported_comparisons,incomparable_results,coverage,limitations}

- **Điều kiện nghiệp vụ:** Không cộng các thang khác unit thành LCI/resonance score nếu chưa có mô hình được kiểm; read-only projection

- **Ca nghiệm thu riêng chưa chạy:** Chỉ có symbolic outputs thì không xuất probability hoặc success_rate



## territory_and_legacy_transfer

Chủ trì: Legal reviewer + Product + Security. Gói: AF-24, AF-25, AF-26, AF-22.

### countryPackReview — `POST /admin/country-packs`

- **Đầu vào:** country_id; pack_release_id; evidence_refs; decision; reviewer_scope

- **Đầu ra đề xuất:** 201 {review_id,pack_release_id,decision,unresolved_gates}

- **Điều kiện nghiệp vụ:** Review theo role và tài liệu có thời hạn; không tự tạo legal approval từ checkbox

- **Ca nghiệm thu riêng chưa chạy:** Nguồn pháp lý hết hạn hoặc thiếu scope giữ release gate blocked



### countryEligibility — `GET /country-packs/{countryId}/eligibility`

- **Đầu vào:** countryId; product_release_id; locale; subject_id tùy chọn khi cần quyền

- **Đầu ra đề xuất:** 200 {eligible,gate_results,reason_codes,policy_release_id}

- **Điều kiện nghiệp vụ:** Country chỉ là một điều kiện, còn age/data/source/processor/payment support; chưa biết trả pending

- **Ca nghiệm thu riêng chưa chạy:** Unsupported currency/territory không tự chuyển quốc gia hay tỷ giá



### getScopedProductEligibility — `GET /products/{product_id}/eligibility`

- **Đầu vào:** product_id; subject_id; purpose_id; territory_id

- **Đầu ra đề xuất:** 200 {eligible,missing_inputs,missing_grants,blocked_releases,policy_release_id}

- **Điều kiện nghiệp vụ:** Eligibility không đọc dữ liệu vượt grant và không tạo entitlement; chỉ liệt kê thiếu ở mức cần thiết

- **Ca nghiệm thu riêng chưa chạy:** Người không có quyền subject không dùng endpoint để dò trường nhạy cảm đã tồn tại



### createKnowledgeLegacyTransfer — `POST /legacy-transfers`

- **Đầu vào:** subject_id; recipient_id; scope_refs; trigger_policy_id; consent_reference

- **Đầu ra đề xuất:** 201 {transfer_id,state:draft,pending_checks}

- **Điều kiện nghiệp vụ:** Giai đoạn đầu chỉ draft, không tự giao dữ liệu vì lâu không đăng nhập; activation cần authority/identity/rights review

- **Ca nghiệm thu riêng chưa chạy:** Giả mạo thông báo mất liên lạc hoặc tử vong không kích hoạt chuyển giao



### getTerritoryReleaseGates — `GET /territories/{territory_id}/release-gates`

- **Đầu vào:** territory_id; product_release_id

- **Đầu ra đề xuất:** 200 {territory_id,gate_states,evidence_refs,last_reviewed_at}

- **Điều kiện nghiệp vụ:** Public chỉ summary; legal/contract evidence hạn chế; unknown hoặc expired không được coi pass

- **Ca nghiệm thu riêng chưa chạy:** Một gate hết hạn làm eligibility unavailable dù các gate còn lại pass


