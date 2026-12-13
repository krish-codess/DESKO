import logging
import smtplib
from email.message import EmailMessage
from urllib.parse import unquote, urlparse

from app.core.config import get_settings

log = logging.getLogger("deskos.mail")


def send_mail(to: str, subject: str, body: str) -> bool:
    """DESKOS_SMTP_URL = smtps://user:pass@host:465 or smtp://user:pass@host:587 (STARTTLS)."""
    url = get_settings().smtp_url
    if not url:
        return False
    u = urlparse(url)
    msg = EmailMessage()
    msg["From"] = unquote(u.username or "deskos@localhost")
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content(body)
    try:
        cls = smtplib.SMTP_SSL if u.scheme == "smtps" else smtplib.SMTP
        with cls(u.hostname, u.port or (465 if u.scheme == "smtps" else 587), timeout=15) as s:
            if u.scheme == "smtp":
                s.starttls()
            if u.username:
                s.login(unquote(u.username), unquote(u.password or ""))
            s.send_message(msg)
        return True
    except Exception:
        log.exception("SMTP send failed")
        return False
