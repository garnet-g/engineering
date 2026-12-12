"""Values every template can read: ``current_user``, ``scenario_flags``, ``SITE_NAME``."""

from flask import Flask, current_app, has_request_context
from flask_login import current_user

from app.services.mock import scenarios


def template_context() -> dict:
    user = current_user._get_current_object() if has_request_context() else None
    return {
        "current_user": user,
        "scenario_flags": scenarios.flags(),
        "SITE_NAME": current_app.config["SITE_NAME"],
    }


def register_context(app: Flask) -> None:
    app.context_processor(template_context)
