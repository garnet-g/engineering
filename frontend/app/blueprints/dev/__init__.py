"""Dev-only pages (styleguide and the dev toolbar). Registered only when MOCK is on."""

from flask import Blueprint

bp = Blueprint("dev", __name__)

from app.blueprints.dev import routes, toolbar  # noqa: E402,F401  (attach routes to bp)
