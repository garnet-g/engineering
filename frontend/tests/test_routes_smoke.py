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
        for headers in ({}, {"HX-Request": "true"}):
            resp = client.get(path, headers=headers)
            status = resp.status_code
            if status not in ALLOWED:
                failures.append(f"{path} {headers} -> {status}")
            elif role is None and status == 302:
                if urlsplit(resp.headers["Location"]).path != "/login":
                    failures.append(f"{path} redirected anonymous to {resp.headers['Location']}")
            elif role is None and status == 401 and "HX-Redirect" not in resp.headers:
                failures.append(f"{path} 401 without HX-Redirect")
            elif role is not None and status in (302, 401) and \
                    urlsplit(resp.headers.get("Location", "")).path == "/login":
                failures.append(f"{path} sent signed-in {role} to /login")
    assert not failures, "\n".join(failures)
