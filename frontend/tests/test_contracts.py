import dataclasses

import pytest

from app import create_app
from app.services import get_services
from app.services.mock.store import Store, register_loader
from contracts.models import FormState, Page
from contracts.services import Services


def test_page_pages_math():
    assert Page(items=[], page=1, per_page=20, total=45).pages == 3
    assert Page(items=[], page=1, per_page=20, total=0).pages == 1
    middle = Page(items=[], page=2, per_page=20, total=45)
    assert middle.has_prev and middle.has_next
    first = Page(items=[], page=1, per_page=20, total=45)
    assert not first.has_prev and first.has_next
    last = Page(items=[], page=3, per_page=20, total=45)
    assert last.has_prev and not last.has_next


def test_formstate_error_returns_first_message_or_none():
    form = FormState(errors={"email": ["Required", "Invalid"]})
    assert form.error("email") == "Required"
    assert form.error("name") is None
    assert not form.ok
    assert not FormState(form_errors=["Bad"]).ok
    assert FormState().ok


def test_real_services_without_registration_raises():
    with pytest.raises(RuntimeError, match="real services not configured"):
        create_app({"TESTING": True, "SERVICES": "real"})


def test_get_services_returns_container_with_all_ten_services(app):
    with app.app_context():
        services = get_services()
    assert isinstance(services, Services)
    names = [f.name for f in dataclasses.fields(Services) if f.name != "store"]
    assert names == [
        "auth", "jobs", "applications", "profiles", "employers",
        "messaging", "notifications", "uploads", "plans", "admin",
    ]
    assert all(getattr(services, n) is not None for n in names)
    assert services.store is not None


def test_store_reset_reloads_registered_loaders():
    store = Store()

    @register_loader
    def load_probe(s):
        s.data["probe"] = ["seed"]

    try:
        store.reset()
        assert store.data["probe"] == ["seed"]
        store.data["probe"].append("changed")
        store.data["extra"] = 1
        store.reset()
        assert store.data["probe"] == ["seed"]
        assert "extra" not in store.data
    finally:
        from app.services.mock import store as store_module

        store_module._loaders.remove(load_probe)
