"""Edit only the OfferPilot extraction endpoint, retaining the bind-mounted file inode."""
import argparse
from pathlib import Path
import os
import subprocess
import time
import urllib.request

conf=Path('/home/zz/projects/zhiyuan/nginx-proxy.conf')
block=Path(__file__).with_name('route.conf').read_text() + '\n'
anchor='    location = /city {'
cmd=['docker','exec','zhiyuan-proxy','nginx']
parser=argparse.ArgumentParser()
parser.add_argument('action',choices=['add','remove'])
args=parser.parse_args()
before=conf.read_text()
if conf.is_symlink() or before.count(anchor)!=1 or conf.stat().st_uid!=os.getuid():
    raise SystemExit('Check nginx configuration owner and anchor')
if args.action=='add':
    if '/portfolio/offerpilot/api/extract' in before:
        raise SystemExit('Route exists')
    after=before.replace(anchor,block+anchor)
else:
    if before.count(block)!=1:
        raise SystemExit('Routes changed')
    after=before.replace(block,'')
backup=Path('/home/zz/backups/offerpilot-online')
backup.mkdir(mode=0o700,exist_ok=True)
with (backup/(str(time.time_ns())+'-before-'+args.action+'.conf')).open('x') as f:
    f.write(before)
test='events {} http { include /etc/nginx/mime.types;\n'+after+'\n}'
subprocess.run(['docker','exec','-i','zhiyuan-proxy','sh','-ec',
                'f=$(mktemp); trap \'rm -f "$f"\' EXIT; cat > "$f"; nginx -t -c "$f"'],
               input=test,text=True,check=True)

def apply(text):
    with conf.open('w') as f:
        f.write(text)
        f.flush()
        os.fsync(f.fileno())
    subprocess.run(cmd+['-t'],check=True)
    subprocess.run(cmd+['-s','reload'],check=True)
    time.sleep(1)

if conf.read_text()!=before:
    raise SystemExit('Config changed during staging')
try:
    apply(after)
    web=urllib.request.build_opener(urllib.request.ProxyHandler({}))
    paths=['/', '/portfolio/', '/center/', '/rag/', '/city/', '/play/','/city/api/health','/rag/api/health']
    if args.action=='add':
        paths+=['/study/','/classroom/pptx.js']
        paths+=[f'/{mode}/{file}' for mode in ['classroom','essay'] for file in ['','app.js','app.css']]
        paths.append('/portfolio/offerpilot/')
        try:
            web.open('http://127.0.0.1:8000/portfolio/offerpilot/api/extract',timeout=8)
            raise RuntimeError('Expected POST-only route')
        except urllib.error.HTTPError as e:
            if e.code!=405:
                raise
    for path in paths:
        with web.open('http://127.0.0.1:8000'+path,timeout=12) as response:
            if response.status!=200:
                raise ValueError(path)
            print(path,response.status)
except Exception:
    if conf.read_text()==after:
        apply(before)
    raise
