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
    *every_role("jobs.list"),
    *every_role("jobs.by_discipline", slug="civil"),
    *every_role("jobs.by_discipline", 404, slug="astrology"),
    *every_role("jobs.by_location", slug="remote"),
    *every_role("jobs.by_location", 404, slug="atlantis"),
    *every_role("jobs.detail", 404, slug="no-such-role"),
    *every_role("jobs.detail", 410, slug="site-engineer-drainage-kilele-construction"),
    *every_role("jobs.detail", slug="electrical-design-engineer-savanna-grid"),  # last: the walk's sample
    *every_role("jobs.save", 405, job_id="j-101"),  # POST only
    *every_role("dev.styleguide"),
    *every_role("dev.index"),
]

# Endpoints the smoke walk skips: static files and dev routes that change state.
EXEMPT: set[str] = {"static", "dev.switch", "dev.scenario", "dev.reset"}
