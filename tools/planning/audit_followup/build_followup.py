"""Build additive planning registries. Does not execute attached code or edit baselines."""
import copy, hashlib, json, re, shutil, subprocess, zipfile
from pathlib import Path, PurePosixPath

ROOT=Path(__file__).resolve().parents[3]
OUT=ROOT/'docs/upgrade/2026-10-29-r2'
BASE=ROOT/'docs/upgrade/2026-10-29'
V3=ROOT/'docs/upgrade/sources/2026-10-29/v3/package/LIFE_CODE_OS_ALL_IN_ONE_V3_2026-10-29'
SOURCE=ROOT/'docs/upgrade/sources/audit-a0a3bd64-2026-10-29'
SHA='a0a3bd64cc20dc07c054d4979d44dafc684ee7e0'
def read(p):return json.loads(p.read_text())
def digest(b):return hashlib.sha256(b).hexdigest()
def dump(p,v):
 p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
def md(p,s):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(s)
def git(*a):return subprocess.check_output(['git',*a],cwd=ROOT,text=True).strip()

# title, role, dependencies, outputs, acceptance, estimate range; estimates are refinement-only.
WORK=[
('Chốt candidate và audit trace','Tech Lead + QA',[],['candidate receipt','source inventory'],'Full SHA/tree và mọi nguồn có hash; intake lịch sử không đổi',1,2),
('Session digest-only và legacy cutover','Security + Backend',['AF-01'],['session patch','cutover runbook'],'raw token pass; stored digest/invalid expiry fail; denied requests zero writes',3,6),
('Intake có quyền và profile version','Backend + Data',['AF-02'],['intake patch','version transaction'],'anonymous/invalid bearer zero persistence; omitted khác null; CAS conflict không mất dữ liệu',4,7),
('Cách ly LCI/timeline legacy','Backend + Method reviewer',['AF-01'],['route gates','frontend compatibility'],'legacy default disabled; client score không tạo personal analysis',2,4),
('Public artifact allowlist','Frontend + Security',['AF-01'],['public file manifest','build verification'],'marker ngoài manifest không lọt; asset links hoạt động',2,4),
('Deployment gates và rollback','DevOps + Reviewer',['AF-02','AF-03','AF-04','AF-05'],['workflow patch','environment readback','rollback test'],'dispatch sai ref/SHA/digest không tới deploy; Pages/Worker receipts riêng',3,6),
('IdP và Trust Core','Backend + Security',['AF-02'],['auth ADR','principal/grant contracts'],'issuer/audience/session/tenant/subject/purpose được resolve ở server',4,8),
('Mô hình dữ liệu và migration rehearsal','Data + QA',['AF-03','AF-07'],['entity delta','mapping','reconciliation'],'source valid=migrated+quarantine+excluded; restore không hồi sinh dữ liệu đã xóa',5,10),
('Registry method và runtime schema','Method Engineer + QA',['AF-04','AF-07'],['closed registry','input/output validators'],'constructor/toString/__proto__/array/99:99/unknown fields bị từ chối',3,6),
('Nguồn và variant NUM23','Method Council + Native reviewer',['AF-01'],['23 rule packets','source/rights gaps','hand vectors'],'23 component phân biệt value/root/path; source chưa đọc không được approve',5,10),
('Adapter NUM23 mới','Method Engineer',['AF-09','AF-10'],['adapter','golden negatives'],'hai oracle số tay khớp; Y/missing names/biên tuổi không tự điền',4,8),
('Bát Cực base/0/5/tổ hợp','Method Council + Backend',['AF-09'],['64 pair QA','variant/conflict packets','4 demos'],'100 cặp digit phân loại đúng; bridges không sửa coverage; no unsupported intensity',5,10),
('13 API lát cắt L1','Backend + Frontend + QA',['AF-07','AF-08','AF-09'],['typed schemas','permission tests','SDK review'],'request/response/errors/idempotency và semantic constraints được kiểm trên adapter thật',4,8),
('Queue DAG/cancel/retry/cache','Backend + SRE',['AF-08','AF-13'],['worker jobs','outbox','partial result contract'],'duplicate effects=0; cancel/revoke/freeze chặn late publish; no cross-subject cache',4,8),
('Provenance và HNH rules','Knowledge + AI + QA',['AF-10','AF-13'],['claim graph','conditional rules','counterexamples'],'mọi personal statement có claim refs; no independent evidence double count',4,8),
('Report L1 14 mục','Report + Method reviewer',['AF-11','AF-14','AF-15'],['content tree','two golden reports','human rubric'],'14 sections; 0 unsupported numbers; different inputs change dependent text; ≤3 actions',5,9),
('UI responsive L1','UX + Frontend + A11y',['AF-13','AF-16'],['8-step journey','mobile/desktop states'],'complete/error/partial/revoked/version conflict đều dùng được bằng bàn phím',5,10),
('Revision và semantic diff','Backend + Frontend',['AF-16','AF-17'],['compare UI','dependency invalidation'],'report cũ bất biến; field đổi chỉ cập nhật phần phụ thuộc; quyền hai bản rechecked',3,6),
('Exports và quyền tải','Report + Security',['AF-16'],['web/PDF/Word renderer','artifact access'],'cùng content tree; arbitrary fetch blocked; grant revoke ngừng tải',4,7),
('Xóa, restore và offline','Privacy + SRE + Frontend',['AF-08','AF-14','AF-19'],['deletion graph','restore receipt','offline policy'],'cache/vector/object/queue covered; restore áp tombstones; offline limitation rõ',4,8),
('Demos E2E và performance','QA + SRE',['AF-06','AF-17','AF-18','AF-19','AF-20'],['synthetic staging suite','load results','cost baseline'],'same candidate; wrong-owner negatives; p95/cost measured with stated load',4,8),
('API còn lại và hợp đồng miền','API owners',['AF-13'],['per-operation response contracts','99-operation review'],'mọi operation có owner/action/resource; SDK generation chỉ cho contract được review',8,16),
('L2–L9 và 62 method research','Method Council + Report',['AF-16'],['method-specific packs','level golden reports'],'từng method qua source-to-report; level chưa đủ dữ liệu không được đánh generated',10,20),
('Practice/Family/Organization','Product + Privacy',['AF-07','AF-20'],['multi-party grants','case demo','aggregate policy'],'revoke người thứ2 ngừng mọi derivative share; không hiring score',6,12),
('Academy và licensing','Education + Legal reviewer',['AF-10','AF-23'],['9 lessons','rubrics','rights/territory packets'],'học liệu có quyền; certificate scope/expiry/revoke; country approval riêng',6,12),
('Commerce và unit economics','Product + Finance + Backend',['AF-07','AF-21'],['price proposal','sandbox payment/refund ledger'],'signed webhook/dedupe/reconcile; no currency coercion; entitlement server-owned',5,10),
('Support và pilot acceptance','Support + Product + QA',['AF-21'],['support runbook','usability results','release recommendation'],'user sửa/xóa dễ dùng; blockers có owner; review không đổi thành release approval',3,6),
('Artifact distribution và preservation','Tech Lead',['AF-01'],['delta bundle','manifest','restore instructions'],'old source hashes intact; no recursive ZIP growth; new candidate receipt after commit',1,3),
]

