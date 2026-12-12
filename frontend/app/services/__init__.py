from flask import Flask, current_app

from contracts.services import Services


def init_services(app: Flask) -> None:
    if app.config.get("SERVICES") == "real":
        if "services" not in app.extensions:
            raise RuntimeError("real services not configured")
        return
    from app.services.mock import build_mock_services
    from app.services.mock.fixtures.users import DEMO_PASSWORD

    # The shared demo password is a dev-only constant: never enabled without MOCK.
    demo_password = (app.config.get("DEMO_PASSWORD") or DEMO_PASSWORD) if app.config["MOCK"] else None
    app.extensions["services"] = build_mock_services(demo_password=demo_password)


def get_services() -> Services:
    return current_app.extensions["services"]
