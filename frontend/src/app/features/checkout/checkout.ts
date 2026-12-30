import { Component, OnDestroy, OnInit, computed, signal } from '@angular/core';
import { FormBuilder, Validators, type FormGroup } from '@angular/forms';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { Subject, takeUntil } from 'rxjs';
import { HttpClient } from '@angular/common/http';
import type { CartResponse, CartItem } from '../../shared/models/cart.model';
import type { CheckoutResponse, PaymentMethod, ShippingAddress, ShippingMethod } from '../../shared/models/order.model';
import { CartService } from '../../core/services/cart.service';
import { OrderService } from '../../core/services/order.service';
import { AuthStateService } from '../../core/services/auth-state.service';

@Component({
  selector: 'app-checkout',
  templateUrl: './checkout.html',
  styleUrls: ['./checkout.scss'],
  standalone: false,
})
export class CheckoutComponent implements OnInit, OnDestroy {
  private readonly destroy$ = new Subject<void>();

  readonly cart = signal<CartResponse | null>(null);
  readonly loading = signal(true);
  readonly submitting = signal(false);
  readonly redirecting = signal(false);
  readonly error = signal<string | null>(null);
  readonly isGuest = signal(false);
  readonly shippingMethods = signal<ShippingMethod[]>([]);
  readonly selectedShipping = signal<ShippingMethod | null>(null);
  readonly paymentMethod = signal<PaymentMethod>('card');
  readonly paymentMethods: { id: PaymentMethod; label: string; icon: string }[] = [
    { id: 'card', label: 'Tarjeta', icon: 'pi pi-credit-card' },
    { id: 'klarna', label: 'Klarna', icon: 'pi pi-wallet' },
    { id: 'swish', label: 'Swish', icon: 'pi pi-mobile' },
  ];
  private readonly availableMethodIds = signal<PaymentMethod[] | null>(null);
  readonly visiblePaymentMethods = computed(() => {
    const ids = this.availableMethodIds();
    return ids
      ? this.paymentMethods.filter((method) => ids.includes(method.id))
      : this.paymentMethods;
  });
  readonly qrCode = signal<string | null>(null);
  readonly redirectUrl = signal<string | null>(null);

  readonly shippingForm: FormGroup;

  constructor(
    private readonly cartService: CartService,
    private readonly orderService: OrderService,
    private readonly router: Router,
    private readonly messageService: MessageService,
    private readonly authState: AuthStateService,
    private readonly http: HttpClient,
    fb: FormBuilder,
  ) {
    this.shippingForm = fb.group({
      name: ['', [Validators.required, Validators.minLength(2)]],
      address: ['', [Validators.required, Validators.minLength(5)]],
      city: ['', [Validators.required, Validators.minLength(2)]],
      phone: ['', [Validators.required, Validators.pattern(/^[\d\s\-+()]{7,20}$/)]],
      guestEmail: ['', [Validators.email]],
      shippingMethod: ['standard'],
    });
  }

