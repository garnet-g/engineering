"""Public job pages: home, list (search, filters, HTMX), detail, gone, save."""

import json
import re

import pytest
from markupsafe import escape

from app.filters import url
from app.services import get_services
from app.services.mock.fixtures.jobs import EXPIRED_SLUG, SCENARIO_EXPIRED_SLUG, UNVERIFIED_COMPANY
from contracts.models import JobFilters

HX = {"HX-Request": "true"}
LIVE_SLUG = "electrical-design-engineer-savanna-grid"


def _body(resp) -> str:
    return resp.get_data(as_text=True)


def _card_titles(html: str) -> list[str]:
    return re.findall(r'<h3><a [^>]*href="/jobs/[^"]+"[^>]*>([^<]+)</a></h3>', html)


def _store_jobs(app):
    with app.app_context():
        return get_services().store.data["jobs"]


# JobFilters ------------------------------------------------------------------

def test_filters_from_args_reads_known_values():
    f = JobFilters.from_args({
        "q": "  structural   engineer ", "discipline": "Civil", "location": "nairobi", "type": "contract",
        "remote": "1", "salary_min": "100000", "posted_within": "7", "sort": "salary", "page": "3",
    })
    assert f == JobFilters(q="structural engineer", discipline="civil", location="nairobi", type="contract",
                           remote=True, salary_min=100000, posted_within=7, sort="salary", page=3)


@pytest.mark.parametrize("args", [
    {"page": "abc"}, {"page": "0"}, {"page": "-3"}, {"page": "1e5"}, {"page": "²"}, {"page": ""},
    {"salary_min": "abc"}, {"salary_min": "-5"}, {"discipline": "astrology"}, {"location": "<b>"},
    {"type": "x" * 600}, {"sort": "price; drop"}, {"posted_within": "3"}, {"remote": "maybe"},
])
def test_filters_from_args_falls_back_to_defaults(args):
    assert JobFilters.from_args(args) == JobFilters()


def test_filters_from_args_cleans_and_truncates_q():
    assert JobFilters.from_args({"q": "a" * 600}).q == "a" * 100
    assert JobFilters.from_args({"q": "pipe\x00line\x1b"}).q == "pipeline"
    assert JobFilters.from_args({"page": "9" * 5000}).page >= 1  # beyond int's digit limit


def test_filters_from_args_never_raises_on_a_hostile_mapping():
    class Hostile(dict):
        def get(self, *a, **k):
            raise RuntimeError("boom")

    assert JobFilters.from_args(Hostile()) == JobFilters()
    assert JobFilters.from_args({"page": 5}) == JobFilters()  # non-string values are ignored


def test_filters_to_args_drops_defaults():
    f = JobFilters(q="pump", discipline="civil", remote=True, page=2)
    assert f.to_args() == {"q": "pump", "discipline": "civil", "remote": "1", "page": "2"}
    assert f.to_args(page=None, discipline=None) == {"q": "pump", "remote": "1"}
    assert JobFilters().to_args() == {}
    assert not JobFilters(sort="salary", page=4).is_filtered
    assert JobFilters(remote=True).is_filtered


# List ------------------------------------------------------------------------

def test_list_shows_live_roles_with_computed_count(client, app):
    html = _body(client.get("/jobs"))
    live = [j for j in _store_jobs(app).values() if j.status == "live"]
    assert f"{len(live)} roles" in html
    assert len(_card_titles(html)) == 12  # first page


def test_list_filters_by_discipline(client, app):
    html = _body(client.get("/jobs?discipline=civil"))
    titles = _card_titles(html)
    civil = {j.title for j in _store_jobs(app).values() if j.discipline == "Civil" and j.status == "live"}
    assert titles and set(titles) <= civil
    assert set(titles) == civil  # fewer than one page of civil roles


def test_list_filters_combine(client, app):
    html = _body(client.get("/jobs?discipline=software&location=remote"))
    expected = {j.title for j in _store_jobs(app).values()
                if j.discipline == "Software" and j.remote and j.status == "live"}
    assert set(_card_titles(html)) == expected


def test_list_search_matches_skills_and_employer(client):
    assert "Water Network Engineer" in _card_titles(_body(client.get("/jobs?q=watergems")))
    assert set(_card_titles(_body(client.get("/jobs?q=tembo")))) == {
        "Mechanical Maintenance Engineer", "Rolling Stock Reliability Engineer", "Train Control Software Engineer"}


def test_list_sort_by_salary(client):
    titles = _card_titles(_body(client.get("/jobs?sort=salary")))
    assert titles[0] == "Senior Structural Engineer"  # KES 380k, the highest


def test_list_hides_expired_job(client):
    html = _body(client.get("/jobs?q=drainage"))
    assert "Site Engineer, Drainage" not in html
    assert "No roles match" in html


