from flask import Flask

from app.config import Config
from app.extensions import csrf


def create_app(config: dict | None = None) -> Flask:
    app = Flask(__name__)
    app.config.from_object(Config)
    if config:
        app.config.update(config)
    # Secure cookies whenever we are not running against mocks, unless overridden.
    if not (config and "SESSION_COOKIE_SECURE" in config):
        app.config["SESSION_COOKIE_SECURE"] = not app.config["MOCK"]

    csrf.init_app(app)

    from app.blueprints.home.routes import bp as home_bp

    app.register_blueprint(home_bp)
    return app
