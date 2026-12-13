import re
from datetime import datetime

from pydantic import BaseModel, Field, field_validator

_EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class Credentials(BaseModel):
    email: str = Field(max_length=254)
    password: str = Field(min_length=1, max_length=200)

    @field_validator("email")
    @classmethod
    def _email(cls, v: str) -> str:
        v = v.strip().lower()
        if not _EMAIL.match(v):
            raise ValueError("Invalid email address")
        return v


class Register(Credentials):
    password: str = Field(min_length=10, max_length=200)
    display_name: str = Field(default="", max_length=80)
    timezone: str = Field(default="UTC", max_length=64)


class UserOut(BaseModel):
    id: int
    email: str
    display_name: str
    timezone: str
    onboarded: bool

    model_config = {"from_attributes": True}


class UserPatch(BaseModel):
    display_name: str | None = Field(default=None, max_length=80)
    timezone: str | None = Field(default=None, max_length=64)
    onboarded: bool | None = None


class TokenOut(BaseModel):
    token: str
    user: UserOut


class SessionOut(BaseModel):
    id: int
    label: str
    created_at: datetime
    expires_at: datetime
    current: bool = False


class ResetRequest(BaseModel):
    email: str


class ResetConfirm(BaseModel):
    token: str
    password: str = Field(min_length=10, max_length=200)


class ChangePassword(BaseModel):
    current_password: str
    new_password: str = Field(min_length=10, max_length=200)


class DeleteAccount(BaseModel):
    password: str
