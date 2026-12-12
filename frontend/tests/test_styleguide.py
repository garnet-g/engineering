import re

from app import create_app

MACROS = [
    # ui.html
    "button", "badge", "verified_badge", "status_pill", "avatar", "empty_state",
    "tabs", "modal", "flash_messages", "icon",
    # forms.html
    "field", "select", "checkbox", "file_upload", "stepper",
    # cards.html
    "job_card", "company_card", "engineer_card", "pagination",
    # seo.html
    "jobposting_jsonld",
]


def test_styleguide_renders_every_macro(client):
    resp = client.get("/styleguide")
    assert resp.status_code == 200
    body = resp.get_data(as_text=True)
    headings = set(re.findall(r"<h2[^>]*>\s*<code>([a-z_]+)</code>", body))
    missing = [m for m in MACROS if m not in headings]
    assert not missing, f"macros without a heading: {missing}"


def test_styleguide_shows_states(client):
    body = client.get("/styleguide").get_data(as_text=True)
    assert re.search(r"<(button|input|select)\b[^>]*\sdisabled[\s>]", body)
    assert 'aria-invalid="true"' in body  # field error state
    assert 'data-upload-kind="cv"' in body
    assert "application/ld+json" in body


def test_styleguide_404_when_not_mock():
    app = create_app({"TESTING": True, "MOCK": False, "SECRET_KEY": "x"})
    assert app.test_client().get("/styleguide").status_code == 404


def _user(role, **extra):
    from types import SimpleNamespace

    return SimpleNamespace(
        is_authenticated=True, name="Wanjiru Kamau", initials="WK", avatar_url=None,
        role=role, unread_notifications=3, unread_messages=2, permissions=[], **extra,
    )


def _render(app, layout, user=None):
    from flask import render_template_string

    source = '{% extends "layouts/' + layout + '.html" %}{% block content %}<p>body</p>{% endblock %}'
    with app.test_request_context("/"):
        ctx = {"current_user": user} if user is not None else {}
        return render_template_string(source, **ctx)


def test_layouts_render_for_anonymous_without_current_user(app):
    for layout in ("public", "auth", "app", "adm"):
        html = _render(app, layout)
        assert "<p>body</p>" in html
        assert 'id="main"' in html


def test_app_shell_nav_follows_role(app):
    engineer = _render(app, "app", _user("engineer"))
    for label in ("Home", "Jobs", "Saved", "Applications", "Messages", "Alerts", "Settings"):
        assert f"<span>{label}</span>" in engineer
    assert "Notifications, 3 unread" in engineer
    assert "Candidates" not in engineer

    employer = _render(app, "app", _user("employer"))
    for label in ("Dashboard", "Jobs", "Candidates", "Messages", "Team", "Company", "Settings"):
        assert f"<span>{label}</span>" in employer
    assert "<span>Alerts</span>" not in employer

    admin = _render(app, "adm", _user("admin", ))
    assert "Mock data" in admin
    assert "<span>Dashboard</span>" in admin
    assert "<span>Audit log</span>" not in admin  # no permissions granted


def test_public_header_shows_avatar_when_signed_in(app):
    html = _render(app, "public", _user("engineer"))
    assert "Log in" not in html
    assert 'aria-label="Wanjiru Kamau">WK<' in html


def test_public_header_for_anonymous(client):
    body = client.get("/styleguide").get_data(as_text=True)
    assert "Skip to main content" in body
    assert "Browse jobs" in body
    assert "For employers" in body
    assert "Post a job" in body
    assert "Log in" in body
    for tab in ("Explore", "Saved", "Messages", "Profile"):
        assert tab in body
