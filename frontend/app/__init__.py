import os

from flask import Flask, render_template
from flask_login import current_user

from app.config import Config
from app.extensions import csrf, login_manager


def create_app(config: dict | None = None) -> Flask:
    app = Flask(__name__)
    app.config.from_object(Config)
    if config:
        app.config.update(config)
    # Secure cookies whenever we are not running against mocks, unless overridden.
    if not (config and "SESSION_COOKIE_SECURE" in config):
        app.config["SESSION_COOKIE_SECURE"] = not app.config["MOCK"]

    if not app.config.get("SECRET_KEY"):
        # Re-read at call time so the environment can change after import.
        app.config["SECRET_KEY"] = os.environ.get("SECRET_KEY")
    if not app.config["SECRET_KEY"]:
        if app.config["MOCK"] or app.config.get("TESTING"):
            app.config["SECRET_KEY"] = os.urandom(32)
        else:
            raise RuntimeError("SECRET_KEY must be set")

    csrf.init_app(app)
    # Our context processor (app.context) provides current_user to templates.
    login_manager.init_app(app, add_context_processor=False)

    from app.filters import register_filters

    register_filters(app)

    from app.context import register_context

    register_context(app)

    from app.services import init_services

    init_services(app)

    _register_error_handlers(app)

    from app.blueprints.home.routes import bp as home_bp

    app.register_blueprint(home_bp)

    from app.blueprints.jobs.routes import bp as jobs_bp

    app.register_blueprint(jobs_bp)

    if app.config["MOCK"]:
        from app.blueprints.dev import bp as dev_bp

        app.register_blueprint(dev_bp)
    return app


def _register_error_handlers(app: Flask) -> None:
    from flask_wtf.csrf import CSRFError

    from app.guards import csrf_failed, role_dashboard_url

    app.register_error_handler(CSRFError, csrf_failed)

    @app.errorhandler(403)
    def forbidden(error):
        back = role_dashboard_url(current_user.role if current_user.is_authenticated else None)
        # Only a message passed to abort(403, description=...) is shown; not werkzeug's default.
        message = vars(error).get("description")
        return render_template("errors/403.html", message=message, back_url=back), 403
