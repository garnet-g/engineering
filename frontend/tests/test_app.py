import subprocess
import sys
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
    prod = create_app({"TESTING": True, "MOCK": False})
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
