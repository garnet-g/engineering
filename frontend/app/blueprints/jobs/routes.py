"""Public job pages: list (search and filters), landing pages, detail, save."""

from urllib.parse import urlsplit

from flask import Blueprint, abort, flash, make_response, redirect, render_template, request, url_for
from flask_login import current_user

from app.guards import role_required, safe_next
from app.services import get_services
from contracts.models import JobFilters

bp = Blueprint("jobs", __name__)

GONE = {"expired", "closed"}
SAVE_VARIANTS = {"heart", "button"}


def _viewer_id() -> str | None:
    return current_user.id if current_user.is_authenticated else None


def wants_fragment() -> bool:
    """An HTMX swap of part of the page, not a boosted navigation or a history
    restore (htmx sends HX-Request on those too but needs the whole page)."""
    headers = request.headers
    return (headers.get("HX-Request") == "true" and not headers.get("HX-Boosted")
            and not headers.get("HX-History-Restore-Request"))


def _heading(f: JobFilters) -> str:
    discipline = JobFilters.DISCIPLINES.get(f.discipline or "")
    if f.location == "remote" or (f.remote and not f.location):
        place = "remote"
    else:
        place = JobFilters.LOCATIONS.get(f.location or "")
    if discipline and place == "remote":
        return f"Remote {discipline.lower()} engineering jobs"
    if discipline and place:
        return f"{discipline} engineering jobs in {place}"
    if discipline:
        return f"{discipline} engineering jobs"
    if place == "remote":
        return "Remote engineering jobs"
    if place:
        return f"Engineering jobs in {place}"
    return "Engineering jobs"


def _render_list(filters: JobFilters, landing: dict | None = None):
    page = get_services().jobs.search(filters, _viewer_id())
    context = {"page": page, "filters": filters, "heading": _heading(filters), "landing": landing}
    if wants_fragment():
        resp = make_response(render_template("partials/job_results.html", oob=True, **context))
        # Push a clean, shareable URL whatever the form sent (no empty fields).
        resp.headers["HX-Push-Url"] = url_for("jobs.list", **filters.to_args(page=page.page))
    else:
        if landing:
            canonical = url_for(request.endpoint, slug=landing["slug"], _external=True)
        elif not filters.is_filtered:
            canonical = url_for("jobs.list", **filters.to_args(sort=None, page=page.page), _external=True)
        else:
            canonical = None  # filtered results: noindex
        resp = make_response(render_template("jobs/list.html", canonical=canonical, **context))
    resp.vary.add("HX-Request")
    return resp


@bp.get("/jobs", endpoint="list")
def list_jobs():
    return _render_list(JobFilters.from_args(request.args))


@bp.get("/jobs/discipline/<slug>")
def by_discipline(slug: str):
    if slug not in JobFilters.DISCIPLINES:
        abort(404)
    filters = JobFilters.from_args(request.args).replace(discipline=slug)
    return _render_list(filters, landing={"kind": "discipline", "slug": slug})


@bp.get("/jobs/location/<slug>")
def by_location(slug: str):
    if slug not in JobFilters.LOCATIONS:
        abort(404)
    filters = JobFilters.from_args(request.args).replace(location=slug)
    return _render_list(filters, landing={"kind": "location", "slug": slug})


@bp.get("/jobs/<slug>")
def detail(slug: str):
    job = get_services().jobs.get(slug, _viewer_id())
    if job is None:
        abort(404)
    if job.status in GONE:
        return render_template("jobs/gone.html", job=job), 410
    if job.status != "live":
        abort(404)
    return render_template("jobs/detail.html", job=job)


def _back_path() -> str | None:
    """Path and query of the referring page when it is on this site."""
    ref = urlsplit(request.referrer or "")
    if ref.scheme not in ("http", "https") or ref.netloc != request.host:
        return None
    return ref.path + (f"?{ref.query}" if ref.query else "")


@bp.post("/jobs/<job_id>/save")
@role_required("engineer")
def save(job_id: str):
    try:
        saved = get_services().jobs.toggle_saved(current_user.id, job_id)
    except LookupError:
        abort(404)
    if wants_fragment():
        variant = request.form.get("variant")
        return render_template(
            "partials/save_button.html",
            job={"id": job_id, "saved": saved},
            variant=variant if variant in SAVE_VARIANTS else "heart",
        )
    flash("Job saved." if saved else "Job removed from your saved jobs.", "success")
    return redirect(safe_next(_back_path(), url_for("jobs.list")))
