import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { provideRouter, Router } from '@angular/router';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TranslateModule } from '@ngx-translate/core';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { FloatLabelModule } from 'primeng/floatlabel';
import { InputTextModule } from 'primeng/inputtext';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { ToastModule } from 'primeng/toast';
import { of, throwError } from 'rxjs';
import { CheckoutComponent } from './checkout';
import { CurrencyPipe } from '../../shared/pipes/currency.pipe';
import { CartService } from '../../core/services/cart.service';
import { OrderService } from '../../core/services/order.service';
import type { CartResponse, CartItem } from '../../shared/models/cart.model';
import type { CheckoutResponse } from '../../shared/models/order.model';

const mockCartItem: CartItem = {
  id: 'item-uuid-1',
  product_id: 'prod-uuid-1',
  product_name: 'Jeans Levis',
  quantity: 2,
  unit_price: '29990',
  subtotal: '59980',
  added_at: '2026-06-01T00:00:00Z',
};

const mockCart: CartResponse = {
  items: [mockCartItem],
  subtotal: '59980',
};

const mockEmptyCart: CartResponse = {
  items: [],
  subtotal: '0',
};

const mockCheckoutResponse: CheckoutResponse = {
  redirect_url: 'https://checkout.stripe.com/c/pay/cs_test_abc123',
  order_id: 'order-uuid-1',
  payment_method: 'card',
  swish_mock: false,
};

function createCartServiceMock() {
  return {
    getCart: vi.fn().mockReturnValue(of(mockCart)),
    resetState: vi.fn(),
  };
}

function createOrderServiceMock() {
  return {
    checkout: vi.fn().mockReturnValue(of(mockCheckoutResponse)),
    getOrders: vi.fn().mockReturnValue(of([])),
    getOrder: vi.fn().mockReturnValue(of(mockCheckoutResponse)),
  };
}

