"""Disposable, loopback-only walkthrough. Never opens the installed user's profile."""
import argparse
from datetime import datetime, timedelta
from email.message import EmailMessage
from pathlib import Path
import socket
import subprocess
import sys
from tempfile import TemporaryDirectory
import threading
import time
import webbrowser
from zoneinfo import ZoneInfo

import uvicorn
from fastapi.responses import JSONResponse

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'backend'))
from app.main import create_app  # noqa: E402


def seed(s):
    s.settings.patch(s.settings.get()['version'], {'onboarding_completed': True, 'notifications_enabled': False})
    today = datetime.now(ZoneInfo('Asia/Shanghai')).replace(hour=0, minute=0, second=0, microsecond=0)
    firms = [('云帆科技', '前端开发', 'interview'), ('杉林设计', '交互设计', 'assessment'),
             ('星川智造', '数据分析', 'written_exam'), ('北辰工作室', '产品经理', 'applied'),
             ('山海网络', '全栈工程师', 'awaiting_result'), ('晴空智能', '产品研发', 'offer'),
             ('原野出行', '增长产品', 'applied')]
    apps = [s.applications.create(dict(company=c, position=p, stage=stage)) for c, p, stage in firms]
    for i, name, kind, delta, hour in [
        (0, '技术二面 · 项目架构复盘', 'interview', 0, 14),
        (1, '提交设计作业和交互原型', 'assessment', 0, 20),
        (2, '数据分析笔试', 'written_exam', 0, 14),
        (5, '核对录用通知与入职时间', 'offer', 1, 16),
        (6, '补交作品集与项目说明', 'materials', -1, 18),
        (1, '在线测评复盘', 'custom', 3, 10),
        (0, '整理面试反馈', 'custom', 1, 11),
        (2, '确认下一轮安排', 'reply', 5, 9),
    ]:
        stamp = today + timedelta(days=delta, hours=hour)
        when = dict(kind='absolute', precision='minute', needs_confirmation=False, timezone_source='user_confirmed')
        if kind in ('interview', 'written_exam'):
            when.update(starts_at=stamp.isoformat(), ends_at=(stamp+timedelta(minutes=55)).isoformat())
        else:
            when.update(due_at=stamp.isoformat())
        item = s.tasks.create(dict(application_id=apps[i]['id'], title=name, kind=kind, temporal=when,
                                   priority=1 if i in (0, 5) else 2,
                                   event_details={'location': '线上会议' if kind == 'interview' else ''}))
        if kind == 'interview':
            for j, label in enumerate(['录制演示', '整理架构图', '检查音视频设备']):
                s.preparations.create(item['id'], item['version'] + j, {'text': label, 'completed': j < 2})
    s.tasks.create({'title': '补充简历中的项目数据'})
    email = EmailMessage()
    email['From'] = 'hr@example.org'
    email['Subject'] = '春晓研究院 · 面试时间待确认'
    email.set_content('您好，邀请您参加面试，具体时间待定，请尽快回复确认。')
    s.mail.ingest(email.as_bytes())
    s.mail.parse_pending()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--verify', metavar='OUTPUT_DIRECTORY')
    args = parser.parse_args()
    if not (ROOT / 'frontend/dist/index.html').exists():
        parser.error('请先在 frontend 执行 npm ci 和 npm run build')
    with TemporaryDirectory(prefix='offerpilot-trial-') as directory, socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        origin = f'http://127.0.0.1:{sock.getsockname()[1]}'
        app = create_app(directory, origin=origin, start_workers=True,
                         notifier=lambda payload: {"status": "sent"})
        seed(app.state.services)

        @app.middleware('http')
        async def local_only(request, call_next):
            path = request.url.path.removeprefix('/api/v1/')
            if request.method not in ('GET', 'HEAD') and not (
                    path in ('session/bootstrap', 'emails/search') or
                    path == 'emails/import' or
                    (path.startswith('emails/') and path.endswith(('/review', '/resolve-change'))) or
                    path.split('/')[0] in ('tasks', 'applications')):
                return JSONResponse({'error': {'code': 'TRIAL_ONLY',
                                               'message': '临时体验未开放此功能。请勿输入私人数据。'}}, 403)
            return await call_next(request)

        server = uvicorn.Server(uvicorn.Config(app, log_level='error', access_log=False))
        thread = threading.Thread(target=server.run, kwargs={'sockets': [sock]})
        thread.start()
        try:
            while not server.started:
                if not thread.is_alive():
                    raise RuntimeError('体验服务无法启动')
                time.sleep(.05)
            url = f"{origin}/?trial=1#code={app.state.bootstrap_code}"
            if args.verify:
                subprocess.run(['node', str(ROOT/'scripts/check_workspace.mjs'), args.verify],
                               input=url, text=True, check=True, timeout=150)
            else:
                print('虚构数据体验已打开，Ctrl+C 退出并清除试用数据。请勿输入私人信息。', flush=True)
                if not webbrowser.open(url):
                    print('请在本机浏览器中打开以下一次性链接，不要分享。', url)
                thread.join()
        except KeyboardInterrupt:
            pass
        finally:
            server.should_exit = True
            thread.join()


if __name__ == '__main__':
    main()
