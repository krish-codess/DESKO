"""The single place user isolation is enforced for row access.

Every API that touches a user-owned row goes through `scoped` (queries) or `owned` (single row).
A row belonging to another user is reported as 404, never 403, so IDs can't be probed.
"""
from typing import TypeVar

from fastapi import HTTPException
from sqlalchemy import Select, select
from sqlalchemy.orm import Session

from app.models import User

M = TypeVar("M")


def scoped(model: type[M], user: User) -> Select:
    return select(model).where(model.user_id == user.id)  # type: ignore[attr-defined]


def owned(db: Session, model: type[M], row_id: int, user: User) -> M:
    row = db.get(model, row_id)
    if row is None or getattr(row, "user_id", None) != user.id:
        raise HTTPException(404, f"{model.__name__} not found")
    return row


def apply_patch(row, patch: dict) -> None:
    for k, v in patch.items():
        setattr(row, k, v)