  ngOnInit(): void {
    this.isGuest.set(!this.authState.isAuthenticated());
    this.cartService
      .getCart()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (cart) => {
          if (!cart) return;
          this.cart.set(cart);
          this.loading.set(false);
          if (cart.items.length === 0) {
            this.router.navigate(['/carrito']);
          }
        },
        error: () => {
          this.loading.set(false);
          this.error.set('checkout.error');
        },
      });

    // Fetch shipping methods
    this.http.get<ShippingMethod[]>('/api/v1/shipping/methods')
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (methods) => {
          this.shippingMethods.set(methods);
          // Default to standard shipping
          const standard = methods.find(m => m.id === 'standard');
          if (standard) this.selectedShipping.set(standard);
        },
      });

    // Hide payment methods whose provider is not configured (e.g. Stripe
    // card/Klarna without keys) and fall back to the first available one.
    this.http
      .get<{ methods: { id: PaymentMethod; provider: string; available: boolean }[] }>(
        '/api/v1/payments/methods',
      )
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response) => {
          const available = (response.methods ?? [])
            .filter((method) => method.available)
            .map((method) => method.id);
          if (available.length === 0) return;
          this.availableMethodIds.set(available);
          if (!available.includes(this.paymentMethod())) {
            this.paymentMethod.set(available[0]);
          }
        },
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  submitOrder(): void {
    if (this.shippingForm.invalid || this.submitting()) return;

    this.submitting.set(true);
    this.error.set(null);

    const formValue = this.shippingForm.value;
    const address: ShippingAddress = {
      name: formValue.name,
      address: formValue.address,
      city: formValue.city,
      phone: formValue.phone,
    };
    const guestEmail: string | undefined = formValue.guestEmail || undefined;
    const shippingMethod: string | undefined = formValue.shippingMethod || undefined;

    this.orderService
      .checkout(address, shippingMethod, guestEmail, this.paymentMethod())
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response: CheckoutResponse) => {
          this.submitting.set(false);
          this.redirecting.set(true);
          // Cart is cleared server-side AFTER successful payment in
          // finalize_payment.  Clearing it here would destroy the user's
          // cart if they return from Stripe without completing payment.
          if (response.qr_code) {
            // Swish: mostrar el QR para escanear con el móvil
            this.qrCode.set(response.qr_code);
            this.redirecting.set(false);
            // Modo demo: el pago se confirma solo tras "escaneo" simulado
            if (response.swish_mock && response.order_id) {
              this.autoConfirmSwish(response.order_id);
            }
          } else if (response.redirect_url) {
            // Card/Klarna: redirigir al hosted checkout
            this.redirectUrl.set(response.redirect_url);
            window.location.href = response.redirect_url;
          }
        },
        error: (err) => {
          this.submitting.set(false);
          if (err?.error?.code === 'STRIPE_NOT_CONFIGURED') {
            this.error.set('checkout.paymentUnavailable');
          } else if (err?.status === 409) {
            this.error.set('checkout.stockError');
          } else if (err?.status === 502) {
            this.error.set('checkout.paymentUnavailable');
          } else {
            this.error.set('checkout.error');
          }
        },
      });
  }

  /**
   * Demo helper: simula el escaneo del QR de Swish (modo mock) esperando
   * unos segundos y luego confirma la orden vía mock-confirm. En Swish
   * live esto lo hace el móvil del usuario — el frontend solo observa.
   */
  private autoConfirmSwish(orderId: string): void {
    setTimeout(() => {
      this.http
        .post('/api/v1/payments/swish/mock-confirm', {
          order_id: orderId,
          status: 'paid',
        })
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: () => {
            this.messageService.add({
              severity: 'success',
              summary: 'Pago confirmado',
              detail: 'Tu pedido ha sido confirmado.',
            });
            this.router.navigate(['/checkout/success'], {
              queryParams: {
                order_id: orderId,
                guest: this.isGuest() ? '1' : undefined,
              },
            });
          },
          error: () => {
            // El mock-confirm puede fallar si la orden ya fue confirmada
            // (doble submit) — en ese caso navegamos igualmente a éxito.
            this.router.navigate(['/checkout/success'], {
              queryParams: {
                order_id: orderId,
                guest: this.isGuest() ? '1' : undefined,
              },
            });
          },
        });
    }, 2500); // tiempo simulado de escaneo
  }

  get items(): CartItem[] {
    return this.cart()?.items ?? [];
  }

  get total(): string {
    return this.cart()?.subtotal ?? '0';
  }

  get totalWithShipping(): number {
    const subtotal = parseFloat(this.cart()?.subtotal ?? '0');
    const shipping = this.selectedShipping()?.price ?? 0;
    return subtotal + shipping;
  }

  get totalSavings(): string {
    return this.cart()?.total_savings ?? '0';
  }

  selectShipping(method: ShippingMethod): void {
    this.selectedShipping.set(method);
    this.shippingForm.patchValue({ shippingMethod: method.id });
  }

  selectPaymentMethod(method: PaymentMethod): void {
    this.paymentMethod.set(method);
    this.qrCode.set(null);
  }
}
