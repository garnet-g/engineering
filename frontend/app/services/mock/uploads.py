from app.services.mock.store import Store


class MockUploadService:
    def __init__(self, store: Store) -> None:
        self.store = store
