"""Fictional employers for the mock host. Any likeness to a real company is accidental."""

from contracts.models import CompanyRef

COMPANIES: dict[str, CompanyRef] = {
    c.slug: c
    for c in (
        CompanyRef(name="Mara Structures", slug="mara-structures", verified=True),
        CompanyRef(name="Savanna Grid", slug="savanna-grid", verified=True),
        CompanyRef(name="Nyota Labs", slug="nyota-labs", verified=True),
        CompanyRef(name="Kilele Construction", slug="kilele-construction", verified=True),
        CompanyRef(name="Tembo Rail", slug="tembo-rail", verified=True),
        # Not yet verified: shows "Verification pending" instead of the badge.
        CompanyRef(name="Maji Works", slug="maji-works", verified=False),
        CompanyRef(name="Jua Energy", slug="jua-energy", verified=True),
        CompanyRef(name="Pwani Marine", slug="pwani-marine", verified=True),
    )
}

# One line about each employer, used in job descriptions.
ABOUT: dict[str, str] = {
    "mara-structures": "Mara Structures is a structural and building services consultancy working on offices, schools and hospitals.",
    "savanna-grid": "Savanna Grid designs and builds transmission and distribution networks for utilities and industry.",
    "nyota-labs": "Nyota Labs builds software for engineering firms, utilities and field teams.",
    "kilele-construction": "Kilele Construction is a contractor delivering roads, drainage and ground works.",
    "tembo-rail": "Tembo Rail maintains locomotives, rolling stock and signalling for freight and passenger lines.",
    "maji-works": "Maji Works designs and runs water supply and treatment schemes for counties and towns.",
    "jua-energy": "Jua Energy installs solar, storage and mini-grid systems for homes, farms and businesses.",
    "pwani-marine": "Pwani Marine repairs and maintains vessels and port equipment on the coast.",
}
