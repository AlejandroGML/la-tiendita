"""CategoryController (public) + AdminCategoryController (guarded).

CategoryController: public catalog — no auth required.
AdminCategoryController: admin CRUD with ``guards=[jwt_auth, admin_guard]``.

Data access is delegated to ``CategoryRepository`` — controllers only
handle HTTP concerns (request parsing, response building, error mapping).
"""

from litestar import Controller, get, post, put, delete
from litestar.connection import ASGIConnection
from litestar.di import Provide
from litestar.exceptions import (
    HTTPException,
    NotFoundException,
    ValidationException,
)

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.config import settings
from app.core.cache import cache_service
from app.core.event_bus import event_bus
from app.core.events import AuditAction, AuditEvent, CategoryChangedEvent
from app.db.engine import async_session as _async_session_fn
from app.guards.admin_guard import admin_guard
from app.models.category import Category, CategoryTranslation
from app.repositories.category_repository import CategoryRepository
from app.schemas.category import CreateCategoryRequest
from app.serializers.category import (
    build_category_response,
    build_category_list_item,
)


# ---------------------------------------------------------------------------
# DI providers
# ---------------------------------------------------------------------------


async def provide_category_repository() -> CategoryRepository:
    return CategoryRepository()


async def provide_session() -> AsyncSession:
    async with _async_session_fn() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise


# ---------------------------------------------------------------------------
# Public controller
# ---------------------------------------------------------------------------


class CategoryController(Controller):
    """Public category listing — no authentication required."""

    path = "/api/v1/categories"
    tags = ["categories"]
    dependencies = {
        "repo": Provide(provide_category_repository, sync_to_thread=False),
        "session": Provide(provide_session, sync_to_thread=False),
    }

    @get("/")
    async def list_categories(
        self,
        repo: CategoryRepository,
        lang: str = "es",
        session: AsyncSession = None,
    ) -> list[dict]:
        """List all categories with translated name per ``?lang=``.

        Served through cache-aside keyed by ``{prefix}:categories:list:{lang}``
        (TTL ``CACHE_TTL_CATEGORIES_LIST``). Bypassed entirely when
        ``CACHE_ENABLED`` is False.
        """
        key: str | None = None
        if settings.CACHE_ENABLED:
            key = f"{settings.CACHE_PREFIX}:categories:list:{lang}"
            cached = await cache_service.get(key)
            if cached is not None:
                return cached

        categories = await repo.list_all_with_translations(session)
        result = [build_category_list_item(c, lang) for c in categories]

        if key is not None:
            await cache_service.set(key, result, settings.CACHE_TTL_CATEGORIES_LIST)
        return result


# ---------------------------------------------------------------------------
# Admin controller
# ---------------------------------------------------------------------------


class AdminCategoryController(Controller):
    """Admin category CRUD — JWT + admin role required."""

    path = "/api/v1/admin/categories"
    tags = ["admin-categories"]
    guards = [admin_guard]
    dependencies = {
        "repo": Provide(provide_category_repository, sync_to_thread=False),
        "session": Provide(provide_session, sync_to_thread=False),
    }

    @get("/{category_id:int}")
    async def get_category(
        self,
        category_id: int,
        repo: CategoryRepository,
        session: AsyncSession,
    ) -> dict:
        """Get a single category with all translations."""
        from sqlalchemy.orm import joinedload

        category = await repo.get_by_id(
            session, category_id, options=[joinedload(Category.translations)]
        )
        if category is None:
            raise NotFoundException(detail="category not found")

        return {
            "id": category.id,
            "slug": category.slug,
            "image_url": category.image_url,
            "translations": [
                {"lang": t.language_code, "name": t.name}
                for t in category.translations
            ],
        }

    @post("/", status_code=201)
    async def create_category(
        self,
        data: CreateCategoryRequest,
        request: ASGIConnection,
        repo: CategoryRepository,
        session: AsyncSession,
    ) -> dict:
        """Create a category with translations."""
        # Check slug uniqueness
        if await repo.slug_exists(session, data.slug):
            raise HTTPException(
                status_code=409,
                detail=f"category slug '{data.slug}' already exists",
            )

        category = Category(
            slug=data.slug,
            image_url=data.image_url,
        )
        session.add(category)
        await session.flush()

        for t in data.translations:
            ct = CategoryTranslation(
                category_id=category.id,
                language_code=t.lang,
                name=t.name,
            )
            session.add(ct)

        await session.flush()

        # Reload with translations
        result = await repo.get_by_id(
            session, category.id, options=[selectinload(Category.translations)]
        )
        if result is None:
            raise HTTPException(status_code=500, detail="category not found after creation")
        # Invalidate affected cache (best-effort, fire-and-forget).
        event_bus.emit(CategoryChangedEvent(category_id=category.id, action="created"))
        # Audit trail (best-effort, fire-and-forget).
        event_bus.emit(
            AuditEvent(
                actor_id=request.user.id,
                action=AuditAction.CATEGORY_CREATE,
                entity_type="category",
                entity_id=str(category.id),
                details={"slug": category.slug},
                ip_address=request.client.host if request.client else None,
            )
        )
        return build_category_response(result)

    @put("/{category_id:int}", status_code=200)
    async def update_category(
        self,
        category_id: int,
        data: CreateCategoryRequest,
        request: ASGIConnection,
        repo: CategoryRepository,
        session: AsyncSession,
    ) -> dict:
        """Update a category and its translations (upsert)."""
        category = await repo.get_by_id(
            session, category_id, options=[selectinload(Category.translations)]
        )
        if category is None:
            raise NotFoundException(detail="category not found")

        # Scalar fields
        category.slug = data.slug
        category.image_url = data.image_url

        # Translations upsert
        existing_map = {t.language_code: t for t in category.translations}
        for t in data.translations:
            if t.lang in existing_map:
                existing_map[t.lang].name = t.name
            else:
                ct = CategoryTranslation(
                    category_id=category.id,
                    language_code=t.lang,
                    name=t.name,
                )
                session.add(ct)

        await session.flush()
        # Invalidate affected cache (best-effort, fire-and-forget).
        event_bus.emit(CategoryChangedEvent(category_id=category_id, action="updated"))
        # Audit trail (best-effort, fire-and-forget).
        event_bus.emit(
            AuditEvent(
                actor_id=request.user.id,
                action=AuditAction.CATEGORY_UPDATE,
                entity_type="category",
                entity_id=str(category_id),
                details={"slug": category.slug},
                ip_address=request.client.host if request.client else None,
            )
        )
        return build_category_response(category)

    @delete("/{category_id:int}", status_code=204)
    async def delete_category(
        self,
        category_id: int,
        request: ASGIConnection,
        repo: CategoryRepository,
        session: AsyncSession,
    ) -> None:
        """Hard-delete a category. Fails with 409 if products are linked."""
        # Check for associated products
        product_count = await repo.count_products(session, category_id)
        if product_count > 0:
            raise HTTPException(
                status_code=409,
                detail="category has associated products",
            )

        category = await repo.get_by_id(session, category_id)
        if category is None:
            raise NotFoundException(detail="category not found")

        slug = category.slug
        await session.delete(category)
        await session.flush()
        # Invalidate affected cache (best-effort, fire-and-forget).
        event_bus.emit(CategoryChangedEvent(category_id=category_id, action="deleted"))
        # Audit trail (best-effort, fire-and-forget).
        event_bus.emit(
            AuditEvent(
                actor_id=request.user.id,
                action=AuditAction.CATEGORY_DELETE,
                entity_type="category",
                entity_id=str(category_id),
                details={"slug": slug},
                ip_address=request.client.host if request.client else None,
            )
        )
