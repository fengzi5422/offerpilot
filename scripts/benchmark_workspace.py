"""Synthetic, offline query-count benchmark. Use PYTHONPATH pointing at the backend to test."""
from tempfile import TemporaryDirectory
from time import perf_counter

from sqlalchemy import event
from app.main import create_app
from app.persistence import Application, Task


def benchmark(size=240):
    with TemporaryDirectory() as directory:
        s = create_app(directory, start_workers=False).state.services
        with s.db.tx() as session:
            for i in range(size):
                company = Application(company=f'Company {i}')
                session.add(company)
                session.flush()
                session.add(Task(title=f'Follow-up {i}', kind='reply', temporal={}, application_id=company.id))
        counts = []

        @event.listens_for(s.db.engine, "before_cursor_execute")
        def count(_conn, _cursor, statement, *_):
            if statement.lstrip().upper().startswith("SELECT"):
                counts.append(1)

        for name, fn in [('tasks', s.tasks.list), ('applications', s.applications.list)]:
            fn()
            counts.clear()
            start = perf_counter()
            assert len(fn()) == size
            print(f"{name}: {size} rows, {len(counts)} SELECT, {(perf_counter()-start)*1000:.1f} ms")
        s.db.engine.dispose()


if __name__ == '__main__':
    benchmark()
