"""Every route the app registers, with the status each role should get.

Each task appends a `Case` for every route it adds. `test_routes_smoke.py`
fails when an endpoint is neither listed here nor in `EXEMPT`.

`role` is a demo account key (see `login_as`) or None for anonymous.
`params` are the URL values passed to `url_for`.
"""

from dataclasses import dataclass, field
from typing import Any

ROLES: tuple[str | None, ...] = (None, "engineer", "employer", "employer_viewer", "admin")


@dataclass(frozen=True)
class Case:
    endpoint: str
    params: dict[str, Any] = field(default_factory=dict)
    role: str | None = None
    status: int = 200


def every_role(endpoint: str, status: int = 200, **params: Any) -> list[Case]:
    return [Case(endpoint, params, role, status) for role in ROLES]


MANIFEST: list[Case] = [
    *every_role("home.index"),
    *every_role("dev.styleguide"),
    *every_role("dev.index"),
]

# Endpoints the smoke walk skips: static files and dev routes that change state.
EXEMPT: set[str] = {"static", "dev.switch", "dev.scenario", "dev.reset"}
