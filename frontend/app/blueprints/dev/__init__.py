"""Dev-only pages (styleguide, later the role toolbar). Registered only when MOCK is on."""

from flask import Blueprint

bp = Blueprint("dev", __name__)

from app.blueprints.dev import routes  # noqa: E402,F401  (attach routes to bp)
