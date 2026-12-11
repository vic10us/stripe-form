import { StripeForm, StripeCardPreview, formatExpiry, normalizeBrand } from '../src/index';
import type { Stripe, StripeCardElement, StripeCardElementChangeEvent } from '../src/stripe';

type Handler = (e?: StripeCardElementChangeEvent) => void;

function fakeStripe(overrides: Partial<Stripe> = {}) {
  const handlers: Record<string, Handler[]> = {};
  const element = {
    mount: vi.fn(),
    destroy: vi.fn(),
    clear: vi.fn(),
    focus: vi.fn(),
    on: vi.fn((event: string, h: Handler) => {
      (handlers[event] ??= []).push(h);
    }),
  } as unknown as StripeCardElement & { mount: ReturnType<typeof vi.fn>; clear: ReturnType<typeof vi.fn> };
  const create = vi.fn(() => element);
  const stripe: Stripe = {
    elements: vi.fn(() => ({ create })),
    createPaymentMethod: vi.fn(async () => ({
      paymentMethod: {
        id: 'pm_123',
        card: { brand: 'amex', last4: '0005', exp_month: 4, exp_year: 2031, country: 'US' },
      },
    })),
    createToken: vi.fn(async () => ({
      token: {
        id: 'tok_123',
        card: { id: 'card_123', brand: 'American Express', last4: '0005', exp_month: 4, exp_year: 2031, country: 'US' },
      },
    })),
    ...overrides,
  };
  const fire = (event: string, e?: StripeCardElementChangeEvent) => handlers[event]?.forEach((h) => h(e));
  return { stripe, element, create, fire };
}

const shadow = (el: Element) => el.shadowRoot!;
const part = (el: Element, name: string) => shadow(el).querySelector<HTMLElement>(`[part~="${name}"]`)!;

describe('helpers', () => {
  it('normalizes Token display names and PaymentMethod codes to the same ids', () => {
    expect(normalizeBrand('American Express')).toBe('amex');
    expect(normalizeBrand('amex')).toBe('amex');
    expect(normalizeBrand('Diners Club')).toBe('diners');
    expect(normalizeBrand('MasterCard')).toBe('mastercard');
    expect(normalizeBrand('eftpos_au')).toBe('unknown');
    expect(normalizeBrand(undefined)).toBe('unknown');
  });

  it('formats expiry as MM/YY', () => {
    expect(formatExpiry(1, 2030)).toBe('01/30');
    expect(formatExpiry('12', '27')).toBe('12/27');
    expect(formatExpiry(null, 2030)).toBe('');
  });
});

describe('<stripe-card-preview>', () => {
  let el: StripeCardPreview;
  beforeEach(() => {
    el = document.createElement('stripe-card-preview');
    document.body.append(el);
  });
  afterEach(() => el.remove());

  it('renders brand, last four and expiry', () => {
    el.setAttribute('card-type', 'visa');
    el.setAttribute('last-four', '4242');
    el.setAttribute('expiry-month', '3');
    el.setAttribute('expiry-year', '2029');
    expect(part(el, 'logo').querySelector('svg')!.getAttribute('aria-label')).toBe('Visa');
    expect(part(el, 'last-four').textContent).toBe('•••• ending in 4242');
    expect(part(el, 'expiry').textContent).toBe('Expires 03/29');
  });

  it('falls back to a generic card mark for unknown brands', () => {
    el.setAttribute('card-type', 'unionpay');
    expect(part(el, 'logo').querySelector('svg')!.getAttribute('aria-label')).toBe('Card');
  });

  it('shows the default badge and can hide the remove button', () => {
    expect(part(el, 'badge').hidden).toBe(true);
    el.defaultCard = true;
    expect(part(el, 'badge').hidden).toBe(false);
    el.noRemove = true;
    expect(part(el, 'remove-button').hidden).toBe(true);
  });

  it('fires stripe-card-preview-removed', () => {
    const spy = vi.fn();
    el.addEventListener('stripe-card-preview-removed', spy);
    part(el, 'remove-button').click();
    expect(spy).toHaveBeenCalledTimes(1);
  });
});

