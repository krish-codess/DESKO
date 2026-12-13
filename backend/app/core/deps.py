from fastapi import Depends, Header, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import get_db, utcnow
from app.core.security import hash_token
from app.models import AuthSession, User


def session_for_token(db: Session, token: str) -> AuthSession | None:
    s = db.scalar(select(AuthSession).where(AuthSession.token_hash == hash_token(token)))
    if not s or s.revoked_at or s.expires_at < utcnow():
        return None
    return s


def bearer(authorization: str | None = Header(default=None)) -> str:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not authenticated")
    return authorization[7:].strip()


def current_session(token: str = Depends(bearer), db: Session = Depends(get_db)) -> AuthSession:
    s = session_for_token(db, token)
    if not s:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Session expired or revoked")
    return s


def current_user(s: AuthSession = Depends(current_session), db: Session = Depends(get_db)) -> User:
    user = db.get(User, s.user_id)
    if not user:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Account no longer exists")
    return user


def client_ip(request: Request) -> str:
    return request.client.host if request.client else ""
