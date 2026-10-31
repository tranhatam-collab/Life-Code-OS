"""Produce reviewable L1 OpenAPI proposal and explicit remaining operation queue."""
import copy,json,re
from pathlib import Path
ROOT=Path(__file__).resolve().parents[3]
P=ROOT/'docs/upgrade/2026-10-29-r2'
B=ROOT/'docs/upgrade/2026-10-29/backend'
def dump(p,v):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
def obj(props,required=None):return {'type':'object','additionalProperties':False,'properties':props,'required':list(props) if required is None else required}
def ref(n):return {'$ref':'#/components/schemas/'+n}
def arr(x,minimum=0,maximum=100):return {'type':'array','items':x,'minItems':minimum,'maxItems':maximum}
def nullable(s):return {'anyOf':[s,{'type':'null'}]}
S={'type':'string','minLength':1,'maxLength':200}
ID={'type':'string','format':'uuid'};D={'type':'string','format':'date'};DT={'type':'string','format':'date-time'}
N={'type':'integer','minimum':0,'maximum':1000000};H={'type':'string','pattern':'^[a-f0-9]{64}$'}
base=json.loads((B/'OPENAPI_UNIFIED_TARGET.json').read_text())
canonical=['Claim','Metric','ProfileVersion','MethodRelease','MethodResult','JobEnvelope','ReportSnapshot','ReleaseReceipt','Tail80Result']
schemas={n:copy.deepcopy(base['components']['schemas'][n]) for n in canonical}
schemas['Problem']=obj({'type':S,'title':S,'status':{'type':'integer','minimum':400,'maximum':599},'code':S,'request_id':ID,'detail':{'type':'string','maxLength':1000}})
schemas['SubjectInput']=obj({'display_name':S,'subject_kind':{'const':'self'},'purpose_id':{'const':'self_reflection'}})
schemas['Subject']=obj({'subject_id':ID,'display_name':S,'subject_kind':{'const':'self'},'status':{'enum':['active','restricted','deleting']},'head_profile_version_id':nullable(ID),'created_at':DT})
birth=copy.deepcopy(schemas['ProfileVersion']['properties']['birth'])
schemas['ProfileInput']=obj({'base_version_id':nullable(ID),'full_name_original':S,'birth':birth,'purpose_id':{'const':'self_reflection'}})
schemas['HypothesisInput']=obj({'profile_version_id':ID,'label':S,'birth':birth,'source_note':S,'purpose_id':{'const':'self_reflection'}})
schemas['Hypothesis']=obj({'hypothesis_id':ID,'subject_id':ID,'profile_version_id':ID,'label':S,'birth':birth,'source_note':S,'status':{'enum':['unresolved','selected','rejected']},'created_at':DT})
schemas['HypothesisPage']=obj({'items':arr(ref('Hypothesis'),0,100),'next_cursor':nullable(S)})
schemas['NumerologyConfig']=obj({'life_path_variant':{'enum':['all_digits','reduced_components']},'reduction_policy':{'enum':['single_digit','preserve_11_22_33']},'y_policy':{'enum':['unknown','vowel','consonant']},'name_mapping_release_id':S,'confirmed_latin_name':S,'common_name':nullable(S),'given_name':nullable(S),'pinnacle_boundary_policy':{'enum':['unmapped','last_integer_age_inclusive']},'challenge_span_policy':{'enum':['unmapped','follow_pinnacles']},'period_span_policy':{'const':'unmapped'}})
schemas['AnalysisInput']=obj({'subject_id':ID,'profile_version_id':ID,'hypothesis_id':nullable(ID),'purpose_id':{'const':'self_reflection'},'method_release_id':S,'configuration':ref('NumerologyConfig')})
schemas['AnalysisRun']=obj({'run_id':ID,'subject_id':ID,'profile_version_id':ID,'hypothesis_id':nullable(ID),'status':{'enum':['queued','running','succeeded','partial','failed','cancelled']},'method_release_id':S,'configuration_digest':H,'input_digest':H,'result_ids':arr(ID,0,100),'failure_code':nullable(S),'created_at':DT,'updated_at':DT})
schemas['Reduction']=obj({'value':N,'root':{'type':'integer','minimum':0,'maximum':9},'path':arr(N,1,20)})
schemas['AgeSpan']=obj({'start_age':{'type':'integer','minimum':0,'maximum':150},'end_age_exclusive':nullable({'type':'integer','minimum':1,'maximum':150})})
reduction=ref('Reduction');numarr=arr({'type':'integer','minimum':0,'maximum':9},0,9)
components={k:nullable(reduction) for k in ['life_path','expression','minor_expression','heart_desire','minor_heart_desire','personality','minor_personality','maturity','rational_thought','balance']}
components.update({'birthday':nullable(obj({'day':{'type':'integer','minimum':1,'maximum':31},'reduction':reduction})),
 'karmic_debt_markers':arr(obj({'component':S,'number':{'enum':[13,14,16,19]}}),0,100),
 'compound_numbers':arr(obj({'component':S,'path':nullable(arr(N,1,20))}),0,30),
 'karmic_lessons':numarr,'hidden_passion':numarr,
 'subconscious_confidence':obj({'distinct_name_values':{'type':'integer','minimum':0,'maximum':9},'probability':{'type':'null'}}),
 'challenges':nullable(arr({'type':'integer','minimum':0,'maximum':9},4,4)),
 'challenge_spans':nullable(arr(ref('AgeSpan'),4,4)),
 'pinnacles':nullable(arr(reduction,4,4)),'pinnacle_spans':nullable(arr(ref('AgeSpan'),4,4)),
 'life_path_periods':nullable(obj({'values':arr({'type':'integer','minimum':0,'maximum':9},3,3),'spans':{'type':'null'}})),
 'life_expression_bridge':nullable({'type':'integer','minimum':0,'maximum':9}),
 'heart_personality_bridge':nullable({'type':'integer','minimum':0,'maximum':9})})
