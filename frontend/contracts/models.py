"""View-models and shared value types. Framework-free: no Flask imports."""

from dataclasses import dataclass, field
from typing import Any, Generic, Literal, TypeVar

T = TypeVar("T")

Role = Literal["engineer", "employer", "admin", "partner"]


@dataclass(frozen=True)
class Money:
    amount: int
    currency: str = "KES"


@dataclass
class Page(Generic[T]):
    items: list[T]
    page: int
    per_page: int
    total: int

    @property
    def pages(self) -> int:
        if self.per_page <= 0:
            return 1
        return max(1, -(-self.total // self.per_page))

    @property
    def has_prev(self) -> bool:
        return self.page > 1

    @property
    def has_next(self) -> bool:
        return self.page < self.pages


@dataclass
class FormState:
    values: dict[str, Any] = field(default_factory=dict)
    errors: dict[str, list[str]] = field(default_factory=dict)
    form_errors: list[str] = field(default_factory=list)

    def error(self, name: str) -> str | None:
        messages = self.errors.get(name)
        return messages[0] if messages else None

    @property
    def ok(self) -> bool:
        return not any(self.errors.values()) and not self.form_errors


@dataclass
class CompanyInfo:
    id: str
    name: str
    verified: bool
    plan: str


@dataclass
class CurrentUser:
    id: str
    name: str
    initials: str
    avatar_url: str | None
    role: Role
    email_verified: bool
    phone_verified: bool
    company: CompanyInfo | None = None
    company_role: Literal["owner", "recruiter", "viewer"] | None = None
    plan: Literal["free", "premium"] = "free"
    permissions: list[str] = field(default_factory=list)
    unread_notifications: int = 0
    unread_messages: int = 0


AuthStatus = Literal["ok", "needs_2fa", "invalid", "rate_limited"]


@dataclass(frozen=True)
class AuthResult:
    """Outcome of a sign-in attempt.

    ``user_id`` is set for ``ok`` and ``needs_2fa`` only. ``invalid`` never says
    which field was wrong. ``retry_after`` (seconds) is set for ``rate_limited``.
    """

    status: AuthStatus
    user_id: str | None = None
    retry_after: int | None = None
