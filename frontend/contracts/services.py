"""Service seam between the frontend and the backend. Framework-free.

Each Protocol is filled in by the task that owns the domain.
"""

from dataclasses import dataclass
from typing import Any, Protocol


class AuthService(Protocol):
    """Sign-up, sign-in, verification, password reset and sessions."""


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
