class Config:
    SECRET_KEY = "dev-only-change-me"
    SERVICES = "mock"
    MOCK = True
    WTF_CSRF_ENABLED = True
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = "Lax"
