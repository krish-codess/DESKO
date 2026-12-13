from app.api import auth as auth_api


def test_register_login_me_logout(client, alice):
    assert client.get("/api/auth/me", headers=alice).json()["email"] == "alice@example.com"
    r = client.post("/api/auth/login", json={"email": "ALICE@example.com", "password": "correct-horse-battery"})
    assert r.status_code == 200
    h2 = {"Authorization": f"Bearer {r.json()['token']}"}
    assert client.post("/api/auth/logout", headers=h2).status_code == 204
    assert client.get("/api/auth/me", headers=h2).status_code == 401
    assert client.get("/api/auth/me", headers=alice).status_code == 200  # other session unaffected


def test_rejects_bad_credentials_and_duplicates(client, alice):
    assert client.post("/api/auth/login", json={"email": "alice@example.com", "password": "nope"}).status_code == 401
    assert client.post("/api/auth/login", json={"email": "ghost@example.com", "password": "nope"}).status_code == 401
    r = client.post("/api/auth/register", json={"email": "alice@example.com", "password": "another-long-pass"})
    assert r.status_code == 409
    assert client.post("/api/auth/register", json={"email": "x@y.z", "password": "short"}).status_code == 422


def test_missing_or_garbage_token(client):
    assert client.get("/api/tasks").status_code == 401
    assert client.get("/api/tasks", headers={"Authorization": "Bearer nope"}).status_code == 401


def test_password_is_hashed(client, alice):
    from sqlalchemy import select
    from app.core.db import SessionLocal
    from app.models import User
    with SessionLocal() as db:
        u = db.scalar(select(User))
        assert u.password_hash.startswith("scrypt$") and "correct-horse" not in u.password_hash


def test_session_revocation(client, alice):
    r = client.post("/api/auth/login", json={"email": "alice@example.com", "password": "correct-horse-battery"})
    other = {"Authorization": f"Bearer {r.json()['token']}"}
    sessions = client.get("/api/auth/sessions", headers=alice).json()
    target = next(s for s in sessions if not s["current"])
    assert client.delete(f"/api/auth/sessions/{target['id']}", headers=alice).status_code == 204
    assert client.get("/api/auth/me", headers=other).status_code == 401


def test_password_reset_flow(client, alice, monkeypatch):
    sent = {}
    monkeypatch.setattr(auth_api, "send_mail", lambda to, subj, body: sent.update(body=body) or True)
    assert client.post("/api/auth/password-reset/request", json={"email": "alice@example.com"}).status_code == 202
    token = sent["body"].split("token=")[1].strip()
    r = client.post("/api/auth/password-reset/confirm", json={"token": token, "password": "brand-new-password"})
    assert r.status_code == 204
    assert client.get("/api/auth/me", headers=alice).status_code == 401  # all sessions revoked
    assert client.post("/api/auth/login", json={"email": "alice@example.com",
                                                "password": "brand-new-password"}).status_code == 200
    # token is single-use
    assert client.post("/api/auth/password-reset/confirm",
                       json={"token": token, "password": "again-new-password"}).status_code == 400


def test_reset_request_does_not_leak_existence(client):
    assert client.post("/api/auth/password-reset/request", json={"email": "nobody@example.com"}).status_code == 202


def test_login_rate_limited(client, alice):
    codes = [client.post("/api/auth/login", json={"email": "alice@example.com", "password": "x"}).status_code
             for _ in range(12)]
    assert 429 in codes


def test_delete_account_removes_data(client, alice):
    client.post("/api/tasks", json={"title": "x"}, headers=alice)
    assert client.post("/api/auth/delete-account", json={"password": "wrong"}, headers=alice).status_code == 400
    assert client.post("/api/auth/delete-account", json={"password": "correct-horse-battery"},
                       headers=alice).status_code == 204
    from sqlalchemy import func, select
    from app.core.db import SessionLocal
    from app.models import Task
    with SessionLocal() as db:
        assert db.scalar(select(func.count()).select_from(Task)) == 0
