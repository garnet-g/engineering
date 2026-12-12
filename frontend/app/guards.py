"""Access guards for views, and the one helper allowed to choose a redirect target.

A failed guard sends an anonymous visitor to ``/login?next=<this page>`` (or,
for an HTMX request, answers 401 with ``HX-Redirect`` to that URL, because
htmx follows ``HX-Redirect`` without any client-side check) and shows the 403
page to a signed-in user who lacks the role or permission.

Every server-side redirect built from user input (``next``, ``HX-Current-URL``,
``Referer``) must go through ``safe_next``.
"""

from functools import wraps
from typing import Callable
from urllib.parse import quote, unquote, urlsplit

from flask import Response, abort, redirect, request
from flask_login import current_user

LOGIN_PATH = "/login"
MAX_NEXT_LENGTH = 2048


def _is_local_path(value: str) -> bool:
    if not value.startswith("/") or value.startswith("//"):
        return False
    # isprintable() is False for C0/C1 controls, DEL and U+2028/U+2029 separators.
    if "\\" in value or not value.isprintable():
        return False
    parts = urlsplit(value)
    return not parts.scheme and not parts.netloc


def safe_next(target: str | None, default: str) -> str:
    """Return ``target`` if it is a local relative path on this site, else ``default``.

    Accepted: starts with one ``/`` (not ``//`` or ``/\\``), no scheme or host,
    no backslash, only printable characters (no C0/C1 controls, no U+2028 or
    U+2029), at most 2048 characters, and the same
    still holds after percent-decoding (so ``/%2F%2Fevil.com`` and
    ``/%0d%0a...`` are refused too).
    """
    if not isinstance(target, str) or not target or len(target) > MAX_NEXT_LENGTH:
        return default
    decoded = target
    for _ in range(3):  # catch double encoding as well
        if not _is_local_path(decoded):
            return default
        once = unquote(decoded)
        if once == decoded:
            return target
        decoded = once
    return target if _is_local_path(decoded) else default


def role_dashboard_url(role: str | None) -> str:
    """Where a user of ``role`` lands after sign-in. Later tasks point each
    role at its dashboard; until then every role goes home."""
    return "/"


def _same_site_path(url: str | None) -> str | None:
    """Path and query of an absolute URL on this host, else None."""
    if not url:
        return None
    parts = urlsplit(url)
    if parts.scheme not in ("http", "https") or parts.netloc != request.host:
        return None
    return parts.path + (f"?{parts.query}" if parts.query else "")


def _current_page() -> str:
    """The page the visitor should come back to after signing in."""
    if request.headers.get("HX-Request"):
        candidate = _same_site_path(request.headers.get("HX-Current-URL"))
    elif request.method != "GET":
        candidate = _same_site_path(request.referrer)
    else:
        candidate = None
    if candidate is None and request.method == "GET":
        # Werkzeug's full_path always appends "?"; keep it only when there is a query.
        candidate = request.full_path if request.query_string else request.path
    return safe_next(candidate, "/")


def login_url(next_path: str) -> str:
    return f"{LOGIN_PATH}?next={quote(safe_next(next_path, '/'), safe='/')}"


def unauthenticated() -> Response:
    target = login_url(_current_page())
    if request.headers.get("HX-Request"):
        return Response(status=401, headers={"HX-Redirect": target})
    return redirect(target)


def csrf_failed(error) -> Response | tuple[str, int]:
    """CSRF check failed (it runs before any guard).

    An expired session loses the CSRF secret, so an HTMX action after expiry
    lands here: answer like a guard (401 + HX-Redirect, or 302 to /login).
    A signed-in user posting without a valid token gets a plain 400 page.
    """
    from flask import render_template

    if request.headers.get("HX-Request") or not current_user.is_authenticated:
        return unauthenticated()
    return render_template("errors/400.html", back_url=role_dashboard_url(current_user.role)), 400


def _guard(check: Callable[[object], bool], message: str | None = None):
    """Build a decorator: anonymous -> login, signed in but ``check`` fails -> 403."""

    def decorator(view):
        @wraps(view)
        def wrapped(*args, **kwargs):
            if not current_user.is_authenticated:
                return unauthenticated()
            if not check(current_user):
                abort(403, description=message)
            return view(*args, **kwargs)

        return wrapped

    return decorator


def login_required(view):
    return _guard(lambda user: True)(view)


def role_required(*roles: str):
    return _guard(lambda user: user.role in roles)


def company_role_required(*roles: str):
    """Employer team members whose ``company_role`` is one of ``roles``."""
    return _guard(lambda user: user.role == "employer" and user.company_role in roles)


verified_email_required = _guard(
    lambda user: bool(user.email_verified),
    "Verify your email address to continue.",
)


def admin_permission(name: str):
    return _guard(lambda user: user.role == "admin" and name in (user.permissions or ()))
