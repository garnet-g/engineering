import dataclasses

from flask import current_app
from flask_login import AnonymousUserMixin, LoginManager, UserMixin
from flask_wtf.csrf import CSRFProtect

from contracts.models import CurrentUser

csrf = CSRFProtect()
login_manager = LoginManager()


class SessionUser(UserMixin, CurrentUser):
    """A ``CurrentUser`` that Flask-Login can keep in the session."""

    @classmethod
    def wrap(cls, user: CurrentUser) -> "SessionUser":
        return cls(**{f.name: getattr(user, f.name) for f in dataclasses.fields(user)})


class AnonymousUser(AnonymousUserMixin):
    """``current_user`` for visitors: not signed in, no role."""

    id = None
    name = ""
    initials = ""
    avatar_url = None
    role = None
    email_verified = False
    phone_verified = False
    company = None
    company_role = None
    plan = None
    permissions: tuple[str, ...] = ()
    unread_notifications = 0
    unread_messages = 0


login_manager.anonymous_user = AnonymousUser
login_manager.session_protection = "basic"


@login_manager.user_loader
def load_user(user_id: str) -> SessionUser | None:
    from app.services import get_services
    from app.services.mock import scenarios

    user = get_services().auth.get_user(user_id)
    if user is None:
        return None
    if current_app.config.get("MOCK"):
        user = scenarios.apply_to_user(user, scenarios.flags())
    return SessionUser.wrap(user)
