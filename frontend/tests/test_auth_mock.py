import pytest

from app.services.mock.auth import MAX_FAILURES, MockAuthService
from app.services.mock.fixtures.users import DEMO_ACCOUNTS, DEMO_PASSWORD
from app.services.mock.store import Store
from contracts.models import CurrentUser


@pytest.fixture
def auth():
    store = Store()
    store.reset()
    return MockAuthService(store, demo_password=DEMO_PASSWORD)


def test_demo_accounts_cover_the_four_roles():
    assert set(DEMO_ACCOUNTS) == {"engineer", "employer", "employer_viewer", "admin"}
    employers = {"Mara Structures", "Savanna Grid", "Nyota Labs", "Kilele Construction",
                 "Tembo Rail", "Maji Works", "Jua Energy", "Pwani Marine"}
    for account in DEMO_ACCOUNTS.values():
        if account.user.company:
            assert account.user.company.name in employers
        assert account.email.endswith("@example.com")


def test_authenticate_ok_by_email_or_phone(auth):
    eng = DEMO_ACCOUNTS["engineer"]
    result = auth.authenticate(eng.email.upper(), DEMO_PASSWORD)
    assert (result.status, result.user_id) == ("ok", eng.user.id)
    assert auth.authenticate(eng.phone, DEMO_PASSWORD).status == "ok"


def test_authenticate_admin_needs_2fa(auth):
    result = auth.authenticate(DEMO_ACCOUNTS["admin"].email, DEMO_PASSWORD)
    assert result.status == "needs_2fa"
    assert result.user_id == DEMO_ACCOUNTS["admin"].user.id


@pytest.mark.parametrize("identifier, password", [
    ("nobody@example.com", DEMO_PASSWORD), (DEMO_ACCOUNTS["engineer"].email, "wrong"),
    (DEMO_ACCOUNTS["engineer"].email, ""), ("", ""),
])
def test_authenticate_invalid_is_generic(auth, identifier, password):
    result = auth.authenticate(identifier, password)
    assert result.status == "invalid"
    assert result.user_id is None


def test_authenticate_rate_limited_after_repeated_failures(auth):
    email = DEMO_ACCOUNTS["engineer"].email
    for _ in range(MAX_FAILURES):
        assert auth.authenticate(email, "wrong").status == "invalid"
    result = auth.authenticate(email, DEMO_PASSWORD)
    assert result.status == "rate_limited"
    assert result.user_id is None
    assert result.retry_after and result.retry_after > 0


def test_no_demo_password_means_nobody_signs_in():
    store = Store()
    store.reset()
    auth = MockAuthService(store, demo_password=None)
    assert auth.authenticate(DEMO_ACCOUNTS["engineer"].email, DEMO_PASSWORD).status == "invalid"
    assert auth.authenticate(DEMO_ACCOUNTS["engineer"].email, "").status == "invalid"


def test_get_user_returns_copy(auth):
    user = auth.get_user(DEMO_ACCOUNTS["employer"].user.id)
    assert isinstance(user, CurrentUser)
    assert user.company.name == "Mara Structures"
    user.name = "changed"
    assert auth.get_user(DEMO_ACCOUNTS["employer"].user.id).name != "changed"


def test_get_user_unknown_returns_none(auth):
    assert auth.get_user("nope") is None
    assert auth.get_user("") is None
