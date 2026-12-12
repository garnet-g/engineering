import pytest

from app import create_app


@pytest.fixture
def app():
    return create_app({"TESTING": True, "WTF_CSRF_ENABLED": False})


@pytest.fixture
def client(app):
    return app.test_client()


@pytest.fixture
def login_as(client):
    """Sign in a demo account on `client`: login_as("engineer" | "employer" |
    "employer_viewer" | "admin"). Uses the dev toolbar, like a developer would."""

    def _login(role: str):
        resp = client.post("/_dev/switch", data={"account": role})
        assert resp.status_code == 302, f"could not sign in as {role!r}"
        return client

    return _login
