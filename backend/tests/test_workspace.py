from datetime import datetime, timezone

from sqlalchemy import event

from app.persistence import Application, Email, Preparation, Task
from app.workspace import snapshot


def test_rollup_keeps_private_fields_out_and_ignores_removed_steps(app, client):
    services = app.state.services
    application = services.applications.create({'company': '春水', 'position': '开发'})
    item = services.tasks.create({'title': '准备演示', 'application_id': application['id'],
                                  'notes': 'private-notes', 'event_details': {
                                      'location': '二楼', 'meeting_url': 'https://example.org/private-link'}})
    with services.db.tx() as session:
        for completed, deleted in [(True, False), (False, False), (True, True)]:
            session.add(Preparation(task_id=item['id'], text='private-prep', completed=completed,
                                    deleted=deleted, parent_schedule_revision=1))
        for ignored in [True, False]:
            session.add(Email(canonical_digest='sample', subject='private-subject', from_addr='private-from',
                              text_excerpt='private-body', text_hash='sample', ignored_by_user=ignored,
                              state='review_needed'))
    response = client.get('/api/v1/workspace')
    assert response.status_code == 200 and 'private-' not in response.text
    data = response.json()['data']
    assert data['review_count'] == 1 and data['timezone'] == 'Asia/Shanghai'
    row, = data['tasks']
    assert row['location'] == '二楼' and row['application_id'] == data['applications'][0]['id']
    assert (row['preparation_done'], row['preparation_total']) == (1, 2)


def test_aggregation_query_budget_and_no_page_loss(app):
    s = app.state.services
    with s.db.tx() as session:
        for i in range(240):
            company = Application(company=f'Company {i}')
            session.add(company)
            session.flush()
            session.add(Task(title=f'Follow-up {i}', kind='reply', temporal={}, application_id=company.id,
                             status='done' if i < 215 else 'pending'))
    counts = []
    def count(_conn, _cursor, statement, *_):
        if statement.lstrip().upper().startswith('SELECT'):
            counts.append(1)
    event.listen(s.db.engine, 'before_cursor_execute', count)
    try:
        data = snapshot(s, datetime.now(timezone.utc))
        assert len(data['tasks']) == len(data['applications']) == 240
        assert sum(t['status'] == 'pending' for t in data['tasks']) == 25
        assert len(counts) <= 6
        print('workspace queries', len(counts))
        counts.clear()
        assert len(s.tasks.list()) == 240 and len(counts) <= 3
        print('task list queries', len(counts))
        counts.clear()
        assert sum(len(a['tasks']) for a in s.applications.list()) == 240
        assert len(counts) <= 4
        print('application list queries', len(counts))
    finally:
        event.remove(s.db.engine, 'before_cursor_execute', count)


def test_running_cross_midnight_not_overdue(app):
    s = app.state.services
    s.tasks.clock = lambda: datetime.fromisoformat('2030-06-06T16:10:00+00:00')
    item = s.tasks.create(dict(title='夜间面试', kind='interview', temporal=dict(
        kind='absolute', timezone_source='user_confirmed', precision='minute', needs_confirmation=False,
        starts_at='2030-06-06T15:45:00Z', ends_at='2030-06-06T16:30:00Z')))
    assert not s.tasks.list(view='overdue')
    assert s.tasks.list(view='today')[0]['id'] == item['id']
    assert snapshot(s, s.tasks.clock())['tasks'][0]['next_reminder_at'] == item['next_reminder_at']


def test_create_linked_followup_is_atomic_and_retryable(app, client):
    from uuid import uuid4
    services = app.state.services
    target = services.applications.create({'company': '青禾'})
    body = dict(title='询问进展', application_id=target['id'], expected_application_version=target['version'])
    headers = {'Idempotency-Key': str(uuid4())}
    first = client.post('/api/v1/tasks', json=body, headers=headers)
    assert first.status_code == 201
    second = client.post('/api/v1/tasks', json=body, headers=headers)
    assert first.json()['data'] == second.json()['data']
    assert client.post('/api/v1/tasks', json=body).status_code == 409
    current = services.applications.get(target['id'])
    assert len(current['tasks']) == 1 and current['stage'] == 'applied'
    closed = services.applications.patch(current['id'], current['version'], {'stage': 'closed'})
    body['expected_application_version'] = closed['version']
    assert client.post('/api/v1/tasks', json=body).status_code == 409
    assert len(services.tasks.list()) == 1


def test_search_mail_multiple_terms_literals_and_paging(client, app):
    with app.state.services.db.tx() as session:
        for i, subject in enumerate(['星云 50% 进展', '星云 笔试', '城市实验室']):
            session.add(Email(canonical_digest=str(i), subject=subject, from_addr='HR@example.org',
                              text_excerpt='private-body', text_hash=str(i), state='review_needed'))
    def search(text, suffix='', state=None):
        return client.post('/api/v1/emails/search?limit=1'+suffix, json={'query': text, 'state': state})
    response = search('星云 hr')
    assert response.status_code == 200 and 'private-body' not in response.text
    assert response.json()['next_cursor']
    later = search('星云 hr', '&cursor='+response.json()['next_cursor'])
    assert later.json()['next_cursor'] is None
    assert later.json()['data'][0]['id'] != response.json()['data'][0]['id']
    assert search('%').json()['data'][0]['subject'] == '星云 50% 进展'
    assert not search('星云', state='parse_failed').json()['data']
    assert search('x'*161).status_code == 422


def test_inbox_list_batches_candidate_queries(app):
    from email.message import EmailMessage
    s = app.state.services
    for i in range(6):
        mail = EmailMessage()
        mail['Subject'] = f'星海科技面试邀请 {i}'
        mail['From'] = 'hr@example.org'
        mail.set_content(f'邀请您参加面试，时间为 2031年4月{i+1}日 14:00。')
        s.mail.ingest(mail.as_bytes())
    s.mail.parse_pending()
    statements = []
    def count(_conn, _cursor, statement, *_):
        if statement.lstrip().upper().startswith('SELECT'):
            statements.append(statement)
    event.listen(s.db.engine, 'before_cursor_execute', count)
    try:
        rows = s.mail.list(search='星海')
        assert len(rows) == 6 and len(statements) == 2
    finally:
        event.remove(s.db.engine, 'before_cursor_execute', count)
    for row in rows:
        detail = s.mail.get(row['id'])
        assert detail['candidates']
        assert all(row[key] == detail[key] for key in ('event_at', 'event_date', 'event_timezone'))
