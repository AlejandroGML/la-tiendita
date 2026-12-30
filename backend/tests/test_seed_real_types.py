"""Unit tests for the category normalization used by scripts/seed_real.py.

The live demo shipped the categories "Jacker" (a dataset typo that became a
slug) and "Nightgown" (no Spanish or Swedish translation). These tests pin
the fix so a re-seed cannot bring them back.
"""

import pytest

from scripts.seed_real import CAT_ES, CAT_SV, clean_value, normalize_type


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("Jacker", "Jacket"),
        ("Jacket", "Jacket"),
        ("T-shirt", "T-shirt"),
        ("  Dress  ", "Dress"),
        ("", "Unknown"),
        (None, "Unknown"),
    ],
)
def test_normalize_type_cleans_dataset_values(raw, expected):
    assert normalize_type(raw) == expected


def test_every_category_of_the_live_dataset_is_translated():
    """The twelve types the demo exposes must read naturally in ES and SV."""
    live_types = [
        "Blazer", "Blouse", "Cardigan", "Dress", "Jacker", "Nightgown",
        "Shirt", "Sweater", "T-shirt", "Tank Top", "Top", "Tunic",
    ]

    for raw in live_types:
        normalized = normalize_type(raw)
        assert normalized in CAT_ES, f"{raw}: missing Spanish translation"
        assert normalized in CAT_SV, f"{raw}: missing Swedish translation"


def test_live_typos_no_longer_reach_the_catalog():
    """'Jacker' must normalize to a translated type, never to its own category."""
    assert normalize_type("Jacker") == "Jacket"
    assert normalize_type("Nightgown") == "Nightgown"
    assert "Jacker" not in CAT_ES


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("Westerlind", "Westerlind"),
        ("  Kappahl  ", "Kappahl"),
        ("Not Applicable", None),
        ("not applicable", None),
        ("Unknown", None),
        ("None", None),
        ("N/A", None),
        ("", None),
        (None, None),
    ],
)
def test_clean_value_drops_the_dataset_placeholders(raw, expected):
    """The dataset answers 'Not Applicable' for missing brands and colors.

    The first seed displayed those verbatim: 'Not Applicable Vestido' with
    brand 'Not Applicable'. Placeholders must read as absent instead.
    """
    assert clean_value(raw) == expected
