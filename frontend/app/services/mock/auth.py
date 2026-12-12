import copy
import hmac

from app.services.mock.fixtures.users import DEMO_ACCOUNTS
from app.services.mock.store import Store, register_loader
from contracts.models import AuthResult, CurrentUser

MAX_FAILURES = 5
RETRY_AFTER = 60  # seconds


@register_loader
def load_users(store: Store) -> None:
    store.data["users"] = {a.user.id: copy.deepcopy(a.user) for a in DEMO_ACCOUNTS.values()}
    store.data["logins"] = {
        a.user.id: {"email": a.email.lower(), "phone": a.phone, "twofa": a.twofa}
        for a in DEMO_ACCOUNTS.values()
    }
    store.data["auth_failures"] = {}


class MockAuthService:
    """Demo sign-in. Every demo account shares one dev-only password; with no
    password configured (MOCK off) nobody can sign in."""

    def __init__(self, store: Store, demo_password: str | None = None) -> None:
        self.store = store
        self.demo_password = demo_password

    def _find(self, identifier: str) -> str | None:
        ident = identifier.strip().lower()
        if not ident:
            return None
        for user_id, login in self.store.data["logins"].items():
            if ident in (login["email"], login["phone"]):
                return user_id
        return None

    def authenticate(self, identifier: str, password: str) -> AuthResult:
        key = (identifier or "").strip().lower()
        failures = self.store.data["auth_failures"]
        if failures.get(key, 0) >= MAX_FAILURES:
            return AuthResult("rate_limited", retry_after=RETRY_AFTER)
        user_id = self._find(key)
        good = bool(self.demo_password) and hmac.compare_digest(
            (password or "").encode(), (self.demo_password or "").encode()
        )
        if user_id is None or not good:
            if len(failures) > 10_000:  # keep the in-memory counter bounded
                failures.clear()
            failures[key] = failures.get(key, 0) + 1
            return AuthResult("invalid")
        failures.pop(key, None)
        if self.store.data["logins"][user_id]["twofa"]:
            return AuthResult("needs_2fa", user_id=user_id)
        return AuthResult("ok", user_id=user_id)

    def get_user(self, user_id: str) -> CurrentUser | None:
        user = self.store.data["users"].get(user_id)
        return copy.deepcopy(user) if user else None
