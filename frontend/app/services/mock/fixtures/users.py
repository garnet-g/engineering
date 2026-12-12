"""Demo accounts for the mock host. They exist only when MOCK is on.

Every demo account signs in with ``DEMO_PASSWORD`` (override with the
``DEMO_PASSWORD`` config key or environment variable). The dev toolbar at
``/_dev`` lists them and switches between them without a password.
"""

from dataclasses import dataclass

from contracts.models import CompanyInfo, CurrentUser

# Dev-only shared password for every demo account. Never used when MOCK is off.
DEMO_PASSWORD = "engineers-demo"

MARA = CompanyInfo(id="c-mara", name="Mara Structures", verified=True, plan="growth")


@dataclass(frozen=True)
class DemoAccount:
    key: str
    label: str
    email: str
    phone: str
    user: CurrentUser
    twofa: bool = False


DEMO_ACCOUNTS: dict[str, DemoAccount] = {
    account.key: account
    for account in (
        DemoAccount(
            key="engineer",
            label="Engineer",
            email="wanjiru.kamau@example.com",
            phone="+254700000101",
            user=CurrentUser(
                id="u-eng-wanjiru", name="Wanjiru Kamau", initials="WK", avatar_url=None,
                role="engineer", email_verified=True, phone_verified=True, plan="free",
                unread_notifications=3, unread_messages=2,
            ),
        ),
        DemoAccount(
            key="employer",
            label="Employer owner",
            email="otieno.ochieng@example.com",
            phone="+254700000201",
            user=CurrentUser(
                id="u-emp-otieno", name="Otieno Ochieng", initials="OO", avatar_url=None,
                role="employer", email_verified=True, phone_verified=True,
                company=MARA, company_role="owner",
                unread_notifications=5, unread_messages=4,
            ),
        ),
        DemoAccount(
            key="employer_viewer",
            label="Employer viewer",
            email="achieng.atieno@example.com",
            phone="+254700000202",
            user=CurrentUser(
                id="u-emp-achieng", name="Achieng Atieno", initials="AA", avatar_url=None,
                role="employer", email_verified=True, phone_verified=True,
                company=MARA, company_role="viewer",
                unread_notifications=1, unread_messages=0,
            ),
        ),
        DemoAccount(
            key="admin",
            label="Admin",
            email="baraka.mwangi@example.com",
            phone="+254700000301",
            user=CurrentUser(
                id="u-adm-baraka", name="Baraka Mwangi", initials="BM", avatar_url=None,
                role="admin", email_verified=True, phone_verified=True,
                permissions=["verify", "moderate", "users", "content", "audit"],
            ),
            twofa=True,
        ),
    )
}
