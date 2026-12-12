import copy
import dataclasses
from collections import Counter
from datetime import datetime, timedelta, timezone

from app.services.mock import scenarios
from app.services.mock.fixtures.jobs import SAVED, SCENARIO_EXPIRED_SLUG, build_jobs
from app.services.mock.store import Store, register_loader
from contracts.models import CompanyRef, JobDetail, JobFilters, JobSummary, Money, Page

PER_PAGE = 12
SIMILAR = 4
SUMMARY_FIELDS = [f.name for f in dataclasses.fields(JobSummary)]


@register_loader
def load_jobs(store: Store) -> None:
    jobs = build_jobs(datetime.now(timezone.utc))
    store.data["jobs"] = {job.id: job for job in jobs}
    store.data["saved"] = {user: set(ids) for user, ids in SAVED.items()}


class MockJobService:
    def __init__(self, store: Store) -> None:
        self.store = store

    # helpers ---------------------------------------------------------------

    def _status(self, job: JobDetail) -> str:
        if job.slug == SCENARIO_EXPIRED_SLUG and "expired_job" in scenarios.flags():
            return "expired"
        return job.status

    def _live(self) -> list[JobDetail]:
        jobs = [j for j in self.store.data["jobs"].values() if self._status(j) == "live"]
        return sorted(jobs, key=lambda j: j.posted_at, reverse=True)

    def _saved(self, viewer_id: str | None) -> set[str]:
        return self.store.data["saved"].get(viewer_id, set()) if viewer_id else set()

    def _summary(self, job: JobDetail, saved: set[str]) -> JobSummary:
        values = {name: copy.deepcopy(getattr(job, name)) for name in SUMMARY_FIELDS}
        values["saved"] = job.id in saved
        return JobSummary(**values)

    @staticmethod
    def _matches(job: JobDetail, f: JobFilters, now: datetime) -> bool:
        if f.discipline and job.discipline != JobFilters.DISCIPLINES[f.discipline]:
            return False
        if f.location == "remote" or f.remote:
            if not job.remote:
                return False
        if f.location and f.location != "remote" and job.location != JobFilters.LOCATIONS[f.location]:
            return False
        if f.type and job.type != JobFilters.JOB_TYPES[f.type]:
            return False
        top = job.salary_max or job.salary_min
        bottom = job.salary_min or job.salary_max
        if f.salary_min and (top is None or top.amount < f.salary_min):
            return False
        if f.salary_max and (bottom is None or bottom.amount > f.salary_max):
            return False
        if f.posted_within and job.posted_at < now - timedelta(days=f.posted_within):
            return False
        if f.q:
            haystack = " ".join([job.title, job.company.name, job.discipline, job.location, *job.skills]).casefold()
            if not all(word in haystack for word in f.q.casefold().split()):
                return False
        return True

    # JobService ------------------------------------------------------------

    def search(self, filters: JobFilters, viewer_id: str | None) -> Page[JobSummary]:
        now = datetime.now(timezone.utc)
        if "empty_lists" in scenarios.flags():
            jobs = []
        else:
            jobs = [j for j in self._live() if self._matches(j, filters, now)]
        if filters.sort == "salary":
            # Highest top of range first; unlisted salaries last; ties stay newest first.
            jobs.sort(key=lambda j: (j.salary_max or j.salary_min or Money(-1)).amount, reverse=True)
        pages = max(1, -(-len(jobs) // PER_PAGE))
        page = min(max(1, filters.page), pages)
        saved = self._saved(viewer_id)
        items = [self._summary(j, saved) for j in jobs[(page - 1) * PER_PAGE: page * PER_PAGE]]
        return Page(items=items, page=page, per_page=PER_PAGE, total=len(jobs))

    def get(self, slug: str, viewer_id: str | None) -> JobDetail | None:
        job = next((j for j in self.store.data["jobs"].values() if j.slug == slug), None)
        if job is None:
            return None
        saved = self._saved(viewer_id)
        detail = copy.deepcopy(job)
        detail.status = self._status(job)
        detail.saved = job.id in saved
        others = [j for j in self._live() if j.id != job.id]
        same = [j for j in others if j.discipline == job.discipline]
        rest = [j for j in others if j.discipline != job.discipline]
        detail.similar = [self._summary(j, saved) for j in (same + rest)[:SIMILAR]]
        return detail

    def latest(self, n: int, viewer_id: str | None = None) -> list[JobSummary]:
        saved = self._saved(viewer_id)
        return [self._summary(j, saved) for j in self._live()[:max(0, n)]]

    def city_counts(self) -> list[tuple[str, int]]:
        counts = Counter(j.location for j in self._live())
        return sorted(counts.items(), key=lambda item: (-item[1], item[0]))

    def hiring_now(self, n: int) -> list[tuple[CompanyRef, int]]:
        companies: dict[str, CompanyRef] = {}
        counts: Counter[str] = Counter()
        for job in self._live():
            companies[job.company.slug] = job.company
            counts[job.company.slug] += 1
        ranked = sorted(counts.items(), key=lambda item: (-item[1], companies[item[0]].name))
        return [(companies[slug], count) for slug, count in ranked[:max(0, n)]]

    def discipline_roles(self) -> dict[str, list[str]]:
        roles: dict[str, list[str]] = {key: [] for key in JobFilters.DISCIPLINES}
        by_label = {label: key for key, label in JobFilters.DISCIPLINES.items()}
        for job in self._live():
            titles = roles.get(by_label.get(job.discipline, ""))
            if titles is not None and job.title not in titles:
                titles.append(job.title)
        return roles

    def toggle_saved(self, user_id: str, job_id: str) -> bool:
        if job_id not in self.store.data["jobs"]:
            raise LookupError(job_id)
        saved = self.store.data["saved"].setdefault(user_id, set())
        if job_id in saved:
            saved.discard(job_id)
            return False
        saved.add(job_id)
        return True
