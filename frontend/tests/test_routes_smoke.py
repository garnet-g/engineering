"""Route smoke harness: every endpoint is accounted for, and no page 500s."""

from urllib.parse import urlsplit

import pytest
from flask import url_for

from app import create_app
from tests.manifest import EXEMPT, MANIFEST, ROLES, Case

# Statuses a GET may legitimately return to someone. Anything else (500s
# above all) is a failure.
ALLOWED = {200, 302, 401, 403, 404, 405, 410}


def _app():
    # Turn errors into 500 responses so the walk reports every broken route at once.
    return create_app({"TESTING": True, "WTF_CSRF_ENABLED": False, "PROPAGATE_EXCEPTIONS": False})


def test_every_endpoint_is_in_manifest_or_exempt():
    app = _app()
    registered = {rule.endpoint for rule in app.url_map.iter_rules()}
    listed = {case.endpoint for case in MANIFEST}
    missing = registered - listed - EXEMPT
    assert not missing, f"add these endpoints to tests/manifest.py: {sorted(missing)}"
    stale = (listed | EXEMPT) - registered
    assert not stale, f"manifest names endpoints that do not exist: {sorted(stale)}"


def _client_as(app, role):
    client = app.test_client()
    if role:
        assert client.post("/_dev/switch", data={"account": role}).status_code == 302
    return client


@pytest.fixture(scope="module")
def smoke_app():
    return _app()


@pytest.mark.parametrize("case", MANIFEST, ids=lambda c: f"{c.endpoint}[{c.role or 'anon'}]")
def test_manifest_case(smoke_app, case: Case):
    with smoke_app.test_request_context():
        path = url_for(case.endpoint, **case.params)
    resp = _client_as(smoke_app, case.role).get(path)
    assert resp.status_code == case.status, f"GET {path} as {case.role or 'anonymous'}"
    if resp.status_code == 302 and case.role is None:
        assert urlsplit(resp.headers["Location"]).path == "/login"


def _walkable(app):
    """GET rules with no required arguments, or with sample params in the manifest."""
    samples = {c.endpoint: c.params for c in MANIFEST if c.params}
    for rule in app.url_map.iter_rules():
        if rule.endpoint in EXEMPT or "GET" not in (rule.methods or ()):
            continue
        if rule.arguments - set(rule.defaults or ()):
            if rule.endpoint not in samples:
                continue
            yield rule.endpoint, samples[rule.endpoint]
        else:
            yield rule.endpoint, {}


@pytest.mark.parametrize("role", ROLES, ids=lambda r: r or "anon")
def test_walk_every_get_route(smoke_app, role):
    client = _client_as(smoke_app, role)
    failures = []
    for endpoint, params in _walkable(smoke_app):
        with smoke_app.test_request_context():
            path = url_for(endpoint, **params)
        for htmx in (False, True):
            failures += _check(path, role, htmx, client.get(path, headers={"HX-Request": "true"} if htmx else {}))
    assert not failures, "\n".join(failures)


def _login_path(url: str | None) -> bool:
    return urlsplit(url or "").path == "/login"


def _check(path, role, htmx, resp) -> list[str]:
    """Problems with one response, given who asked and whether it was HTMX."""
    status, where = resp.status_code, f"{path} ({'htmx' if htmx else 'page'}, {role or 'anonymous'})"
    if status not in ALLOWED:
        return [f"{where} -> {status}"]
    location, hx_redirect = resp.headers.get("Location"), resp.headers.get("HX-Redirect")
    if role is None and htmx:
        # A guard hit on an HTMX request must be 401 + HX-Redirect, never a 302
        # (htmx would follow it and inject the login page into a fragment).
        if status == 302:
            return [f"{where} answered 302 to an HTMX request"]
        if status == 401 and not _login_path(hx_redirect):
            return [f"{where} 401 without HX-Redirect to /login: {hx_redirect!r}"]
    elif role is None:
        if status == 302 and not _login_path(location):
            return [f"{where} redirected to {location}"]
        if status == 401:
            return [f"{where} answered 401 to a plain request"]
    elif _login_path(location) or _login_path(hx_redirect) or status == 401:
        return [f"{where} sent a signed-in user to /login"]
    return []
