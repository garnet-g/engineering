from app.services.mock.store import Store


class MockAdminService:
    def __init__(self, store: Store) -> None:
        self.store = store