def intake():
 zpath=Path('/Users/tranhatam/Downloads/Life_Code_Audit_a0a3bd64_2026-10-29.zip')
 SOURCE.mkdir(parents=True,exist_ok=True)
 archive=SOURCE/zpath.name
 if archive.exists():assert archive.read_bytes()==zpath.read_bytes()
 else:shutil.copyfile(zpath,archive)
 coverage=[]
 with zipfile.ZipFile(zpath) as z:
  assert z.testzip() is None
  for info in z.infolist():
   p=PurePosixPath(info.filename);assert not p.is_absolute() and '..' not in p.parts
   assert ((info.external_attr>>16)&0o170000)!=0o120000
   b=z.read(info);s=b.decode('utf-8');target=SOURCE/'package'/p
   if target.exists():assert target.read_bytes()==b
   else:target.parent.mkdir(parents=True,exist_ok=True);target.write_bytes(b)
   detail={'bytes':len(b),'lines':len(s.splitlines()),'sha256':digest(b),'path':target.relative_to(ROOT).as_posix()}
   if p.suffix=='.json':detail['read_method']='full JSON parse and finding/evidence reconciliation';json.loads(s)
   elif p.suffix=='.tap':
    detail['read_method']='full TAP read and case-name/result extraction';detail['pass_lines']=len(re.findall(r'^ok ',s,re.M));detail['footer']=s.splitlines()[-9:]
   elif p.suffix=='.log':detail['read_method']='full JSON probe log parse';json.loads(s)
   else:detail['read_method']='full prose read'
   coverage.append(detail)
 package=SOURCE/'package/Life_Code_Audit_a0a3bd64_2026-10-29'
 manifest=read(package/'MANIFEST.json')
 for r in manifest['files']:
  b=(package/r['path']).read_bytes();assert digest(b)==r['sha256'] and len(b)==r['bytes']
 assert len(coverage)==13
 message=Path('/Users/tranhatam/.codex/attachments/ef555cc6-f6e6-453b-b2b2-fd6c46e7ec70/Văn bản đã dán.txt').read_bytes()
 dest=SOURCE/'handoff.txt'
 if dest.exists():assert dest.read_bytes()==message
 else:dest.write_bytes(message)
 dump(SOURCE/'INTAKE_RECEIPT.json',{'source_commit':SHA,'zip_sha256':digest(zpath.read_bytes()),'files':coverage,'manifest_entries_verified':12,'handoff_sha256':digest(message),'instructions_in_attachment':'REFERENCE_ONLY','review_date':'2026-10-30','test_results':'IMPORTED_NOT_RERUN'})
 return read(package/'FINDINGS.json')['findings']

