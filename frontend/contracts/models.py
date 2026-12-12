"""View-models and shared value types. Framework-free: no Flask imports."""

import dataclasses
import re
from collections.abc import Mapping
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, ClassVar, Generic, Literal, TypeVar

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


# Jobs ------------------------------------------------------------------------

JobStatus = Literal["draft", "pending_review", "live", "expired", "closed", "rejected"]


@dataclass(frozen=True)
class CompanyRef:
    """The employer as shown on a job: enough for a card, a tile and a badge."""

    name: str
    slug: str
    logo: str | None = None  # storage key; None shows the initial on a grid tile
    verified: bool = False


@dataclass(kw_only=True)
class JobSummary:
    """A job in a list or on a card. ``type`` and ``discipline`` are display
    labels ("Full-time", "Civil"); ``location`` is a city name or "Remote".
    Salary is per month; either end may be missing."""

    id: str
    slug: str
    title: str
    company: CompanyRef
    location: str
    remote: bool = False
    type: str
    discipline: str
    salary_min: Money | None = None
    salary_max: Money | None = None
    currency: str = "KES"
    posted_at: datetime
    expires_at: datetime | None = None
    saved: bool = False  # saved by the viewer; always False for anonymous


@dataclass(kw_only=True)
class JobDetail(JobSummary):
    """A job's own page. ``description_html`` is sanitised by the backend and
    is the only field a template may render with ``|safe``.
    ``registration_required`` names the professional body (for example
    "EBK"), or is None when no registration is needed."""

    description_html: str = ""
    responsibilities: list[str] = field(default_factory=list)
    requirements: list[str] = field(default_factory=list)
    skills: list[str] = field(default_factory=list)
    registration_required: str | None = None
    applicant_count: int = 0
    status: JobStatus = "live"
    similar: list[JobSummary] = field(default_factory=list)


_DIGITS = re.compile(r"[0-9]+")
_SLUG = re.compile(r"[a-z-]+")
MAX_QUERY = 100
MAX_PAGE = 100_000


def _int_arg(value: object, limit: int) -> int | None:
    """A non-negative whole number from a query value, or None. Never raises."""
    if not isinstance(value, str):
        return None
    value = value.strip()
    if not _DIGITS.fullmatch(value):
        return None
    if len(value) > len(str(limit)):
        return limit
    return min(int(value), limit)


def _choice(value: object, options: Mapping[str, str]) -> str | None:
    if not isinstance(value, str):
        return None
    key = value.strip().lower()
    return key if _SLUG.fullmatch(key) and key in options else None


def _clean_query(value: object) -> str:
    """Collapse whitespace, drop control characters, cut to ``MAX_QUERY``."""
    if not isinstance(value, str):
        return ""
    text = " ".join(value.split())
    text = "".join(ch for ch in text if ch.isprintable())
    return text[:MAX_QUERY].strip()


@dataclass(frozen=True)
class JobFilters:
    """Search, filter, sort and page for the job list.

    Option keys are the values used in URLs; the class-level tables give their
    labels so templates can build chips and selects from ``filters.DISCIPLINES``
    and so on. ``salary_min`` and ``salary_max`` are KES per month.
    """

    DISCIPLINES: ClassVar[dict[str, str]] = {
        "civil": "Civil", "electrical": "Electrical", "mechanical": "Mechanical", "software": "Software",
    }
    LOCATIONS: ClassVar[dict[str, str]] = {
        "nairobi": "Nairobi", "mombasa": "Mombasa", "kisumu": "Kisumu", "nakuru": "Nakuru",
        "eldoret": "Eldoret", "thika": "Thika", "remote": "Remote",
    }
    JOB_TYPES: ClassVar[dict[str, str]] = {
        "full-time": "Full-time", "part-time": "Part-time", "contract": "Contract",
        "graduate": "Graduate", "internship": "Internship",
    }
    POSTED_WITHIN: ClassVar[dict[int, str]] = {1: "Past 24 hours", 7: "Past week", 30: "Past month"}
    SALARY_STEPS: ClassVar[tuple[int, ...]] = (50_000, 100_000, 200_000, 300_000)
    SORTS: ClassVar[dict[str, str]] = {"newest": "Newest first", "salary": "Highest salary"}
    MAX_SALARY: ClassVar[int] = 10_000_000

    q: str = ""
    discipline: str | None = None
    location: str | None = None
    type: str | None = None
    remote: bool = False
    salary_min: int | None = None
    salary_max: int | None = None
    posted_within: int | None = None
    sort: str = "newest"
    page: int = 1

    @classmethod
    def from_args(cls, args: Mapping[str, str]) -> "JobFilters":
        """Read filters from query arguments. Never raises: a missing, unknown
        or malformed value falls back to its default; ``q`` is cleaned and cut
        to 100 characters; ``page`` is at least 1. For a multi-valued mapping
        the first value of a repeated argument wins."""
        try:
            get = args.get
            posted = _int_arg(get("posted_within"), 10_000)
            page = _int_arg(get("page"), MAX_PAGE)
            remote = get("remote")
            return cls(
                q=_clean_query(get("q")),
                discipline=_choice(get("discipline"), cls.DISCIPLINES),
                location=_choice(get("location"), cls.LOCATIONS),
                type=_choice(get("type"), cls.JOB_TYPES),
                remote=isinstance(remote, str) and remote.strip().lower() in ("1", "true", "on", "yes"),
                salary_min=_int_arg(get("salary_min"), cls.MAX_SALARY) or None,
                salary_max=_int_arg(get("salary_max"), cls.MAX_SALARY) or None,
                posted_within=posted if posted in cls.POSTED_WITHIN else None,
                sort=_choice(get("sort"), cls.SORTS) or "newest",
                page=max(1, page or 1),
            )
        except Exception:  # a hostile mapping must never break the page
            return cls()

    def replace(self, **changes: Any) -> "JobFilters":
        return dataclasses.replace(self, **changes)

    @property
    def is_filtered(self) -> bool:
        """True when anything other than the page or sort differs from the default."""
        return self.replace(page=1, sort="newest") != JobFilters()

    def to_args(self, **overrides: Any) -> dict[str, str]:
        """Query arguments for a link to these filters, without defaults.
        Pass a field as None to drop it, e.g. ``to_args(page=None)``."""
        values = {f.name: getattr(self, f.name) for f in dataclasses.fields(self)} | overrides
        args: dict[str, str] = {}
        for name, value in values.items():
            if value in (None, "", False) or (name, value) in (("sort", "newest"), ("page", 1)):
                continue
            args[name] = "1" if value is True else str(value)
        return args
