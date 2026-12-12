from datetime import datetime, timedelta, timezone

import pytest
from flask import render_template_string

from app.filters import date, initials, money, money_range, tile, timeago
from contracts.models import Money

NOW = datetime(2026, 12, 12, 12, 0, tzinfo=timezone.utc)


def test_money_full():
    assert money(Money(280000)) == "KES 280,000"


def test_money_compact():
    assert money(Money(280000), compact=True) == "KES 280k"
    assert money(Money(1_500_000), compact=True) == "KES 1.5M"
    assert money(Money(72_500), compact=True) == "KES 72.5k"
    assert money(Money(900), compact=True) == "KES 900"


def test_money_keeps_currency_and_tolerates_none():
    assert money(Money(1200, "USD")) == "USD 1,200"
    assert money(None) == ""


def test_money_range_takes_money_and_shares_one_currency_prefix():
    assert money_range(Money(280000), Money(380000)) == "KES 280k – 380k"
    assert money_range(Money(280000), None) == "From KES 280k"
    assert money_range(None, Money(380000)) == "Up to KES 380k"
    assert money_range(Money(1200, "USD"), Money(1500, "USD")) == "USD 1.2k – 1.5k"
    assert money_range(None, None) == ""


def _card(app, **salary):
    from types import SimpleNamespace

    job = SimpleNamespace(
        id="j1", slug="s", title="Site Engineer", location="Nairobi", type="Full-time",
        saved=False, company=SimpleNamespace(name="Mara Structures", slug="m", verified=True),
        salary_min=salary.get("lo"), salary_max=salary.get("hi"),
    )
    with app.test_request_context():
        return render_template_string(
            '{% import "components/cards.html" as cards %}{{ cards.job_card(job) }}', job=job
        )


def test_job_card_shows_money_salary_per_month(app):
    html = _card(app, lo=Money(280000), hi=Money(380000))
    assert "KES 280k – 380k <span>/ month</span>" in html
    assert "From KES 280k <span>/ month</span>" in _card(app, lo=Money(280000))
    assert "Up to KES 380k <span>/ month</span>" in _card(app, hi=Money(380000))


def test_job_card_without_salary(app):
    html = _card(app)
    assert "Salary not listed" in html
    assert "/ month" not in html


def test_initials():
    assert initials("Wanjiru Kamau") == "WK"
    assert initials("akinyi") == "A"
    assert initials("Mary Wanjiru Otieno") == "MO"
    assert initials("") == ""
    assert initials(None) == ""


@pytest.mark.parametrize(
    "delta, expected",
    [
        (timedelta(seconds=0), "just now"),
        (timedelta(seconds=59), "just now"),
        (timedelta(minutes=5), "5m ago"),
        (timedelta(hours=4), "4h ago"),
        (timedelta(hours=23, minutes=59), "23h ago"),
        (timedelta(days=1), "1 day ago"),
        (timedelta(days=2), "2 days ago"),
        (timedelta(days=6), "6 days ago"),
        (timedelta(days=7), "1 week ago"),
        (timedelta(days=21), "3 weeks ago"),
        (timedelta(days=60), "2 months ago"),
        (timedelta(days=800), "2 years ago"),
    ],
)
def test_timeago_boundaries(delta, expected):
    assert timeago(NOW - delta, now=NOW) == expected


def test_timeago_future_and_naive_utc():
    assert timeago(NOW + timedelta(hours=2), now=NOW) == "just now"
    naive = (NOW - timedelta(hours=4)).replace(tzinfo=None)
    assert timeago(naive, now=NOW) == "4h ago"


def test_date_renders_in_nairobi():
    late_utc = datetime(2026, 12, 1, 21, 30, tzinfo=timezone.utc)
    assert date(late_utc) == "02 Dec 2026"
    assert date(late_utc, "%H:%M") == "00:30"
    # Naive datetimes are treated as UTC.
    assert date(late_utc.replace(tzinfo=None)) == "02 Dec 2026"
    assert date(None) == ""


def test_tile_is_stable_per_company():
    assert tile("Mara Structures") == tile("Mara Structures")
    assert tile("Mara Structures").startswith("--c1:#")
    assert tile(None).startswith("--c1:#")


def test_filters_registered_on_app(app):
    with app.app_context():
        out = render_template_string(
            "{{ m|money }}|{{ m|money(true) }}|{{ 'Wanjiru Kamau'|initials }}",
            m=Money(280000),
        )
    assert out == "KES 280,000|KES 280k|WK"


def test_url_helper_falls_back_to_pending_anchor(app):
    with app.test_request_context():
        out = render_template_string(
            "{{ url('home.index') }}|{{ url('future.page', slug='x') }}"
        )
    assert out == "/|#pending-future.page"