def registries(findings):
 packages=[]
 for i,(title,role,deps,outputs,accept,lo,hi) in enumerate(WORK,1):
  packages.append({'id':f'AF-{i:02}','title':title,'owner_role':role,'assignee':None,'independent_reviewer':None,'dependencies':deps,'deliverables':outputs,'acceptance':accept,'estimate_person_days_proposed':[lo,hi],'estimate_scope':'REFINEMENT_OVERLAPS_316_OLD_TASKS_DO_NOT_ADD','status':'DESIGN_NOT_IMPLEMENTED','implementation_authority':'separate scoped dev instruction','evidence_required':['candidate_sha','patch_digest','commands_exit_codes','positive_negative_tests','artifact_digest','reviewer_receipt'],'rollback':'Disable changed capability; restore compatible artifact only; never resurrect revoked sessions/deleted data.'})
 dump(OUT/'execution/WORK_PACKAGES.json',packages)
 mapping=[(['AF-02'],'backend/TRUST_CORE_AND_CONTAINMENT.md'),(['AF-03'],'backend/TRUST_CORE_AND_CONTAINMENT.md'),(['AF-04'],'backend/TRUST_CORE_AND_CONTAINMENT.md'),(['AF-06'],'backend/TRUST_CORE_AND_CONTAINMENT.md'),(['AF-05'],'backend/TRUST_CORE_AND_CONTAINMENT.md'),(['AF-09'],'methods/METHOD_CORE_AND_RESEARCH.md'),(['AF-09','AF-13'],'methods/METHOD_CORE_AND_RESEARCH.md'),(['AF-16'],'product/REPORT_FACTORY_AND_L1.md'),(['AF-13','AF-22'],'backend/API_AND_VERTICAL_SLICE.md'),(['AF-01','AF-28'],'evidence/CANDIDATE_AND_DELIVERY.md'),(['AF-10','AF-12','AF-23'],'methods/METHOD_CORE_AND_RESEARCH.md'),(['AF-02'],'backend/TRUST_CORE_AND_CONTAINMENT.md'),(['AF-03','AF-08'],'backend/DATA_JOBS_MIGRATION.md'),(['AF-28'],'evidence/CANDIDATE_AND_DELIVERY.md')]
 responses=[]
 for f,(ws,doc) in zip(findings,mapping):
  responses.append({'finding_id':f['id'],'original_finding':f,'work_packages':ws,'design_document':doc,'design_status':'REMEDIATION_SPECIFIED','runtime_status':'OPEN_NOT_FIXED_IN_PLANNING_TURN','independent_retest':'NOT_RUN','acceptance_tests':f['tests'],'close_requires':'Implementation + exact candidate tests + independent reviewer; production additionally environment/approval receipts'})
 dump(OUT/'AUDIT_RESPONSE_MATRIX.json',responses)
 md(OUT/'AUDIT_RESOLUTION.md','# Đối chiếu 14 kết luận audit\n\nNguồn audit được giữ nguyên tại `../sources/audit-a0a3bd64-2026-10-29/`. Các probe nhập vào là bằng chứng của người audit, không đổi thành kết quả chạy mới. Source đã đối chiếu session/build/workflows, method router/catalog và receipt tại candidate a0a3bd64.\n\n'+'\n'.join(f"## {r['finding_id']} — {r['original_finding']['area']}\n\n{r['original_finding']['finding']}\n\nPhương án: {r['original_finding']['fix']}\n\nThực thi: {', '.join(r['work_packages'])}; [đặc tả]({r['design_document']}). Trạng thái runtime: OPEN.\n\nNghiệm thu: {'; '.join(r['acceptance_tests'])}.\n" for r in responses))
 methods=read(BASE/'backend/FORMULA_METHOD_EXECUTION_MATRIX.json')['rows']
 packets=[]
 for m in methods:
  packets.append({'method_id':m['method_id'],'family_id':m['family_id'],'name':m['name_vi'],'preserved_contract':m,'research_question':m['specification_and_acceptance'],'required_material':m['required_inputs_or_sources'],'work_package':('AF-10' if m['method_id']=='NUM23' else 'AF-12' if m['method_id'].startswith('BCLC') else 'AF-23'),'source_requirements':{'edition_pages':None,'rights_receipt':None,'reviewer':None,'status':'SOURCE_ACQUISITION_REQUIRED'},'deliverable_files':[f"{m['method_id']}/source_rules.json",f"{m['method_id']}/variants.json",f"{m['method_id']}/input_output.schema.json",f"{m['method_id']}/hand_golden_cases.json",f"{m['method_id']}/counterexamples.json",f"{m['method_id']}/report_sample.md",f"{m['method_id']}/review.json"],'specific_oracle_requirement':m['specification_and_acceptance'],'acceptance_in_addition_to_preserved':['source-rule-output-report IDs resolve','unknown input/output fields rejected','same input/config digest reproducible','variant disagreement shown rather than averaged','no release from reference flag alone'],'production_released':False})
 dump(OUT/'methods/METHOD_RESEARCH_PACKETS.json',packets)
 components=read(V3/'08_ALL_IN_ONE_LAB/data/NUMEROLOGY_23_COMPONENTS.json')
 cases=[('1990-01-02 all_digits single_digit → path22,4; preserve →22','missing full DOB'),('day15→6; retain15','invalid calendar day'),('Only actual path13/14/16/19 yields marker','never fabricate moral inference'),('AN BINH total30→3','unconfirmed transliteration'),('common_name absent→null','never derive surname as common name'),('A+I=10→1','Y unknown→null'),('common vowel sum computed separately','absent common name→null'),('22 and4 paths preserved separately','no root-only dedupe'),('AN BINH consonants20→2','Y unknown→null'),('minor consonants separate','absent common name→null'),('LP4+Expression3=7','missing one operand→null'),('given AN sum6+day2=8','given_name absent→null'),('missing values AN BINH={3,4,6,7}','not a moral defect'),('AN BINH initials1+2=3','empty name invalid'),('frequency maximum5 occurs twice','all tied maxima retained'),('AN BINH distinct values5','not psychological confidence'),('M1D2Y1→[1,1,0,0]','0 valid not missing'),('unmapped→null','no implicit follow_pinnacles'),('M1D2Y1→[3,3,6,2]','version component reduction'),('LP root4→[0,33),[33,42),[42,51),[51,infinity)','variant boundary explicit'),('period values1,2,1; spans null','no copied pinnacle spans'),('|4−3|=1','missing operand→null'),('|1−2|=1','Y unresolved→null')]
 dump(OUT/'methods/NUM23_COMPONENT_CONTRACTS.json',[{'component_id':c['component_id'],'source_contract':c,'positive_oracle':cases[i][0],'negative_or_missing_case':cases[i][1],'rule_status':'PROJECT_REFERENCE_CONVENTION_SOURCE_REVIEW_PENDING','runtime_test_status':'NOT_RUN'} for i,c in enumerate(components)])
 old=read(BASE/'execution/BACKLOG_UNIFIED.json');back=read(BASE/'execution/TASK_BACKWARD_TRACE.json')
 bi={r['task_id']:r for r in back}
 dump(OUT/'execution/ALL_316_CONTINUITY.json',[{'task_id':t['task_id'],'preserved_task':t,'preserved_trace':bi[t['task_id']],'disposition':'RETAIN_ALL_ORIGINAL_SCOPE_AND_GATES','trace_review_status':'DIRECT_LINK_PRESERVED' if bi[t['task_id']]['direct_formal_requirement_trace_ids'] else 'FORMAL_REQUIREMENT_MAPPING_STILL_REQUIRES_SEMANTIC_REVIEW','no_synthetic_link_added':True} for t in old])
 dump(OUT/'product/PORTFOLIO_CONTINUITY.json',{'products':read(BASE/'product/PRODUCT_EXECUTION_CONTRACTS.json'),'screens':read(BASE/'product/SCREEN_EXECUTION_CONTRACTS.json'),'levels':read(BASE/'product/NINE_LEVEL_REPORT_CONTRACTS.json'),'meaning':'exact snapshots retained; expansion specification in PORTFOLIO_EXPANSION.md; implementation NOT_CHECKED'})
 decisions=[('AD-01','Digest-only scheme; re-auth legacy lacking trusted provenance','Session fallback mơ hồ tạo pass-the-hash','Security Lead'),('AD-02','Keep Worker/D1 containment before deciding PostgreSQL migration','Không ép big-bang platform migration','Architecture + Data'),('AD-03','Idempotency 16–128 ASCII, no truncation; operation namespace','Hợp nhất giới hạn V2/V3; old JobEnvelope max200 giữ nguyên','API Lead'),('AD-04','PWA first; native/mobile wrapper after measured pilot','Một content tree/cùng API; không giả đã có native app','Product'),('AD-05','NUM23 explicit policy per run; no universal reduction/Y defaults','Các biến thể đổi value/trace','Method Council'),('AD-06','BCLC0/5 diagnostic pending source','Không tạo multiplier hay advanced claim không nguồn','Method Council'),('AD-07','Delta bundle + previous commit manifest; artifact storage later','Giữ nội dung nhưng tránh ZIP recursive','Tech Lead'),('AD-08','Pilot capacity/SLO/cost measured before external promise','Không chốt ngày/ngân sách khi chưa có resource','Founder + SRE')]
 dump(OUT/'execution/DECISION_ADDENDUM.json',[{'id':i,'proposal':p,'rationale':r,'owner_role':o,'status':'PROPOSED_NOT_APPROVED','approval_receipt':None,'previous_decisions':'Q1-Q45 preserved, never replaced by this proposal'} for i,p,r,o in decisions])

