from sqlalchemy.orm import Session

from app.models import User, UserSettings
from app.schemas.settings import SettingsDoc, SettingsPatch


def _row(db: Session, user: User) -> UserSettings:
    row = db.get(UserSettings, user.id)
    if row is None:
        row = UserSettings(user_id=user.id, display={}, preferences={}, health={}, privacy={})
        db.add(row)
        db.flush()
    return row


def load_settings(db: Session, user: User) -> SettingsDoc:
    row = _row(db, user)
    return SettingsDoc(display=row.display or {}, preferences=row.preferences or {},
                       health=row.health or {}, privacy=row.privacy or {})


def save_settings(db: Session, user: User, patch: SettingsPatch) -> SettingsDoc:
    row = _row(db, user)
    for section, value in patch.model_dump(exclude_unset=True, exclude_none=True, mode="json").items():
        setattr(row, section, value)
    db.commit()
    return load_settings(db, user)
