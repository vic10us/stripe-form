import './stripe-card-preview.js';
import {
  loadStripeJs,
  normalizeBrand,
  type Stripe,
  type StripeCardElement,
  type StripeError,
  type StripePaymentMethod,
  type StripeToken,
} from './stripe.js';

/**
 * <stripe-form> — an "Add card" button that opens a dialog with a Stripe card
 * field, then shows the saved card. Card details are entered in Stripe's own
 * iframe (Stripe Elements), so they never touch your page's JavaScript.
 *
 * Produces a PaymentMethod id (pm_…) by default, or a legacy Token id (tok_…)
 * with `mode="token"`. It is form-associated: give it a `name` inside a
 * <form> and the id is submitted with the form.
 *
 * @element stripe-form
 *
 * @attr {string} stripe-publishable-key - Your Stripe publishable key (pk_live_… / pk_test_…).
 * @attr {"payment-method"|"token"} mode - What to create. Default: payment-method.
 * @attr {boolean} hide-postal-code - Hide the postal code input in the card field.
 * @attr {string} name - Form field name for the created id.
 * @attr {boolean} required - Block form submission until a card is added.
 * @attr {boolean} disabled - Disable the component.
 * @attr {string} value - The created id. Set it with the card-* attributes to show an existing card.
 * @attr {string} card-type - Brand id of the saved card.
 * @attr {string} last-four - Last four digits of the saved card.
 * @attr {number} expiry-month - Expiry month of the saved card.
 * @attr {number} expiry-year - Expiry year of the saved card.
 * @attr {string} card-id - Stripe card id (token mode) or PaymentMethod id.
 * @attr {string} country - Card issuing country.
 *
 * @slot add-label - Text of the add button. Default: "Add card".
 * @slot title - Dialog heading. Default: "Add a card".
 * @slot submit-label - Text of the dialog's submit button. Default: "Add card".
 *
 * @csspart add-button - The button that opens the dialog.
 * @csspart dialog - The <dialog>.
 * @csspart title - The dialog heading.
 * @csspart error - The error message.
 * @csspart field - The box around the Stripe card field.
 * @csspart actions - The dialog button row.
 * @csspart cancel-button - The cancel button.
 * @csspart submit-button - The submit button.
 * @csspart preview - The <stripe-card-preview> showing the saved card.
 *
 * @cssprop --stripe-form-accent - Primary color. Default: #0570de.
 * @cssprop --stripe-form-accent-text - Text on the primary color. Default: #fff.
 * @cssprop --stripe-form-error - Error color. Default: #df1b41.
 * @cssprop --stripe-form-radius - Corner radius. Default: 8px.
 * @cssprop --stripe-form-dialog-background - Dialog background. Default: Canvas.
 *
 * @fires stripe-card-added - A card was added. detail: `{ mode, id, card, paymentMethod?, token? }`.
 * @fires stripe-card-removed - The saved card was removed. detail: `{ id, card }`.
 * @fires stripe-card-error - Stripe rejected the card or failed. detail: `{ error }`.
 */

export type StripeFormMode = 'payment-method' | 'token';

export interface CardSummary {
  brand: string;
  last4: string;
  expMonth: number | null;
  expYear: number | null;
  country: string;
  id: string;
}

export interface StripeCardAddedDetail {
  mode: StripeFormMode;
  /** pm_… in payment-method mode, tok_… in token mode. */
  id: string;
  card: CardSummary;
  paymentMethod?: StripePaymentMethod;
  token?: StripeToken;
}

const CARD_ATTRS = ['value', 'card-type', 'last-four', 'expiry-month', 'expiry-year', 'card-id', 'country'] as const;