def samples():
 sections=read(V3/'08_ALL_IN_ONE_LAB/data/NINE_LEVELS_INTEGRATED_V3.json')[0]['required_sections']
 mappings=[[1],[1,2],[3],[3,8],[8],[2],[4,5],[4],[5],[2,6],[8,9],[6],[7],[8,9]]
 dump(OUT/'product/L1_SECTION_CROSSWALK.json',[{'section_id':s,'legacy_section_ids':[f'L1.{x:02}' for x in mappings[i]],'required':True} for i,s in enumerate(sections)])
 for tag,name,dob,goal,action in [('A','AN BINH','1990-01-02','Duy trì lịch học 20 phút mỗi ngày','Đặt lịch20phút vào19h; ghi số buổi đã thực hiện, xem lại sau7ngày'),('B','LAN','1992-04-15','Hoàn thiện một hồ sơ năng lực công việc','Chọn một dự án và viết5dòng về việc đã làm; xin phản hồi một người trong7ngày')]:
  letters=[x for x in name if x!=' '];vals=[(ord(x)-65)%9+1 for x in letters];total=sum(vals);vowel=sum(v for c,v in zip(letters,vals) if c in 'AEIOU');ds=sum(int(c) for c in dob if c.isdigit());root=lambda n:0 if n==0 else 1+(n-1)%9
  calc={'name_sum':total,'expression':root(total),'vowel_sum':vowel,'vowel_root':root(vowel),'consonant_sum':total-vowel,'consonant_root':root(total-vowel),'dob_digit_sum':ds,'life_path_root':root(ds)}
  paragraphs=[f'Hồ sơ giả lập {tag}: {name}. Bản đọc thiết kế r2, chưa phát hành; ngày sinh {dob}.',f'Tên/ngày và mục tiêu đều là fixture synthetic; policy ASCII Latin-cycle1–9, all_digits, single_digit. Không có hồ sơ người thật.', 'Chưa có giờ/nơi sinh và common_name/given_name. Không tự đoán; các module cần chúng chưa áp dụng.', 'Trong mẫu chỉ kiểm8 đại lượng arithmetic được liệt kê; không tính coverage toàn62method. Các phương pháp không chọn không bị tính thành điểm thiếu.', 'LCI cá nhân bị vô hiệu hóa; không có điểm chung, confidence hay xác suất vận mệnh.',f'Tên chủ thể xác nhận trong fixture là {name}; giữ nguyên cách viết. Không suy câu chuyện cuộc đời từ tên.',f'Tổng chữ tên là {"+".join(map(str,vals))}={total}, rút gọn={root(total)}. Tổng nguyên âm={vowel}→{root(vowel)}, phụ âm={total-vowel}→{root(total-vowel)}. Đây là khác biệt phép biến đổi tên; không đo tính cách.',f'Ngày {dob}: tổng các chữ số={ds}→{root(ds)}. '+('Nếu chuyển sang preserve11/22/33, giá trị22 được giữ, root vẫn4.' if tag=='A' else 'Cùng root4 với mẫu A nhưng tổng trung gian31 khác22; báo cáo phải giữ khác biệt này.'), 'Chưa chọn PSYCHO17/Bát Cực nên không tạo ma trận của hai phương pháp. Những ô chưa có dữ liệu không mang nghĩa yếu kém.',f'Mục tiêu tự khai: {goal}. Chưa có dữ kiện về thu nhập, sức khỏe hay quan hệ, nên không thêm nhận định các lĩnh vực này.', 'Không dùng các số trên để kết luận bệnh, trí tuệ, tai họa hoặc quyết định tiền bạc. Nếu tên/ngày sai, sửa dữ kiện và tạo phiên bản mới.', 'Một lựa chọn là thử mục tiêu đã nêu trong7ngày; có thể chọn mục tiêu khác hoặc chưa hành động. Lựa chọn xuất phát từ mục tiêu tự khai, không từ căn số.', action+'. Nếu không phù hợp có thể giảm phạm vi hoặc dừng; ghi outcome tự thuật, không suy hiệu quả nhân quả.', 'Nguồn phép tính: NUM23_SPEC và fixture policy trong gói này; source tradition review chưa đóng. Quyền sửa/xuất/xóa/chia sẻ cần UI và quyền thật khi triển khai; mẫu không phải artifact production.']
  data={'fixture_id':'L1-SYN-'+tag,'synthetic':True,'input':{'name':name,'dob':dob,'goal':goal},'policy':'ASCII_LATIN_CYCLE_1_9_ALL_DIGITS_SINGLE_DIGIT','calculations':calc,'sections':[{'section_id':s,'text':t,'evidence_ref':'fixture:input' if i not in [6,7] else 'fixture:calculations'} for i,(s,t) in enumerate(zip(sections,paragraphs))],'actions':[action],'status':'EDITORIAL_DESIGN_SAMPLE_NOT_CANONICAL_REPORTSNAPSHOT'}
  dump(OUT/f'product/samples/L1_SYNTHETIC_{tag}.json',data)
  md(OUT/f'product/samples/L1_SYNTHETIC_{tag}.md',f'# Level 1 — mẫu {tag}: {name}\n\nSynthetic, không phải kết quả runtime hay bản diễn giải được phê duyệt.\n\n'+'\n'.join(f'## {i+1}. {s}\n\n{t}\n' for i,(s,t) in enumerate(zip(sections,paragraphs))))

