import os


class Config:
    SECRET_KEY = os.environ.get("SECRET_KEY")
    SERVICES = "mock"
    MOCK = True
    WTF_CSRF_ENABLED = True
    WTF_CSRF_TIME_LIMIT = None  # the token lives as long as the session
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = "Lax"
    SITE_NAME = "Engineers Co"
    # Mock host only: shared password for the demo accounts (None = fixture default).
    DEMO_PASSWORD = os.environ.get("DEMO_PASSWORD")
