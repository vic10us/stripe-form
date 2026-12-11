/**
 * A stand-in for Stripe.js used by the demo page, so the component can be tried
 * without a Stripe account or network access. Nothing here talks to Stripe.
 *
 * It mimics the small surface <stripe-form> uses: elements().create('card'),
 * createPaymentMethod() and createToken(), including Stripe's error shapes for
 * incomplete, invalid and declined cards.
 */
import type {
  Stripe,
  StripeCardElement,
  StripeCardElementChangeEvent,
  StripeError,
  StripePaymentMethod,
  StripeToken,
} from '../src/stripe';

const DECLINED = '4000000000000002';

const BRANDS: { code: string; name: string; test: RegExp; cvc: number }[] = [
  { code: 'amex', name: 'American Express', test: /^3[47]/, cvc: 4 },
  { code: 'visa', name: 'Visa', test: /^4/, cvc: 3 },
  { code: 'mastercard', name: 'MasterCard', test: /^(5[1-5]|2(2[2-9]|[3-6]\d|7[01]|720))/, cvc: 3 },
  { code: 'discover', name: 'Discover', test: /^(6011|65|64[4-9])/, cvc: 3 },
  { code: 'diners', name: 'Diners Club', test: /^(36|30[0-5]|38)/, cvc: 3 },
  { code: 'jcb', name: 'JCB', test: /^35/, cvc: 3 },
  { code: 'unionpay', name: 'UnionPay', test: /^62/, cvc: 3 },
];

const brandOf = (digits: string) => BRANDS.find((b) => b.test.test(digits));
const lengthFor = (digits: string) => (brandOf(digits)?.code === 'amex' ? 15 : brandOf(digits)?.code === 'diners' ? 14 : 16);

function luhn(digits: string): boolean {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
}

