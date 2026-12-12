from urllib.parse import parse_qs, urlsplit

import pytest

from app import create_app
from app.guards import (
    admin_permission,
    company_role_required,
    login_required,
    role_dashboard_url,
    role_required,
    safe_next,
    verified_email_required,
)

HOSTILE = [
    "//evil.com",
    "/\\evil.com",
    "https://evil.com",
    "http://evil.com/path",
    "javascript:alert(1)",
    "",
    None,
    " /jobs",
    "\t/jobs",
    "/jobs\r\nSet-Cookie: x=1",
    "/%0d%0aSet-Cookie:x",
    "/%2F%2Fevil.com",
    "/%5Cevil.com",
    "/jobs\\..\\evil",
    "/jobs\x00",
    "jobs",
    "evil.com",
    "/" + "a" * 3000,
    # C1 controls and Unicode line/paragraph separators, raw and encoded
    "/jobs\x85",
    "/jobs\x9bx",
    "/jobs x",
    "/jobs ",
    "/%C2%85jobs",
    "/%E2%80%A8jobs",
]


@pytest.mark.parametrize("value", HOSTILE)
def test_safe_next_rejects_external(value):
    assert safe_next(value, "/dashboard") == "/dashboard"


@pytest.mark.parametrize("value", ["/jobs?q=a", "/", "/me/applications", "/jobs?q=a&page=2#top",
                                   "/jobs?q=caf%C3%A9", "/jobs?q=a%20b"])
def test_safe_next_keeps_local_paths(value):
    assert safe_next(value, "/dashboard") == value


def test_role_dashboard_url_is_root_until_dashboards_exist():
    for role in ("engineer", "employer", "admin", "partner", None):
        assert role_dashboard_url(role) == "/"


@pytest.fixture
def guarded(app):
    """The real app plus throwaway routes behind each guard."""

    @app.get("/t/private")
    @login_required
    def t_private():
        return "private"

    @app.get("/t/employer")
    @role_required("employer")
    def t_employer():
        return "employer"

    @app.get("/t/owner")
    @company_role_required("owner")
    def t_owner():
        return "owner"

    @app.get("/t/verified")
    @verified_email_required
    def t_verified():
        return "verified"

    @app.get("/t/audit")
    @admin_permission("audit")
    def t_audit():
        return "audit"

    @app.post("/t/action")
    @login_required
    def t_action():
        return "done"

    return app


@pytest.fixture
def gclient(guarded):
    return guarded.test_client()


@pytest.fixture
def glogin(gclient):
    def _login(role):
        assert gclient.post("/_dev/switch", data={"account": role}).status_code == 302
        return gclient

    return _login


def _next_of(location: str) -> str:
    parts = urlsplit(location)
    assert parts.path == "/login"
    assert not parts.netloc
    return parse_qs(parts.query)["next"][0]


@pytest.mark.parametrize("path", ["/t/private", "/t/employer", "/t/owner", "/t/verified", "/t/audit"])
def test_anonymous_redirected_to_login_with_next(gclient, path):
    resp = gclient.get(path + "?q=a&b=2")
    assert resp.status_code == 302
    assert _next_of(resp.headers["Location"]) == path + "?q=a&b=2"


def test_anonymous_redirect_without_query_has_no_trailing_question_mark(gclient):
    resp = gclient.get("/t/private")
    assert resp.headers["Location"] == "/login?next=/t/private"
    assert gclient.get("/t/private?").headers["Location"] == "/login?next=/t/private"


def test_anonymous_redirect_keeps_question_mark_that_is_part_of_the_query(gclient):
    resp = gclient.get("/t/private?a?")
    assert _next_of(resp.headers["Location"]) == "/t/private?a?"


def test_wrong_role_gets_403_page(glogin):
    client = glogin("engineer")
    resp = client.get("/t/employer")
    assert resp.status_code == 403
    body = resp.get_data(as_text=True)
    assert "<html" in body and "access" in body.lower()
    assert "Wanjiru Kamau" in body  # rendered in the layout for the signed-in user


def test_signed_in_user_passes_matching_guard(glogin):
    client = glogin("employer")
    assert client.get("/t/employer").status_code == 200
    assert client.get("/t/owner").status_code == 200
    assert client.get("/t/private").status_code == 200


def test_company_role_guard(glogin):
    assert glogin("employer_viewer").get("/t/owner").status_code == 403


def test_company_role_guard_rejects_non_employers(glogin):
    assert glogin("admin").get("/t/owner").status_code == 403


def test_admin_permission_guard(glogin):
    client = glogin("admin")
    assert client.get("/t/audit").status_code == 200
    glogin("employer")
    assert client.get("/t/audit").status_code == 403


def test_verified_email_guard_follows_scenario(glogin):
    client = glogin("engineer")
    assert client.get("/t/verified").status_code == 200
    client.set_cookie("dev_scenario", "email_unverified")
    resp = client.get("/t/verified")
    assert resp.status_code == 403
    assert "Verify your email address to continue." in resp.get_data(as_text=True)


