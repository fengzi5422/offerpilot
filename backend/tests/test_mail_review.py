import json
from uuid import uuid4

import pytest

from app.outbound import OutboundClient


def test_personal_api(client, app, monkeypatch):
    s = app.state.services
    body = {'mail':'星河软件 数据分析师 面试 2030-01-01 14:00-15:00 hr@example.org'}
    assert client.post('/api/v1/mail-review/extract', json=body).status_code == 409
    vault = {}
    monkeypatch.setattr(s.integrations.vault,'set',lambda k,v: vault.update({k:v}))
    monkeypatch.setattr(s.integrations.vault,'get',vault.get)
    settings = client.patch('/api/v1/integrations/ai',json={'expected_version':1, 'changes':{
        'base_url':'https://my.example/v1','api_key':'personal-test','model':'test-chat','enabled':True,'consent':True}})
    assert settings.status_code==200 and 'personal-test' not in settings.text
    body['version']=settings.json()['data']['version']
    def fake(self, url, payload, **kwargs):
        assert url=='https://my.example/v1/chat/completions'
        assert kwargs['headers']['Authorization']=='Bearer personal-test'
        with kwargs['guard']():
            assert 'hr@example.org' not in str(payload)
        result={'company':'星河软件','position':'数据分析师','events':[{
            'kind':'interview','quote':'面试 2030-01-01 14:00-15:00','date':'2030-01-01','start':'14:00','end':'15:00'}]}
        return 200,json.dumps({'choices':[{'message':{'content':json.dumps(result)}}]}).encode()
    monkeypatch.setattr(OutboundClient,'post_json',fake)
    reply=client.post('/api/v1/mail-review/extract',json=body)
    assert reply.status_code==200, reply.text
    result=reply.json()['data']['result']
    assert result['events'][0]['start']=='14:00' and result['position']=='数据分析师'
    assert not s.tasks.list() and not s.applications.list()
    assert client.patch('/api/v1/integrations/ai',json={'expected_version':body['version'],
        'changes':{'base_url':'https://other.example','consent':True}}).status_code==422


def test_confirm_batch(client, app):
    s=app.state.services
    def task(day):
        return {'title':'面试','kind':'interview','temporal':{'kind':'absolute','precision':'minute',
            'starts_at':f'2030-02-0{day}T11:00:00Z','ends_at':f'2030-02-0{day}T12:00:00Z',
            'timezone':'Asia/Shanghai','timezone_source':'user_confirmed','needs_confirmation':False}}
    body={'company':'星河','position':'测试','tasks':[task(1),task(2)]}
    path='/api/v1/mail-review/confirm'
    headers={'Idempotency-Key':str(uuid4())}
    for _ in range(2):
        r=client.post(path,json=body,headers=headers)
        assert r.status_code==201,r.text
    assert len(s.tasks.list())==2 and len(s.applications.list())==1
    body['tasks']=[task(3),task(1)]
    assert client.post(path,json=body).status_code==409
    assert len(s.tasks.list())==2
    response=client.get('/api/v1/calendar?start=2030-02-01&end=2030-02-04')
    assert len(response.json()['data']['entries'])==2


@pytest.mark.parametrize('value',[[],[{}],[{'title':'bad time'}]])
def test_no_partial_write(client,app,value):
    r=client.post('/api/v1/mail-review/confirm',json={'company':'test','tasks':value})
    assert r.status_code==422
    assert not app.state.services.applications.list()
