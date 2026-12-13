import logging
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.audit import audit
from app.core.config import get_settings
from app.core.db import get_db, utcnow
from app.core.deps import client_ip, current_session, current_user
from app.core.ratelimit import limit
from app.core.security import hash_password, hash_token, new_token, verify_password
from app.models import AuthSession, PasswordResetToken, User, UserSettings
from app.schemas.auth import (
    ChangePassword, Credentials, DeleteAccount, Register, ResetConfirm, ResetRequest,
    SessionOut, TokenOut, UserOut, UserPatch,
)
from app.services.mailer import send_mail

router = APIRouter(prefix="/api/auth", tags=["auth"])
log = logging.getLogger("deskos.auth")
_DUMMY_HASH = hash_password("timing-equaliser")


def _issue(db: Session, user: User, request: Request) -> TokenOut:
    token = new_token("ds_")
    db.add(AuthSession(
        user_id=user.id, token_hash=hash_token(token),
        label=request.headers.get("user-agent", "")[:200],
        expires_at=utcnow() + timedelta(days=get_settings().session_days),
    ))
    db.commit()
    return TokenOut(token=token, user=UserOut.model_validate(user))


@router.post("/register", response_model=TokenOut, dependencies=[Depends(limit("register", 5, 3600))])
def register(body: Register, request: Request, db: Session = Depends(get_db)):
    if not get_settings().allow_registration:
        raise HTTPException(403, "Registration is disabled on this server")
    if db.scalar(select(User).where(User.email == body.email)):
        raise HTTPException(409, "An account with this email already exists")
    user = User(email=body.email, password_hash=hash_password(body.password),
                display_name=body.display_name.strip(), timezone=body.timezone)
    db.add(user)
    db.flush()
    db.add(UserSettings(user_id=user.id))
    audit(db, user.id, "register", client_ip(request))
    return _issue(db, user, request)


@router.post("/login", response_model=TokenOut, dependencies=[Depends(limit("login", 10, 300))])
def login(body: Credentials, request: Request, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == body.email))
    if not verify_password(body.password, user.password_hash if user else _DUMMY_HASH) or not user:
        audit(db, user.id if user else None, "login_failed", client_ip(request))
        db.commit()
        raise HTTPException(401, "Incorrect email or password")
    audit(db, user.id, "login", client_ip(request))
    return _issue(db, user, request)


@router.post("/logout", status_code=204)
def logout(s: AuthSession = Depends(current_session), db: Session = Depends(get_db)):
    s.revoked_at = utcnow()
    db.add(s)
    db.commit()


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(current_user)):
    return user


@router.patch("/me", response_model=UserOut)
def patch_me(body: UserPatch, user: User = Depends(current_user), db: Session = Depends(get_db)):
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(user, k, v)
    db.commit()
    return user


@router.get("/sessions", response_model=list[SessionOut])
def sessions(s: AuthSession = Depends(current_session), db: Session = Depends(get_db)):
    rows = db.scalars(select(AuthSession).where(
        AuthSession.user_id == s.user_id, AuthSession.revoked_at.is_(None), AuthSession.expires_at > utcnow()
    ).order_by(AuthSession.created_at.desc()))
    return [SessionOut(id=r.id, label=r.label, created_at=r.created_at, expires_at=r.expires_at, current=r.id == s.id)
            for r in rows]


@router.delete("/sessions/{session_id}", status_code=204)
def revoke_session(session_id: int, request: Request, s: AuthSession = Depends(current_session),
                   db: Session = Depends(get_db)):
    target = db.get(AuthSession, session_id)
    if not target or target.user_id != s.user_id:
        raise HTTPException(404, "Session not found")
    target.revoked_at = utcnow()
    audit(db, s.user_id, "session_revoked", client_ip(request), session_id=session_id)
    db.commit()


@router.post("/change-password", status_code=204)
def change_password(body: ChangePassword, request: Request, s: AuthSession = Depends(current_session),
                    db: Session = Depends(get_db)):
    user = db.get(User, s.user_id)
    if not verify_password(body.current_password, user.password_hash):
        raise HTTPException(400, "Current password is incorrect")
    user.password_hash = hash_password(body.new_password)
    db.execute(update(AuthSession).where(AuthSession.user_id == user.id, AuthSession.id != s.id)
               .values(revoked_at=utcnow()))
    audit(db, user.id, "password_changed", client_ip(request))
    db.commit()


@router.post("/password-reset/request", status_code=202,
             dependencies=[Depends(limit("reset", 5, 3600))])
def reset_request(body: ResetRequest, request: Request, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == body.email.strip().lower()))
    if user:  # same response either way: don't reveal which emails exist
        token = new_token()
        db.add(PasswordResetToken(user_id=user.id, token_hash=hash_token(token),
                                  expires_at=utcnow() + timedelta(hours=1)))
        audit(db, user.id, "password_reset_requested", client_ip(request))
        db.commit()
        link = f"{get_settings().public_url}/reset?token={token}"
        if not send_mail(user.email, "Reset your DESKOS password", f"Reset link (valid 1 hour):\n{link}"):
            # Local deployments without SMTP: the operator reads the link from the server log.
            log.warning("No SMTP configured. Password reset link for %s: %s", user.email, link)
    return {"status": "If that account exists, a reset link has been sent."}


@router.post("/password-reset/confirm", status_code=204)
def reset_confirm(body: ResetConfirm, request: Request, db: Session = Depends(get_db)):
    row = db.scalar(select(PasswordResetToken).where(PasswordResetToken.token_hash == hash_token(body.token)))
    if not row or row.used_at or row.expires_at < utcnow():
        raise HTTPException(400, "Reset link is invalid or expired")
    row.used_at = utcnow()
    user = db.get(User, row.user_id)
    user.password_hash = hash_password(body.password)
    db.execute(update(AuthSession).where(AuthSession.user_id == user.id).values(revoked_at=utcnow()))
    audit(db, user.id, "password_reset", client_ip(request))
    db.commit()


@router.post("/delete-account", status_code=204)
def delete_account(body: DeleteAccount, request: Request, user: User = Depends(current_user),
                   db: Session = Depends(get_db)):
    if not verify_password(body.password, user.password_hash):
        raise HTTPException(400, "Password is incorrect")
    audit(db, None, "account_deleted", client_ip(request), deleted_user=user.id)
    db.delete(user)  # FK cascades remove every user-owned row
    db.commit()
