# True Cash Buyers — Real Estate Lead Form

Multi-step real estate cash-offer lead capture form for **True Cash Buyers**, modernized from legacy 2015 jQuery + inline scripts into a zero-dependency **ES2024 + ProtectJS v3.1.0** modular architecture.

## Architecture

- [`index.html`](./index.html) — Semantic HTML5 multi-step wizard preserving all original fields (`#formaddr`, `#src-2` through `#src-21`), hidden `data-source` / `data-destination` CRM payload mappings, and `img/true-cash-buyers.png` + `img/loading_spinner.gif` assets, with accessible labels, ARIA live regions, progress indicator, and inline SVG icons (removed jQuery, jQuery Validate, jQuery Mask, Font Awesome 4 CDN, and hardcoded API key).
- [`src/protect.esm.js`](./src/protect.esm.js) — Vendored ProtectJS v3.1.0 ES module bundle.
- [`src/contracts/lead-contract.js`](./src/contracts/lead-contract.js) — ProtectJS runtime contracts (`defineContract`, `createBoundary`, `email`, `oneOf`, `optional`, `range`, `pattern`, `refine`) validating every wizard step, conditional mobile-home and tenant fields, and the full lead payload.
- [`src/messages.js`](./src/messages.js) — Modernized validation message catalog and template formatter replacing `js/validate.msgs.js`.
- [`src/controllers/form-controller.js`](./src/controllers/form-controller.js) — `LeadFormController` protected via `__Protect__` (`mode: 'fast'`) with `createReactiveStore` and `createComputed` managing step navigation, conditional visibility, progress tracking, and encapsulated draft/submission state.
- [`src/main.js`](./src/main.js) — Progressive DOM bindings, currency formatting, optional external Google Geocoder integration with built-in US address verification fallback, and custom `lead:submitted` event dispatch.
- [`src/styles.css`](./src/styles.css) — Modular `@layer` CSS with design tokens, responsive grids, step progress UI, focus styles, and `prefers-reduced-motion` support.
- [`tests/verify.test.mjs`](./tests/verify.test.mjs) — Node test suite covering ProtectJS lead contracts, conditional rules, wizard state transitions, and asset integrity.

## Local Verification

```bash
node --check src/messages.js
node --check src/contracts/lead-contract.js
node --check src/controllers/form-controller.js
node --check src/main.js
node --test tests/verify.test.mjs
```
