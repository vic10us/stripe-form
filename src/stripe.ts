/**
 * Minimal Stripe.js v3 typings for the parts this package uses, plus a loader.
 *
 * Stripe requires Stripe.js to be loaded from https://js.stripe.com (it must not
 * be bundled), so the script is injected on first use. If the page already
 * loaded it, the existing global is reused.
 */

export interface StripeError {
  type?: string;
  code?: string;
  message?: string;
}

export interface StripeCardElementChangeEvent {
  complete: boolean;
  empty: boolean;
  brand?: string;
  error?: StripeError;
}

export interface StripeCardElement {
  mount(target: HTMLElement): void;
  unmount?(): void;
  destroy(): void;
  clear(): void;
  focus(): void;
  update?(options: Record<string, unknown>): void;
  on(event: 'change', handler: (e: StripeCardElementChangeEvent) => void): unknown;
  on(event: 'ready' | 'focus' | 'blur', handler: () => void): unknown;
}

export interface StripeElements {
  create(type: 'card', options?: Record<string, unknown>): StripeCardElement;
}

/** The `card` object on a Token (brand is a display name, e.g. "American Express"). */
export interface StripeTokenCard {
  id: string;
  brand: string;
  last4: string;
  exp_month: number;
  exp_year: number;
  country?: string | null;
}

export interface StripeToken {
  id: string;
  card?: StripeTokenCard;
}

/** The `card` object on a PaymentMethod (brand is a code, e.g. "amex"). */
export interface StripePaymentMethodCard {
  brand: string;
  last4: string;
  exp_month: number;
  exp_year: number;
  country?: string | null;
}

export interface StripePaymentMethod {
  id: string;
  card?: StripePaymentMethodCard;
}

export interface Stripe {
  elements(options?: Record<string, unknown>): StripeElements;
  createToken(card: StripeCardElement): Promise<{ token?: StripeToken; error?: StripeError }>;
  createPaymentMethod(options: {
    type: 'card';
    card: StripeCardElement;
    billing_details?: Record<string, unknown>;
  }): Promise<{ paymentMethod?: StripePaymentMethod; error?: StripeError }>;
}

export type StripeConstructor = (publishableKey: string, options?: Record<string, unknown>) => Stripe;

declare global {
  interface Window {
    Stripe?: StripeConstructor;
  }
}

export const STRIPE_JS_URL = 'https://js.stripe.com/v3/';

let loading: Promise<StripeConstructor> | null = null;

/** Load Stripe.js v3 once per page and resolve with the global `Stripe` function. */
export function loadStripeJs(): Promise<StripeConstructor> {
  if (window.Stripe) return Promise.resolve(window.Stripe);
  if (loading) return loading;

  loading = new Promise<StripeConstructor>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src^="${STRIPE_JS_URL}"]`);
    const script = existing ?? Object.assign(document.createElement('script'), { src: STRIPE_JS_URL, async: true });
    const fail = () => {
      loading = null;
      reject(new Error('Stripe.js could not be loaded. Check the network connection and any content blockers.'));
    };
    script.addEventListener('load', () => (window.Stripe ? resolve(window.Stripe) : fail()), { once: true });
    script.addEventListener('error', fail, { once: true });
    if (!existing) document.head.append(script);
  });
  return loading;
}

/** Map Token display names and PaymentMethod codes to one set of brand ids. */
export function normalizeBrand(brand: string | undefined | null): string {
  const b = (brand ?? '').toLowerCase().trim();
  const map: Record<string, string> = {
    amex: 'amex',
    'american express': 'amex',
    visa: 'visa',
    mastercard: 'mastercard',
    discover: 'discover',
    diners: 'diners',
    'diners club': 'diners',
    jcb: 'jcb',
    unionpay: 'unionpay',
  };
  return map[b] ?? 'unknown';
}
