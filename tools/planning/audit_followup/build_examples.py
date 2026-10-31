"""Authored synthetic contract examples, not live application output."""
import copy,json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[3];P=ROOT/'docs/upgrade/2026-10-29-r2'
u='00000000-0000-4000-8000-000000000001';v='00000000-0000-4000-8000-000000000002';now='2026-10-30T00:00:00Z'
birth={'calendar':'gregorian','date_original':'1990-01-02','date_iso':'1990-01-02','date_precision':'full_date','time_local':None,'time_precision':'unknown','time_range_local':None,'place_original':None,'timezone_id':None,'tzdb_version':None,'timezone_status':'unknown','timezone_fold':None,'source_kind':'self_report','hypothesis_ids':[]}
config={'life_path_variant':'all_digits','reduction_policy':'single_digit','y_policy':'unknown','name_mapping_release_id':'latin-fixture-v1','confirmed_latin_name':'AN BINH','common_name':None,'given_name':None,'pinnacle_boundary_policy':'unmapped','challenge_span_policy':'unmapped','period_span_policy':'unmapped'}
inputs={
'SubjectInput':{'display_name':'Synthetic A','subject_kind':'self','purpose_id':'self_reflection'},
'ProfileInput':{'base_version_id':None,'full_name_original':'AN BINH','birth':birth,'purpose_id':'self_reflection'},
'HypothesisInput':{'profile_version_id':u,'label':'User proposed date','birth':birth,'source_note':'Synthetic source','purpose_id':'self_reflection'},
'AnalysisInput':{'subject_id':u,'profile_version_id':v,'hypothesis_id':None,'purpose_id':'self_reflection','method_release_id':'synthetic-release','configuration':config},
'ReportInput':{'subject_id':u,'profile_version_id':v,'run_id':u,'product_id':'LC-L1','purpose_id':'self_reflection','locale':'vi-VN','goal_text':'Duy trì lịch học'},
'PlanInput':{'report_id':u,'goal_text':'Học 20 phút','purpose_id':'self_reflection','actions':[{'title':'Học một bài','due_date':'2026-11-06','measure':'Số buổi đã học'}]},
'CheckinInput':{'observed_on':'2026-10-30','state':'partial','note':'Synthetic observation','purpose_id':'self_reflection'}}
profile={'profile_version_id':v,'subject_id':u,'tenant_id':u,'schema_version':'2.0-proposed','version_number':1,'full_name_original':'AN BINH','full_name_nfc':'AN BINH','birth':birth,'created_at':now,'supersedes':None,'record_origin':'user_entry'}
hyp={'hypothesis_id':u,'subject_id':u,'profile_version_id':v,'label':'Synthetic hypothesis','birth':birth,'source_note':'Synthetic source','status':'unresolved','created_at':now}
report_sample=json.loads((P/'product/samples/L1_SYNTHETIC_A.json').read_text())
report={'schema_version':'2.0-proposed','report_id':u,'tenant_id':u,'subject_ids':[u],'profile_version_ids':[v],'product_release_id':'synthetic-L1','method_release_ids':['synthetic-NUM23'],'claim_ids':[],'locale':'vi-VN','content_version':'r2-proposed','sections':[{'section_id':s['section_id'],'block':'appendix','title':s['section_id'],'content_type':'general_education','claim_ids':[],'text':s['text'],'limitations':['Synthetic schema fixture; personal claim linkage not reviewed']} for s in report_sample['sections']],'review_state':'draft','reviewer_id':None,'snapshot_digest':'0'*64,'source_digest':'1'*64,'rendered_from_snapshot_only':True,'authorization_snapshot_id':None,'published_at':None,'created_at':now}
outputs={
'Subject':{'subject_id':u,'display_name':'Synthetic A','subject_kind':'self','status':'active','head_profile_version_id':None,'created_at':now},
'ProfileVersion':profile,'Hypothesis':hyp,'HypothesisPage':{'items':[hyp],'next_cursor':None},
'AnalysisRun':{'run_id':u,'subject_id':u,'profile_version_id':v,'hypothesis_id':None,'status':'queued','method_release_id':'synthetic-release','configuration_digest':'0'*64,'input_digest':'1'*64,'result_ids':[],'failure_code':None,'created_at':now,'updated_at':now},
'ResultPage':{'items':[],'next_cursor':None},
'ReportAccepted':{'job_id':u,'report_id':v,'state':'queued'},'L1ReportSnapshot':report,
'Plan':{'plan_id':u,'subject_id':u,'report_id':v,'goal_text':'Học 20 phút','actions':[{'action_id':u,'title':'Học một bài','due_date':'2026-11-06','measure':'Số buổi','status':'proposed'}],'created_at':now},
'Checkin':{'checkin_id':u,'action_id':u,'observed_on':'2026-10-30','state':'partial','note':'Synthetic','source_kind':'self_report','created_at':now},
'ReportDiff':{'report_id':u,'previous_report_id':v,'changes':[]}}
red=lambda value,root,path:{'value':value,'root':root,'path':path}
components={
 'life_path':red(4,4,[22,4]),'birthday':{'day':2,'reduction':red(2,2,[2])},
 'karmic_debt_markers':[],'expression':red(3,3,[30,3]),'minor_expression':None,
 'heart_desire':red(1,1,[10,1]),'minor_heart_desire':None,
 'compound_numbers':[{'component':'life_path','path':[22,4]},{'component':'expression','path':[30,3]},{'component':'heart_desire','path':[10,1]},{'component':'personality','path':[20,2]}],
 'personality':red(2,2,[20,2]),'minor_personality':None,'maturity':red(7,7,[7]),'rational_thought':None,
 'karmic_lessons':[3,4,6,7],'balance':red(3,3,[3]),'hidden_passion':[5],
 'subconscious_confidence':{'distinct_name_values':5,'probability':None},'challenges':[1,1,0,0],
 'challenge_spans':None,'pinnacles':[red(3,3,[3]),red(3,3,[3]),red(6,6,[6]),red(2,2,[2])],
 'pinnacle_spans':None,'life_path_periods':{'values':[1,2,1],'spans':None},
 'life_expression_bridge':1,'heart_personality_bridge':1}
