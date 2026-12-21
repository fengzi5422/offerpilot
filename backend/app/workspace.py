"""Local read model. No message bodies, personal notes or meeting URLs."""
from sqlalchemy import case, func, select

from app.domain import iso
from app.persistence import Application, Email, Preparation, Task
from app.tasks import next_reminders


def snapshot(services, now):
    with services.db.read() as session:
        settings = services.settings.get(session)
        applications = [
            dict(id=item.id, company=item.company, position=item.position, stage=item.stage,
                 version=item.version, updated_at=iso(item.updated_at))
            for item in session.execute(select(
                Application.id, Application.company, Application.position, Application.stage,
                Application.version, Application.updated_at
            ).order_by(Application.updated_at, Application.id))
        ]
        review_count = session.scalar(select(func.count()).select_from(Email).where(
            Email.state == 'review_needed', Email.ignored_by_user.is_(False)))
        prep = {key: (total, complete) for key, total, complete in session.execute(
            select(Preparation.task_id, func.count(), func.sum(case((Preparation.completed, 1), else_=0)))
            .where(Preparation.deleted.is_(False)).group_by(Preparation.task_id))}
        alarms = next_reminders(session)
        tasks = []
        for item in session.execute(select(
            Task.id, Task.application_id, Task.version, Task.title, Task.kind, Task.priority,
            Task.status, Task.confirmed, Task.due_at, Task.starts_at, Task.ends_at, Task.due_date,
            Task.event_details, Task.updated_at
        ).order_by(Task.created_at, Task.id)):
            total, complete = prep.get(item.id, (0, 0))
            tasks.append(dict(
                id=item.id, title=item.title, application_id=item.application_id, version=item.version,
                kind=item.kind, status=item.status, priority=item.priority, confirmed=item.confirmed,
                due_at=iso(item.due_at), starts_at=iso(item.starts_at), ends_at=iso(item.ends_at),
                due_date=item.due_date, location=(item.event_details or {}).get('location', ''),
                updated_at=iso(item.updated_at), next_reminder_at=iso(alarms.get(item.id)),
                preparation_total=total, preparation_done=complete,
            ))
    return dict(as_of=iso(now), timezone=settings['timezone'], applications=applications,
                tasks=tasks, review_count=review_count)
