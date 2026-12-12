import os
import subprocess
import sys

import pytest
from pathlib import Path

from app import create_app

ROOT = Path(__file__).resolve().parent.parent
STATIC = ROOT / "app" / "static"


def test_root_serves_base_layout(client):
    resp = client.get("/")
    assert resp.status_code == 200
    body = resp.get_data(as_text=True)
    assert '<html lang="en">' in body
    assert "/static/css/app.css" in body


def test_session_cookie_flags():
    app = create_app({"TESTING": True})
    assert app.config["SESSION_COOKIE_HTTPONLY"] is True
    assert app.config["SESSION_COOKIE_SAMESITE"] == "Lax"
    assert app.config["SESSION_COOKIE_SECURE"] is False
    prod = create_app({"TESTING": True, "MOCK": False, "SECRET_KEY": "x"})
    assert prod.config["SESSION_COOKIE_SECURE"] is True


def test_vendored_assets_exist():
    assert (STATIC / "js/vendor/htmx.min.js").stat().st_size > 1000
    assert (STATIC / "js/vendor/alpine.min.js").stat().st_size > 1000
    fonts = list((STATIC / "fonts").glob("*.woff2"))
    names = " ".join(f.name for f in fonts)
    assert "bricolage-grotesque" in names
    assert "dm-sans" in names


def test_budgets_script_passes():
    result = subprocess.run(
        [sys.executable, str(ROOT / "scripts" / "check_budgets.py")],
        capture_output=True, text=True, cwd=ROOT,
    )
    assert result.returncode == 0, result.stdout + result.stderr


def test_secret_key_random_in_mock_mode(monkeypatch):
    monkeypatch.delenv("SECRET_KEY", raising=False)
    a = create_app({"MOCK": True})
    b = create_app({"MOCK": True})
    assert a.config["SECRET_KEY"] and b.config["SECRET_KEY"]
    assert a.config["SECRET_KEY"] != b.config["SECRET_KEY"]


def test_missing_secret_key_raises_when_not_mock(monkeypatch):
    monkeypatch.delenv("SECRET_KEY", raising=False)
    with pytest.raises(RuntimeError, match="SECRET_KEY must be set"):
        create_app({"MOCK": False, "TESTING": False})


def test_secret_key_taken_from_environment(monkeypatch):
    monkeypatch.setenv("SECRET_KEY", "from-env")
    assert create_app({"MOCK": False}).config["SECRET_KEY"] == "from-env"


def test_budgets_script_fails_when_css_missing(tmp_path):
    (tmp_path / "js").mkdir()
    result = subprocess.run(
        [sys.executable, str(ROOT / "scripts" / "check_budgets.py")],
        capture_output=True, text=True, cwd=ROOT,
        env={**os.environ, "BUDGET_STATIC_DIR": str(tmp_path)},
    )
    assert result.returncode == 1
    assert "MISSING" in result.stdout