const STYLES = `
  :host {
    --_accent: var(--stripe-form-accent, #0570de);
    --_accent-text: var(--stripe-form-accent-text, #fff);
    --_error: var(--stripe-form-error, #df1b41);
    --_radius: var(--stripe-form-radius, 8px);
    display: block;
  }
  :host([hidden]) { display: none; }
  [hidden] { display: none !important; }

  button { font: inherit; cursor: pointer; }
  button:disabled { cursor: not-allowed; opacity: 0.6; }
  button:focus-visible { outline: 2px solid var(--_accent); outline-offset: 2px; }

  .add {
    display: inline-flex;
    align-items: center;
    gap: 0.5em;
    padding: 0.6em 1em;
    border: 1px dashed color-mix(in srgb, currentColor 40%, transparent);
    border-radius: var(--_radius);
    background: none;
    color: inherit;
  }
  .add:hover:not(:disabled) { border-color: var(--_accent); color: var(--_accent); }
  .add svg { width: 1.25em; height: 1.25em; flex: none; }

  dialog {
    width: min(28rem, calc(100vw - 2rem));
    padding: 1.5rem;
    border: 0;
    border-radius: calc(var(--_radius) * 1.5);
    background: var(--stripe-form-dialog-background, Canvas);
    color: CanvasText;
    box-shadow: 0 20px 50px -12px rgb(0 0 0 / 0.35);
  }
  dialog::backdrop { background: rgb(15 20 30 / 0.45); }
  dialog[open] { animation: rise 160ms ease-out; }
  @keyframes rise { from { opacity: 0; transform: translateY(8px); } }
  @media (prefers-reduced-motion: reduce) { dialog[open] { animation: none; } }

  form { display: grid; gap: 1rem; margin: 0; }
  h2 { margin: 0; font-size: 1.15em; font-weight: 600; }

  .error {
    margin: 0;
    padding: 0.6em 0.8em;
    border-radius: var(--_radius);
    background: color-mix(in srgb, var(--_error) 10%, transparent);
    color: var(--_error);
    font-size: 0.92em;
    overflow-wrap: anywhere;
  }

  .field {
    padding: 0.8em 0.9em;
    border: 1px solid color-mix(in srgb, CanvasText 22%, transparent);
    border-radius: var(--_radius);
    transition: border-color 120ms, box-shadow 120ms;
  }
  .field.focused {
    border-color: var(--_accent);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--_accent) 22%, transparent);
  }
  .field.invalid { border-color: var(--_error); }
  ::slotted([slot="card-field"]) { display: block; min-height: 1.4em; }

  .actions { display: flex; justify-content: flex-end; gap: 0.5rem; margin-top: 0.25rem; }
  .actions button {
    padding: 0.6em 1.1em;
    border-radius: var(--_radius);
    border: 1px solid transparent;
    font-weight: 500;
  }
  .actions .cancel { background: none; color: inherit; border-color: color-mix(in srgb, CanvasText 22%, transparent); }
  .actions .submit { background: var(--_accent); color: var(--_accent-text); }
  .actions .submit:hover:not(:disabled) { background: color-mix(in srgb, var(--_accent) 88%, black); }
`;

const CARD_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">' +
  '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 9.5h19M6 15h4"/></svg>';

let sheet: CSSStyleSheet | undefined;
function getSheet(): CSSStyleSheet | undefined {
  if (sheet) return sheet;
  try {
    sheet = new CSSStyleSheet();
    sheet.replaceSync(STYLES);
    return sheet;
  } catch {
    return undefined;
  }
}

let template: HTMLTemplateElement | undefined;
function getTemplate(): HTMLTemplateElement {
  if (template) return template;
  template = document.createElement('template');
  template.innerHTML =
    `<button class="add" part="add-button" type="button">${CARD_ICON}<slot name="add-label">Add card</slot></button>` +
    '<stripe-card-preview part="preview" exportparts="card: preview-card, remove-button: preview-remove-button" hidden></stripe-card-preview>' +
    '<dialog part="dialog" aria-labelledby="title">' +
    '<form novalidate>' +
    '<h2 id="title" part="title"><slot name="title">Add a card</slot></h2>' +
    '<p class="error" part="error" role="alert" hidden></p>' +
    '<div class="field" part="field"><slot name="card-field"></slot></div>' +
    '<div class="actions" part="actions">' +
    '<button class="cancel" part="cancel-button" type="button">Cancel</button>' +
    '<button class="submit" part="submit-button" type="submit"><slot name="submit-label">Add card</slot></button>' +
    '</div></form></dialog>';
  return template;
}

const GENERIC_ERROR = 'The card could not be added. Check the details and try again.';

export class StripeForm extends HTMLElement {
  static readonly tagName = 'stripe-form';
  static readonly formAssociated = true;

  static get observedAttributes(): string[] {
    return [...CARD_ATTRS, 'stripe-publishable-key', 'mode', 'hide-postal-code', 'required', 'disabled'];
  }

