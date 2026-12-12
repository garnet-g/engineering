from flask import Blueprint, render_template
from flask_login import current_user

from app.services import get_services
from contracts.models import JobFilters

bp = Blueprint("home", __name__)


@bp.get("/")
def index():
    jobs = get_services().jobs
    viewer = current_user.id if current_user.is_authenticated else None
    roles = jobs.discipline_roles()
    disciplines = [
        {"slug": slug, "label": label, "count": jobs.search(JobFilters(discipline=slug), None).total,
         "roles": roles.get(slug, [])[:5]}
        for slug, label in JobFilters.DISCIPLINES.items()
    ]
    return render_template(
        "home/index.html",
        latest=jobs.latest(8, viewer),
        cities=jobs.city_counts(),
        hiring=jobs.hiring_now(6),
        disciplines=disciplines,
        filters=JobFilters(),
    )
