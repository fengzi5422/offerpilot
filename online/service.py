"""Stateless public recruiting mail extraction. Never log user data or model output."""
import asyncio
from datetime import datetime, timezone
import json
import logging
from pathlib import Path
import time

from fastapi import FastAPI, HTTPException, Request
import httpx

# The deployed container includes only these two modules.
if (Path(__file__).parent / "review_core.py").exists():
    from review_core import SYSTEM, extract
else:
    import sys
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
    from app.review_core import SYSTEM, extract

app = FastAPI(openapi_url=None, docs_url=None, redoc_url=None)
busy = asyncio.Lock()
log = logging.getLogger('uvicorn.error')
recent = {}
def reserve(ip):
    now = time.monotonic()
    for key in list(recent):
        recent[key] = [t for t in recent[key] if t > now-600]
        if not recent[key]:
            del recent[key]
    if len(recent.get(ip, [])) >= 6:
        raise HTTPException(429, '每个网络十分钟内可识别六次，请稍后再试。')
    counter = Path('/state/usage.json')
    day = datetime.now(timezone.utc).date().isoformat()
    old = json.loads(counter.read_text()) if counter.exists() else {}
    count = old['calls'] if old.get('day') == day else 0
    if count >= 60:
        raise HTTPException(429, '今日体验额度已用完，北京时间 08:00 恢复。')
    tmp = counter.with_suffix('.tmp')
    tmp.write_text(json.dumps(dict(day=day, calls=count+1)))
    tmp.replace(counter)
    recent.setdefault(ip, []).append(now)


@app.get('/health')
async def health():
    return {'ok': True, 'busy': busy.locked()}


@app.post('/portfolio/offerpilot/api/extract')
async def recognize(request: Request):
    h = request.headers
    if h.get('content-type', '').split(';')[0] != 'application/json' or h.get('x-offerpilot') != '1':
        raise HTTPException(415, '请使用工作台提交。')
    if h.get('sec-fetch-site', 'same-origin') not in ('same-origin', 'none'):
        raise HTTPException(403)
    try:
        body = await request.body()
        if len(body) > 32768:
            raise ValueError()
        text = json.loads(body)['mail'].strip()
        if not 10 <= len(text) <= 6000 or '\x00' in text:
            raise ValueError()
        text.encode('utf8')
    except (ValueError, AttributeError, KeyError, TypeError, RecursionError):
        raise HTTPException(422, '请提交 10 至 6000 字的招聘通知。') from None
    if busy.locked():
        raise HTTPException(429, '正在处理其他邮件，请稍后再试。')
    async with busy:
        started = time.monotonic()
        status = 503
        try:
            cfg = json.loads(Path('/private/model.json').read_text())
            if cfg['base'] != 'https://token.sensenova.cn/v1' or not cfg['model'].startswith('sensenova'):
                raise HTTPException(503, '模型配置暂不可用。')
            reserve(h.get('x-real-ip', 'local'))
            async with asyncio.timeout(55), httpx.AsyncClient(timeout=50, trust_env=False) as client:
                response = await client.post(cfg['base']+'/chat/completions',
                    headers={'Authorization': 'Bearer '+cfg['key']},
                    json={'model':cfg['model'], 'temperature':0, 'max_tokens':2400,
                          'reasoning_effort':'none', 'response_format':{'type':'json_object'},
                          'messages':[{'role':'system', 'content':SYSTEM},
                                      {'role':'user', 'content':json.dumps({'mail':text},ensure_ascii=False)}]})
                if not response.is_success:
                    raise HTTPException(503, 'SenseNova 暂时无法识别，请稍后重试。')
                raw = response.json()['choices'][0]['message']['content']
                result = extract(json.loads(raw), text)
                status = 200
                return {'model':cfg['model'], 'result':result}
        except HTTPException as exc:
            status = exc.status_code
            raise
        except (TimeoutError, httpx.HTTPError, OSError):
            raise HTTPException(503, '模型暂时无法连接，请稍后重试。') from None
        except (ValueError, KeyError, IndexError, AttributeError, TypeError, RecursionError, OverflowError):
            status = 502
            raise HTTPException(502, '无法核对模型结果，请缩短正文后重试。') from None
        finally:
            log.info('offerpilot status=%s seconds=%.1f', status, time.monotonic()-started)