def test_list_pagination_links_keep_filters(client):
    html = _body(client.get("/jobs?type=full-time"))
    assert re.search(r'href="/jobs\?(?=[^"]*page=2)(?=[^"]*type=full-time)[^"]*"', html)


def test_unknown_discipline_is_ignored_not_an_error(client):
    resp = client.get("/jobs?discipline=astrology")
    assert resp.status_code == 200
    assert len(_card_titles(_body(resp))) == 12


HOSTILE = [
    "page=0", "page=-3", "page=abc", "page=999999", "page=" + "9" * 5000, "salary_min=abc", "salary_max=-1",
    "q=" + "x" * 600, "q=%00", "q=%F0%9F%9A%A7%20engineer", "q=%ff%fe", "q=%E0%A4", "discipline=civil&discipline=software",
    "page=2&page=abc", "location=%3Cscript%3E", "type=" + "y" * 2000, "sort=../../etc", "posted_within=99999999999",
    "remote=%00", "q=%3Cscript%3Ealert(1)%3C/script%3E",
]


@pytest.mark.parametrize("query", HOSTILE)
def test_hostile_query_params_never_500(client, query):
    for headers in ({}, HX):
        resp = client.get(f"/jobs?{query}", headers=headers)
        assert resp.status_code == 200, query


def test_huge_page_is_clamped_to_last_page(client):
    html = _body(client.get("/jobs?page=999999"))
    assert len(_card_titles(html)) > 0
    assert '<span aria-current="page"><span class="sr-only">Page </span>3</span>' in html


def test_repeated_params_use_the_first_value(client, app):
    titles = set(_card_titles(_body(client.get("/jobs?discipline=software&discipline=civil"))))
    software = {j.title for j in _store_jobs(app).values() if j.discipline == "Software"}
    assert titles and titles <= software


def test_long_q_is_truncated_in_the_page(client):
    html = _body(client.get("/jobs?q=" + "z" * 600))
    assert "z" * 100 in html and "z" * 101 not in html


def test_q_with_script_is_escaped_everywhere(client):
    payload = "<script>alert(1)</script>"
    for headers in ({}, HX):
        html = _body(client.get("/jobs", query_string={"q": payload}, headers=headers))
        assert "<script>alert" not in html
        assert "&lt;script&gt;alert(1)&lt;/script&gt;" in html
    page = _body(client.get("/jobs", query_string={"q": payload}))
    assert re.search(r"<title>[^<]*&lt;script&gt;", page)  # in the title
    assert 'value="&lt;script&gt;alert(1)&lt;/script&gt;"' in page  # in the search box


def test_null_byte_q_renders_normal_page(client):
    html = _body(client.get("/jobs?q=%00"))
    assert "\x00" not in html


def test_htmx_request_returns_fragment_only(client):
    resp = client.get("/jobs?discipline=civil", headers=HX)
    html = _body(resp)
    assert resp.status_code == 200
    assert "<html" not in html and "site-header" not in html
    assert _card_titles(html)
    assert "HX-Request" in resp.headers.get("Vary", "")
    # Heading and live count update out of band; the title updates too.
    assert 'id="results-count" hx-swap-oob="innerHTML"' in html
    assert 'id="filter-count" hx-swap-oob="innerHTML"' in html
    assert "<title>" in html
    one = _body(client.get("/jobs?location=mombasa", headers=HX))
    assert re.search(r'id="filter-count" hx-swap-oob="innerHTML"> <span class="badge[^"]*">.*?1', one)


def test_full_page_also_varies_on_hx_request(client):
    resp = client.get("/jobs")
    assert "<html" in _body(resp)
    assert "HX-Request" in resp.headers.get("Vary", "")


def test_htmx_history_restore_gets_full_page(client):
    resp = client.get("/jobs?discipline=civil", headers={**HX, "HX-History-Restore-Request": "true"})
    assert "<html" in _body(resp)


def test_htmx_response_pushes_clean_url(client):
    resp = client.get("/jobs?q=&discipline=civil&location=&type=&sort=newest&page=1", headers=HX)
    assert resp.headers["HX-Push-Url"] == "/jobs?discipline=civil"


def test_list_page_is_progressively_enhanced(client):
    html = _body(client.get("/jobs"))
    assert re.search(r'<form[^>]*id="job-filters"[^>]*method="get"[^>]*action="/jobs"', html)
    assert 'hx-get="/jobs"' in html and 'hx-target="#job-results"' in html
    assert 'aria-live="polite"' in html
    assert 'hx-get="/jobs?page=2"' in html  # pagination swaps in place with JS, plain link without


def test_empty_state_offers_clear_filters(client):
    html = _body(client.get("/jobs?q=nothing-matches-this"))
    assert "No roles match" in html
    assert 'href="/jobs"' in html


