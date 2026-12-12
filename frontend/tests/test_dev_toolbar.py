import pytest
from flask_login import current_user

from app import create_app
from app.services import get_services
from app.services.mock import scenarios
from app.services.mock.fixtures.users import DEMO_ACCOUNTS


def test_dev_index_lists_demo_accounts_and_scenarios(client):
    body = client.get("/_dev").get_data(as_text=True)
    for key, account in DEMO_ACCOUNTS.items():
        assert f'value="{key}"' in body
        assert account.email in body
    for flag in scenarios.FLAGS:
        assert f'value="{flag}"' in body


@pytest.mark.parametrize(
    "account, role, company_role",
    [("engineer", "engineer", None), ("employer", "employer", "owner"),
     ("employer_viewer", "employer", "viewer"), ("admin", "admin", None)],
)
def test_dev_switch_sets_current_user_role(client, account, role, company_role):
    with client:
        resp = client.post("/_dev/switch", data={"account": account})
        assert resp.status_code == 302
        assert resp.headers["Location"] == "/_dev"
        client.get("/_dev")
        assert current_user.is_authenticated
        assert current_user.role == role
        assert current_user.company_role == company_role
        assert current_user.name == DEMO_ACCOUNTS[account].user.name


def test_admin_demo_account_has_every_permission(client):
    with client:
        client.post("/_dev/switch", data={"account": "admin"})
        client.get("/_dev")
        assert sorted(current_user.permissions) == sorted(["verify", "moderate", "users", "content", "audit"])


def test_dev_switch_rotates_session(client):
    with client.session_transaction() as sess:
        sess["planted"] = "attacker-value"
    client.post("/_dev/switch", data={"account": "engineer"})
    with client.session_transaction() as sess:
        assert "planted" not in sess
        assert sess["_user_id"] == DEMO_ACCOUNTS["engineer"].user.id


def test_dev_switch_to_anonymous_signs_out(client, login_as):
    login_as("engineer")
    with client:
        client.post("/_dev/switch", data={"account": "anonymous"})
        client.get("/_dev")
        assert not current_user.is_authenticated
        assert current_user.role is None


def test_dev_switch_unknown_account_is_rejected(client):
    assert client.post("/_dev/switch", data={"account": "root"}).status_code == 400


def test_header_reflects_each_account(client, login_as):
    for key, account in DEMO_ACCOUNTS.items():
        login_as(key)
        body = client.get("/_dev").get_data(as_text=True)
        assert f"Account menu for {account.user.name}" in body


def test_nav_labels_differ_by_role(client, login_as):
    engineer = login_as("engineer").get("/_dev").get_data(as_text=True)
    employer = login_as("employer").get("/_dev").get_data(as_text=True)
    assert "<span>Alerts</span>" in engineer and "<span>Alerts</span>" not in employer
    assert "<span>Candidates</span>" in employer and "<span>Candidates</span>" not in engineer


def test_scenario_cookie_sets_flags(client):
    resp = client.post("/_dev/scenario", data={"flag": ["email_unverified", "empty_lists", "bogus"]})
    assert resp.status_code == 302
    cookie = client.get_cookie("dev_scenario")
    assert cookie is not None and cookie.http_only
    with client:
        client.get("/_dev")
        assert scenarios.flags() == frozenset({"email_unverified", "empty_lists"})


def test_scenario_flags_ignore_unknown_cookie_values(client):
    client.set_cookie("dev_scenario", "twofa,<script>,rate_limited,,")
    with client:
        client.get("/_dev")
        assert scenarios.flags() == frozenset({"twofa", "rate_limited"})


def test_scenario_cleared_when_no_flags(client):
    client.post("/_dev/scenario", data={"flag": ["twofa"]})
    client.post("/_dev/scenario", data={})
    assert client.get_cookie("dev_scenario") is None


def test_scenario_flags_exposed_to_templates(client):
    client.set_cookie("dev_scenario", "profile_low")
    body = client.get("/_dev").get_data(as_text=True)
    assert 'value="profile_low" checked' in body


def test_email_unverified_scenario_changes_current_user(client, login_as):
    login_as("engineer")
    client.set_cookie("dev_scenario", "email_unverified,phone_unverified")
    with client:
        client.get("/_dev")
        assert current_user.email_verified is False
        assert current_user.phone_verified is False


def test_server_error_scenario_breaks_pages_but_not_dev(client):
    client.set_cookie("dev_scenario", "server_error")
    assert client.get("/").status_code == 500
    assert client.get("/_dev").status_code == 200


def test_reset_restores_fixtures(client, app):
    with app.app_context():
        store = get_services().store
        store.data["users"].clear()
    assert client.post("/_dev/reset").status_code == 302
    with app.app_context():
        assert DEMO_ACCOUNTS["engineer"].user.id in get_services().store.data["users"]


def test_dev_state_changes_require_post(client):
    for path in ("/_dev/switch", "/_dev/scenario", "/_dev/reset"):
        assert client.get(path).status_code == 405


def test_dev_posts_require_csrf_token():
    import re

    app = create_app({"TESTING": True})
    client = app.test_client()
    # Anonymous without a token: treated like an expired session, nothing changes.
    for path in ("/_dev/switch", "/_dev/scenario", "/_dev/reset"):
        resp = client.post(path, data={"account": "admin", "flag": "server_error"})
        assert resp.status_code == 302 and resp.headers["Location"].startswith("/login?")
    assert client.get_cookie("dev_scenario") is None
    with client.session_transaction() as sess:
        assert "_user_id" not in sess
    # Signed in without a token: 400, still nothing changes.
    token = re.search(r'name="csrf_token" value="([^"]+)"', client.get("/_dev").get_data(as_text=True)).group(1)
    client.post("/_dev/switch", data={"account": "engineer", "csrf_token": token})
    for path in ("/_dev/switch", "/_dev/scenario", "/_dev/reset"):
        assert client.post(path, data={"account": "admin", "flag": "server_error"}).status_code == 400
    assert client.get_cookie("dev_scenario") is None
    with client.session_transaction() as sess:
        assert sess["_user_id"] == DEMO_ACCOUNTS["engineer"].user.id


def test_dev_routes_absent_when_not_mock():
    app = create_app({"TESTING": True, "MOCK": False, "SECRET_KEY": "x", "WTF_CSRF_ENABLED": False})
    client = app.test_client()
    assert client.get("/_dev").status_code == 404
    assert client.post("/_dev/switch", data={"account": "admin"}).status_code == 404
    client.set_cookie("dev_scenario", "server_error")
    assert client.get("/").status_code == 200
    with client:
        client.get("/")
        assert scenarios.flags() == frozenset()