missing=[{'component':k,'reason':'MISSING_COMMON_NAME'} for k in ['minor_expression','minor_heart_desire','minor_personality']]+[{'component':'rational_thought','reason':'MISSING_GIVEN_NAME'}]+[{'component':k,'reason':'SPAN_POLICY_UNMAPPED'} for k in ['challenge_spans','pinnacle_spans','life_path_periods']]
result={'schema_version':'2.0-proposed','result_id':u,'run_id':u,'subject_id':u,'profile_version_id':v,'method_id':'NUM23','method_release_id':'synthetic-release','configuration_digest':'0'*64,'input_digest':'1'*64,'input_field_ids':['F002','F011'],'calculation_version':'new-adapter-proposed-v1','calculation':{'components':components,'missing_reasons':missing},'output_kind':'deterministic_calculation','metric':None,'confidence':None,'probability':None,'model_evidence':None,'claims':[],'missing_inputs':['common_name','given_name'],'unresolved_rules':['period_spans'],'limitations':['Synthetic schema example, not a released method result'],'created_at':now,'state':'partial'}
outputs['L1MethodResult']=result;outputs['ResultPage']={'items':[result],'next_cursor':None}
cases=[{'id':'POS-'+k,'schema':k,'expected_valid':True,'value':x,'scope':'SCHEMA_ONLY_NOT_RUNTIME_OR_SEMANTIC_APPROVAL'} for k,x in {**inputs,**outputs}.items()]
def bad(id,schema,value):cases.append({'id':id,'schema':schema,'expected_valid':False,'value':value,'scope':'SCHEMA_REJECTION_ONLY'})
bad('NEG-array-profile','ProfileInput',[])
x=copy.deepcopy(inputs['ProfileInput']);x['birth']['time_local']='99:99';bad('NEG-invalid-time','ProfileInput',x)
x=copy.deepcopy(inputs['ProfileInput']);x['birth']['date_iso']='2026-02-30';bad('NEG-impossible-date','ProfileInput',x)
x=copy.deepcopy(inputs['ProfileInput']);x['owner_account_id']='foreign';bad('NEG-owner-injection','ProfileInput',x)
x=copy.deepcopy(inputs['AnalysisInput']);x['score']=99;bad('NEG-score-injection','AnalysisInput',x)
x=copy.deepcopy(inputs['AnalysisInput']);x['configuration']['y_policy']='guess';bad('NEG-Y-policy','AnalysisInput',x)
x=copy.deepcopy(inputs['PlanInput']);x['actions']*=4;bad('NEG-four-actions','PlanInput',x)
x=copy.deepcopy(report);x['sections']=x['sections'][:4];bad('NEG-four-block-preview','L1ReportSnapshot',x)
x=copy.deepcopy(report);x['review_state']='published';bad('NEG-unreviewed-publish','L1ReportSnapshot',x)
x=copy.deepcopy(profile);x['birth']['date_precision']='full_date';x['birth']['date_iso']=None;bad('NEG-full-date-null','ProfileVersion',x)
x=copy.deepcopy(inputs['CheckinInput']);x['probability']=0.99;bad('NEG-laundered-probability','CheckinInput',x)
x=copy.deepcopy(result);x['calculation']['score']=99;bad('NEG-output-score','L1MethodResult',x)
x=copy.deepcopy(result);x['confidence']={'kind':'data_quality','value':0.99,'meaning':'Unsupported','evidence_ids':['fake']};bad('NEG-symbolic-confidence','L1MethodResult',x)
semantics=[{'id':'SEM-duplicate-section','schema_may_accept':True,'expected_business_reject':True,'rule':'14 section IDs must each occur once, not only array length'},{'id':'SEM-wrong-owner','schema_may_accept':True,'expected_business_reject':True,'rule':'UUID schema does not prove subject ownership'},{'id':'SEM-bad-reduction','schema_may_accept':True,'expected_business_reject':True,'rule':'value/root/path consistency needs arithmetic validator'},{'id':'SEM-claim-linkage','schema_may_accept':True,'expected_business_reject':True,'rule':'personalized text cannot use education label to bypass claim validation'}]
(P/'backend/CONTRACT_EXAMPLES.json').write_text(json.dumps({'synthetic':True,'cases':cases,'semantic_cases_not_executed':semantics},ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'schema_examples':len(cases),'positive':len(inputs)+len(outputs),'negative':13,'semantic_cases_documented_not_executed':4}))
