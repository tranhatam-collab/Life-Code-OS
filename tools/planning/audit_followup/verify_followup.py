"""Verify planning integrity/contracts. Never claim application tests or deploy proof."""
import argparse,hashlib,json,re,subprocess
from pathlib import Path
from urllib.parse import unquote
from jsonschema import Draft202012Validator,FormatChecker
ROOT=Path(__file__).resolve().parents[3];P=ROOT/'docs/upgrade/2026-10-29-r2';B=ROOT/'docs/upgrade/2026-10-29'
checks=[]
def read(p):return json.loads(p.read_text())
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def check(n,b):checks.append({'check':n,'passed':bool(b)})
def walk(x):
 if isinstance(x,dict):
  if '$ref' in x:yield x['$ref']
  for v in x.values():yield from walk(v)
 elif isinstance(x,list):
  for v in x:yield from walk(v)
def main():
 a=argparse.ArgumentParser();a.add_argument('--record',action='store_true');a.add_argument('--seal',action='store_true');a.add_argument('--portable',action='store_true');args=a.parse_args()
 receipt=read(P/'evidence/CANDIDATE_BASELINE_RECEIPT.json')
 if not args.portable:
  git=lambda *x:subprocess.check_output(['git',*x],cwd=ROOT,text=True).strip()
  check('audited baseline commit/tree still resolves',git('rev-parse',receipt['candidate_sha']+'^{tree}')==receipt['candidate_tree'])
  check('audited baseline is ancestor of current HEAD',subprocess.run(['git','merge-base','--is-ancestor',receipt['candidate_sha'],'HEAD'],cwd=ROOT,capture_output=True).returncode==0)
  check('exact repository root',Path(git('rev-parse','--show-toplevel')).resolve()==ROOT.resolve())
  check('remote identity',git('remote','get-url','origin')==receipt['remote'])
  check('tracked historical plans/sources unchanged',not git('diff',receipt['candidate_sha'],'--name-only','--','docs/upgrade/2026-10-20','docs/upgrade/2026-10-29','docs/upgrade/sources/2026-10-11','docs/upgrade/sources/2026-10-29'))
  for r in receipt['runtime_files']:check('runtime unchanged '+r['path'],sha(ROOT/r['path'])==r['worktree_sha256'])
  for r in read(B/'MANIFEST.json')['files']:check('old canonical sealed byte '+r['path'],sha(B/r['path'])==r['sha256'])
  intake=read(ROOT/'docs/upgrade/sources/2026-10-29/SOURCE_RECEIPT.json')
  oldroot=ROOT/'docs/upgrade/2026-10-20'
  check('old r2 file set unchanged excluding OS metadata',{p.relative_to(ROOT).as_posix() for p in oldroot.rglob('*') if p.is_file() and p.name!='.DS_Store'}=={r['path'] for r in intake['existing_r2_files']})
  for r in intake['existing_r2_files']:check('old r2 byte '+r['path'],sha(ROOT/r['path'])==r['sha256'])
  for k,rs in intake['files'].items():
   source_root=ROOT/'docs/upgrade/sources/2026-10-29'/k/'package'
   check('source file set '+k,{p.relative_to(source_root).as_posix() for p in source_root.rglob('*') if p.is_file()}=={r['path'] for r in rs})
   for r in rs:check('V2/V3 source byte '+k+'/'+r['path'],sha(ROOT/'docs/upgrade/sources/2026-10-29'/k/'package'/r['path'])==r['sha256'])
 source=ROOT/'docs/upgrade/sources/audit-a0a3bd64-2026-10-29';ar=read(source/'INTAKE_RECEIPT.json')
 for r in ar['files']:check('audit imported byte '+r['path'],sha(ROOT/r['path'])==r['sha256'])
 check('audit ZIP original',sha(source/'Life_Code_Audit_a0a3bd64_2026-10-29.zip')==ar['zip_sha256'])
 check('audit handoff original',sha(source/'handoff.txt')==ar['handoff_sha256'])
 findings=read(P/'AUDIT_RESPONSE_MATRIX.json');check('14 open findings',len(findings)==14 and all(x['runtime_status']=='OPEN_NOT_FIXED_IN_PLANNING_TURN' for x in findings))
 packages=read(P/'execution/WORK_PACKAGES.json');ids={x['id'] for x in packages};check('28 unique packages',len(ids)==len(packages)==28)
 state={};by={x['id']:x for x in packages}
 def dfs(k):
  if state.get(k)==1:raise AssertionError('cycle')
  if state.get(k)==2:return
  state[k]=1
  for d in by[k]['dependencies']:dfs(d)
  state[k]=2
 try:
  for k in by:dfs(k)
  check('dependency graph closes without cycles',True)
 except (KeyError,AssertionError):check('dependency graph closes without cycles',False)
 check('finding targets resolve',all(set(f['work_packages'])<=ids and (P/f['design_document']).is_file() for f in findings))
 tasks=read(P/'execution/ALL_316_CONTINUITY.json');check('316 task IDs retained',len(tasks)==len({x['task_id'] for x in tasks})==316)
 if not args.portable:check('all316 task objects exact', [x['preserved_task'] for x in tasks]==read(B/'execution/BACKLOG_UNIFIED.json'))
 check('no fake formal links',sum(x['trace_review_status']=='FORMAL_REQUIREMENT_MAPPING_STILL_REQUIRES_SEMANTIC_REVIEW' for x in tasks)==167)
 methods=read(P/'methods/METHOD_RESEARCH_PACKETS.json');check('62 unique non-released methods',len(methods)==len({m['method_id'] for m in methods})==62 and not any(m['production_released'] for m in methods))
 components=read(P/'methods/NUM23_COMPONENT_CONTRACTS.json');check('23 component contracts',len(components)==len({x['component_id'] for x in components})==23)
 portfolio=read(P/'product/PORTFOLIO_CONTINUITY.json');check('28 products 69 screens 9 reports',[len(portfolio[k]) for k in ['products','screens','levels']]==[28,69,9])
 api=read(P/'backend/OPENAPI_L1_DESIGN.json');schemas=api['components']['schemas']
 for n,s in schemas.items():
  try:Draft202012Validator.check_schema(s);check('valid schema '+n,True)
  except Exception:check('valid schema '+n,False)
 for r in walk(api):
  cur=api
  try:
   assert r.startswith('#/')
   for key in r[2:].split('/'):cur=cur[key.replace('~1','/').replace('~0','~')]
   check('internal ref '+r,True)
  except Exception:check('internal ref '+r,False)
 ops=[o for item in api['paths'].values() for o in item.values()]
 check('13 typed operation IDs',len(ops)==len({o['operationId'] for o in ops})==13)
 queue=read(P/'backend/API_WORK_QUEUE.json');check('99 queue operations',len(queue)==len({o['operation_id'] for o in queue})==99)
 domain=read(P/'backend/API_DOMAIN_CONTRACT_MATRIX.json');domain_rows=domain['contracts']
 remaining={o['operation_id']:o for o in queue if o['contract_status']=='PRESERVED_NEEDS_DOMAIN_CONTRACT'}
 check('86 domain proposals cover exact non-L1 operation set',len(domain_rows)==86 and len({x['operation_id'] for x in domain_rows})==86 and {x['operation_id'] for x in domain_rows}==set(remaining))
 check('domain proposal routes preserve original catalog',all(x['http_method']==remaining.get(x['operation_id'],{}).get('http_method') and x['path']==remaining.get(x['operation_id'],{}).get('path') for x in domain_rows))
 check('domain proposals resolve work packages and distinct acceptance',all(set(x['work_packages'])<=ids and all(x.get(k) for k in ['owner_role','request_proposal','response_proposal','business_invariant','distinct_acceptance_case']) for x in domain_rows))
 check('domain proposals make no wire or runtime claim',not domain['wire_schemas_generated'] and not domain['runtime_tests_run'] and all(not x['codegen_ready'] and not x['runtime_verified'] for x in domain_rows))
 check('16 explicit V3 permission proposals',len(read(P/'backend/V3_PERMISSION_PROPOSALS.json'))==16)
 if not args.portable:
  old=read(B/'backend/OPENAPI_UNIFIED_TARGET.json')['components']['schemas']
  for n in ['Claim','Metric','ProfileVersion','MethodRelease','MethodResult','JobEnvelope','ReportSnapshot','ReleaseReceipt','Tail80Result']:check('old strong schema exact '+n,schemas[n]==old[n])
 examples=read(P/'backend/CONTRACT_EXAMPLES.json')['cases']
 for case in examples:
  schema={'$ref':'#/components/schemas/'+case['schema'],'components':api['components']}
  valid=Draft202012Validator(schema,format_checker=FormatChecker()).is_valid(case['value'])
  check('example '+case['id'],valid==case['expected_valid'])
 cross=read(P/'product/L1_SECTION_CROSSWALK.json');sectionids={x['section_id'] for x in cross}
 check('14 sections preserve nine old IDs',len(cross)==14 and {i for x in cross for i in x['legacy_section_ids']}=={f'L1.{i:02}' for i in range(1,10)})
 expected={'A':{'name_sum':30,'expression':3,'vowel_sum':10,'vowel_root':1,'consonant_sum':20,'consonant_root':2,'dob_digit_sum':22,'life_path_root':4},'B':{'name_sum':9,'expression':9,'vowel_sum':1,'vowel_root':1,'consonant_sum':8,'consonant_root':8,'dob_digit_sum':31,'life_path_root':4}}
 samples=[]
 for tag in ['A','B']:
  s=read(P/f'product/samples/L1_SYNTHETIC_{tag}.json');samples.append(s)
  check('hand arithmetic oracle '+tag,s['calculations']==expected[tag])
  check('14 sections/action bound '+tag,len(s['sections'])==14 and {x['section_id'] for x in s['sections']}==sectionids and len(s['actions'])<=3)
 check('calculation narrative differs by subject',samples[0]['sections'][6]['text']!=samples[1]['sections'][6]['text'])
 for path in P.rglob('*.md'):
  for target in re.findall(r'\[[^\]]+\]\(([^)]+)\)',path.read_text()):
   t=target.strip('<>').split('#')[0]
   if t and not re.match(r'^[A-Za-z][A-Za-z0-9+.-]*:',t):
    resolved=(path.parent/unquote(t)).resolve()
    if args.portable and not resolved.is_relative_to(P):continue
    check('local link '+str(path.relative_to(P))+' '+t,resolved.exists())
 manifest=P/'MANIFEST.json'
 if manifest.exists() and not args.seal:
  ms=read(manifest)['files'];check('overlay exact file set',{p.relative_to(P).as_posix() for p in P.rglob('*') if p.is_file() and p!=manifest}=={r['path'] for r in ms})
  for r in ms:check('overlay hash '+r['path'],sha(P/r['path'])==r['sha256'])
 result={'scope':'PLANNING_INTEGRITY_AND_SCHEMA_EXAMPLES_ONLY','date':'2026-10-30','audited_baseline_sha':receipt['candidate_sha'],'observed_head':None if args.portable else git('rev-parse','HEAD'),'candidate_runtime_revalidated':False,'passed':sum(x['passed'] for x in checks),'failed':sum(not x['passed'] for x in checks),'schema_examples':len(examples),'application_tests_run':False,'release_status':'HOLD','checks':checks}
 if args.record or args.seal:(P/'evidence/VERIFICATION.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
 if args.seal and not result['failed']:
  ms=[{'path':p.relative_to(P).as_posix(),'bytes':p.stat().st_size,'sha256':sha(p)} for p in sorted(P.rglob('*')) if p.is_file() and p!=manifest]
  manifest.write_text(json.dumps({'self_excluded':True,'files':ms},ensure_ascii=False,indent=2)+'\n')
 print(json.dumps({k:v for k,v in result.items() if k!='checks'}))
 for c in checks:
  if not c['passed']:print('FAIL',c['check'])
 return result['failed']>0
if __name__=='__main__':raise SystemExit(main())
