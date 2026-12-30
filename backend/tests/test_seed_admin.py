"""Unit tests for scripts/seed_admin.py — no database required."""

import pytest

from app.models.user import User, UserRole
from app.services.auth_service import AuthService
from scripts.seed_admin import (
    DEFAULT_EMAIL,
    DEFAULT_NAME,
    DEFAULT_PASSWORD,
    AdminSeedConfig,
    apply_admin_seed_plan,
    format_summary,
    hash_admin_password,
    plan_admin_seed,
    resolve_config,
)


# ---------------------------------------------------------------------------
# Argument / environment resolution
# ---------------------------------------------------------------------------


def test_defaults_when_no_args_or_env():
    config = resolve_config(argv=[], env={})

    assert config == AdminSeedConfig(
        email=DEFAULT_EMAIL,
        password=DEFAULT_PASSWORD,
        name=DEFAULT_NAME,
    )
    assert config.email == "admin@example.com"
    assert config.password == "admin123456"
    assert config.name == "Admin"


def test_env_supplies_email_and_password_when_cli_omits_them():
    env = {
        "SEED_ADMIN_EMAIL": "ops@example.com",
        "SEED_ADMIN_PASSWORD": "env-password-123",
    }

    config = resolve_config(argv=[], env=env)

    assert config.email == "ops@example.com"
    assert config.password == "env-password-123"
    assert config.name == DEFAULT_NAME


def test_cli_overrides_env():
    env = {
        "SEED_ADMIN_EMAIL": "ops@example.com",
        "SEED_ADMIN_PASSWORD": "env-password-123",
    }

    config = resolve_config(
        argv=["--email", "cli@example.com", "--password", "cli-pass-456", "--name", "Cli Admin"],
        env=env,
    )

    assert config == AdminSeedConfig(
        email="cli@example.com",
        password="cli-pass-456",
        name="Cli Admin",
    )


def test_email_is_stripped_but_case_is_preserved():
    config = resolve_config(argv=["--email", "  Admin@Example.com  "], env={})

    assert config.email == "Admin@Example.com"


@pytest.mark.parametrize(
    "argv",
    [
        ["--email", "   "],
        ["--password", ""],
        ["--name", "   "],
    ],
)
def test_rejects_blank_values(argv):
    with pytest.raises(ValueError):
        resolve_config(argv=argv, env={})


# ---------------------------------------------------------------------------
# Password hashing uses the app's own helper
# ---------------------------------------------------------------------------


def test_password_hash_round_trips_with_auth_service_verify():
    auth = AuthService()
    password = "s3cret-admin-pass"

    hashed = hash_admin_password(password, auth_service=auth)

    assert hashed != password
    assert auth._verify_password(password, hashed) is True
    assert auth._verify_password("wrong-password", hashed) is False


def test_default_password_verifies_against_fresh_hash():
    auth = AuthService()
    hashed = hash_admin_password(DEFAULT_PASSWORD)

    assert auth._verify_password(DEFAULT_PASSWORD, hashed) is True


# ---------------------------------------------------------------------------
# Upsert planning (create vs promote)
# ---------------------------------------------------------------------------


def _config(name: str = "Admin") -> AdminSeedConfig:
    return AdminSeedConfig(email="admin@example.com", password="admin123456", name=name)


def test_plan_creates_user_when_email_is_absent():
    plan = plan_admin_seed(None, _config(), "new-hash")

    assert plan.action == "create"
    assert plan.email == "admin@example.com"
    assert plan.name == "Admin"
    assert plan.password_hash == "new-hash"

    user = apply_admin_seed_plan(None, plan)

    assert user.email == "admin@example.com"
    assert user.name == "Admin"
    assert user.role == UserRole.ADMIN
    assert user.is_verified is True
    assert user.password_hash == "new-hash"


def test_plan_promotes_existing_customer_and_refreshes_credentials():
    existing = User(
        email="admin@example.com",
        name="Existing Name",
        password_hash="old-hash",
        role=UserRole.CUSTOMER,
        is_verified=False,
    )

    plan = plan_admin_seed(existing, _config(name="Ignored Name"), "fresh-hash")

    assert plan.action == "promote"
    assert plan.name == "Existing Name"

    user = apply_admin_seed_plan(existing, plan)

    assert user is existing
    assert user.role == UserRole.ADMIN
    assert user.is_verified is True
    assert user.password_hash == "fresh-hash"
    assert user.name == "Existing Name"


def test_plan_promote_is_idempotent_for_existing_admin():
    existing = User(
        email="admin@example.com",
        name="Admin",
        password_hash="old-hash",
        role=UserRole.ADMIN,
        is_verified=True,
    )

    plan = plan_admin_seed(existing, _config(), "rotated-hash")
    user = apply_admin_seed_plan(existing, plan)

    assert plan.action == "promote"
    assert user.role == UserRole.ADMIN
    assert user.is_verified is True
    assert user.password_hash == "rotated-hash"


# ---------------------------------------------------------------------------
# Summary output
# ---------------------------------------------------------------------------


def test_summary_never_leaks_password_or_hash():
    config = AdminSeedConfig(
        email="admin@example.com",
        password="super-secret-password",
        name="Admin",
    )
    plan = plan_admin_seed(None, config, "bcrypt-hash-value")

    summary = format_summary(plan)

    assert "admin@example.com" in summary
    assert "created" in summary
    assert "super-secret-password" not in summary
    assert "bcrypt-hash-value" not in summary


def test_summary_reports_promotion_for_existing_user():
    existing = User(
        email="admin@example.com",
        name="Admin",
        password_hash="old-hash",
        role=UserRole.CUSTOMER,
        is_verified=False,
    )
    plan = plan_admin_seed(existing, _config(), "fresh-hash")

    summary = format_summary(plan)

    assert "updated" in summary
    assert "admin@example.com" in summary
    assert "fresh-hash" not in summary