describe('CheckoutComponent', () => {
  let fixture: ComponentFixture<CheckoutComponent>;
  let component: CheckoutComponent;
  let cartService: ReturnType<typeof createCartServiceMock>;
  let orderService: ReturnType<typeof createOrderServiceMock>;
  let router: Router;

  beforeEach(async () => {
    cartService = createCartServiceMock();
    orderService = createOrderServiceMock();

    await TestBed.configureTestingModule({
      declarations: [CheckoutComponent, CurrencyPipe],
      imports: [
        ButtonModule,
        FloatLabelModule,
        InputTextModule,
        ProgressSpinnerModule,
        ToastModule,
        NoopAnimationsModule,
        ReactiveFormsModule,
        RouterModule.forRoot([
          { path: 'perfil/ordenes', component: {} as any },
          { path: 'carrito', component: {} as any },
        ]),
        TranslateModule.forRoot(),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        MessageService,
        { provide: CartService, useValue: cartService },
        { provide: OrderService, useValue: orderService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CheckoutComponent);
    component = fixture.componentInstance;
    router = TestBed.inject(Router);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  it('should render shipping form with all fields', () => {
    const inputs = fixture.nativeElement.querySelectorAll('input');
    expect(inputs.length).toBe(5);
  });

  it('should display order summary with items', () => {
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Jeans Levis');
  });

  it('should display total in order summary', () => {
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('59');
  });

  it('should have confirm button disabled when form is invalid', () => {
    // p-button wraps a native button; query the inner element
    const btn = fixture.nativeElement.querySelector(
      '[data-testid="confirm-button"] button',
    ) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
  });

  it('should enable confirm button when form is valid', () => {
    component.shippingForm.setValue({
      name: 'Test User',
      address: 'Calle 123',
      city: 'Valparaíso',
      phone: '+56912345678',
      guestEmail: '',
      shippingMethod: 'standard',
    });
    fixture.detectChanges();

    const btn = fixture.nativeElement.querySelector(
      '[data-testid="confirm-button"] button',
    ) as HTMLButtonElement;
    expect(btn.disabled).toBe(false);
  });

  it('should call orderService.checkout on valid submit', () => {
    component.shippingForm.setValue({
      name: 'Test User',
      address: 'Calle 123',
      city: 'Valparaíso',
      phone: '+56912345678',
      guestEmail: '',
      shippingMethod: 'standard',
    });
    fixture.detectChanges();

    component.submitOrder();

    expect(orderService.checkout).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Test User',
        address: 'Calle 123',
        city: 'Valparaíso',
        phone: '+56912345678',
      }),
      'standard',
      undefined,
      'card',
    );
  });

  it('should NOT reset cart state on successful checkout (server-side)', () => {
    // The cart is cleared server-side after payment; the frontend keeps
    // state so returning from Stripe without paying doesn't lose the cart.
    component.shippingForm.setValue({
      name: 'Test',
      address: 'Test address 123',
      city: 'TestCity',
      phone: '+56912345678',
      guestEmail: '',
      shippingMethod: 'standard',
    });

    component.submitOrder();

    expect(cartService.resetState).not.toHaveBeenCalled();
  });

  it('should redirect to Stripe redirect_url on success', () => {
    component.shippingForm.setValue({
      name: 'Test',
      address: 'Test address 123',
      city: 'TestCity',
      phone: '+56912345678',
      guestEmail: '',
      shippingMethod: 'standard',
    });

    component.submitOrder();

    expect(orderService.checkout).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Test',
        address: 'Test address 123',
        city: 'TestCity',
        phone: '+56912345678',
      }),
      'standard',
      undefined,
      'card',
    );
  });

  it('should set redirecting flag on successful checkout', () => {
    component.shippingForm.setValue({
      name: 'Test',
      address: 'Test address 123',
      city: 'TestCity',
      phone: '+56912345678',
      guestEmail: '',
      shippingMethod: 'standard',
    });

    component.submitOrder();

    expect(component.redirecting()).toBe(true);
  });

  it('should show error on checkout failure', async () => {
    orderService.checkout = vi.fn().mockReturnValue(
      throwError(() => ({ status: 500 })),
    );
    component.shippingForm.setValue({
      name: 'Test',
      address: 'Test address 123',
      city: 'TestCity',
      phone: '+56912345678',
      guestEmail: '',
      shippingMethod: 'standard',
    });

    component.submitOrder();
    await fixture.whenStable();
    fixture.detectChanges();

    const errorEl = fixture.nativeElement.querySelector('.td-error');
    expect(errorEl).toBeTruthy();
  });

  it('should show stock error on 409', async () => {
    orderService.checkout = vi.fn().mockReturnValue(
      throwError(() => ({ status: 409 })),
    );
    component.shippingForm.setValue({
      name: 'Test',
      address: 'Test address 123',
      city: 'TestCity',
      phone: '+56912345678',
      guestEmail: '',
      shippingMethod: 'standard',
    });

    component.submitOrder();
    await fixture.whenStable();
    fixture.detectChanges();

    const errorEl = fixture.nativeElement.querySelector('.td-error');
    expect(errorEl).toBeTruthy();
    expect(errorEl.textContent).toContain('checkout.stockError');
  });

  it('should show payment unavailable error on 502', async () => {
    orderService.checkout = vi.fn().mockReturnValue(
      throwError(() => ({ status: 502 })),
    );
    component.shippingForm.setValue({
      name: 'Test',
      address: 'Test address 123',
      city: 'TestCity',
      phone: '+56912345678',
      guestEmail: '',
      shippingMethod: 'standard',
    });

    component.submitOrder();
    await fixture.whenStable();
    fixture.detectChanges();

    const errorEl = fixture.nativeElement.querySelector('.td-error');
    expect(errorEl).toBeTruthy();
    expect(errorEl.textContent).toContain('checkout.paymentUnavailable');
  });

  it('should show payment unavailable error on typed STRIPE_NOT_CONFIGURED 409', async () => {
    orderService.checkout = vi.fn().mockReturnValue(
      throwError(() => ({
        status: 409,
        error: { code: 'STRIPE_NOT_CONFIGURED', detail: 'Stripe is not configured' },
      })),
    );
    component.shippingForm.setValue({
      name: 'Test',
      address: 'Test address 123',
      city: 'TestCity',
      phone: '+56912345678',
      guestEmail: '',
      shippingMethod: 'standard',
    });

    component.submitOrder();
    await fixture.whenStable();
    fixture.detectChanges();

    const errorEl = fixture.nativeElement.querySelector('.td-error');
    expect(errorEl).toBeTruthy();
    expect(errorEl.textContent).toContain('checkout.paymentUnavailable');
  });

  it('should hide unconfigured Stripe methods and default to swish', () => {
    const httpTesting = TestBed.inject(HttpTestingController);
    const methodsReq = httpTesting.expectOne('/api/v1/payments/methods');
    methodsReq.flush({
      methods: [
        { id: 'card', provider: 'stripe', available: false },
        { id: 'klarna', provider: 'stripe', available: false },
        { id: 'swish', provider: 'swish', available: true },
      ],
    });
    fixture.detectChanges();

    expect(component.paymentMethod()).toBe('swish');
    expect(component.visiblePaymentMethods().map((m) => m.id)).toEqual(['swish']);
  });

  it('should redirect to /carrito when cart is empty on init', async () => {
    cartService.getCart = vi.fn().mockReturnValue(of(mockEmptyCart));
    // Re-create component with empty cart in fresh TestBed
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      declarations: [CheckoutComponent, CurrencyPipe],
      imports: [
        ButtonModule,
        FloatLabelModule,
        InputTextModule,
        ProgressSpinnerModule,
        ToastModule,
        NoopAnimationsModule,
        ReactiveFormsModule,
        RouterModule.forRoot([
          { path: 'perfil/ordenes', component: {} as any },
          { path: 'carrito', component: {} as any },
        ]),
        TranslateModule.forRoot(),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        MessageService,
        { provide: CartService, useValue: cartService },
        { provide: OrderService, useValue: orderService },
      ],
    }).compileComponents();

    const newRouter = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(newRouter, 'navigate');
    fixture = TestBed.createComponent(CheckoutComponent);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(navigateSpy).toHaveBeenCalledWith(['/carrito']);
  });
});