assert len(components)==23
schemas['NumerologyCalculation']=obj({'components':obj(components),'missing_reasons':arr(obj({'component':{'enum':list(components)},'reason':{'enum':['MISSING_DOB','MISSING_COMMON_NAME','MISSING_GIVEN_NAME','Y_POLICY_UNRESOLVED','SPAN_POLICY_UNMAPPED','UNCONFIRMED_NAME_MAPPING']}}),0,23)})
schemas['L1MethodResult']={'allOf':[ref('MethodResult'),{'type':'object','properties':{'method_id':{'const':'NUM23'},'calculation':ref('NumerologyCalculation'),'confidence':{'type':'null'},'probability':{'type':'null'},'model_evidence':{'type':'null'}}}]}
schemas['ResultPage']=obj({'items':arr(ref('L1MethodResult'),0,100),'next_cursor':nullable(S)})
schemas['ReportInput']=obj({'subject_id':ID,'profile_version_id':ID,'run_id':ID,'product_id':{'const':'LC-L1'},'purpose_id':{'const':'self_reflection'},'locale':{'enum':['vi-VN','en-US']},'goal_text':{'type':'string','minLength':1,'maxLength':1000}})
sections=['cover','source_of_truth','input_completeness','data_coverage','lci_status','identity','name_code_if_applicable','chrono_if_applicable','matrix_if_applicable','current_context','risk_boundaries','mission_options','action_plan','limitations_and_sources']
schemas['L1ReportSnapshot']={'allOf':[ref('ReportSnapshot'),{'type':'object','properties':{'sections':{'type':'array','minItems':14,'maxItems':14,'items':{'type':'object','properties':{'section_id':{'enum':sections}}}},'subject_ids':arr(ID,1,1),'profile_version_ids':arr(ID,1,1)}}]}
schemas['ReportAccepted']=obj({'job_id':ID,'report_id':ID,'state':{'const':'queued'}})
schemas['ActionInput']=obj({'title':{'type':'string','minLength':1,'maxLength':300},'due_date':D,'measure':S})
schemas['PlanInput']=obj({'report_id':ID,'goal_text':{'type':'string','minLength':1,'maxLength':1000},'purpose_id':{'const':'self_reflection'},'actions':arr(ref('ActionInput'),1,3)})
schemas['Action']=obj({'action_id':ID,'title':{'type':'string','minLength':1,'maxLength':300},'due_date':D,'measure':S,'status':{'enum':['proposed','accepted','paused','done']}})
schemas['Plan']=obj({'plan_id':ID,'subject_id':ID,'report_id':ID,'goal_text':{'type':'string','minLength':1,'maxLength':1000},'actions':arr(ref('Action'),1,3),'created_at':DT})
schemas['CheckinInput']=obj({'observed_on':D,'state':{'enum':['done','partial','skipped']},'note':{'type':'string','maxLength':2000},'purpose_id':{'const':'self_reflection'}})
schemas['Checkin']=obj({'checkin_id':ID,'action_id':ID,'observed_on':D,'state':{'enum':['done','partial','skipped']},'note':{'type':'string','maxLength':2000},'source_kind':{'const':'self_report'},'created_at':DT})
schemas['ReportDiff']=obj({'report_id':ID,'previous_report_id':ID,'changes':arr(obj({'section_id':{'enum':sections},'change_kind':{'enum':['input_changed','method_changed','claim_changed','text_only','access_changed']},'previous_claim_ids':arr(ID,0,100),'current_claim_ids':arr(ID,0,100),'reason':S}),0,100)})
specs={
 'createSubject':('SubjectInput','Subject',201,'subject.create','account','AF-13'),
 'newProfileVersion':('ProfileInput','ProfileVersion',201,'profile.write','subject','AF-03'),
 'profileVersion':(None,'ProfileVersion',200,'profile.read','profile_version','AF-13'),
 'newHypothesis':('HypothesisInput','Hypothesis',201,'hypothesis.create','subject','AF-13'),
 'listHypotheses':(None,'HypothesisPage',200,'hypothesis.read','subject','AF-13'),
 'analyze':('AnalysisInput','AnalysisRun',202,'analysis.create','subject','AF-14'),
 'analysisStatus':(None,'AnalysisRun',200,'analysis.read','analysis_run','AF-14'),
 'analysisResults':(None,'ResultPage',200,'result.read','analysis_run','AF-14'),
 'createReport':('ReportInput','ReportAccepted',202,'report.create','subject','AF-16'),
 'report':(None,'L1ReportSnapshot',200,'report.read','report','AF-16'),
 'createPlan':('PlanInput','Plan',201,'plan.create','subject','AF-16'),
 'checkin':('CheckinInput','Checkin',201,'action.checkin','action','AF-16'),
 'reportDiff':(None,'ReportDiff',200,'report.compare','report_pair','AF-18')}
