"""Dev toolbar (mock host only): switch demo account, toggle scenarios, reset data.

State changes are POST and covered by the app-wide CSRF protection.
"""

from flask import abort, current_app, flash, redirect, render_template, request, session, url_for
from flask_login import login_user, logout_user

from app.blueprints.dev import bp
from app.extensions import SessionUser
from app.services import get_services
from app.services.mock import scenarios
from app.services.mock.fixtures.users import DEMO_ACCOUNTS, DEMO_PASSWORD

ANONYMOUS = "anonymous"


@bp.before_app_request
def force_server_error():
    """The ``server_error`` scenario breaks every page except the toolbar and static files."""
    if "server_error" in scenarios.flags() and request.blueprint != "dev" and request.endpoint != "static":
        abort(500)


@bp.get("/_dev")
def index():
    return render_template(
        "dev/index.html",
        accounts=DEMO_ACCOUNTS.values(),
        flags=scenarios.FLAGS,
        demo_password=current_app.config.get("DEMO_PASSWORD") or DEMO_PASSWORD,
    )


@bp.post("/_dev/switch")
def switch():
    key = request.form.get("account", "")
    if key != ANONYMOUS and key not in DEMO_ACCOUNTS:
        abort(400)
    logout_user()
    session.clear()  # new session on every sign-in: nothing carries over
    if key != ANONYMOUS:
        user = get_services().auth.get_user(DEMO_ACCOUNTS[key].user.id)
        if user is None:  # fixtures wiped without a reset
            abort(409)
        login_user(SessionUser.wrap(user))
    return redirect(url_for("dev.index"))


@bp.post("/_dev/scenario")
def scenario():
    active = scenarios.parse(",".join(request.form.getlist("flag")))
    resp = redirect(url_for("dev.index"))
    if active:
        resp.set_cookie(scenarios.COOKIE, scenarios.serialise(active), httponly=True, samesite="Lax",
                        secure=current_app.config["SESSION_COOKIE_SECURE"])
    else:
        resp.delete_cookie(scenarios.COOKIE)
    return resp


@bp.post("/_dev/reset")
def reset():
    get_services().store.reset()
    flash("Mock data restored from the fixtures.", "success")
    return redirect(url_for("dev.index"))
