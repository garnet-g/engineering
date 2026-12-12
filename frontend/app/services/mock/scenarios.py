"""Dev scenarios: switches the dev toolbar sets to force states the mock shows.

Stored in the ``dev_scenario`` cookie as a comma-separated list. Only known
flags are read, and only when MOCK is on; otherwise there are no flags.
"""

import dataclasses

from flask import current_app, has_request_context, request

from contracts.models import CurrentUser

COOKIE = "dev_scenario"

FLAGS: dict[str, str] = {
    "email_unverified": "Email not verified",
    "phone_unverified": "Phone not verified",
    "profile_low": "Profile under 60 percent",
    "twofa": "Two-factor sign-in on",
    "rate_limited": "Rate limited (429)",
    "expired_job": "Expired job",
    "empty_lists": "Empty lists",
    "server_error": "Server error (500)",
}


def parse(value: str | None) -> frozenset[str]:
    return frozenset(part.strip() for part in (value or "").split(",")) & FLAGS.keys()


def serialise(flags) -> str:
    return ",".join(flag for flag in FLAGS if flag in set(flags))


def flags() -> frozenset[str]:
    """The scenario flags active for this request (empty outside MOCK)."""
    if not has_request_context() or not current_app.config.get("MOCK"):
        return frozenset()
    return parse(request.cookies.get(COOKIE))


def apply_to_user(user: CurrentUser, active: frozenset[str]) -> CurrentUser:
    """Return ``user`` with the account-level scenarios applied."""
    changes = {}
    if "email_unverified" in active:
        changes["email_verified"] = False
    if "phone_unverified" in active:
        changes["phone_verified"] = False
    return dataclasses.replace(user, **changes) if changes else user
