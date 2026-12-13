import os
import tempfile
from pathlib import Path

_tmp = Path(tempfile.mkdtemp()) / "test.db"
os.environ["DESKOS_DATABASE_URL"] = f"sqlite:///{_tmp.as_posix()}"
os.environ["DESKOS_SCHEDULER"] = "false"
os.environ["DESKOS_SECRET_KEY"] = "test-secret"
os.environ.pop("ANTHROPIC_API_KEY", None)

import pytest  # noqa: E402
from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.core import ratelimit  # noqa: E402
from app.core.db import Base, engine  # noqa: E402
from app.integrations import http  # noqa: E402
from app.main import app  # noqa: E402

# Build the schema through the real migrations so a broken migration fails the suite.
_cfg = Config(str(Path(__file__).parents[1] / "alembic.ini"))
_cfg.set_main_option("script_location", str(Path(__file__).parents[1] / "migrations"))
command.upgrade(_cfg, "head")


@pytest.fixture(autouse=True)
def _clean():
    yield
    ratelimit.reset()
    http.set_transport(None)
    with engine.begin() as c:
        for t in reversed(Base.metadata.sorted_tables):
            c.execute(t.delete())


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


def make_user(client, email="a@example.com", tz="UTC") -> dict:
    r = client.post("/api/auth/register", json={"email": email, "password": "correct-horse-battery",
                                                "display_name": email.split("@")[0], "timezone": tz})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['token']}"}


@pytest.fixture
def alice(client):
    return make_user(client, "alice@example.com")


@pytest.fixture
def bob(client):
    return make_user(client, "bob@example.com")
