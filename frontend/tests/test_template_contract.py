import re
from pathlib import Path

TEMPLATES = Path(__file__).resolve().parent.parent / "app" / "templates"
EXEMPT_DIRS = {"layouts", "components", "emails"}
HEADER = re.compile(r"^\{#\s*context:.*#\}\s*$")


def page_templates():
    for path in sorted(TEMPLATES.rglob("*.html")):
        rel = path.relative_to(TEMPLATES)
        if rel.parts[0] in EXEMPT_DIRS:
            continue
        yield rel, path


def test_page_templates_declare_context():
    found = list(page_templates())
    assert any(str(rel).replace("\\", "/") == "dev/styleguide.html" for rel, _ in found)
    bad = []
    for rel, path in found:
        first = path.read_text(encoding="utf-8").splitlines()[:1]
        if not first or not HEADER.match(first[0]):
            bad.append(str(rel))
    assert not bad, f"templates missing a first-line context header: {bad}"
