import os


class Config:
    SECRET_KEY = os.environ.get("SECRET_KEY")
    SERVICES = "mock"
    MOCK = True
    WTF_CSRF_ENABLED = True
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = "Lax"
