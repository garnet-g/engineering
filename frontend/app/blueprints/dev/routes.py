from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

from flask import render_template

from app.blueprints.dev import bp
from contracts.models import FormState, Page


def _sample_jobs() -> list[SimpleNamespace]:
    now = datetime.now(timezone.utc)

    def company(name, slug, verified):
        return SimpleNamespace(name=name, slug=slug, logo=None, verified=verified)

    return [
        SimpleNamespace(
            id="j1", slug="senior-structural-engineer-mara", title="Senior Structural Engineer",
            company=company("Mara Structures", "mara-structures", True),
            location="Nairobi, Kenya", remote=False, type="Full-time", discipline="Civil",
            salary_min=280000, salary_max=380000, currency="KES",
            posted_at=now - timedelta(days=2), expires_at=now + timedelta(days=28), saved=False,
        ),
        SimpleNamespace(
            id="j2", slug="electrical-design-engineer-savanna", title="Electrical Design Engineer",
            company=company("Savanna Grid", "savanna-grid", True),
            location="Nairobi · Hybrid", remote=False, type="Full-time", discipline="Electrical",
            salary_min=220000, salary_max=300000, currency="KES",
            posted_at=now - timedelta(hours=4), expires_at=now + timedelta(days=30), saved=True,
        ),
        SimpleNamespace(
            id="j3", slug="water-treatment-process-engineer-maji", title="Water Treatment Process Engineer",
            company=company("Maji Works", "maji-works", False),
            location="Kisumu, Kenya", remote=False, type="Full-time", discipline="Civil",
            salary_min=None, salary_max=None, currency="KES",
            posted_at=now - timedelta(days=21), expires_at=now + timedelta(days=9), saved=False,
        ),
    ]


@bp.get("/styleguide")
def styleguide():
    jobs = _sample_jobs()
    detail = SimpleNamespace(
        **vars(jobs[0]),
        description_html="<p>Design and check structural calculations and drawings.</p>",
        skills=["Revit", "ETABS"],
    )
    company = SimpleNamespace(
        name="Savanna Grid", slug="savanna-grid", industry="Power and energy",
        size="51-200", logo=None, verified=True, open_jobs=4,
    )
    engineer = SimpleNamespace(
        handle="wanjiru-kamau", name="Wanjiru Kamau", headline="Structural engineer, 6 years",
        discipline="Civil", location="Nairobi", avatar_url=None,
        skills=["ETABS", "Revit", "Eurocode", "Site supervision", "BoQ"],
        registration=SimpleNamespace(body="EBK", verified=True),
    )
    form = FormState(
        values={"email": "wanjiru@", "title": "Site Engineer"},
        errors={
            "email": ["Enter an email address like name@example.com."],
            "body": ["Choose the body you are registered with."],
            "terms": ["Accept the terms to continue."],
            "portfolio_key": ["That file type is not allowed. Upload a PDF, JPG or PNG."],
        },
    )
    return render_template(
        "dev/styleguide.html",
        jobs=jobs,
        job=detail,
        company=company,
        engineer=engineer,
        form=form,
        page_first=Page(items=[], page=1, per_page=20, total=95),
        page_middle=Page(items=[], page=3, per_page=20, total=95),
        page_single=Page(items=[], page=1, per_page=20, total=4),
    )
