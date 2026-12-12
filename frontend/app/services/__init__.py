from flask import Flask, current_app

from contracts.services import Services


def init_services(app: Flask) -> None:
    if app.config.get("SERVICES") == "real":
        if "services" not in app.extensions:
            raise RuntimeError("real services not configured")
        return
    from app.services.mock import build_mock_services

    app.extensions["services"] = build_mock_services()


def get_services() -> Services:
    return current_app.extensions["services"]
