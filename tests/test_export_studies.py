"""The Overview's What it found reads the studies' figures from site/data/studies.json (scripts/export_site.py)."""
import importlib.util
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def _export_site():
    spec = importlib.util.spec_from_file_location("export_site", ROOT / "scripts" / "export_site.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_studies_carry_the_overview_figures():
    s = _export_site().studies()
    sysco, apple = s["sysco-fy2026"], s["apple-fy2027"]
    assert sysco["cutoff"] == "2025-08-22"
    assert sysco["cfo"]["actual"] == 2638.0
    assert 0.08 < sysco["cfo_error_pct"]["A_hold_ratio"] < 0.10      # the memo's +8.9%
    assert round(sysco["per_share"]["a"], 2) == 94.05
    assert round(apple["growth_year1"], 3) == 0.061                   # the memo's 6.1%
    assert all((ROOT / v["path"]).is_dir() for v in s.values())
