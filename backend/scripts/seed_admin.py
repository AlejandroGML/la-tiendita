#!/usr/bin/env python3
"""Seed (or promote) an admin user — idempotent and safe to re-run.

Defaults: admin@example.com / admin123456 / Admin.
Env fallbacks: SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD.
The password is never printed.
"""

import argparse
import asyncio
import logging
import os
import sys
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Literal

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from sqlalchemy import select

from app.db.engine import async_session
from app.models.user import User, UserRole
from app.services.auth_service import AuthService

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("seed_admin")

DEFAULT_EMAIL = "admin@example.com"
DEFAULT_PASSWORD = "admin123456"
DEFAULT_NAME = "Admin"


@dataclass(frozen=True)
class AdminSeedConfig:
    """Resolved inputs for the seed run."""

    email: str
    password: str
    name: str


@dataclass(frozen=True)
class AdminSeedPlan:
    """What the seed will do: create a missing user or promote an existing one."""

    action: Literal["create", "promote"]
    email: str
    name: str
    password_hash: str


def resolve_config(
    argv: Sequence[str] | None = None,
    env: Mapping[str, str] | None = None,
) -> AdminSeedConfig:
    """Resolve values: CLI flag > env var > default.

    Emails are only stripped, not lowercased: AuthService stores and looks up
    emails verbatim (Pydantic's EmailStr only normalizes the domain part), so
    changing the case here could make the seeded user unreachable by login.
    """
    env = os.environ if env is None else env
    parser = argparse.ArgumentParser(description="Seed or promote an admin user.")
    parser.add_argument("--email", default=None, help="Admin email")
    parser.add_argument("--password", default=None, help="Admin password")
    parser.add_argument("--name", default=None, help="Admin display name")
    args = parser.parse_args(argv)

    email_raw = args.email if args.email is not None else (env.get("SEED_ADMIN_EMAIL") or DEFAULT_EMAIL)
    password = args.password if args.password is not None else (env.get("SEED_ADMIN_PASSWORD") or DEFAULT_PASSWORD)
    name_raw = args.name if args.name is not None else DEFAULT_NAME

    email = email_raw.strip()
    name = name_raw.strip()
    if not email:
        raise ValueError("admin email must not be empty")
    if not password:
        raise ValueError("admin password must not be empty")
    if not name:
        raise ValueError("admin name must not be empty")
    return AdminSeedConfig(email=email, password=password, name=name)


def hash_admin_password(password: str, auth_service: AuthService | None = None) -> str:
    """Hash using the same bcrypt helper the registration flow uses."""
    service = auth_service or AuthService()
    return service._hash_password(password)


def plan_admin_seed(
    existing: User | None,
    config: AdminSeedConfig,
    password_hash: str,
) -> AdminSeedPlan:
    """Decide between creating a new admin and promoting the existing user."""
    if existing is None:
        return AdminSeedPlan(
            action="create",
            email=config.email,
            name=config.name,
            password_hash=password_hash,
        )
    # Keep the existing display name on re-runs; only guarantee admin access.
    return AdminSeedPlan(
        action="promote",
        email=existing.email,
        name=existing.name,
        password_hash=password_hash,
    )


def apply_admin_seed_plan(existing: User | None, plan: AdminSeedPlan) -> User:
    """Apply the plan to an ORM User instance (no database access)."""
    if existing is None:
        return User(
            email=plan.email,
            password_hash=plan.password_hash,
            name=plan.name,
            role=UserRole.ADMIN,
            is_verified=True,
        )
    existing.role = UserRole.ADMIN
    existing.password_hash = plan.password_hash
    existing.is_verified = True
    return existing


def format_summary(plan: AdminSeedPlan) -> str:
    """Short human summary — never includes the password or the hash."""
    verb = "created" if plan.action == "create" else "updated"
    return f"{verb} admin user {plan.email} (role=admin, verified=true)"


async def seed_admin(config: AdminSeedConfig) -> AdminSeedPlan:
    """Create or promote the admin user in the database."""
    password_hash = hash_admin_password(config.password)
    async with async_session() as session:
        existing = await session.scalar(select(User).where(User.email == config.email))
        plan = plan_admin_seed(existing, config, password_hash)
        user = apply_admin_seed_plan(existing, plan)
        if existing is None:
            session.add(user)
        await session.commit()
        return plan


def main(
    argv: Sequence[str] | None = None,
    env: Mapping[str, str] | None = None,
) -> AdminSeedPlan:
    config = resolve_config(argv=argv, env=env)
    plan = asyncio.run(seed_admin(config))
    logger.info("%s", format_summary(plan))
    return plan


if __name__ == "__main__":
    main()
