from contracts.services import Services

from app.services.mock.admin import MockAdminService
from app.services.mock.applications import MockApplicationService
from app.services.mock.auth import MockAuthService
from app.services.mock.employers import MockEmployerService
from app.services.mock.jobs import MockJobService
from app.services.mock.messaging import MockMessagingService
from app.services.mock.notifications import MockNotificationService
from app.services.mock.plans import MockPlanService
from app.services.mock.profiles import MockProfileService
from app.services.mock.store import Store
from app.services.mock.uploads import MockUploadService


def build_mock_services() -> Services:
    store = Store()
    store.reset()
    return Services(
        auth=MockAuthService(store),
        jobs=MockJobService(store),
        applications=MockApplicationService(store),
        profiles=MockProfileService(store),
        employers=MockEmployerService(store),
        messaging=MockMessagingService(store),
        notifications=MockNotificationService(store),
        uploads=MockUploadService(store),
        plans=MockPlanService(store),
        admin=MockAdminService(store),
        store=store,
    )