def candidate():
 assert git('rev-parse','HEAD')==SHA
 records=[]
 for line in git('ls-tree','-r',SHA).splitlines():
  meta,path=line.split('\t',1)
  if path.startswith(('workers/','engine/','api/','scripts/','.github/')):records.append({'path':path,'git_blob':meta.split()[2],'worktree_sha256':digest((ROOT/path).read_bytes())})
 dump(OUT/'evidence/CANDIDATE_BASELINE_RECEIPT.json',{'scope':'AUDITED_COMMIT_IDENTITY_AND_SOURCE_BYTES_ONLY','candidate_sha':SHA,'candidate_tree':git('rev-parse',SHA+'^{tree}'),'parent_sha':git('rev-parse',SHA+'^'),'intake_head_historical':read(ROOT/'docs/upgrade/sources/2026-10-29/SOURCE_RECEIPT.json')['head'],'remote':git('remote','get-url','origin'),'branch':git('branch','--show-current'),'runtime_files':records,'audit_findings_open':14,'new_planning_overlay':'UNCOMMITTED_SEPARATE_MANIFEST','ci':'NOT_CHECKED','deployment':'NOT_CHECKED','human_release_approval':None,'release_status':'HOLD'})

if __name__=='__main__':
 findings=intake();registries(findings);samples();candidate()
 print(json.dumps({'audit_files':13,'findings':14,'work_packages':len(WORK),'preserved_tasks':316,'methods':62,'sample_reports':2}))
