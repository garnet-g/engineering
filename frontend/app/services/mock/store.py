from typing import Any, Callable

_loaders: list[Callable[["Store"], None]] = []


def register_loader(fn: Callable[["Store"], None]) -> Callable[["Store"], None]:
    """Register a fixture loader `fn(store)`; run on every Store.reset()."""
    _loaders.append(fn)
    return fn


class Store:
    """In-memory state shared by all mock services (one per process)."""

    def __init__(self) -> None:
        self.data: dict[str, Any] = {}

    def reset(self) -> None:
        self.data.clear()
        for loader in _loaders:
            loader(self)