v3policies={
 'computeNumerologyFull':('method.compute','subject_profile_version'), 'computeBatCuc':('method.compute','number_asset'),
 'computePsychomatrix':('method.compute','subject_profile_version'), 'compareNumberAssets':('number.compare','number_asset_set'),
 'compareNameVariants':('name.compare','subject_name_variant_set'), 'composeLifetime':('timeline.compose','subject_event_set'),
 'createAnalysisBundle':('analysis_bundle.create','subject_profile_version'), 'getAnalysisBundle':('analysis_bundle.read','analysis_bundle'),
 'cancelAnalysisBundle':('analysis_bundle.cancel','analysis_bundle'), 'getMethodSourceConflicts':('method.source_conflicts.read','method_release'),
 'getBatCucTable':('method.table.read','method_release'), 'getLifeDomains':('catalog.domains.read','public_domain_catalog'),
 'getScopedProductEligibility':('product.eligibility.read','subject_product'), 'createKnowledgeLegacyTransfer':('legacy_transfer.create','subject_knowledge_package'),
 'getTerritoryReleaseGates':('territory.release_gates.read','territory_pack'), 'getMethodVersionHistory':('method.history.read','method_release')}
paths={};queue=[];perms=[]
for path,item in base['paths'].items():
 for verb,operation in item.items():
  if verb not in ['get','post','patch','put','delete','head','options']:continue
  oid=operation['operationId'];slice_spec=specs.get(oid)
  group=next((label for token,label in [('auth','identity'),('privacy','privacy'),('deletion','privacy'),('order','commerce'),('webhook','commerce'),('payment','commerce'),('academy','academy'),('certificate','academy'),('practice','practice'),('organization','organization'),('territor','territory'),('country','territory'),('report','report'),('method','method'),('number','method'),('name','method'),('analysis','analysis'),('offline','offline'),('automation','automation')] if token in path),'subject_data')
  q={'operation_id':oid,'http_method':verb,'path':path,'domain':group,'preserved_operation':operation,'work_package':slice_spec[5] if slice_spec else 'AF-22','contract_status':'TYPED_L1_PROPOSAL_REVIEW_REQUIRED' if slice_spec else 'PRESERVED_NEEDS_DOMAIN_CONTRACT','runtime_status':'NOT_IMPLEMENTED_BY_THIS_PLAN','semantic_review_required':['authorized resource and field scope','success/error/state-specific schema','idempotency or conditional write','positive/negative examples','data deletion and revocation propagation'],'codegen_ready':False}
  if oid in v3policies:
   action,resource=v3policies[oid];p={'operation_id':oid,'action':action,'resource':resource,'status':'PROPOSED_MAPPING_NOT_RUNTIME_ENFORCED','constraints':['server resolves actor/tenant/resource ownership','purpose and field grants','method/content rights and release state','entitlement when required','recheck before side effect/readback'],'client_authority_fields_forbidden':['tenant_id','owner_account_id','grant_approved','method_release_approved'],'public_exception':oid=='getLifeDomains'};perms.append(p);q['permission_proposal']=p
  if not slice_spec:q['semantic_contract']={'path':'API_DOMAIN_CONTRACT_MATRIX.json','operation_id':oid,'status':'SEMANTIC_PROPOSAL_REQUIRES_WIRE_SCHEMA_AND_REVIEW'}
  queue.append(q)
  if not slice_spec:continue
  inp,out,status,action,resource,_=slice_spec
  op={'operationId':oid,'summary':operation.get('summary',oid),'security':[{'sessionCookie':[]}],'x-contract-state':'PROPOSED_REVIEW_REQUIRED','x-lc-authorization':{'action':action,'resource':resource,'purpose':'self_reflection','owner_or_field_grant':True,'cross_subject_access':False},'parameters':[],'responses':{str(status):{'description':'Typed success; semantic constraints enforced by server','content':{'application/json':{'schema':ref(out)}}}}}
  for name in re.findall(r'{([^}]+)}',path):op['parameters'].append({'name':name,'in':'path','required':True,'schema':ID})
  if verb=='post':
   op['parameters'].append({'name':'Idempotency-Key','in':'header','required':True,'schema':{'type':'string','pattern':'^[A-Za-z0-9._:-]{16,128}$'}})
   op['parameters'].append({'name':'X-CSRF-Token','in':'header','required':True,'schema':S})
  if oid=='newProfileVersion':op['parameters'].append({'name':'If-Match','in':'header','required':True,'schema':S})
  if out.endswith('Page'):op['parameters'] += [{'name':'cursor','in':'query','schema':S},{'name':'limit','in':'query','schema':{'type':'integer','minimum':1,'maximum':100,'default':20}}]
  if inp:op['requestBody']={'required':True,'content':{'application/json':{'schema':ref(inp)}}}
  if oid in ['createSubject','newProfileVersion']:
   op['responses'][str(status)]['headers']={'ETag':{'description':'Strong ETag of the new subject head; first version uses the empty-head ETag returned at subject creation.','schema':S}}
  if status==202:
   op['responses'][str(status)]['headers']={'Location':{'description':'Authorized status resource; not a download URL.','schema':{'type':'string','format':'uri-reference'}}}
  for code in [400,401,403,404,409,412,413,422,429,503]:op['responses'][str(code)]={'description':{400:'Invalid JSON or key',401:'Unauthenticated',403:'Purpose/grant denied',404:'No visible resource',409:'State/idempotency conflict',412:'Stale version',413:'Body limit',422:'Schema or semantic constraint',429:'Quota',503:'Dependency unavailable'}[code],'content':{'application/problem+json':{'schema':ref('Problem')}}}
  paths.setdefault(path,{})[verb]=op
assert len(queue)==99 and len(perms)==16 and len(specs)==13
dump(P/'backend/API_WORK_QUEUE.json',queue);dump(P/'backend/V3_PERMISSION_PROPOSALS.json',perms)
dump(P/'backend/OPENAPI_L1_DESIGN.json',{'openapi':'3.1.0','info':{'title':'Life Code L1 post-audit design slice','version':'2026-10-30.proposed','description':'13 typed design operations. No production server; codegen requires semantic review. Canonical 9 schemas preserved exactly. NUM23 calculation uses an explicit new adapter shape, not the raw V3 demo payload.'},'servers':[{'url':'http://127.0.0.1:8787/api/v2'}],'x-runtime-verified':False,'x-codegen-ready':False,'paths':paths,'components':{'securitySchemes':{'sessionCookie':{'type':'apiKey','in':'cookie','name':'lc_session'}},'schemas':schemas}})
print(json.dumps({'api_catalog':len(queue),'typed_slice':len(specs),'permission_proposals':len(perms),'preserved_schemas':len(canonical),'schemas_total':len(schemas)}))
