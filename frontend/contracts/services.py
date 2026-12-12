"""Service seam between the frontend and the backend. Framework-free.

Each Protocol is filled in by the task that owns the domain.
"""

from dataclasses import dataclass
from typing import Any, Protocol

from contracts.models import AuthResult, CurrentUser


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
    """Job search, job detail and employer job postings."""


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
