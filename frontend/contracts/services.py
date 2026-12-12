"""Service seam between the frontend and the backend. Framework-free.

Each Protocol is filled in by the task that owns the domain.
"""

from dataclasses import dataclass
from typing import Any, Protocol

from contracts.models import AuthResult, CompanyRef, CurrentUser, JobDetail, JobFilters, JobSummary, Page


class AuthService(Protocol):
    """Sign-up, sign-in, verification, password reset and sessions."""

    def authenticate(self, identifier: str, password: str) -> AuthResult:
        """Check an email address or phone number and a password.

        Returns ``ok`` with the user id, ``needs_2fa`` with the user id when the
        account has two-factor sign-in on (the caller then asks for the code and
        must not start a session yet), ``invalid`` for any wrong or unknown
        identifier or password (never say which), or ``rate_limited`` with
        ``retry_after`` seconds after too many failures. Called by anyone.
        """
        ...

    def get_user(self, user_id: str) -> CurrentUser | None:
        """The signed-in user's ``CurrentUser`` (the ``current_user`` contract),
        or None when the id is unknown or the account is disabled. Called on
        every request by the session user loader; it must be cheap."""
        ...


class JobService(Protocol):
    """Job search, job detail and employer job postings.

    "Live" means status ``live``: only live jobs appear in search, counts and
    lists. ``viewer_id`` is the signed-in user's id or None; it only sets the
    ``saved`` flag on each job.
    """

    def search(self, filters: JobFilters, viewer_id: str | None) -> Page[JobSummary]:
        """Live jobs matching ``filters``, sorted by ``filters.sort``.

        ``q`` matches title, employer, discipline and skills, ignoring case.
        A page past the last one is clamped to the last page, so the returned
        ``Page.page`` may differ from ``filters.page``. Never raises for any
        ``JobFilters`` value. Called by anyone.
        """
        ...

    def get(self, slug: str, viewer_id: str | None) -> JobDetail | None:
        """The job with this slug in any status, with up to 4 live ``similar``
        jobs (same discipline first), or None when no job has the slug. The
        caller shows expired and closed jobs as gone (410) and hides other
        non-live jobs (404). Called by anyone.
        """
        ...

    def latest(self, n: int, viewer_id: str | None = None) -> list[JobSummary]:
        """The ``n`` most recently posted live jobs, newest first."""
        ...

    def city_counts(self) -> list[tuple[str, int]]:
        """``(location, live job count)`` for every location with live jobs,
        largest first. Location is a city name or "Remote"."""
        ...

    def hiring_now(self, n: int) -> list[tuple[CompanyRef, int]]:
        """Up to ``n`` employers with live jobs and how many each has, most first."""
        ...

    def discipline_roles(self) -> dict[str, list[str]]:
        """Distinct live job titles per discipline key (``JobFilters.DISCIPLINES``),
        newest first. Every discipline key is present, possibly with an empty list."""
        ...

    def toggle_saved(self, user_id: str, job_id: str) -> bool:
        """Save the job for the user, or unsave it if already saved. Returns the
        new state (True = saved). Raises ``LookupError`` for an unknown job id.
        Called by signed-in engineers only.
        """
        ...


class ApplicationService(Protocol):
    """Applications from engineers and the employer pipeline."""


class ProfileService(Protocol):
    """Engineer profiles, completeness and visibility."""


class EmployerService(Protocol):
    """Companies, verification and team members."""


class MessagingService(Protocol):
    """Message threads and interviews."""


class NotificationService(Protocol):
    """In-app notifications and alert preferences."""


class UploadService(Protocol):
    """File uploads and signed document URLs."""


class PlanService(Protocol):
    """Plans and pricing (no billing)."""


class AdminService(Protocol):
    """Admin queues, moderation, users, content and audit log."""


@dataclass
class Services:
    auth: AuthService
    jobs: JobService
    applications: ApplicationService
    profiles: ProfileService
    employers: EmployerService
    messaging: MessagingService
    notifications: NotificationService
    uploads: UploadService
    plans: PlanService
    admin: AdminService
    store: Any = None  # mock host only: the in-memory store, for the dev toolbar
