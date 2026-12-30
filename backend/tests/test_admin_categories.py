"""Regression: admin category create/update passed the bare relationship
attribute as a loader option (``options=[Category.translations]``).

SQLAlchemy raises ``ArgumentError: ExecutionOption Core or ORM object
expected`` — invisible to type checkers because ``options`` is untyped — and
both endpoints answered 500. They must pass a real loader option.
"""

import uuid
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from sqlalchemy import select
from sqlalchemy.orm import Load

from app.controllers.categories import AdminCategoryController
from app.models.category import Category
from app.schemas.category import CreateCategoryRequest


def _request():
    return SimpleNamespace(user=SimpleNamespace(id=uuid.uuid4()), client=None)


def _category():
    cat = MagicMock()
    cat.id = 7
    cat.slug = "chaqueta"
    cat.image_url = None
    tr_en = MagicMock()
    tr_en.language_code = "en"
    tr_en.name = "Jacket"
    cat.translations = [tr_en]
    return cat


def _repo(category, captured):
    repo = MagicMock()
    repo.slug_exists = AsyncMock(return_value=False)

    async def get_by_id(session, cid, options=None):
        captured["options"] = options or []
        return category

    repo.get_by_id = AsyncMock(side_effect=get_by_id)
    return repo


def _session():
    session = AsyncMock()
    session.add = MagicMock()
    return session


def _assert_loader_options(options):
    assert options, "repo.get_by_id must receive loader options"
    assert all(isinstance(o, Load) for o in options), (
        "options must be Loader options (selectinload/joinedload), "
        f"got {options!r}"
    )
    # The exact call that raised ArgumentError with the bare relationship:
    select(Category).options(*options)


@pytest.mark.asyncio
async def test_create_category_passes_loader_options():
    captured = {}
    controller = AdminCategoryController(SimpleNamespace())
    data = CreateCategoryRequest(
        slug="chaqueta",
        translations=[{"lang": "es", "name": "Chaqueta"}],
    )

    # Litestar wraps decorated handlers in HTTPRouteHandler; .fn is the function.
    handler = getattr(AdminCategoryController.create_category, "fn", None)
    assert handler is not None
    result = await handler(
        controller, data=data, request=_request(), repo=_repo(_category(), captured), session=_session()
    )

    _assert_loader_options(captured["options"])
    assert result["slug"] == "chaqueta"


@pytest.mark.asyncio
async def test_update_category_passes_loader_options():
    captured = {}
    controller = AdminCategoryController(SimpleNamespace())
    data = CreateCategoryRequest(
        slug="chaqueta",
        translations=[{"lang": "es", "name": "Chaqueta"}],
    )

    handler = getattr(AdminCategoryController.update_category, "fn", None)
    assert handler is not None
    result = await handler(
        controller, category_id=7, data=data, request=_request(),
        repo=_repo(_category(), captured), session=_session(),
    )

    _assert_loader_options(captured["options"])
    assert result["id"] == 7
