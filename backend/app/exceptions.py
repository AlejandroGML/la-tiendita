"""Shared exception classes for the application.

Moved here from individual service modules to break circular imports:
- ``StripeError`` was defined in ``stripe_service.py``
- ``StockInsufficientError`` was defined in ``order_service.py``
"""


class StripeError(RuntimeError):
    """Raised when a Stripe API call fails."""


class PaymentProviderNotConfiguredError(RuntimeError):
    """Raised when a payment provider lacks the credentials it needs.

    Carries a stable machine-readable ``code`` so API consumers can tell
    a missing configuration apart from a runtime provider failure.
    """

    def __init__(
        self,
        message: str,
        *,
        code: str = "PAYMENT_PROVIDER_NOT_CONFIGURED",
    ) -> None:
        super().__init__(message)
        self.code = code


class StockInsufficientError(ValueError):
    """Raised when one or more cart items exceed available stock."""
