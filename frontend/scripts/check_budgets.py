"""Fail if compressed CSS or JS exceeds the per-page budgets."""
import gzip
import sys
from pathlib import Path

STATIC = Path(__file__).resolve().parent.parent / "app" / "static"
CSS_LIMIT = 40 * 1024
JS_LIMIT = 100 * 1024


def gz(path: Path) -> int:
    return len(gzip.compress(path.read_bytes(), compresslevel=9))


def main() -> int:
    css = STATIC / "css" / "app.css"
    css_size = gz(css) if css.exists() else 0
    js_size = sum(gz(p) for p in (STATIC / "js").rglob("*.js"))
    print(f"CSS: {css_size / 1024:.1f} KB gzip (limit {CSS_LIMIT // 1024} KB)")
    print(f"JS:  {js_size / 1024:.1f} KB gzip (limit {JS_LIMIT // 1024} KB)")
    over = css_size > CSS_LIMIT or js_size > JS_LIMIT
    if over:
        print("OVER BUDGET")
    return 1 if over else 0


if __name__ == "__main__":
    sys.exit(main())
