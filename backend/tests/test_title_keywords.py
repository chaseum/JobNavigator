"""Title keywords are literal text, whole-word, in any letter case, on every source."""
from types import SimpleNamespace

import pandas as pd
import pytest

from backend.scraper._shared.filters import _apply_company_filters
from backend.scraper.sources.freehire import _title_kept
from backend.scraper.sources.jobspy import apply_title_filters


def _jobspy(title, include, exclude):
    return len(apply_title_filters(pd.DataFrame([{"title": title}]), include, exclude)[0]) == 1


def _company(title, include, exclude):
    co = SimpleNamespace(title_include_expr=" OR ".join(include), title_exclude_keywords=exclude)
    return bool(_apply_company_filters([{"title": title}], co)[0])


def _freehire(title, include, exclude):
    return _title_kept(title, include, exclude)[0]


@pytest.mark.parametrize("kept", [_jobspy, _company, _freehire])
@pytest.mark.parametrize("title,include,exclude,want", [
    ("Software Engineer Intern", [], ["Intern"], False),        # capitalised keyword
    ("Sr. Software Engineer", [], ["Sr."], False),              # ends in punctuation
    ("C++ Developer", [], ["C++"], False),
    ("Senior .NET Developer", [], [".NET"], False),             # starts with punctuation
    ("Internal Tools Engineer", [], ["intern"], True),          # still whole words only
    ("C++ Developer", ["C++"], [], True),                       # was a regex error
    ("Client Success Manager", ["C++"], [], False),
])
def test_title_keywords(kept, title, include, exclude, want):
    assert kept(title, include, exclude) is want
