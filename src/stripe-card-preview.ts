import { BRAND_NAMES, GENERIC_CARD, LOGOS } from './logos.js';

/**
 * <stripe-card-preview> — a one-line summary of a saved card with a remove button.
 *
 * @element stripe-card-preview
 *
 * @attr {string} card-type - Brand id: amex, visa, mastercard, discover, diners, jcb, unionpay or unknown.
 * @attr {string} last-four - Last four digits.
 * @attr {number} expiry-month - Expiry month (1–12).
 * @attr {number} expiry-year - Expiry year (two or four digits).
 * @attr {boolean} default-card - Show a "Default" badge.
 * @attr {boolean} no-remove - Hide the remove button.
 *
 * @csspart card - The row container.
 * @csspart logo - The brand mark.
 * @csspart last-four - The masked number.
 * @csspart expiry - The expiry date.
 * @csspart badge - The "Default" badge.
 * @csspart remove-button - The remove button.
 *
 * @cssprop --stripe-card-preview-background - Row background. Default: transparent.
 * @cssprop --stripe-card-preview-border - Row border color. Default: currentColor at 25% opacity.
 * @cssprop --stripe-card-preview-color - Accent for the badge and remove button. Default: #0570de.
 * @cssprop --stripe-card-preview-logo-color - Brand mark color. Default: the accent color.
 *
 * @fires stripe-card-preview-removed - The remove button was pressed. detail: `{ source }`.
 */

const STYLES = `
  :host {
    --_accent: var(--stripe-card-preview-color, #0570de);
    display: block;
  }
  :host([hidden]) { display: none; }
  .card {
    display: flex;
    align-items: center;
    gap: 0.75em;
    min-height: 2.75em;
    padding: 0.45em 0.6em 0.45em 0.8em;
    border: 1px solid var(--stripe-card-preview-border, color-mix(in srgb, currentColor 25%, transparent));
    border-radius: var(--stripe-form-radius, 8px);
    background: var(--stripe-card-preview-background, transparent);
    white-space: nowrap;
  }
  .logo {
    display: inline-flex;
    color: var(--stripe-card-preview-logo-color, var(--_accent));
  }
  .logo svg { display: block; height: 1.35em; width: auto; }
  .last-four { font-weight: 600; font-variant-numeric: tabular-nums; letter-spacing: 0.02em; }
  .expiry { flex: 1; opacity: 0.75; font-variant-numeric: tabular-nums; }
  .badge {
    padding: 0.1em 0.55em;
    border-radius: 999px;
    background: var(--_accent);
    color: #fff;
    font-size: 0.8em;
    font-weight: 600;
  }
  .badge[hidden], .remove[hidden] { display: none; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .remove {
    padding: 0.35em 0.6em;
    border: 0;
    border-radius: calc(var(--stripe-form-radius, 8px) - 2px);
    background: none;
    color: var(--_accent);
    font: inherit;
    cursor: pointer;
  }
  .remove:hover { background: color-mix(in srgb, var(--_accent) 10%, transparent); }
  .remove:focus-visible { outline: 2px solid var(--_accent); outline-offset: 1px; }
`;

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

export function formatExpiry(month: string | number | null, year: string | number | null): string {
  if (!month || !year) return '';
  return `${String(month).padStart(2, '0')}/${String(year).slice(-2)}`;
}

export class StripeCardPreview extends HTMLElement {
  static readonly tagName = 'stripe-card-preview';

  static get observedAttributes(): string[] {
    return ['card-type', 'last-four', 'expiry-month', 'expiry-year', 'default-card', 'no-remove'];
  }

  #logo: HTMLElement;
  #lastFour: HTMLElement;
  #expiry: HTMLElement;
  #badge: HTMLElement;
  #remove: HTMLButtonElement;

  constructor() {
    super();
    const root = this.attachShadow({ mode: 'open' });
    const s = getSheet();
    if (s) root.adoptedStyleSheets = [s];
    root.innerHTML =
      (s ? '' : `<style>${STYLES}</style>`) +
      '<div class="card" part="card">' +
      '<span class="logo" part="logo"></span>' +
      '<span class="last-four" part="last-four"></span>' +
      '<span class="expiry" part="expiry"></span>' +
      '<span class="badge" part="badge" hidden>Default</span>' +
      '<button class="remove" part="remove-button" type="button">Remove</button>' +
      '</div>';
    this.#logo = root.querySelector('.logo')!;
    this.#lastFour = root.querySelector('.last-four')!;
    this.#expiry = root.querySelector('.expiry')!;
    this.#badge = root.querySelector('.badge')!;
    this.#remove = root.querySelector('.remove')!;
    this.#remove.addEventListener('click', () => {
      this.dispatchEvent(
        new CustomEvent('stripe-card-preview-removed', { detail: { source: this }, bubbles: true, composed: true }),
      );
    });
  }

  connectedCallback(): void {
    this.#render();
  }

  attributeChangedCallback(): void {
    this.#render();
  }

  get cardType(): string { return this.getAttribute('card-type') ?? 'unknown'; }
  set cardType(v: string) { this.setAttribute('card-type', v); }

  get lastFour(): string { return this.getAttribute('last-four') ?? ''; }
  set lastFour(v: string) { this.setAttribute('last-four', v); }

  get expiryMonth(): string { return this.getAttribute('expiry-month') ?? ''; }
  set expiryMonth(v: string | number) { this.setAttribute('expiry-month', String(v)); }

  get expiryYear(): string { return this.getAttribute('expiry-year') ?? ''; }
  set expiryYear(v: string | number) { this.setAttribute('expiry-year', String(v)); }

  get defaultCard(): boolean { return this.hasAttribute('default-card'); }
  set defaultCard(v: boolean) { this.toggleAttribute('default-card', !!v); }

  get noRemove(): boolean { return this.hasAttribute('no-remove'); }
  set noRemove(v: boolean) { this.toggleAttribute('no-remove', !!v); }

  #render(): void {
    const type = this.cardType;
    const name = BRAND_NAMES[type] ?? BRAND_NAMES.unknown;
    this.#logo.innerHTML = LOGOS[type] ?? GENERIC_CARD;
    this.#lastFour.innerHTML = '';
    if (this.lastFour) {
      const dots = Object.assign(document.createElement('span'), { textContent: '•••• ' });
      dots.setAttribute('aria-hidden', 'true');
      const sr = Object.assign(document.createElement('span'), { className: 'sr', textContent: 'ending in ' });
      this.#lastFour.append(dots, sr, this.lastFour);
    }
    const exp = formatExpiry(this.expiryMonth, this.expiryYear);
    this.#expiry.textContent = exp ? `Expires ${exp}` : '';
    this.#badge.hidden = !this.defaultCard;
    this.#remove.hidden = this.noRemove;
    this.#remove.setAttribute('aria-label', this.lastFour ? `Remove ${name} ending in ${this.lastFour}` : 'Remove card');
  }
}

if (!customElements.get(StripeCardPreview.tagName)) {
  customElements.define(StripeCardPreview.tagName, StripeCardPreview);
}

declare global {
  interface HTMLElementTagNameMap {
    'stripe-card-preview': StripeCardPreview;
  }
}