def test_empty_lists_scenario_shows_empty_state(client):
    client.set_cookie("dev_scenario", "empty_lists")
    html = _body(client.get("/jobs"))
    assert "No open roles right now" in html and not _card_titles(html)


def test_filtered_list_is_noindex_and_plain_list_is_canonical(client):
    assert 'name="robots" content="noindex' in _body(client.get("/jobs?q=pump"))
    plain = _body(client.get("/jobs"))
    assert 'rel="canonical" href="http://localhost/jobs"' in plain
    assert "noindex" not in plain


def test_by_discipline_landing_page(client, app):
    resp = client.get("/jobs/discipline/electrical")
    html = _body(resp)
    assert resp.status_code == 200
    assert "<h1" in html and "Electrical engineering jobs" in html
    assert "Power systems, solar, protection" in html  # the landing page's own intro
    titles = set(_card_titles(html))
    assert titles and titles <= {j.title for j in _store_jobs(app).values() if j.discipline == "Electrical"}
    assert 'rel="canonical" href="http://localhost/jobs/discipline/electrical"' in html


def test_by_location_landing_page(client, app):
    html = _body(client.get("/jobs/location/mombasa"))
    titles = set(_card_titles(html))
    assert titles == {j.title for j in _store_jobs(app).values() if j.location == "Mombasa" and j.status == "live"}
    assert "Engineering jobs in Mombasa" in html


@pytest.mark.parametrize("path", ["/jobs/discipline/astrology", "/jobs/location/atlantis", "/jobs/location/%ff"])
def test_unknown_landing_slug_is_404(client, path):
    assert client.get(path).status_code == 404


# Detail ----------------------------------------------------------------------

def test_detail_renders_facts_and_apply_card(client):
    resp = client.get(f"/jobs/{LIVE_SLUG}")
    html = _body(resp)
    assert resp.status_code == 200
    assert "<h1" in html and "Electrical Design Engineer" in html
    assert "KES 220k – 300k" in html
    assert "Apply with your profile" in html
    assert "Verified employer" in html
    assert "ETAP" in html
    assert "<title>Electrical Design Engineer at Savanna Grid" in html
    assert '<meta name="description" content="Electrical Design Engineer at Savanna Grid' in html


def test_detail_has_jobposting_jsonld(client):
    html = _body(client.get(f"/jobs/{LIVE_SLUG}"))
    match = re.search(r'<script type="application/ld\+json">(.*?)</script>', html, re.S)
    assert match
    data = json.loads(match.group(1))
    assert data["@type"] == "JobPosting"
    assert data["title"] == "Electrical Design Engineer"
    assert data["hiringOrganization"]["name"] == "Savanna Grid"


def test_detail_has_canonical_and_report_link(client, app):
    html = _body(client.get(f"/jobs/{LIVE_SLUG}"))
    assert f'<link rel="canonical" href="http://localhost/jobs/{LIVE_SLUG}">' in html
    # The contact page (a later task) takes the report; until it exists url() gives "#pending-site.contact".
    with app.test_request_context():
        href = escape(url("site.contact", topic="report", job=LIVE_SLUG))
    assert f'href="{href}">Report this listing</a>' in html


def test_detail_shows_similar_roles(client):
    html = _body(client.get(f"/jobs/{LIVE_SLUG}"))
    assert "Similar roles" in html
    assert "Electrical Design Engineer" not in _card_titles(html)
    assert len(_card_titles(html)) == 4


def test_unknown_job_is_404(client):
    assert client.get("/jobs/no-such-role").status_code == 404


def test_draft_job_is_404(client, app):
    _store_jobs(app)  # make sure fixtures exist
    with app.app_context():
        job = next(j for j in get_services().store.data["jobs"].values() if j.slug == LIVE_SLUG)
        job.status = "draft"
    assert client.get(f"/jobs/{LIVE_SLUG}").status_code == 404


def test_expired_job_returns_410_with_similar_jobs(client):
    resp = client.get(f"/jobs/{EXPIRED_SLUG}")
    html = _body(resp)
    assert resp.status_code == 410
    assert "This role is closed" in html
    assert "Apply with your profile" not in html
    assert "Similar roles" in html and len(_card_titles(html)) >= 1
    assert 'name="robots" content="noindex' in html


def test_expired_job_scenario_closes_a_live_job(client):
    assert client.get(f"/jobs/{SCENARIO_EXPIRED_SLUG}").status_code == 200
    client.set_cookie("dev_scenario", "expired_job")
    assert client.get(f"/jobs/{SCENARIO_EXPIRED_SLUG}").status_code == 410
    assert "Senior Structural Engineer" not in _card_titles(_body(client.get("/jobs?discipline=civil")))


