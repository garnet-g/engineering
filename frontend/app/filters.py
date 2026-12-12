"""Jinja filters and globals shared by every template.

Register with ``register_filters(app)``. The functions are plain Python so the
backend can reuse them without the mock host.
"""

from datetime import datetime, timedelta, timezone

from flask import Flask, url_for
from werkzeug.routing import BuildError

from contracts.models import Money

try:
    from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

    NAIROBI = ZoneInfo("Africa/Nairobi")
except (ImportError, ZoneInfoNotFoundError):  # e.g. Windows without tzdata
    # Kenya is UTC+3 all year with no daylight saving.
    NAIROBI = timezone(timedelta(hours=3), "EAT")


def _compact(amount: int) -> str:
    for size, suffix in ((1_000_000, "M"), (1_000, "k")):
        if abs(amount) >= size:
            return f"{amount / size:.1f}".rstrip("0").rstrip(".") + suffix
    return str(amount)


def money(value: Money | None, compact: bool = False) -> str:
    """``Money(280000)`` gives ``"KES 280,000"``; compact gives ``"KES 280k"``."""
    if value is None:
        return ""
    amount = _compact(value.amount) if compact else f"{value.amount:,}"
    return f"{value.currency} {amount}"


def money_range(low: Money | None, high: Money | None) -> str:
    """Compact salary range built on ``money``: ``"KES 280k – 380k"``,
    ``"From KES 280k"``, ``"Up to KES 380k"``, or ``""`` when neither is set."""
    if low and high:
        return f"{money(low, compact=True)} – {_compact(high.amount)}"
    if low:
        return f"From {money(low, compact=True)}"
    if high:
        return f"Up to {money(high, compact=True)}"
    return ""


def _as_utc(dt: datetime) -> datetime:
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt


def date(dt: datetime | None, fmt: str = "%d %b %Y") -> str:
    """Format a UTC datetime in Africa/Nairobi time."""
    if dt is None:
        return ""
    return _as_utc(dt).astimezone(NAIROBI).strftime(fmt)


def _plural(n: int, unit: str) -> str:
    return f"{n} {unit}{'' if n == 1 else 's'} ago"


def timeago(dt: datetime | None, now: datetime | None = None) -> str:
    """Short relative time: "just now", "4h ago", "2 days ago", "3 weeks ago"."""
    if dt is None:
        return ""
    now = _as_utc(now) if now else datetime.now(timezone.utc)
    seconds = int((now - _as_utc(dt)).total_seconds())
    if seconds < 60:
        return "just now"
    if seconds < 3600:
        return f"{seconds // 60}m ago"
    if seconds < 86400:
        return f"{seconds // 3600}h ago"
    days = seconds // 86400
    if days < 7:
        return _plural(days, "day")
    if days < 30:
        return _plural(days // 7, "week")
    if days < 365:
        return _plural(days // 30, "month")
    return _plural(days // 365, "year")


def initials(name: str | None) -> str:
    """First letters of the first and last words: "Wanjiru Kamau" gives "WK"."""
    words = (name or "").split()
    if not words:
        return ""
    letters = words[0][0] + (words[-1][0] if len(words) > 1 else "")
    return letters.upper()


TILE_COLOURS = [
    ("#e4581b", "#f2a65a"), ("#0f5b5c", "#3fa796"), ("#3b3a8f", "#7b79d8"),
    ("#8a5a14", "#d9a441"), ("#7a1f3d", "#d4577c"), ("#17608f", "#58b4e0"),
    ("#b8890a", "#f0cf5c"), ("#2c4a3e", "#6fa88e"),
]


def tile(name: str | None) -> str:
    """CSS custom properties for a company's blueprint-grid tile, stable per name."""
    c1, c2 = TILE_COLOURS[sum(map(ord, name or "")) % len(TILE_COLOURS)]
    return f"--c1:{c1};--c2:{c2}"


def url(endpoint: str, **values) -> str:
    """``url_for`` that tolerates endpoints a later task has not built yet.

    Returns ``"#pending-<endpoint>"`` instead of raising, so layouts can link
    to pages that do not exist yet. A final test asserts no page renders one.
    """
    try:
        return url_for(endpoint, **values)
    except BuildError:
        return "#pending-" + endpoint


def register_filters(app: Flask) -> None:
    app.add_template_filter(money)
    app.add_template_filter(money_range)
    app.add_template_filter(date)
    app.add_template_filter(timeago)
    app.add_template_filter(initials)
    app.add_template_filter(tile)
    app.add_template_global(url)
