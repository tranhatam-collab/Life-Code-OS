"""Package the additive plan and original audit; never nest prior full delivery ZIPs."""
import hashlib,json,zipfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[3]
P=ROOT/'docs/upgrade/2026-10-29-r2'
output=ROOT/'docs/upgrade/deliverables/Life_Code_OS_Post_Audit_Research_Delta_2026-10-30.zip'
files=[]
for folder in [P,ROOT/'docs/upgrade/sources/audit-a0a3bd64-2026-10-29',Path(__file__).resolve().parent]:
 files.extend(p for p in folder.rglob('*') if p.is_file() and not p.is_symlink() and '__pycache__' not in p.parts)
files.extend(ROOT/r for r in ['README.md','PROJECT_STATUS_MASTER.md','docs/PRE_CODE_LOCK_CHECKLIST.md','docs/upgrade/README.md'])
files=sorted(set(files));manifest={'format':'planning-delta/1','baseline_commit':'a0a3bd64cc20dc07c054d4979d44dafc684ee7e0','requires_baseline_for_full_history':True,'application_changes':False,'files':[{'path':p.relative_to(ROOT).as_posix(),'bytes':p.stat().st_size,'sha256':hashlib.sha256(p.read_bytes()).hexdigest()} for p in files]}
prefix='Life_Code_OS_Post_Audit_Research_Delta_2026-10-30/'
output.parent.mkdir(parents=True,exist_ok=True)
with zipfile.ZipFile(output,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=9) as z:
 for p in files:z.write(p,prefix+p.relative_to(ROOT).as_posix())
 z.writestr(prefix+'BUNDLE_MANIFEST.json',json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
with zipfile.ZipFile(output) as z:
 assert z.testzip() is None
 for r in manifest['files']:assert hashlib.sha256(z.read(prefix+r['path'])).hexdigest()==r['sha256']
receipt={'path':output.relative_to(ROOT).as_posix(),'bytes':output.stat().st_size,'sha256':hashlib.sha256(output.read_bytes()).hexdigest(),'listed_files':len(files),'zip_entries':len(files)+1,'baseline_commit':manifest['baseline_commit'],'scope':'DELTA_PLANNING_ONLY','release_status':'HOLD'}
output.with_suffix('.receipt.json').write_text(json.dumps(receipt,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(receipt))
