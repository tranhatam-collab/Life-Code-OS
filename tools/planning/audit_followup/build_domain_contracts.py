"""Build operation-specific semantic proposals; these are not wire schemas or runtime tests."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
P = ROOT / 'docs/upgrade/2026-10-29-r2'
catalog = json.loads((P / 'backend/API_WORK_QUEUE.json').read_text())
remaining = {x['operation_id']: x for x in catalog if x['contract_status'] == 'PRESERVED_NEEDS_DOMAIN_CONTRACT'}
contracts = []

def add(domain, packages, owner, rows):
    for line in rows.strip().splitlines():
        oid, request, response, invariant, test = [x.strip() for x in line.split('|')]
        original = remaining[oid]
        contracts.append({
            'operation_id': oid, 'http_method': original['http_method'], 'path': original['path'],
            'domain': domain, 'owner_role': owner, 'work_packages': packages.split(','),
            'request_proposal': request, 'response_proposal': response,
            'business_invariant': invariant, 'distinct_acceptance_case': test,
            'contract_status': 'SEMANTIC_PROPOSAL_REQUIRES_WIRE_SCHEMA_AND_REVIEW',
            'codegen_ready': False, 'runtime_verified': False,
        })

add('catalog', 'AF-09,AF-22', 'Knowledge + API', r'''
health | Không nhận dữ liệu người dùng | 200 {status:ok}; 503 {status:degraded} | Public chỉ trả liveness; readiness có dependency details thuộc đường vận hành riêng | DB lỗi không lộ binding, stack hoặc secret trong response
catalog | locale; cursor; limit 1..100 | 200 items {product_id,release_id,title,availability}; next_cursor | Chỉ catalog đã công bố; giá phải gắn price_version và currency nếu đã duyệt, chưa duyệt để unavailable | Catalog locale chưa có bản dịch không tự ghép nội dung từ bản draft
methods | locale; cursor; limit 1..100 | 200 items {method_id,release_id,state,input_requirements}; next_cursor | Public DTO chỉ metadata được phép; entitlement và rights quyết định chi tiết | Method frozen không còn xuất hiện như available_to_compute
methodDetail | methodId; release_id tùy chọn | 200 {method_id,release_id,input_requirements,limitations,source_summary} | Resolve một version cụ thể; không trả toàn văn có bản quyền từ metadata endpoint | release_id không thuộc methodId bị từ chối
getLifeDomains | locale; catalog_release_id | 200 {release_id,domains:[{domain_id,label,description}]} | Catalog public không chứa điểm, tên hay trạng thái người dùng | So sánh hai session cho cùng catalog không phát sinh dữ liệu cá nhân
''')
add('identity', 'AF-02,AF-07,AF-22', 'Security + Backend', r'''
login | return_path thuộc allowlist; client_kind web/mobile/desktop | 302 redirect đến issuer đã cấu hình; cookie giao dịch ngắn hạn | Authorization code + PKCE S256; transaction gắn browser/client và issuer; không nhận issuer URL tùy ý | return_path sang domain lạ và scheme tự chọn bị từ chối trước redirect
authCallback | code; state; issuer response theo adapter | 303 về return_path đã lưu; tạo session mới bằng Set-Cookie | Consume transaction một lần, kiểm state/PKCE/issuer và OIDC token qua thư viện; xoay session, không log code | Replay callback, sai issuer hoặc sai verifier không tạo account/session
logout | Body rỗng; CSRF header; session cookie | 204 và cookie hết hạn | Thu hồi session hiện tại trước response; IdP global logout là năng lực riêng, không ngầm hứa đăng xuất mọi thiết bị | Tab khác dùng session đã logout nhận 401 kể cả cache hit
''')
add('subject_and_observation', 'AF-03,AF-08,AF-22', 'Data + Backend', r'''
subjects | cursor; limit 1..100; filter theo quyền | 200 items {subject_id,display_name,subject_kind,status,head_profile_version_id}; next_cursor | Account chỉ thấy subject có quyền; field projection không mở rộng qua list | Cursor của account A không đọc trang subject của B
subject | subjectId | 200 Subject cùng ETag current head | Quyền subject.read; status deleting vẫn chỉ trả trạng thái tối thiểu cho chủ thể có quyền | Thu hồi grant giữa list và detail làm detail bị từ chối
overview | subjectId; product_scope | 200 {profile_version_id,available_sections,coverage,latest_visible_report_ids} | Overview là projection có provenance; không tạo điểm LCI từ số trường đã điền | Thiếu dữ liệu không tự trở thành coverage 100 hoặc điểm tâm lý
observations | subjectId; from/to date; cursor; limit 1..100 | 200 observation items và next_cursor | Gắn source_kind, observed_at, recorded_at, field scope; không trộn self_report với verified observation | Hai quan sát mâu thuẫn vẫn được giữ cùng nguồn và thời điểm
observation | observed_at ISO; observation_type thuộc registry; value theo type; source_note tối đa 1000 ký tự | 201 {observation_id,subject_id,source_kind,observed_at,recorded_at,version} | Source kind do server xác định từ kênh; sửa sai tạo superseding record, không sửa lịch sử im lặng | Client gửi verified_source flag không nâng cấp nguồn tự khai
questionnaireResponse | instrument_release_id; answers [{item_id,value}]; completed_at; purpose_id | 201 {response_id,instrument_release_id,missing_item_ids,scoring_state} | Quyền instrument/translation; item IDs duy nhất, range theo release; thiếu item theo manual, không tự bù trung bình | Item đảo chiều và item thiếu có expected score độc lập; sai locale release bị từ chối
plans | subjectId; cursor; limit 1..100; status filter | 200 plan summaries {plan_id,report_id,goal_text,action_counts}; next_cursor | Chỉ plan cùng subject và quyền hiện tại; không suy done từ số ngày đã trôi | Report bị withdraw không xóa nhật ký hành động nhưng đánh dấu nguồn không còn hiệu lực
timeline | subjectId; from/to; cursor; limit 1..100 | 200 events {event_id,event_kind,observed_at,source_ref,uncertainty}; next_cursor | Timeline v2 là sự kiện có nguồn, phân biệt dự kiến với đã xảy ra; không gọi legacy score path | Ngày sinh không đầy đủ không tạo ngày sự kiện hoặc dự báo giả
resolveHypotheses | subjectId; selected_hypothesis_id; base_version_id; evidence_refs; reason | 201 {profile_version_id,resolution_id,supersedes} | Quyền sửa hồ sơ, CAS current head; giả thuyết đã chọn vẫn giữ nguồn và alternatives; không chọn bằng độ hấp dẫn report | Concurrent resolution chỉ một CAS thắng, lần thua không tạo version mồ côi
''')
add('consent_and_policy', 'AF-07,AF-20,AF-22', 'Privacy + Security + Backend', r'''
consents | subjectId; purpose_id tùy chọn; cursor | 200 consent decisions {decision_id,purpose_id,notice_version,decision,recorded_at}; next_cursor | Hiển thị lịch sử và effective state riêng; mua hàng không đồng nghĩa chấp thuận mọi mục đích | Notice version mới không sửa decision lịch sử
consentDecision | purpose_id; notice_version; decision grant/withdraw; locale | 201 {decision_id,effective_state,recorded_at} | Actor đủ tư cách quyết định cho subject; withdrawal tạo event và vô hiệu hóa tác vụ liên quan | Retry withdrawal không tạo hai hiệu ứng; job đang chờ phải recheck
grants | subjectId; cursor; limit 1..100 | 200 grants {grant_id,grantee_id,purpose_id,field_ids,expires_at,state}; next_cursor | Danh sách grant chỉ owner hoặc người quản trị có phạm vi; không lộ grant của subject khác | Delegate không đọc được toàn bộ danh bạ người nhận nếu chỉ có quyền một trường
grant | grantee_id; purpose_id; field_ids không trùng; actions; expires_at bắt buộc | 201 {grant_id,state,expires_at,authorization_version} | Grantor chỉ cấp tập con quyền mình có; deny unknown field/action; expiry tương lai, hữu hạn theo policy | Field wildcard, ngày hết hạn sai và quyền vượt grantor đều bị từ chối
revokeGrant | grantId; If-Match version | 204 | Revoke idempotent cho actor có quyền; transaction tăng authorization version và outbox invalidation | URL tải đã tạo trước revoke không còn cho tải tại proxy kiểm quyền
''')
add('analysis_jobs_and_provenance', 'AF-09,AF-14,AF-15,AF-22', 'Method Engineer + Backend + SRE', r'''
cancelAnalysis | runId; reason_code user_cancel/superseded | 200 {run_id,status,cancellation_requested_at} | queued chuyển cancelled; running đặt cancellation_requested; terminal giữ terminal và trả no-op; không hứa đã dừng ngay | Cancel đua worker completion không publish kết quả sau khi quyền bị thu hồi
methodResult | resultId | 200 MethodResult với calculation theo method release | Recheck subject/profile/result ownership và release state; output validate canonical schema | Result thuộc subject B không được đọc bằng run của A
jobStatus | jobId | 200 {job_id,job_type,state,progress_stage,failure_code,updated_at} | Ánh xạ owner từ job server; progress stage không giả phần trăm; bỏ payload riêng tư khỏi error | Worker exception chứa DOB/SQL được thay bằng failure_code
compareRuns | run_ids đúng 2; comparison_scope; purpose_id | 200 {left_run_id,right_run_id,input_changes,release_changes,result_differences,limitations} | Quyền cả hai run; cùng subject, không đổi unit/variant ngầm | Hai method releases không tương thích trả incomparable thay vì một điểm chênh lệch
runTrace | runId; cursor; limit 1..100 | 200 steps {step_id,rule_id,input_refs,output_refs,version}; next_cursor | Trace lọc theo field grants và rights; không trả raw prompt/secret | Quyền result summary không tự cho xem mọi input trong trace
runDependencies | runId | 200 {run_id,nodes,edges,blocked_nodes} | DAG có version/hash, chỉ dependency liên quan và được phép; cycle là lỗi thiết kế | Release bị freeze khiến node phụ thuộc hiện blocked, không chạy fallback khác variant
claimProvenance | claimId | 200 {claim_id,source_refs,rule_refs,input_refs,review_state,limitations} | Citation không là quyền xem tài liệu gốc; mọi reference phải resolve có scope | Reference bị xóa trả redacted/tombstone hợp lệ, không dereference tài nguyên khác tenant
createAnalysisBundle | subject_id; profile_version_id; method_release_ids 1..20; purpose_id; configuration_by_method | 202 {bundle_id,state:queued,job_id,child_run_ids} | Server dựng DAG từ releases đã duyệt, quota dựa tổng child jobs; bundle không vượt quyền từng method | Một method không đủ quyền làm request bị từ chối toàn bộ trước enqueue
getAnalysisBundle | bundle_id | 200 {bundle_id,state,children:[{run_id,state}],partial_reasons} | Partial không được báo succeeded; result link recheck quyền từng child | Một child thất bại không bị thay bằng output mẫu
cancelAnalysisBundle | bundle_id; reason_code | 200 {bundle_id,state,cancellation_requested_at} | Propagate cancel tới child chưa terminal; outbox dedupe theo bundle và child | Retry cancel sau crash không enqueue thêm child hoặc tính phí lần hai
''')
add('reports_and_artifacts', 'AF-16,AF-18,AF-19,AF-22', 'Report + Security + Backend', r'''
reports | subjectId; product_id tùy chọn; cursor; limit 1..100 | 200 report summaries {report_id,revision_id,review_state,created_at}; next_cursor | Chỉ report có quyền; draft/published/withdrawn tách rõ trong list | Người được chia sẻ published không nhìn thấy draft mới chưa review
reportRevisions | reportId; cursor; limit 1..100 | 200 revisions {revision_id,snapshot_digest,supersedes,review_state}; next_cursor | Revision bất biến; historical access vẫn cần quyền hiện tại | Revision trước revoke không trở thành đường vòng xem dữ liệu đã thu hồi
review | reportId; snapshot_digest; decision approve/request_changes; findings | 201 {review_id,snapshot_digest,reviewer_id,decision} | Reviewer lấy từ actor; không tự review khi policy cần độc lập; review gắn đúng digest | Sửa snapshot sau review làm publish từ chối digest cũ
reviewReportV2 | reportId; snapshot_digest; decision approve/request_changes; findings | 201 cùng review receipt của endpoint reviews | Hai đường review là alias có cùng policy/service; namespace idempotency chung theo hành động | Cùng key gửi qua cả hai alias chỉ tạo một review event
publish | reportId; snapshot_digest; review_ids; If-Match | 200 {report_id,published_revision_id,published_at} | CAS draft đã review đúng digest; recheck grants/releases/content rights trước publish; không nhận approved=true | Freeze method giữa review và publish làm publish bị từ chối
withdrawReportV2 | reportId; reason_code; affected_revision_ids; If-Match | 200 {report_id,state:withdrawn,withdrawal_receipt_id} | Người có quyền withdraw; lưu lý do có kiểm soát, hủy access artifact và thông báo qua queue | Published link sau withdrawal trả trạng thái an toàn, không bản cache cũ
exportReport | reportId; revision_id; format pdf/docx/json; locale | 202 {job_id,artifact_id,state:queued} | Render chỉ từ snapshot đã cho phép; content-type và escape đúng renderer; locale phải thuộc revision | Payload HTML/script trong note không thực thi khi render/export
downloadArtifact | artifactId | 200 stream với Content-Type, Content-Disposition và Cache-Control private/no-store | Proxy kiểm quyền, artifact state, expiry và withdrawal trước stream; đường object storage không public | Replay URL sau revoke, đổi artifactId và HEAD/Range đều chịu cùng policy
''')
add('commerce', 'AF-26,AF-22', 'Finance + Backend + Security', r'''
order | product_release_id; price_version_id; quantity 1; territory_id | 201 {order_id,amount_minor,currency,price_version_id,state:pending,expires_at} | Số tiền nguyên do server chốt theo price version; currency được hỗ trợ chính xác; eligibility chưa đủ thì deny | Client gửi amount/currency/discount tùy ý bị từ chối hoặc không được dùng làm authority
orderStatus | orderId | 200 {order_id,state,amount_minor,currency,payment_state,entitlement_state} | Owner order; payment và entitlement có trạng thái riêng; chưa đối soát không gọi settled | Return URL success giả không đổi pending thành paid
checkout | orderId; payment_method_id thuộc allowlist | 201 {checkout_id,provider_id,redirect_url,expires_at} | Một checkout còn hiệu lực cho order/key; endpoint provider do server cấu hình; không nhận arbitrary callback URL | Double-click không tạo hai payment intents; stale price order yêu cầu đặt lại
requestRefund | orderId; amount_minor; reason_code; note tối đa 1000 ký tự | 202 {refund_request_id,state:requested} | Refund request không đồng nghĩa refunded; khóa tổng pending+completed không vượt captured refundable balance | Hai refund đồng thời không hoàn tiền vượt số đã thu; chargeback xử lý bằng trạng thái riêng
paymentWebhook | providerId allowlist; raw body; signature và timestamp theo provider adapter | 200 sau durable inbox; 400 chữ ký/payload sai; 503 nếu không lưu được | Unique provider/account/event_id; kiểm số tiền, currency, order và trạng thái tại reducer; không dùng cookie/CSRF người dùng | Duplicate, sai thứ tự, sai merchant, chữ ký sai và inbox commit fail không cấp entitlement sai
entitlements | product_id tùy chọn; cursor; limit 1..100 | 200 {items:[{entitlement_id,product_release_id,state,valid_until}],next_cursor} | Chỉ account hiện tại; entitlement không cấp grant đọc subject; refund/revoke được phản ánh | Có quyền sản phẩm nhưng không có subject grant vẫn không đọc report người khác
''')
add('privacy_and_offline', 'AF-20,AF-22', 'Privacy + Backend + SRE', r'''
privacyExport | subjectId; scope field IDs; format json; reauth_reference | 202 {request_id,job_id,state:queued} | Reauth gần đây, minimization theo quyền và nguồn; không gộp ghi chú riêng của người khác | Export đang chờ gặp revoke phải recompute scope hoặc hủy
deleteSubject | subjectId; scope whole_subject; reauth_reference; confirmation_digest | 202 {request_id,job_id,state:queued} | Tombstone/deny reads trước purge; retention hold minh bạch theo dữ liệu cụ thể, không silently mark complete | Restore backup phải áp tombstone trước mở traffic; thử đọc subject sau restore
deletionStatus | jobId | 200 {request_id,job_id,state,completed_stores,pending_processors,retention_exceptions} | completed chỉ khi receipts đủ theo graph; không chỉ do xóa bảng chính | Processor thất bại khiến state partial hoặc blocked, không completed
newDeletionV2 | subject_id; scope; reauth_reference; confirmation_digest | 202 cùng request/job của deleteSubject | Hai route deletion dùng cùng coordinator và idempotency scope; schema scope cần chốt trước mở rộng field deletion | Gọi hai route cho cùng subject/key không tạo hai purge graphs
deletionStatusV2 | requestId | 200 cùng public status projection của deletionStatus | Resolve request→job server; owner kiểm ở request và job | Request A không được dùng để đọc status job của B
syncOfflineBatch | subjectId; device_id; batch_id; operations 1..100 mỗi op có op_id,base_version_id,type,payload | 200 {batch_id,results:[{op_id,status,server_version_id,error_code}],server_cursor} | Private offline tắt ở v1; khi bật chỉ allowlisted observation/check-in, per-item atomic và dedupe; không last-write-wins cho hồ sơ | Replay batch, local clock sai, stale version và revoke giữa batch đều có kết quả riêng không double-write
''')
add('automation_and_support', 'AF-14,AF-27,AF-22', 'Support + Backend + SRE', r'''
newAutomation | subject_id; template_id; schedule; timezone_id; purpose_id; delivery_channel; consent_reference | 201 {automation_id,state:active,next_run_at} | Opt-in riêng; allowlisted template/channel, quota; DST policy rõ và occurrence key ổn định; message gửi chỉ theo quyền đã cấp | DST fold không gửi hai lần ngoài policy; job quá hạn không phát hàng loạt khi resume
stopAutomation | automationId | 204 | Stop idempotent, tăng generation để job đã enqueue không còn gửi; không hứa thu hồi thông báo đã gửi | Worker claim trước stop nhưng gửi sau stop phải recheck generation
ticket | subject_id tùy chọn; category; message tối đa 4000 ký tự; artifact_refs đã kiểm quyền | 201 {ticket_id,state:open,created_at} | Support không mặc định được xem hồ sơ/report; attachment malware/content policy trước hiển thị | Ticket chứa token/DOB không bị ghi toàn bộ vào log hoặc analytics
ticketStatus | ticketId | 200 {ticket_id,state,public_updates,updated_at} | Requester và support được phân công; internal notes tách khỏi public projection | Người dùng không đọc được internal notes qua include hoặc field selection
''')
add('practice_academy_organization', 'AF-24,AF-25,AF-22', 'Product + Education + Privacy', r'''
cases | cursor; limit 1..100; case_state | 200 cases {case_id,display_label,state,grant_summary}; next_cursor | Practitioner chỉ thấy case được cấp; credential chuyên gia không thay subject grant | Expired case grant loại case khỏi list và chặn detail
caseDetail | caseId | 200 {case_id,visible_subject_fields,report_refs,case_notes_projection} | Phân biệt ghi chú practitioner và dữ liệu chia sẻ; quyền từng field/purpose còn hiệu lực | Practitioner A không xem note riêng của B trên cùng subject
courses | locale; cursor; limit 1..100 | 200 {items:[{course_id,course_release_id,title,level,availability}],next_cursor} | Catalog công bố khác nội dung bài học có license; không bắt mua mọi cấp trước để dùng cấp cao | Bản course draft và answer key không lọt vào catalog
assignment | course_release_id; assignment_id; submission_artifact_id; attempt_key | 201 {submission_id,state:submitted,attempt_number} | Enrollment, deadline và rubric cùng release; grader không nhận client score | Retry upload/submit không tăng attempt; artifact của học viên khác bị từ chối
verifyCertificate | certificateId dạng token ngẫu nhiên không tuần tự | 200 {validity,course_release_id,issued_at,holder_display_opt_in}; 404 không public | Verification metadata tối thiểu theo opt-in, trạng thái revoked/expired rõ; rate limit chống enumeration | Withdraw public display xóa tên khỏi verify response và cache
organizationOverview | organizationId; period; allowed_dimension filters | 200 {aggregate_release_id,metrics,suppressed_groups,limitations} | Không xếp hạng cá nhân từ phương pháp biểu tượng; cohort threshold và chống differencing phải được review trước enable | Hai query chỉ khác một người không làm lộ giá trị cá nhân; nếu chưa có policy thì endpoint disabled
partner | partnerId | 200 {partner_id,public_profile,territories,credential_state} | Public profile có consent; hợp đồng/commission/secret chỉ ở admin projection khác | Revoked credential không còn hiển thị như active dù cache còn bản trước
''')
add('method_governance', 'AF-09,AF-10,AF-12,AF-15,AF-22', 'Method Council + API + SRE', r'''
methodReleaseDraft | method_id; source_refs; rule_bundle_digest; configuration_schema_ref; fixtures_digest; license_refs | 201 {release_id,state:draft} | Chỉ role author; source rights/test/reviewer receipt cần riêng; tạo draft không cho phép compute production | Client gửi state=released bị từ chối
quality | period; method_release_id tùy chọn; cursor | 200 {quality_counts,unresolved_findings,receipt_refs}; next_cursor | Metrics phân biệt sampled/not_run/pass/fail; admin scope, không trả dữ liệu cá nhân trong samples | Không có test receipt thì quality là unknown, không 100%
operations | period; service_scope | 200 {queue_health,incident_counts,restore_receipt_refs,release_refs} | SRE scope; summary không chứa credentials, raw user payload hoặc tự tạo quyền deploy | Caller support role không xem privileged runtime config
previewMethod | methodId; fixture_id thuộc curated synthetic set; release_id | 200 {preview_result,synthetic:true,limitations} | Preview không nhận dữ liệu thật tự do; resource quotas, nonproduction release rõ | Đưa tên/DOB người thật vào extra field bị từ chối và không lưu
methodDependencies | methodId; release_id | 200 {nodes:[{release_id,state}],edges,unresolved_dependencies} | Version-pinned DAG; không tự lấy latest thay dependency bị thiếu | Cycle hoặc missing release giữ blocked, không flatten làm mất node
methodTestVectors | methodId; release_id; cursor; limit 1..100 | 200 {items:[{fixture_id,input,expected,source_ref}],next_cursor} | Chỉ fixture có quyền phân phối và synthetic/deidentified đã review | Fixture nhập từ nguồn hạn chế không được public dù method metadata public
releaseImpact | releaseId; cursor; limit 1..100 | 200 {affected_run_count,affected_report_count,visible_refs,next_cursor} | Operator scope; phân trang IDs có kiểm quyền, tính closure dependencies không chỉ direct method | Freeze dependency cấp hai tìm được report phụ thuộc qua adapter
freezeMethod | releaseId; reason_code; incident_ref; If-Match | 200 {release_id,state:frozen,impact_job_id} | Operator có quyền, append audit, block new compute và queue impact; unfreeze là quy trình riêng | Concurrent publish/compute sau freeze commit bị từ chối theo authorization/release version
getMethodSourceConflicts | method_id; release_id; cursor | 200 {items:[{conflict_id,rule_key,variants,status,source_refs}],next_cursor} | Conflict chưa resolve giữ nhiều variant; không hợp thức hóa bằng đa số website | Hai edition khác nhau không bị gộp thành một rule không nguồn
getMethodVersionHistory | method_id; cursor; limit 1..100 | 200 {items:[{release_id,state,source_digest,change_summary}],next_cursor} | Append-only lịch sử; version rollback không xóa nguồn/cảnh báo cũ | Frozen release vẫn có lịch sử nhưng không được coi usable
''')
add('symbolic_methods_and_comparison', 'AF-10,AF-11,AF-12,AF-23,AF-22', 'Method Engineer + Method Council', r'''
computeNumerologyFull | subject_id; profile_version_id; method_release_id; NumerologyConfig | 202 {run_id,state:queued}; result qua canonical analysis API | Adapter của analyze, cùng idempotency/action/quota; không dùng demo dispatcher trực tiếp | all_digits và reduced_components của 1990-01-02 khác compound dưới master policy
computeBatCuc | number_asset_id; asset_version_id; method_release_id; zero_five_policy strict/diagnostic_bridge | 202 {run_id,state:queued}; output giữ pairs/spans/coverage/missing_rules | Giữ số dạng string, không bỏ leading zero; bridge là chẩn đoán, không nâng lên luận đoán đủ nguồn | 12034 có coverage 2/4 trong base-pair mode; 150034 không âm thầm thành 134
computePsychomatrix | subject_id; profile_version_id; method_release_id; variant_id | 202 {run_id,state:queued}; result {counts,derived_steps,variant_id,limitations} | Mỗi variant có rule source và oracle riêng; label không thành chẩn đoán tâm lý | Count zero và missing ngày sinh khác nhau; variant chưa đủ nguồn trả unavailable
compareNumberAssets | asset_version_ids 2..10; method_release_id; comparison_dimensions | 202 {run_id,state:queued}; pairwise results và comparability reasons | Quyền từng asset; same release/policy; không xuất best-number hoặc tỷ lệ thành công thiếu evidence | Asset khác độ dài/coverage hiển thị hạn chế, không xếp hạng bằng tổng cặp thô
compareNameVariants | subject_id; profile_version_id; candidates 2..10 có name_text và confirmed_mapping; method_release_id | 202 {run_id,state:queued}; per-variant traces và differences | Cùng subject, DOB và policy; tên phương án không tự ghi đè tên hồ sơ | Đổi dấu/Unicode tương đương không làm tăng điểm do lỗi normalization
composeLifetime | subject_id; profile_version_id; run_ids; observation_ids; domain_ids; as_of_date | 202 {job_id,composition_id,state:queued} | Tách sự kiện, chu kỳ theo quy ước và kế hoạch; không dự đoán tuổi thọ, bệnh hay chắc chắn sự kiện | Thiếu span policy trả partial với lý do, không tạo đủ timeline bằng text AI
getBatCucTable | release_id; locale | 200 {table_release_id,pairs,zero_five_policy,source_refs,limitations} | Quyền nguồn/release; 64 base pairs đủ identity, không chèn hai hệ mâu thuẫn vào một bảng | Toàn bộ 100 cặp chữ số có trạng thái defined/unmapped tường minh
resonanceSummaryV2 | subjectId; profile_version_id; method_release_ids | 200 {supported_comparisons,incomparable_results,coverage,limitations} | Không cộng các thang khác unit thành LCI/resonance score nếu chưa có mô hình được kiểm; read-only projection | Chỉ có symbolic outputs thì không xuất probability hoặc success_rate
''')
add('territory_and_legacy_transfer', 'AF-24,AF-25,AF-26,AF-22', 'Legal reviewer + Product + Security', r'''
countryPackReview | country_id; pack_release_id; evidence_refs; decision; reviewer_scope | 201 {review_id,pack_release_id,decision,unresolved_gates} | Review theo role và tài liệu có thời hạn; không tự tạo legal approval từ checkbox | Nguồn pháp lý hết hạn hoặc thiếu scope giữ release gate blocked
countryEligibility | countryId; product_release_id; locale; subject_id tùy chọn khi cần quyền | 200 {eligible,gate_results,reason_codes,policy_release_id} | Country chỉ là một điều kiện, còn age/data/source/processor/payment support; chưa biết trả pending | Unsupported currency/territory không tự chuyển quốc gia hay tỷ giá
getScopedProductEligibility | product_id; subject_id; purpose_id; territory_id | 200 {eligible,missing_inputs,missing_grants,blocked_releases,policy_release_id} | Eligibility không đọc dữ liệu vượt grant và không tạo entitlement; chỉ liệt kê thiếu ở mức cần thiết | Người không có quyền subject không dùng endpoint để dò trường nhạy cảm đã tồn tại
createKnowledgeLegacyTransfer | subject_id; recipient_id; scope_refs; trigger_policy_id; consent_reference | 201 {transfer_id,state:draft,pending_checks} | Giai đoạn đầu chỉ draft, không tự giao dữ liệu vì lâu không đăng nhập; activation cần authority/identity/rights review | Giả mạo thông báo mất liên lạc hoặc tử vong không kích hoạt chuyển giao
getTerritoryReleaseGates | territory_id; product_release_id | 200 {territory_id,gate_states,evidence_refs,last_reviewed_at} | Public chỉ summary; legal/contract evidence hạn chế; unknown hoặc expired không được coi pass | Một gate hết hạn làm eligibility unavailable dù các gate còn lại pass
''')

assert len(contracts) == len({x['operation_id'] for x in contracts}) == 86
assert {x['operation_id'] for x in contracts} == set(remaining)
payload = {
    'status': 'DESIGN_PROPOSAL_ONLY', 'date': '2026-10-30',
    'scope': '86 operations outside the 13-operation typed L1 slice',
    'wire_schemas_generated': False, 'runtime_tests_run': False,
    'common_requirements': [
        'Default authenticated with action/resource/field/purpose checks; only explicitly public DTOs are public.',
        'All body/query/path/header fields need final JSON Schema, bounds and unknown-field policy before codegen.',
        'Mutations require CSRF for cookie auth and actor/action-scoped idempotency; webhooks instead use provider signatures and durable inbox keys.',
        'List endpoints require stable cursor scoping and bounded limits; even retries and cache reads recheck current access.',
        'Use Problem errors and route-specific 401/403/404/409/412/422/429/503 semantics; do not disclose hidden resources.',
        'Acceptance cases here are planned, not executed; add positive and negative wire fixtures, race tests and real adapter receipts.',
    ],
    'contracts': contracts,
}
(P / 'backend/API_DOMAIN_CONTRACT_MATRIX.json').write_text(json.dumps(payload, ensure_ascii=False, indent=2)+'\n')
parts = ['# Hợp đồng nghiệp vụ cho 86 API ngoài Level 1',
         'Bản đề xuất ngày 30/10/2026. Mỗi operation giữ nguyên ID và đường dẫn trong catalog cũ. Bảng này bổ sung đầu vào, đầu ra, điều kiện nghiệp vụ và một ca nghiệm thu riêng; **chưa phải JSON Schema hoàn chỉnh và chưa được chạy qua ứng dụng**. AF-22 điều phối; vai trò và gói triển khai theo từng miền được ghi bên dưới.',
         'Đọc [quy ước và nghiên cứu nền](DOMAIN_CONTRACT_RULES.md) trước khi triển khai. Bản máy đọc: [API_DOMAIN_CONTRACT_MATRIX.json](API_DOMAIN_CONTRACT_MATRIX.json). Mọi ca bên dưới phải bổ sung kiểm quyền, lỗi, schema, retry và race theo quy ước chung; một ca riêng không thay bộ kiểm đầy đủ.']
for domain in dict.fromkeys(x['domain'] for x in contracts):
    group = [x for x in contracts if x['domain']==domain]
    parts.extend([f'## {domain}', f"Chủ trì: {group[0]['owner_role']}. Gói: {', '.join(group[0]['work_packages'])}."])
    for x in group:
        parts.extend([f"### {x['operation_id']} — `{x['http_method'].upper()} {x['path']}`",
                      f"- **Đầu vào:** {x['request_proposal']}",
                      f"- **Đầu ra đề xuất:** {x['response_proposal']}",
                      f"- **Điều kiện nghiệp vụ:** {x['business_invariant']}",
                      f"- **Ca nghiệm thu riêng chưa chạy:** {x['distinct_acceptance_case']}", ''])
(P / 'backend/API_DOMAIN_HANDOFF.md').write_text('\n\n'.join(parts)+'\n')
print(json.dumps({'semantic_operation_proposals':len(contracts),'domains':len({x['domain'] for x in contracts}),'wire_schemas_generated':False}))
