from app.services.mock.store import Store


class MockJobService:
    def __init__(self, store: Store) -> None:
        self.store = store