def test_htmx_unauthenticated_returns_401_with_hx_redirect(gclient):
    resp = gclient.get(
        "/t/private",
        headers={"HX-Request": "true", "HX-Current-URL": "http://localhost/jobs?q=civil"},
    )
    assert resp.status_code == 401
    assert "Location" not in resp.headers
    assert _next_of(resp.headers["HX-Redirect"]) == "/jobs?q=civil"
    assert resp.get_data(as_text=True) == ""


def test_htmx_post_unauthenticated_uses_current_page_not_action(gclient):
    resp = gclient.post(
        "/t/action",
        headers={"HX-Request": "true", "HX-Current-URL": "http://localhost/me/alerts"},
    )
    assert resp.status_code == 401
    assert _next_of(resp.headers["HX-Redirect"]) == "/me/alerts"


@pytest.mark.parametrize(
    "current",
    ["https://evil.com/jobs", "//evil.com", "javascript:alert(1)", "http://localhost//evil.com", ""],
)
def test_htmx_hostile_current_url_falls_back(gclient, current):
    resp = gclient.get("/t/private", headers={"HX-Request": "true", "HX-Current-URL": current})
    assert resp.status_code == 401
    nxt = _next_of(resp.headers["HX-Redirect"])
    assert nxt in ("/", "/t/private")


def test_htmx_wrong_role_gets_403_not_redirect(glogin):
    resp = glogin("engineer").get("/t/employer", headers={"HX-Request": "true"})
    assert resp.status_code == 403
    assert "HX-Redirect" not in resp.headers


def test_plain_post_unauthenticated_uses_same_site_referrer(gclient):
    resp = gclient.post("/t/action", headers={"Referer": "http://localhost/jobs/x"})
    assert resp.status_code == 302
    assert _next_of(resp.headers["Location"]) == "/jobs/x"
    resp = gclient.post("/t/action", headers={"Referer": "https://evil.com/x"})
    assert _next_of(resp.headers["Location"]) == "/"


@pytest.fixture
def csrf_client():
    """CSRF protection on, as in production, plus a guarded POST route."""
    app = create_app({"TESTING": True, "WTF_CSRF_ENABLED": True})

    @app.post("/t/action")
    @login_required
    def t_action():
        return "done"

    return app.test_client()


def _csrf_token(client) -> str:
    import re

    html = client.get("/_dev").get_data(as_text=True)
    return re.search(r'name="csrf_token" value="([^"]+)"', html).group(1)


def test_csrf_token_lives_as_long_as_the_session(app):
    assert app.config["WTF_CSRF_TIME_LIMIT"] is None


def test_expired_session_htmx_post_gets_401_with_hx_redirect(csrf_client):
    # No session cookie at all: CSRF fails before the guard runs.
    resp = csrf_client.post(
        "/t/action",
        headers={"HX-Request": "true", "HX-Current-URL": "http://localhost/me/alerts?tab=sms"},
    )
    assert resp.status_code == 401
    assert _next_of(resp.headers["HX-Redirect"]) == "/me/alerts?tab=sms"
    assert "Location" not in resp.headers


def test_expired_session_htmx_post_to_unguarded_route_also_redirects(csrf_client):
    resp = csrf_client.post("/_dev/reset", headers={"HX-Request": "true",
                                                    "HX-Current-URL": "http://localhost/_dev"})
    assert resp.status_code == 401
    assert _next_of(resp.headers["HX-Redirect"]) == "/_dev"


def test_expired_session_plain_post_redirects_to_login(csrf_client):
    resp = csrf_client.post("/t/action", headers={"Referer": "http://localhost/jobs/x"})
    assert resp.status_code == 302
    assert _next_of(resp.headers["Location"]) == "/jobs/x"


def test_signed_in_post_without_token_is_400_not_redirect(csrf_client):
    token = _csrf_token(csrf_client)
    assert csrf_client.post("/_dev/switch", data={"account": "engineer", "csrf_token": token}).status_code == 302
    resp = csrf_client.post("/t/action", data={})
    assert resp.status_code == 400
    assert "Location" not in resp.headers and "HX-Redirect" not in resp.headers
    body = resp.get_data(as_text=True)
    assert "<html" in body and "reload the page" in body.lower()
    # with the token it goes through
    token = _csrf_token(csrf_client)
    assert csrf_client.post("/t/action", data={"csrf_token": token}).status_code == 200


@pytest.mark.parametrize("current", ["https://evil.com/x", "//evil.com", "http://evil.com@localhost.evil.com/",
                                     "javascript:alert(1)", "http://localhost/\\evil.com"])
def test_csrf_failure_never_redirects_off_site(csrf_client, current):
    resp = csrf_client.post("/t/action", headers={"HX-Request": "true", "HX-Current-URL": current})
    assert resp.status_code == 401
    target = resp.headers["HX-Redirect"]
    assert "evil" not in target
    assert _next_of(target).startswith("/") and not _next_of(target).startswith("//")


def test_guards_work_when_mock_is_off():
    app = create_app({"TESTING": True, "MOCK": False, "SECRET_KEY": "x", "WTF_CSRF_ENABLED": False})

    @app.get("/t/private")
    @login_required
    def t_private():
        return "private"

    resp = app.test_client().get("/t/private")
    assert resp.status_code == 302
    assert resp.headers["Location"] == "/login?next=/t/private"