  #internals: ElementInternals | null;
  #addButton: HTMLButtonElement;
  #preview: HTMLElement;
  #dialog: HTMLDialogElement;
  #form: HTMLFormElement;
  #error: HTMLElement;
  #field: HTMLElement;
  #submit: HTMLButtonElement;
  #cancel: HTMLButtonElement;
  #mount: HTMLDivElement;

  #stripe: Stripe | null = null;
  #stripeKey = '';
  #card: StripeCardElement | null = null;
  #busy = false;
  #formDisabled = false;

  constructor() {
    super();
    this.#internals = typeof this.attachInternals === 'function' ? this.attachInternals() : null;
    const root = this.attachShadow({ mode: 'open' });
    const s = getSheet();
    if (s) root.adoptedStyleSheets = [s];
    if (!s) root.append(Object.assign(document.createElement('style'), { textContent: STYLES }));
    // Clone from a template: parsing via root.innerHTML would drop the inner <form>
    // whenever <stripe-form> itself sits inside a page <form>.
    root.append(getTemplate().content.cloneNode(true));

    this.#addButton = root.querySelector('.add')!;
    this.#preview = root.querySelector('stripe-card-preview')!;
    this.#dialog = root.querySelector('dialog')!;
    this.#form = root.querySelector('form')!;
    this.#error = root.querySelector('.error')!;
    this.#field = root.querySelector('.field')!;
    this.#submit = root.querySelector('.submit')!;
    this.#cancel = root.querySelector('.cancel')!;

    // Stripe Elements must mount in the light DOM, so the field lives in a slotted child.
    this.#mount = document.createElement('div');
    this.#mount.slot = 'card-field';

    this.#addButton.addEventListener('click', () => void this.open());
    this.#cancel.addEventListener('click', () => this.close());
    this.#form.addEventListener('submit', (e) => {
      e.preventDefault();
      void this.submit();
    });
    this.#dialog.addEventListener('close', () => this.#onDialogClosed());
    this.#preview.addEventListener('stripe-card-preview-removed', () => this.removeCard());
  }

  connectedCallback(): void {
    if (!this.#mount.isConnected) this.append(this.#mount);
    this.#render();
  }

  disconnectedCallback(): void {
    if (this.#dialog.open) this.#dialog.close();
  }

  attributeChangedCallback(name: string, oldValue: string | null, newValue: string | null): void {
    if (oldValue === newValue) return;
    if ((name === 'stripe-publishable-key' || name === 'hide-postal-code') && this.#card) {
      // Rebuild the field with the new settings on next open.
      this.#destroyCard();
    }
    this.#render();
  }

  // ---- Form-associated callbacks ---------------------------------------

  formResetCallback(): void {
    for (const a of CARD_ATTRS) this.removeAttribute(a);
  }

  formDisabledCallback(disabled: boolean): void {
    this.#formDisabled = disabled;
    this.#render();
  }

  // ---- Public API -------------------------------------------------------

  get stripePublishableKey(): string { return this.getAttribute('stripe-publishable-key') ?? ''; }
  set stripePublishableKey(v: string) { this.setAttribute('stripe-publishable-key', v); }

  get mode(): StripeFormMode { return this.getAttribute('mode') === 'token' ? 'token' : 'payment-method'; }
  set mode(v: StripeFormMode) { this.setAttribute('mode', v); }

  get hidePostalCode(): boolean { return this.hasAttribute('hide-postal-code'); }
  set hidePostalCode(v: boolean) { this.toggleAttribute('hide-postal-code', !!v); }

  get required(): boolean { return this.hasAttribute('required'); }
  set required(v: boolean) { this.toggleAttribute('required', !!v); }

  get disabled(): boolean { return this.hasAttribute('disabled'); }
  set disabled(v: boolean) { this.toggleAttribute('disabled', !!v); }

  get name(): string { return this.getAttribute('name') ?? ''; }
  set name(v: string) { this.setAttribute('name', v); }

  /** The created id: pm_… or tok_… */
  get value(): string { return this.getAttribute('value') ?? ''; }
  set value(v: string) {
    if (v) this.setAttribute('value', v);
    else this.removeAttribute('value');
  }

  /** The PaymentMethod id, when `mode` is payment-method. */
  get paymentMethodId(): string { return this.mode === 'payment-method' ? this.value : ''; }

  /** The Token id, when `mode` is token. */
  get cardToken(): string { return this.mode === 'token' ? this.value : ''; }

  get cardType(): string { return this.getAttribute('card-type') ?? ''; }
  get lastFour(): string { return this.getAttribute('last-four') ?? ''; }
  get expiryMonth(): number | null { return this.#intAttr('expiry-month'); }
  get expiryYear(): number | null { return this.#intAttr('expiry-year'); }
  get cardId(): string { return this.getAttribute('card-id') ?? ''; }
  get country(): string { return this.getAttribute('country') ?? ''; }

  /** True when a card has been added (or an existing one was set via attributes). */
  get hasCard(): boolean { return !!(this.value || this.lastFour); }

  /** The current error message in the dialog, if any. */
  get errorMessage(): string { return this.#error.hidden ? '' : (this.#error.textContent ?? ''); }

  /** Use an existing Stripe instance instead of loading Stripe.js with `stripe-publishable-key`. */
  get stripe(): Stripe | null { return this.#stripe; }
  set stripe(instance: Stripe | null) {
    this.#destroyCard();
    this.#stripe = instance;
    this.#stripeKey = instance ? '(provided)' : '';
  }

  get form(): HTMLFormElement | null { return this.#internals?.form ?? null; }
  get validity(): ValidityState | undefined { return this.#internals?.validity; }
  get validationMessage(): string { return this.#internals?.validationMessage ?? ''; }
  checkValidity(): boolean { return this.#internals?.checkValidity() ?? true; }
  reportValidity(): boolean { return this.#internals?.reportValidity() ?? true; }

  /** Open the add-card dialog. */
  async open(): Promise<void> {
    if (this.#isDisabled || this.#dialog.open) return;
    this.#setError('');
    this.#dialog.showModal();
    try {
      await this.#ensureCard();
      this.#card?.focus();
    } catch (err) {
      this.#setError(errorMessage(err));
    }
  }

  /** Close the dialog without adding a card. */
  close(): void {
    if (this.#dialog.open) this.#dialog.close();
  }

  /** Create a PaymentMethod or Token from the card field. Resolves with the id, or null on failure. */
  async submit(): Promise<string | null> {
    if (this.#busy) return null;
    this.#setBusy(true);
    this.#setError('');
    try {
      const card = await this.#ensureCard();
      const stripe = this.#stripe!;
      let detail: StripeCardAddedDetail;

      if (this.mode === 'token') {
        const { token, error } = await stripe.createToken(card);
        if (error || !token) throw error ?? new Error(GENERIC_ERROR);
        const c = token.card;
        detail = {
          mode: 'token',
          id: token.id,
          token,
          card: {
            brand: normalizeBrand(c?.brand),
            last4: c?.last4 ?? '',
            expMonth: c?.exp_month ?? null,
            expYear: c?.exp_year ?? null,
            country: c?.country ?? '',
            id: c?.id ?? '',
          },
        };
      } else {
        const { paymentMethod, error } = await stripe.createPaymentMethod({ type: 'card', card });
        if (error || !paymentMethod) throw error ?? new Error(GENERIC_ERROR);
        const c = paymentMethod.card;
        detail = {
          mode: 'payment-method',
          id: paymentMethod.id,
          paymentMethod,
          card: {
            brand: normalizeBrand(c?.brand),
            last4: c?.last4 ?? '',
            expMonth: c?.exp_month ?? null,
            expYear: c?.exp_year ?? null,
            country: c?.country ?? '',
            id: paymentMethod.id,
          },
        };
      }

      this.#applyCard(detail.id, detail.card);
      this.close();
      this.#emit('stripe-card-added', detail);
      return detail.id;
    } catch (err) {
      const message = errorMessage(err);
      this.#setError(message);
      this.#emit('stripe-card-error', { error: isStripeError(err) ? err : { message } });
      return null;
    } finally {
      this.#setBusy(false);
    }
  }

  /** Forget the saved card and show the add button again. */
  removeCard(): void {
    if (!this.hasCard) return;
    const detail = { id: this.value, card: this.#summary() };
    for (const a of CARD_ATTRS) this.removeAttribute(a);
    this.#emit('stripe-card-removed', detail);
    this.#addButton.focus();
  }

  // ---- Internals --------------------------------------------------------

  get #isDisabled(): boolean {
    return this.disabled || this.#formDisabled;
  }

  #intAttr(name: string): number | null {
    const n = parseInt(this.getAttribute(name) ?? '', 10);
    return Number.isFinite(n) ? n : null;
  }

  #summary(): CardSummary {
    return {
      brand: this.cardType || 'unknown',
      last4: this.lastFour,
      expMonth: this.expiryMonth,
      expYear: this.expiryYear,
      country: this.country,
      id: this.cardId,
    };
  }

  #applyCard(id: string, card: CardSummary): void {
    const set = (name: string, v: string | number | null) =>
      v === null || v === '' ? this.removeAttribute(name) : this.setAttribute(name, String(v));
    set('value', id);
    set('card-type', card.brand);
    set('last-four', card.last4);
    set('expiry-month', card.expMonth);
    set('expiry-year', card.expYear);
    set('card-id', card.id);
    set('country', card.country);
  }

  async #ensureStripe(): Promise<Stripe> {
    if (this.#stripe && (this.#stripeKey === '(provided)' || this.#stripeKey === this.stripePublishableKey)) {
      return this.#stripe;
    }
    const key = this.stripePublishableKey;
    if (!key) throw new Error('Add your Stripe publishable key to the stripe-publishable-key attribute.');
    if (/^(sk|rk)_/.test(key)) {
      throw new Error('That is a secret key. Use your publishable key (pk_…) and keep secret keys on your server.');
    }
    const StripeJs = await loadStripeJs();
    this.#stripe = StripeJs(key);
    this.#stripeKey = key;
    return this.#stripe;
  }

  async #ensureCard(): Promise<StripeCardElement> {
    const stripe = await this.#ensureStripe();
    if (this.#card) return this.#card;

    const cs = getComputedStyle(this.#dialog);
    const card = stripe.elements().create('card', {
      hidePostalCode: this.hidePostalCode,
      style: {
        base: {
          color: cs.color || undefined,
          fontFamily: cs.fontFamily || undefined,
          fontSize: cs.fontSize || '16px',
          '::placeholder': { color: 'rgba(120, 128, 140, 0.9)' },
        },
        invalid: { color: getComputedStyle(this).getPropertyValue('--stripe-form-error').trim() || '#df1b41' },
      },
    });
    card.on('change', (e) => {
      this.#field.classList.toggle('invalid', !!e.error);
      this.#setError(e.error?.message ?? '');
    });
    card.on('focus', () => this.#field.classList.add('focused'));
    card.on('blur', () => this.#field.classList.remove('focused'));
    card.mount(this.#mount);
    this.#card = card;
    return card;
  }

  #destroyCard(): void {
    this.#card?.destroy();
    this.#card = null;
  }

  #onDialogClosed(): void {
    this.#card?.clear();
    this.#field.classList.remove('invalid', 'focused');
    this.#setError('');
    if (!this.hasCard) this.#addButton.focus();
  }

  #setError(message: string): void {
    this.#error.textContent = message;
    this.#error.hidden = !message;
  }

  #setBusy(busy: boolean): void {
    this.#busy = busy;
    this.#submit.disabled = busy;
    this.#submit.setAttribute('aria-busy', String(busy));
  }

  #render(): void {
    const has = this.hasCard;
    this.#addButton.hidden = has;
    this.#addButton.disabled = this.#isDisabled;
    this.#preview.hidden = !has;
    const p = this.#preview;
    const copy = (from: string, to = from) => {
      const v = this.getAttribute(from);
      if (v === null) p.removeAttribute(to);
      else p.setAttribute(to, v);
    };
    copy('card-type');
    copy('last-four');
    copy('expiry-month');
    copy('expiry-year');
    p.toggleAttribute('no-remove', this.#isDisabled);

    if (this.#internals) {
      this.#internals.setFormValue(this.value || null);
      if (this.required && !this.value) {
        this.#internals.setValidity({ valueMissing: true }, 'Add a card to continue.', this.#addButton);
      } else {
        this.#internals.setValidity({});
      }
    }
  }

  #emit<T>(type: string, detail: T): void {
    this.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }));
  }
}

function isStripeError(err: unknown): err is StripeError {
  return typeof err === 'object' && err !== null && 'message' in err && !(err instanceof Error);
}

function errorMessage(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'message' in err && typeof err.message === 'string' && err.message) {
    return err.message;
  }
  return GENERIC_ERROR;
}

if (!customElements.get(StripeForm.tagName)) {
  customElements.define(StripeForm.tagName, StripeForm);
}

declare global {
  interface HTMLElementTagNameMap {
    'stripe-form': StripeForm;
  }
}