function formatNumber(digits: string): string {
  if (brandOf(digits)?.code === 'amex') {
    return [digits.slice(0, 4), digits.slice(4, 10), digits.slice(10, 15)].filter(Boolean).join(' ');
  }
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

const randomId = (prefix: string) =>
  `${prefix}_mock_${Array.from(crypto.getRandomValues(new Uint8Array(9)), (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 14)}`;

interface CardState {
  number: string;
  expMonth: number;
  expYear: number;
  cvc: string;
}

class MockCardElement implements StripeCardElement {
  #handlers: Record<string, ((e?: StripeCardElementChangeEvent) => void)[]> = {};
  #root: HTMLElement | null = null;
  #number!: HTMLInputElement;
  #exp!: HTMLInputElement;
  #cvc!: HTMLInputElement;
  #options: Record<string, unknown>;

  constructor(options: Record<string, unknown> = {}) {
    this.#options = options;
  }

  on(event: 'change', handler: (e: StripeCardElementChangeEvent) => void): this;
  on(event: 'ready' | 'focus' | 'blur', handler: () => void): this;
  on(event: string, handler: (e: StripeCardElementChangeEvent) => void): this {
    (this.#handlers[event] ??= []).push(handler as (e?: StripeCardElementChangeEvent) => void);
    return this;
  }

  #fire(event: string, e?: StripeCardElementChangeEvent) {
    this.#handlers[event]?.forEach((h) => h(e));
  }

  mount(target: HTMLElement): void {
    const base = ((this.#options.style as Record<string, Record<string, string>> | undefined)?.base ?? {}) as Record<string, string>;
    const root = document.createElement('div');
    root.style.cssText = `display:flex;gap:.75em;align-items:center;font-family:${base.fontFamily ?? 'inherit'};font-size:${base.fontSize ?? '16px'};color:${base.color ?? 'inherit'}`;
    const input = (name: string, placeholder: string, width: string, label: string) => {
      const el = document.createElement('input');
      // No `name`: these sit inside the page's <form> and must never be submitted with it.
      Object.assign(el, { placeholder, inputMode: 'numeric', autocomplete: 'off', spellcheck: false });
      el.dataset.mock = name;
      el.setAttribute('aria-label', label);
      el.style.cssText = `all:unset;min-width:0;width:${width};font:inherit;color:inherit`;
      return el;
    };
    this.#number = input('mock-number', '1234 1234 1234 1234', '100%', 'Card number (mock)');
    this.#exp = input('mock-exp', 'MM / YY', '4.6em', 'Expiry date (mock)');
    this.#cvc = input('mock-cvc', 'CVC', '3em', 'CVC (mock)');
    root.append(this.#number, this.#exp, this.#cvc);

    this.#number.addEventListener('input', () => {
      const digits = this.#number.value.replace(/\D/g, '').slice(0, lengthFor(this.#number.value.replace(/\D/g, '')));
      this.#number.value = formatNumber(digits);
      if (digits.length === lengthFor(digits) && luhn(digits)) this.#exp.focus();
      this.#change();
    });
    this.#exp.addEventListener('input', () => {
      const d = this.#exp.value.replace(/\D/g, '').slice(0, 4);
      this.#exp.value = d.length > 2 ? `${d.slice(0, 2)} / ${d.slice(2)}` : d;
      if (d.length === 4) this.#cvc.focus();
      this.#change();
    });
    this.#cvc.addEventListener('input', () => {
      this.#cvc.value = this.#cvc.value.replace(/\D/g, '').slice(0, 4);
      this.#change();
    });
    for (const el of [this.#number, this.#exp, this.#cvc]) {
      el.addEventListener('focus', () => this.#fire('focus'));
      el.addEventListener('blur', () => this.#fire('blur'));
    }

    target.replaceChildren(root);
    this.#root = root;
    queueMicrotask(() => this.#fire('ready'));
  }

  destroy(): void {
    this.#root?.remove();
    this.#root = null;
  }

  clear(): void {
    if (!this.#root) return;
    this.#number.value = this.#exp.value = this.#cvc.value = '';
    this.#change();
  }

  focus(): void {
    this.#number?.focus();
  }

  /** Validate like Stripe does: errors only for fields that are wrong, not merely unfinished. */
  #validate(final: boolean): { error?: StripeError; complete: boolean; card?: CardState } {
    const number = this.#number.value.replace(/\D/g, '');
    const exp = this.#exp.value.replace(/\D/g, '');
    const cvc = this.#cvc.value;
    const brand = brandOf(number);
    const err = (code: string, message: string) => ({ error: { type: 'validation_error', code, message }, complete: false });

    if (number.length === lengthFor(number) && !luhn(number)) return err('incorrect_number', 'Your card number is invalid.');
    if (exp.length >= 2 && (Number(exp.slice(0, 2)) < 1 || Number(exp.slice(0, 2)) > 12)) {
      return err('invalid_expiry_month', "Your card's expiration date is incomplete.");
    }
    if (exp.length === 4) {
      const month = Number(exp.slice(0, 2));
      const year = 2000 + Number(exp.slice(2));
      const now = new Date();
      if (year < now.getFullYear() || (year === now.getFullYear() && month < now.getMonth() + 1)) {
        return err('invalid_expiry_year_past', "Your card's expiration year is in the past.");
      }
    }
    const complete = number.length === lengthFor(number) && exp.length === 4 && cvc.length === (brand?.cvc ?? 3);
    if (final && !complete) {
      if (number.length < lengthFor(number)) return err('incomplete_number', 'Your card number is incomplete.');
      if (exp.length < 4) return err('incomplete_expiry', "Your card's expiration date is incomplete.");
      return err('incomplete_cvc', "Your card's security code is incomplete.");
    }
    return complete
      ? { complete, card: { number, expMonth: Number(exp.slice(0, 2)), expYear: 2000 + Number(exp.slice(2)), cvc } }
      : { complete };
  }

  #change() {
    const number = this.#number.value.replace(/\D/g, '');
    const { error, complete } = this.#validate(false);
    const empty = !number && !this.#exp.value && !this.#cvc.value;
    this.#fire('change', { complete, empty, brand: brandOf(number)?.code ?? 'unknown', error });
  }

  /** Used by MockStripe when "creating" the PaymentMethod/Token. */
  read(): { error?: StripeError; card?: CardState } {
    return this.#validate(true);
  }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Build a fake Stripe instance. `latency` simulates the API round trip. */
export function createMockStripe({ latency = 600 } = {}): Stripe {
  const charge = async (card: StripeCardElement) => {
    await wait(latency);
    const { error, card: c } = (card as MockCardElement).read();
    if (error || !c) return { error };
    if (c.number === DECLINED) {
      return { error: { type: 'card_error', code: 'card_declined', message: 'Your card was declined.' } };
    }
    return { card: c, brand: brandOf(c.number) };
  };

  return {
    elements: () => ({ create: (_type: 'card', options?: Record<string, unknown>) => new MockCardElement(options) }),

    async createPaymentMethod({ card }) {
      const r = await charge(card);
      if (r.error || !r.card) return { error: r.error };
      const paymentMethod: StripePaymentMethod = {
        id: randomId('pm'),
        card: {
          brand: r.brand?.code ?? 'unknown',
          last4: r.card.number.slice(-4),
          exp_month: r.card.expMonth,
          exp_year: r.card.expYear,
          country: 'US',
        },
      };
      return { paymentMethod };
    },

    async createToken(card) {
      const r = await charge(card);
      if (r.error || !r.card) return { error: r.error };
      const token: StripeToken = {
        id: randomId('tok'),
        card: {
          id: randomId('card'),
          brand: r.brand?.name ?? 'Unknown',
          last4: r.card.number.slice(-4),
          exp_month: r.card.expMonth,
          exp_year: r.card.expYear,
          country: 'US',
        },
      };
      return { token };
    },
  };
}
