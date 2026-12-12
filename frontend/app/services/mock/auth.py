import copy
import hmac
import math
import time
from typing import Callable

from app.services.mock.fixtures.users import DEMO_ACCOUNTS
from app.services.mock.store import Store, register_loader
from contracts.models import AuthResult, CurrentUser

MAX_FAILURES = 5
RETRY_AFTER = 60  # seconds a lockout lasts
MAX_TRACKED = 10_000  # identifiers tracked at once; the oldest is evicted first


@register_loader
def load_users(store: Store) -> None:
    store.data["users"] = {a.user.id: copy.deepcopy(a.user) for a in DEMO_ACCOUNTS.values()}
    store.data["logins"] = {
        a.user.id: {"email": a.email.lower(), "phone": a.phone, "twofa": a.twofa}
        for a in DEMO_ACCOUNTS.values()
    }
    # identifier -> {"count": int, "locked_until": float | None}, oldest first
    store.data["auth_failures"] = {}


class MockAuthService:
    """Demo sign-in. Every demo account shares one dev-only password; with no
    password configured (MOCK off) nobody can sign in."""

    def __init__(self, store: Store, demo_password: str | None = None,
                 clock: Callable[[], float] = time.monotonic) -> None:
        self.store = store
        self.demo_password = demo_password
        self.clock = clock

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
        now = self.clock()
        entry = failures.get(key)
        if entry and entry["locked_until"] is not None:
            if now < entry["locked_until"]:
                return AuthResult("rate_limited", retry_after=math.ceil(entry["locked_until"] - now))
            del failures[key]  # lockout over: start counting again
            entry = None
        user_id = self._find(key)
        good = bool(self.demo_password) and hmac.compare_digest(
            (password or "").encode(), (self.demo_password or "").encode()
        )
        if user_id is None or not good:
            self._record_failure(key, entry, now)
            return AuthResult("invalid")
        failures.pop(key, None)
        if self.store.data["logins"][user_id]["twofa"]:
            return AuthResult("needs_2fa", user_id=user_id)
        return AuthResult("ok", user_id=user_id)

    def _record_failure(self, key: str, entry: dict | None, now: float) -> None:
        failures = self.store.data["auth_failures"]
        if entry is None:
            while len(failures) >= MAX_TRACKED:  # bounded memory: drop the oldest
                del failures[next(iter(failures))]
            entry = {"count": 0, "locked_until": None}
        else:
            del failures[key]  # re-insert below so it becomes the newest
        entry["count"] += 1
        if entry["count"] >= MAX_FAILURES:
            entry["locked_until"] = now + RETRY_AFTER
        failures[key] = entry

    def get_user(self, user_id: str) -> CurrentUser | None:
        user = self.store.data["users"].get(user_id)
        return copy.deepcopy(user) if user else None
