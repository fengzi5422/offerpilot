"""Package a clean Git checkout and prebuilt web assets. No local databases or virtualenv."""
import argparse
import base64
from hashlib import sha256
from html import escape
from io import BytesIO
from pathlib import Path
import subprocess
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
SCENES = [
    ('workspace','今日待办','搜索任务、公司和岗位，检查今天、未来七天与申请下一步。'),
    ('follow','安排跟进','检查岗位和日期，确认后生成本地任务。'),
    ('inbox','收件核对','从首页的待确认数量进入对应列表。'),
    ('batch','批量导入','逐封处理并展示结果。失败文件不阻塞后续导入。'),
    ('board','申请看板','按阶段管理每个岗位，筛选尚无下一步的申请。'),
    ('letter','跟进消息','选择消息用途，编辑和复制草稿。不会代发。'),
    ('calendar','事件日历','核对重叠时段，从日期列直接添加事项。'),
    ('mobile','窄屏工作台','窄窗口下使用底部导航，缩放后仍可操作。'),
    ('board-mobile','筛选结果','隐藏没有匹配岗位的阶段。'),
]


def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT)


def gallery(screens, target):
    controls, items = [], []
    for index, (name, title, summary) in enumerate(SCENES):
        data = base64.b64encode((screens / (name+'.png')).read_bytes()).decode()
        controls.append(f'<button aria-pressed="{str(not index).lower()}">{escape(title)}</button>')
        hidden = 'hidden' if index else ''
        items.append(f'<section {hidden}><p>{escape(summary)}</p><img src="data:image/png;base64,{data}" '
                     f'alt="{escape(title)}"></section>')
    target.write_text('''<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>OfferPilot · 功能导览</title><style>
body{max-width:1320px;margin:auto;background:#f2f6f3;color:#143c33;font:16px/1.6 system-ui;padding:24px}
header,nav{display:flex;align-items:center;flex-wrap:wrap;gap:10px}header{justify-content:space-between}
h1{font-size:25px}header span{font-size:13px}button{font:inherit;cursor:pointer;color:inherit;padding:7px 15px;
border:1px solid #ccded5;border-radius:9px;background:white}
button[aria-pressed=true]{background:#11594a;color:white}img{max-width:100%;height:auto;display:block;
border:1px solid #dae6e1;border-radius:12px;margin:auto}p{font-size:15px}
</style><header><h1>OfferPilot · 功能导览</h1><span>1.1 候选版　/　虚构数据实测截图</span></header>
<nav aria-label="切换页面">'''+''.join(controls)+'</nav>'+''.join(items)+'''
<script>
const buttons = [...document.querySelectorAll('button')]
buttons.forEach((button,index)=>button.onclick=()=>{
 buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)))
 document.querySelectorAll('section').forEach((s,i)=>s.hidden=i!==index)
})
</script></html>''', encoding='utf-8')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('screens', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    if git('status', '--porcelain').strip():
        parser.error('Commit source changes before packaging.')
    out = args.output
    out.mkdir(parents=True, exist_ok=False)
    gallery(args.screens, out/'界面导览.html')
    with ZipFile(out/'实测截图.zip', 'w', ZIP_DEFLATED) as images:
        for name, title, _ in SCENES:
            images.write(args.screens/(name+'.png'), title+'.png')
    source = BytesIO(git('archive', '--format=zip', 'HEAD'))
    with ZipFile(source) as src, ZipFile(out/'OfferPilot-1.1.0-rc.1.zip', 'w', ZIP_DEFLATED) as bundle:
        for name in src.namelist():
            if name.startswith(('backend/', 'scripts/', 'packaging/', 'frontend/', 'docs/workspace-')) or name in (
                    'uv.lock', '.python-version', 'pyproject.toml', 'README.md', 'CHANGELOG.md',
                    'Try-OfferPilot.cmd', 'Start-OfferPilot.cmd', 'docs/quickstart-1.1.md'):
                bundle.writestr(name, src.read(name))
        for f in (ROOT/'frontend/dist').rglob('*'):
            if f.is_file() and f.suffix in {'.css','.html','.js','.svg'}:
                bundle.write(f, f.relative_to(ROOT))
        bundle.writestr('版本.txt',git('rev-parse','HEAD'))
        bundle.write(ROOT/'docs/quickstart-1.1.md','先读我.md')
        bundle.write(out/'界面导览.html','界面导览.html')
        assert 'frontend/dist/index.html' in bundle.namelist()
    for package in out.glob('*.zip'):
        with ZipFile(package) as z:
            assert z.testzip() is None
    git('bundle', 'create', str((out/'OfferPilot.bundle').resolve()), 'HEAD', '--branches')
    checks = ''.join(f'{sha256(p.read_bytes()).hexdigest()}  {p.name}\n' for p in sorted(out.iterdir()))
    (out/'SHA256SUMS').write_text(checks, encoding='utf-8')


if __name__ == '__main__':
    main()
