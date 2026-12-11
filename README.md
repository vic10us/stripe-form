# `<stripe-form>`

[![CI](https://github.com/vic10us/stripe-form/actions/workflows/ci.yml/badge.svg)](https://github.com/vic10us/stripe-form/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@vic10us/stripe-form)](https://www.npmjs.com/package/@vic10us/stripe-form)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE.md)

Zero-dependency web components for collecting a payment card with [Stripe Elements](https://docs.stripe.com/payments/elements):

- **`<stripe-form>`**: an "Add card" button that opens a dialog with Stripe's card field, then shows the saved card.
- **`<stripe-card-preview>`**: a one-line summary of a saved card (brand, last four, expiry) with a remove button. Usable on its own.

Card details are typed into Stripe's own iframe, so they never pass through your page's JavaScript. That keeps you in Stripe's lightest PCI category (SAQ A). You get back a **PaymentMethod id** (`pm_…`) or, for older backends, a **Token id** (`tok_…`).

- No framework and no runtime dependencies. Stripe.js is loaded from `js.stripe.com` on first use, as Stripe requires.
- Works as a regular form field: give it a `name` inside a `<form>` and the id is submitted with the form.
- Ships ESM, a minified CDN build, and TypeScript types.
- Supports all current evergreen browsers (Chrome, Edge, Firefox, Safari).

## Install

### Script tag

```html
<script type="module" src="https://cdn.jsdelivr.net/npm/@vic10us/stripe-form@2/dist/stripe-form.min.js"></script>
```

### npm

```sh
npm install @vic10us/stripe-form
```

```js
import '@vic10us/stripe-form'; // registers <stripe-form> and <stripe-card-preview>
// or only the preview:
import '@vic10us/stripe-form/stripe-card-preview';
```

## Usage

```html
<form method="post" action="/billing">
  <stripe-form stripe-publishable-key="pk_live_…" name="payment_method" required></stripe-form>
  <button>Save</button>
</form>
```

The form posts `payment_method=pm_…`. With `required`, it won't submit until a card is added.

Without a form, listen for the event:

```js
document.querySelector('stripe-form').addEventListener('stripe-card-added', (e) => {
  const { id, card } = e.detail; // id: "pm_…", card: { brand, last4, expMonth, expYear, country, id }
  fetch('/billing/card', { method: 'POST', body: JSON.stringify({ paymentMethod: id }) });
});
```

Use your **publishable** key (`pk_…`). The component refuses secret keys (`sk_…`, `rk_…`), which must only ever be used on your server.

### Showing a card that is already saved

Set the card attributes, and the saved card is shown instead of the add button:

```html
<stripe-form
  stripe-publishable-key="pk_live_…"
  value="pm_1Q…"
  card-type="visa"
  last-four="4242"
  expiry-month="4"
  expiry-year="2031"
></stripe-form>
```

### On your server

PaymentMethod mode (default), using the Stripe Node library:

```js
await stripe.paymentMethods.attach(paymentMethodId, { customer: customerId });
await stripe.customers.update(customerId, {
  invoice_settings: { default_payment_method: paymentMethodId },
});
```

If you'll charge the card later without the customer present, and you have customers in regions that require Strong Customer Authentication (such as the EU and UK), confirm a SetupIntent with the PaymentMethod instead. That may need a 3D Secure step in the browser, which this component doesn't handle.

Token mode (`mode="token"`), for backends built on the older Sources/Tokens API:

```js
await stripe.customers.createSource(customerId, { source: tokenId });
```

## `<stripe-form>` reference

### Attributes / properties

| Attribute                | Property               | Description                                                                 |
| ------------------------ | ---------------------- | --------------------------------------------------------------------------- |
| `stripe-publishable-key` | `stripePublishableKey` | Your publishable key.                                                       |
| `mode`                   | `mode`                 | `payment-method` (default) or `token`.                                      |
| `hide-postal-code`       | `hidePostalCode`       | Hide the postal code input in the card field.                               |
| `name`                   | `name`                 | Form field name for the created id.                                         |
| `required`               | `required`             | Block form submission until a card is added.                               |
| `disabled`               | `disabled`             | Disable the add button and hide the remove button. Also follows a disabled `<fieldset>`. |
| `value`                  | `value`                | The created id (`pm_…` or `tok_…`). Set it to show a saved card.            |
| `card-type`              | `cardType`             | Brand: `amex`, `visa`, `mastercard`, `discover`, `diners`, `jcb`, `unionpay`, `unknown`. |
| `last-four`              | `lastFour`             | Last four digits.                                                           |
| `expiry-month`           | `expiryMonth`          | Expiry month.                                                               |
| `expiry-year`            | `expiryYear`           | Expiry year.                                                                |
| `card-id`                | `cardId`               | Stripe card id (`card_…`) in token mode, PaymentMethod id otherwise.        |
| `country`                | `country`              | Card issuing country.                                                       |
| —                        | `paymentMethodId`      | `value` in payment-method mode, otherwise empty. Read-only.                 |
| —                        | `cardToken`            | `value` in token mode, otherwise empty. Read-only.                          |
| —                        | `hasCard`              | Whether a card is shown. Read-only.                                         |
| —                        | `errorMessage`         | The error shown in the dialog, if any. Read-only.                           |
| —                        | `stripe`               | Pass your own Stripe.js instance instead of a key.                          |

Card attributes are updated when a card is added and removed when it is removed. Form reset clears them.

### Methods

- `open()` opens the dialog.
- `close()` closes it without adding a card.
- `submit()` creates the PaymentMethod or Token from the card field. Resolves with the id, or `null` on failure.
- `removeCard()` forgets the saved card.
- `checkValidity()` / `reportValidity()`, as on other form fields.

### Events

All events bubble and cross shadow DOM boundaries.

| Event                 | `detail`                                         | When                               |
| --------------------- | ------------------------------------------------ | ---------------------------------- |
| `stripe-card-added`   | `{ mode, id, card, paymentMethod?, token? }`     | A card was added.                  |
| `stripe-card-removed` | `{ id, card }`                                   | The saved card was removed.        |
| `stripe-card-error`   | `{ error }`                                      | Stripe rejected the card or failed. The message is also shown in the dialog. |

### Slots

| Slot           | Default      |
| -------------- | ------------ |
| `add-label`    | "Add card"   |
| `title`        | "Add a card" |
| `submit-label` | "Add card"   |

```html
<stripe-form stripe-publishable-key="pk_live_…">
  <span slot="add-label">Add payment method</span>
</stripe-form>
```

### Styling

```css
stripe-form {
  --stripe-form-accent: #0570de;        /* buttons, focus ring */
  --stripe-form-accent-text: #fff;
  --stripe-form-error: #df1b41;
  --stripe-form-radius: 8px;
  --stripe-form-dialog-background: Canvas;
}

stripe-form::part(dialog) { width: 32rem; }
stripe-form::part(submit-button) { text-transform: none; }
stripe-form::part(preview-card) { background: #f6f8fa; }
```

Parts: `add-button`, `dialog`, `title`, `error`, `field`, `actions`, `cancel-button`, `submit-button`, `preview`, `preview-card`, `preview-remove-button`.

The card field takes its text color, font family and font size from the dialog when it is first opened. It runs in Stripe's iframe, so it can only use fonts installed on the user's system.

## `<stripe-card-preview>` reference

```html
<stripe-card-preview card-type="visa" last-four="4242" expiry-month="4" expiry-year="2031" default-card></stripe-card-preview>
```

| Attribute      | Description                                  |
| -------------- | -------------------------------------------- |
| `card-type`    | Brand id, as above.                          |
| `last-four`    | Last four digits.                            |
| `expiry-month` | Expiry month.                                |
| `expiry-year`  | Expiry year (two or four digits).            |
| `default-card` | Show a "Default" badge.                      |
| `no-remove`    | Hide the remove button.                      |

Fires `stripe-card-preview-removed` when the remove button is pressed.

Parts: `card`, `logo`, `last-four`, `expiry`, `badge`, `remove-button`. Custom properties: `--stripe-card-preview-background`, `--stripe-card-preview-border`, `--stripe-card-preview-color`, `--stripe-card-preview-logo-color`.

## Upgrading from 1.x (Polymer)

- **Stripe.js v2 and `cc-form` are replaced by Stripe Elements.** Card numbers are no longer typed into your page's inputs, which reduces your PCI scope. The card field is now drawn by Stripe, so `cc-form`'s styling no longer applies.
- **Default output is now a PaymentMethod (`pm_…`).** For a backend that expects tokens, set `mode="token"`. `cardToken` then works as before.
- Polymer, Bower, HTML Imports and the `webcomponentsjs` polyfills are gone. Install from npm or load the script from a CDN.
- `paper-dialog` is replaced by a native `<dialog>`, and the Material styling and hero animation are gone. Theme it with the custom properties and parts above.
- `<stripe-form-add-card-button>` is removed. The button is built in, with the `add-button` part and `add-label` slot.
- Polymer two-way bindings (`{{lastFour}}` etc.) are replaced by attributes, properties and the `stripe-card-added` / `stripe-card-removed` events.
- The `stripe-card-validation-succeeded` / `-failed` events from `cc-form` are replaced by `stripe-card-added` / `stripe-card-error`.
- `@apply(--stripe-card-preview-card-details)` is replaced by `::part(card)`. The other preview custom properties still work.

## Development

Requires Node.js 20.19+ or 22.12+ (only for development; the published package has no Node requirement).

```sh
npm install
npx playwright install chromium   # tests run in real Chromium
npm run dev        # demo at http://localhost:5173 (needs a Stripe test key)
npm test
npm run typecheck
npm run build      # dist/: ESM + .d.ts + minified bundle
```

## Releasing

Publishing is done by GitHub Actions (`.github/workflows/publish.yml`) through npm trusted publishing, so no npm token is stored in the repo.

Trusted publishing is configured once per package on npm (package Settings → Trusted publishing, or `npm trust github @vic10us/stripe-form --repo vic10us/stripe-form --file publish.yml`). The package must already exist on npm, so the very first version is published by hand with `npm publish`.

```sh
npm version minor            # or patch / major: bumps package.json, commits, tags
git push --follow-tags
gh release create v2.1.0 --generate-notes
```

Publishing the GitHub release runs the typecheck and tests, checks that the tag matches `package.json`, and publishes to npm with provenance.

## License

MIT. See [LICENSE.md](LICENSE.md).