describe('<stripe-form>', () => {
  let el: StripeForm;

  beforeEach(() => {
    el = document.createElement('stripe-form');
    document.body.append(el);
  });
  afterEach(() => {
    el.remove();
    document.body.innerHTML = '';
  });

  it('is registered and shows the add button with no card', () => {
    expect(customElements.get('stripe-form')).toBe(StripeForm);
    expect(part(el, 'add-button').hidden).toBe(false);
    expect(part(el, 'preview').hidden).toBe(true);
    expect(el.hasCard).toBe(false);
  });

  it('mounts the Stripe card field in a light-DOM child when opened', async () => {
    const f = fakeStripe();
    el.stripe = f.stripe;
    await el.open();
    const mountTarget = f.element.mount.mock.calls[0][0] as HTMLElement;
    expect(mountTarget.parentElement).toBe(el);
    expect(mountTarget.slot).toBe('card-field');
    expect(f.element.focus).toHaveBeenCalled();
  });

  it('creates a PaymentMethod by default and shows the saved card', async () => {
    const f = fakeStripe();
    el.stripe = f.stripe;
    const added = vi.fn();
    el.addEventListener('stripe-card-added', added);
    await el.open();
    const id = await el.submit();

    expect(id).toBe('pm_123');
    expect(f.stripe.createPaymentMethod).toHaveBeenCalledWith({ type: 'card', card: f.element });
    expect(el.value).toBe('pm_123');
    expect(el.paymentMethodId).toBe('pm_123');
    expect(el.cardToken).toBe('');
    expect(el.cardType).toBe('amex');
    expect(el.lastFour).toBe('0005');
    expect(el.expiryMonth).toBe(4);
    expect(el.expiryYear).toBe(2031);
    expect(el.country).toBe('US');
    expect(part(el, 'add-button').hidden).toBe(true);
    expect(part(el, 'preview').hidden).toBe(false);
    expect(part(el, 'preview').getAttribute('last-four')).toBe('0005');
    expect(added.mock.calls[0][0].detail).toMatchObject({ mode: 'payment-method', id: 'pm_123', card: { brand: 'amex' } });
  });

  it('creates a legacy Token in token mode', async () => {
    const f = fakeStripe();
    el.mode = 'token';
    el.stripe = f.stripe;
    await el.open();
    await el.submit();

    expect(f.stripe.createToken).toHaveBeenCalledWith(f.element);
    expect(f.stripe.createPaymentMethod).not.toHaveBeenCalled();
    expect(el.cardToken).toBe('tok_123');
    expect(el.paymentMethodId).toBe('');
    expect(el.cardId).toBe('card_123');
    expect(el.cardType).toBe('amex');
  });

  it('shows Stripe errors in the dialog and fires stripe-card-error', async () => {
    const f = fakeStripe({
      createPaymentMethod: vi.fn(async () => ({ error: { type: 'card_error', message: 'Your card number is incomplete.' } })),
    });
    el.stripe = f.stripe;
    const failed = vi.fn();
    el.addEventListener('stripe-card-error', failed);
    await el.open();
    expect(await el.submit()).toBeNull();

    expect(el.errorMessage).toBe('Your card number is incomplete.');
    expect(part(el, 'error').hidden).toBe(false);
    expect(el.hasCard).toBe(false);
    expect(failed.mock.calls[0][0].detail.error.message).toBe('Your card number is incomplete.');
  });

  it('shows live validation errors from the card field', async () => {
    const f = fakeStripe();
    el.stripe = f.stripe;
    await el.open();
    f.fire('change', { complete: false, empty: false, error: { message: 'Your card has expired.' } });
    expect(el.errorMessage).toBe('Your card has expired.');
    expect(part(el, 'field').classList.contains('invalid')).toBe(true);
    f.fire('change', { complete: true, empty: false });
    expect(el.errorMessage).toBe('');
  });

  it('explains a missing publishable key instead of failing silently', async () => {
    await el.open();
    expect(el.errorMessage).toMatch(/publishable key/);
  });

  it('refuses secret keys', async () => {
    el.stripePublishableKey = 'sk_test_abc';
    await el.open();
    expect(el.errorMessage).toMatch(/secret key/);
  });

  it('removes the saved card via the preview and fires stripe-card-removed', async () => {
    const f = fakeStripe();
    el.stripe = f.stripe;
    await el.submit();
    const removed = vi.fn();
    el.addEventListener('stripe-card-removed', removed);

    const preview = part(el, 'preview');
    part(preview, 'remove-button').click();

    expect(el.hasCard).toBe(false);
    expect(el.value).toBe('');
    expect(part(el, 'add-button').hidden).toBe(false);
    expect(removed.mock.calls[0][0].detail).toMatchObject({ id: 'pm_123', card: { last4: '0005' } });
  });

  it('shows an existing card from attributes', () => {
    el.setAttribute('value', 'pm_existing');
    el.setAttribute('card-type', 'visa');
    el.setAttribute('last-four', '4242');
    expect(el.hasCard).toBe(true);
    expect(part(el, 'preview').hidden).toBe(false);
  });

  it('clears the card field when the dialog closes', async () => {
    const f = fakeStripe();
    el.stripe = f.stripe;
    await el.open();
    el.close();
    // The dialog's close event is dispatched asynchronously.
    await vi.waitFor(() => expect(f.element.clear).toHaveBeenCalled());
  });

  it('does not open while disabled', async () => {
    const f = fakeStripe();
    el.stripe = f.stripe;
    el.disabled = true;
    await el.open();
    expect(f.create).not.toHaveBeenCalled();
    expect((part(el, 'add-button') as HTMLButtonElement).disabled).toBe(true);
  });

  it('builds its dialog form when parsed inside a page <form>', () => {
    const host = document.createElement('div');
    host.innerHTML = '<form><stripe-form name="pm"></stripe-form></form>';
    document.body.append(host);
    const inner = host.querySelector('stripe-form')!;
    expect(inner.shadowRoot!.querySelector('dialog form')).not.toBeNull();
    expect(inner.form).toBe(host.querySelector('form'));
  });

  it('participates in forms', async () => {
    const form = document.createElement('form');
    const f = fakeStripe();
    const field = document.createElement('stripe-form');
    field.name = 'payment_method';
    field.required = true;
    form.append(field);
    document.body.append(form);
    field.stripe = f.stripe;

    expect(field.form).toBe(form);
    expect(field.checkValidity()).toBe(false);
    await field.submit();
    expect(field.checkValidity()).toBe(true);
    expect(new FormData(form).get('payment_method')).toBe('pm_123');

    form.reset();
    expect(field.hasCard).toBe(false);
  });
});
