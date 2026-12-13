from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import current_user
from app.models import User
from app.schemas.settings import SettingsDoc, SettingsPatch
from app.services.user_settings import load_settings, save_settings
from app.websocket.hub import hub

router = APIRouter(prefix="/api/settings", tags=["settings"])


@router.get("", response_model=SettingsDoc)
def get_settings_doc(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return load_settings(db, user)


@router.patch("", response_model=SettingsDoc)
def patch_settings(body: SettingsPatch, user: User = Depends(current_user), db: Session = Depends(get_db)):
    doc = save_settings(db, user, body)
    hub.invalidate(user.id, "settings")  # other screens (e.g. the desk phone) re-read display config
    return doc
