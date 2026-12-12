from app.services.mock.store import Store


class MockEmployerService:
    def __init__(self, store: Store) -> None:
        self.store = store
