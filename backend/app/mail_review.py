"""User-initiated review. Extraction never writes mail or model answers to disk."""
from contextlib import contextmanager
import json
import re

from fastapi import HTTPException
from sqlalchemy import select

from app.ai import redact
from app.applications import ApplicationInput
from app.domain import AppError, TaskInput, validated, iso, millis
from app.outbound import OutboundClient
from app.persistence import Application, Task, audit
from app.review_core import SYSTEM, extract


def recognize(s, body):
    text = body.get('mail')
    if not isinstance(text, str) or not 10 <= len(text.strip()) <= 6000 or '\0' in text:
        raise AppError('VALIDATION_ERROR', '请提供 10 到 6000 字的招聘通知。', 422)
    config = s.integrations.snapshot('ai')
    if not config:
        raise AppError('AI_DISABLED', '请先在模型设置中填写并启用自己的 API。', 409)
    if config['version'] != body.get('version'):
        raise AppError('AI_CONFIG_CHANGED', '模型配置已更改，请重新打开识别页。', 409)

    @contextmanager
    def guard():
        with s.db.outbound_gate:
            if s.ai.stopping.is_set() or not s.integrations.current(config):
                raise AppError('AI_CONFIG_CHANGED', '模型配置已更改，本次识别已取消。', 409)
            yield

    text, _ = redact(text)
    endpoint = config['base_url'].rstrip('/')
    if not endpoint.endswith('/chat/completions'):
        endpoint += '/chat/completions'
    payload = {'model': config['model'], 'max_tokens': 4096, 'temperature': 0,
               'response_format': {'type': 'json_object'},
               'messages': [{'role': 'system', 'content': SYSTEM},
                            {'role': 'user', 'content': json.dumps({'mail': text}, ensure_ascii=False)}]}
    if re.match(r'^(?:o[134](?:-|$)|gpt-5(?:[.-]|$))', config['model'], re.I):
        payload['max_completion_tokens'] = payload.pop('max_tokens')
        payload.pop('temperature')
        payload['reasoning_effort'] = 'low'
    elif config['model'].lower().startswith('sensenova-6.8-flash-lite'):
        payload['reasoning_effort'] = 'none'
    if not s.ai.lock.acquire(blocking=False):
        raise AppError('AI_QUEUE_FULL', '正在处理另一封邮件，请稍后重试。', 409)
    try:
        status, raw = OutboundClient().post_json(endpoint, payload, allow_local=True, timeout=55,
            max_bytes=131072, headers={'Authorization':'Bearer '+config['secret']}, guard=guard)
        with guard():
            pass
        if status in (401, 402, 403):
            raise AppError('AI_AUTH_FAILED', '请核对 API Key、权限和余额。', 503)
        if status != 200:
            raise AppError('AI_SERVICE_FAILED', '模型暂不可用，请检查地址、模型名、JSON 输出支持和额度。', 503)
        choice = json.loads(raw)['choices'][0]
        message = choice['message']
        if choice.get('finish_reason') == 'length' or message.get('tool_calls') or message.get('function_call'):
            raise ValueError()
        content = message['content'].strip()
        fenced = re.fullmatch(r'```(?:json)?\s*(.*?)\s*```', content, re.S | re.I)
        result = extract(json.loads(fenced[1] if fenced else content), text)
        return {'model': config['model'], 'result': result}
    except HTTPException as exc:
        raise AppError('AI_NO_EVIDENCE', exc.detail, 422) from None
    except (ValueError, KeyError, IndexError, TypeError, AttributeError, RecursionError):
        raise AppError('AI_OUTPUT_INVALID', '模型输出无法核对，请检查通知内容或更换模型。', 502) from None
    finally:
        s.ai.lock.release()


def confirm(s, body):
    items = body.get('tasks')
    if not isinstance(items, list) or not 1 <= len(items) <= 8:
        raise AppError('VALIDATION_ERROR', '请选择一至八条事项。', 422)
    tasks = [validated(TaskInput, item) for item in items]
    stage = next((t.kind for t in tasks if t.kind in {'written_exam','interview','assessment','offer'}), 'applied')
    app = validated(ApplicationInput, {'company':body.get('company'), 'position':body.get('position'), 'stage':stage})
    with s.db.tx() as session:
        record = session.scalar(select(Application).where(Application.company == app.company,
            Application.position == app.position, Application.stage != 'closed').order_by(Application.updated_at.desc()))
        if not record:
            record = Application(**app.model_dump(), source='mail', manual_fields=['company','position','stage'])
            session.add(record)
            session.flush()
            audit(session, record, 'application.created', {'old_stage':None, 'new_stage':record.stage,
                'actor':'user', 'at':iso(millis(s.clock())), 'application_version':record.version})
        for item, data in zip(items, tasks):
            when = data.temporal
            if data.application_id or when.needs_confirmation or when.precision != 'minute' or not (when.starts_at or when.due_at):
                raise AppError('VALIDATION_ERROR', '请核对每一项的具体时间。', 422)
            stamp = millis(when.starts_at or when.due_at)
            exists = session.scalar(select(Task.id).where(Task.application_id == record.id, Task.kind == data.kind,
                Task.status != 'cancelled', (Task.starts_at == stamp) | (Task.due_at == stamp)))
            if exists:
                raise AppError('DUPLICATE_EVENT', '该申请已有同类型、同时间的事项。请取消勾选重复项后再保存。', 409)
            s.tasks.create({**item,'application_id':record.id}, session=session)
        return {'count':len(tasks),'company':record.company}
