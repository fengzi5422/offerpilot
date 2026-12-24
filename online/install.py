"""Stage the model bridge outside the site. Refuse to replace an installed service."""
from pathlib import Path
import os, json, shutil
os.umask(0o077)
home=Path.home()
base=home/'.local/share/offerpilot-online'
sock=home/'projects/zhiyuan/shared/offerpilot'
src=Path(__file__).resolve().parent
fields={}
for line in (home/'projects/zhiyuan/.env').read_text().splitlines():
    name,_,value=line.partition('=')
    if name in {'LLM_BASE_URL','LLM_MODEL','LLM_API_KEY'}:
        fields[name]=value.strip().strip('"').strip("'")
cfg=dict(base=fields['LLM_BASE_URL'].rstrip('/'),model=fields['LLM_MODEL'],key=fields['LLM_API_KEY'])
if cfg['base']!='https://token.sensenova.cn/v1' or cfg['model']!='sensenova-6.8-flash-lite' or not cfg['key']:
    raise SystemExit('Check SenseNova configuration')
base.mkdir(exist_ok=False)
for name in ['private','app','state']:
    (base/name).mkdir()
sock.mkdir(exist_ok=False)
sock.chmod(0o755)
(base/'private/model.json').write_text(json.dumps(cfg))
shutil.copyfile(src/'service.py',base/'app/service.py')
shutil.copyfile(src/'compose.yaml',base/'compose.yaml')
shutil.copyfile(src.parent/'backend/app/review_core.py',base/'app/review_core.py')