def test_unverified_employer_shows_pending_not_badge(client, app):
    job = next(j for j in _store_jobs(app).values() if j.company.slug == UNVERIFIED_COMPANY and j.status == "live")
    html = _body(client.get(f"/jobs/{job.slug}"))
    assert "Verification pending" in html
    assert "Verified employer" not in html


def test_title_with_script_tag_is_escaped(client, app):
    with app.app_context():
        job = next(j for j in get_services().store.data["jobs"].values() if j.slug == LIVE_SLUG)
        job.title = "<script>alert('x')</script> Engineer"
    for path in (f"/jobs/{LIVE_SLUG}", "/jobs", "/"):
        html = _body(client.get(path))
        assert "<script>alert" not in html, path
        assert "&lt;script&gt;alert(" in html, path
    detail = _body(client.get(f"/jobs/{LIVE_SLUG}"))
    assert "\\u003cscript\\u003e" in detail  # JSON-LD escapes it too


# Save ------------------------------------------------------------------------

def test_save_requires_login(client):
    resp = client.post("/jobs/j-101/save")
    assert resp.status_code == 302
    assert resp.headers["Location"].startswith("/login?next=")
    hx = client.post("/jobs/j-101/save", headers={**HX, "HX-Current-URL": "http://localhost/jobs"})
    assert hx.status_code == 401
    assert hx.headers["HX-Redirect"] == "/login?next=/jobs"


def test_save_is_for_engineers_only(client, login_as):
    login_as("employer")
    assert client.post("/jobs/j-101/save").status_code == 403


def test_save_toggles_and_returns_button_partial(client, login_as, app):
    login_as("engineer")
    first = client.post("/jobs/j-101/save", data={"variant": "heart"}, headers=HX)
    html = _body(first)
    assert first.status_code == 200
    assert "<html" not in html
    assert 'aria-pressed="true"' in html and 'id="save-heart-j-101"' in html
    with app.app_context():
        assert "j-101" in get_services().store.data["saved"]["u-eng-wanjiru"]
    second = client.post("/jobs/j-101/save", data={"variant": "button"}, headers=HX)
    assert 'aria-pressed="false"' in _body(second) and "Save for later" in _body(second)
    with app.app_context():
        assert "j-101" not in get_services().store.data["saved"]["u-eng-wanjiru"]


def test_save_without_js_redirects_back(client, login_as):
    login_as("engineer")
    resp = client.post("/jobs/j-101/save", headers={"Referer": "http://localhost/jobs?discipline=civil"})
    assert resp.status_code == 302
    assert resp.headers["Location"] == "/jobs?discipline=civil"
    evil = client.post("/jobs/j-101/save", headers={"Referer": "https://evil.example/jobs"})
    assert evil.headers["Location"] == "/jobs"


def test_save_unknown_job_is_404(client, login_as):
    login_as("engineer")
    assert client.post("/jobs/nope/save").status_code == 404


def test_saved_state_shows_for_the_engineer(client, login_as):
    login_as("engineer")
    html = _body(client.get(f"/jobs/{LIVE_SLUG}"))  # j-109 is saved in the fixtures
    assert re.search(r'id="save-btn-button-j-109"[^>]*aria-pressed="true"', html)


def test_save_controls_hidden_from_employers(client, login_as):
    login_as("employer")
    assert "/save" not in _body(client.get("/jobs"))


# Home ------------------------------------------------------------------------

def test_home_has_search_pill_and_sections(client):
    html = _body(client.get("/"))
    assert re.search(r'<form[^>]*action="/jobs"[^>]*method="get"', html)
    for heading in ("Latest roles", "Where the work is", "Hiring now", "Browse by discipline"):
        assert heading in html
    assert len(_card_titles(html)) == 8
    assert 'href="/jobs/location/nairobi"' in html
    assert 'href="/jobs/discipline/civil"' in html


def test_home_has_no_hardcoded_stats(client, app, monkeypatch):
    with app.app_context():
        jobs = get_services().jobs
    monkeypatch.setattr(jobs, "city_counts", lambda: [("Nairobi", 4321), ("Remote", 1234)])
    html = _body(client.get("/"))
    assert "4321 roles" in html and "1234 roles" in html
    assert "Mombasa" not in re.search(r"Where the work is(.*?)Hiring now", html, re.S).group(1)
    monkeypatch.setattr(jobs, "city_counts", lambda: [("Nairobi", 7)])
    assert "4321" not in _body(client.get("/"))


def test_home_counts_come_from_the_data(client, app):
    with app.app_context():
        services = get_services()
        counts = dict(services.jobs.city_counts())
        hiring = services.jobs.hiring_now(6)
    html = _body(client.get("/"))
    assert f"{counts['Nairobi']} roles" in html
    company, n = hiring[0]
    assert company.name in html and f"{n} open roles" in html
