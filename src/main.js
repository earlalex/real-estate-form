import { LeadFormController } from './controllers/form-controller.js';
import {
  WIZARD_STEPS,
  formatCurrency,
  parseUsAddress,
} from './contracts/lead-contract.js';
import { VALIDATION_MESSAGES, getFieldErrorMessage } from './messages.js';

const FIELD_INPUT_IDS = Object.freeze({
  address: 'formaddr',
  year: 'src-2',
  mortgage: 'src-3',
  beds: 'src-4',
  baths: 'src-5',
  sqft: 'src-6',
  occupancy: 'src-7',
  rent: 'src-8',
  lease: 'src-9',
  term: 'src-10',
  current: 'src-11',
  listed: 'src-12',
  asking: 'src-13',
  reason: 'src-14',
  upgrade: 'src-15',
  ready: 'src-16',
  timeframe: 'src-17',
  fname: 'src-18',
  lname: 'src-19',
  phone: 'src-20',
  email: 'src-21',
});

function setFieldError(doc, fieldKey, message) {
  const inputId = FIELD_INPUT_IDS[fieldKey];
  if (!inputId) return null;
  const input = doc.getElementById(inputId);
  if (!input) return null;
  input.setAttribute('aria-invalid', 'true');
  const errEl = doc.getElementById(`${inputId}-error`);
  if (errEl) {
    errEl.textContent = message;
    errEl.classList.remove('is-verified');
  }
  return input;
}

function clearStepErrors(sectionEl) {
  if (!sectionEl) return;
  sectionEl.querySelectorAll('[aria-invalid="true"]').forEach((el) => {
    el.removeAttribute('aria-invalid');
  });
  sectionEl.querySelectorAll('.err-msg').forEach((el) => {
    el.textContent = '';
    el.classList.remove('is-verified');
  });
}

function showIssues(doc, sectionEl, issues) {
  clearStepErrors(sectionEl);
  let firstInvalid = null;

  for (const issue of issues) {
    const rawPath = String(issue.path || '');
    const fieldKey = rawPath.includes('.') ? rawPath.split('.').pop() : rawPath;
    const message = getFieldErrorMessage(fieldKey, issue.message);
    const input = setFieldError(doc, fieldKey, message);
    if (input && !firstInvalid) {
      firstInvalid = input;
    }
  }

  if (firstInvalid) {
    firstInvalid.focus();
  }
}

function syncHiddenDestinations(doc, lead, addressParts) {
  if (addressParts) {
    const map = {
      street_number: addressParts.street_number,
      route: addressParts.route,
      locality: addressParts.locality,
      administrative_area_level_1: addressParts.administrative_area_level_1,
      postal_code: addressParts.postal_code,
      country: addressParts.country,
    };
    Object.entries(map).forEach(([id, val]) => {
      const el = doc.getElementById(id);
      if (el) el.value = val ?? '';
    });
  }

  const sourcePairs = {
    seller: lead.seller,
    structure: lead.structure,
  };
  Object.entries(sourcePairs).forEach(([key, val]) => {
    const el = doc.querySelector(`[data-source="${key}"]`);
    if (el) el.value = val ?? '';
  });

  const destinations = [
    'fname', 'lname', 'phone', 'email', 'listed', 'asking', 'street',
    'year', 'mortgage', 'beds', 'baths', 'sqft', 'occupancy', 'rent',
    'lease', 'term', 'current', 'reason', 'upgrade', 'ready',
    'timeframe', 'date', 'time',
  ];

  for (const key of destinations) {
    const dest = doc.querySelector(`[data-destination="${key}"]`);
    if (dest) {
      dest.value = lead[key] !== undefined && lead[key] !== null ? String(lead[key]) : '';
    }
  }
}

function readDetailsStep(doc) {
  return {
    year: doc.getElementById('src-2')?.value ?? '',
    mortgage: doc.getElementById('src-3')?.value ?? '',
    beds: doc.getElementById('src-4')?.value ?? '',
    baths: doc.getElementById('src-5')?.value ?? '',
    sqft: doc.getElementById('src-6')?.value ?? '',
    occupancy: doc.getElementById('src-7')?.value ?? '',
    rent: doc.getElementById('src-8')?.value ?? '',
    lease: doc.getElementById('src-9')?.value ?? '',
    term: doc.getElementById('src-10')?.value ?? '',
    current: doc.getElementById('src-11')?.value ?? '',
    listed: doc.getElementById('src-12')?.value ?? '',
    asking: doc.getElementById('src-13')?.value ?? '',
  };
}

function readUrgencyStep(doc) {
  return {
    reason: doc.getElementById('src-14')?.value ?? '',
    upgrade: doc.getElementById('src-15')?.value ?? '',
    ready: doc.getElementById('src-16')?.value ?? '',
    timeframe: doc.getElementById('src-17')?.value ?? '',
  };
}

function readContactStep(doc) {
  return {
    fname: doc.getElementById('src-18')?.value ?? '',
    lname: doc.getElementById('src-19')?.value ?? '',
    phone: doc.getElementById('src-20')?.value ?? '',
    email: doc.getElementById('src-21')?.value ?? '',
  };
}

/**
 * Attempts optional Google Maps Geocoder verification when configured externally;
 * gracefully falls back to the built-in zero-dependency US address parser.
 */
function resolveAddressWithOptionalGeocoder(rawAddress, win) {
  const gMaps = win.google?.maps;
  if (!gMaps?.Geocoder) {
    return Promise.resolve({ address: rawAddress, externalParsed: parseUsAddress(rawAddress) });
  }

  return new Promise((resolve) => {
    try {
      const geocoder = new gMaps.Geocoder();
      geocoder.geocode({ address: rawAddress }, (results, status) => {
        if (status === gMaps.GeocoderStatus.OK && results?.[0]) {
          const formatted = results[0].formatted_address;
          const components = {};
          for (const comp of results[0].address_components || []) {
            const type = comp.types?.[0];
            if (type === 'street_number') components.street_number = comp.short_name;
            if (type === 'route') components.route = comp.long_name;
            if (type === 'locality') components.locality = comp.long_name;
            if (type === 'administrative_area_level_1') components.administrative_area_level_1 = comp.short_name;
            if (type === 'postal_code') components.postal_code = comp.short_name;
            if (type === 'country') components.country = comp.long_name;
          }
          components.street = `${components.street_number || ''} ${components.route || ''}`.trim();
          components.formatted = formatted;
          resolve({ address: formatted, externalParsed: components });
          return;
        }
        resolve({ address: rawAddress, externalParsed: parseUsAddress(rawAddress) });
      });
    } catch {
      resolve({ address: rawAddress, externalParsed: parseUsAddress(rawAddress) });
    }
  });
}

export function mountLeadForm(doc = document, win = window) {
  const form = doc.getElementById('true-form');
  if (!form) return null;

  const controller = new LeadFormController();
  const sections = Object.fromEntries(
    WIZARD_STEPS.map((name) => [name, doc.querySelector(`[data-step="${name}"]`)])
  );
  const progressBar = doc.querySelector('[data-progress-bar]');
  const progressFill = doc.querySelector('[data-progress-fill]');
  const progressLabel = doc.querySelector('[data-progress-label]');
  const stepIndicators = Array.from(doc.querySelectorAll('[data-step-indicator]'));
  const liveRegion = doc.getElementById('wizard-live-region');

  const mobileYearGroup = doc.querySelector('.mobile-year');
  const mobileYearInput = doc.getElementById('src-2');
  const mortgageGroup = doc.querySelector('.mortgage-group');
  const tenantGroup = doc.querySelector('.tenant');
  const occupancySelect = doc.getElementById('src-7');
  const addrInput = doc.getElementById('formaddr');
  const addrError = doc.getElementById('formaddr-error');
  const addrBtn = doc.getElementById('addr-btn');
  const processingSpinner = doc.querySelector('[data-processing-state]');
  const confirmationPanel = doc.querySelector('[data-confirmation-state]');
  const confirmationSummary = doc.querySelector('[data-confirmation-summary]');
  const resetBtn = doc.querySelector('[data-reset-form]');

  const copyrightEl = doc.querySelector('.copyright');
  if (copyrightEl) {
    copyrightEl.textContent = String(new Date().getFullYear());
  }

  if (mobileYearInput) {
    mobileYearInput.max = String(new Date().getFullYear());
  }

  function announce(message) {
    if (liveRegion) liveRegion.textContent = message;
  }

  function renderStep(stepName) {
    const idx = WIZARD_STEPS.indexOf(stepName);

    WIZARD_STEPS.forEach((name) => {
      const el = sections[name];
      if (!el) return;
      const active = name === stepName;
      el.hidden = !active;
      el.classList.toggle('is-active', active);
    });

    const pct = controller.progressPercent.get();
    if (progressBar) progressBar.setAttribute('aria-valuenow', String(pct));
    if (progressFill) progressFill.style.width = `${pct}%`;

    const displayStep = Math.min(idx + 1, 5);
    if (progressLabel) {
      progressLabel.textContent = stepName === 'processing'
        ? 'Lead Submitted'
        : `Step ${displayStep} of 5`;
    }

    stepIndicators.forEach((item, i) => {
      item.classList.toggle('is-current', i === idx);
      item.classList.toggle('is-complete', i < idx);
      if (i === idx) {
        item.setAttribute('aria-current', 'step');
      } else {
        item.removeAttribute('aria-current');
      }
    });

    const activeSection = sections[stepName];
    const focusTarget = activeSection?.querySelector('h2, input:not([type="hidden"]), select, button');
    if (focusTarget && idx > 0) {
      focusTarget.focus?.();
    }
  }

  controller.store.subscribe('stepName', (nextStep) => {
    renderStep(nextStep);
  });

  controller.store.subscribe('showMobileYear', (show) => {
    if (mobileYearGroup) mobileYearGroup.hidden = !show;
    if (mobileYearInput) mobileYearInput.required = show;
  });

  controller.store.subscribe('showMortgage', (show) => {
    if (mortgageGroup) mortgageGroup.hidden = !show;
  });

  controller.store.subscribe('showTenantDetails', (show) => {
    if (tenantGroup) tenantGroup.hidden = !show;
    ['src-8', 'src-9', 'src-11'].forEach((id) => {
      const el = doc.getElementById(id);
      if (el) el.required = show;
    });
  });

  // Live currency formatting on blur
  form.querySelectorAll('.currency').forEach((input) => {
    input.addEventListener('blur', () => {
      const formatted = formatCurrency(input.value);
      if (formatted) {
        input.value = formatted;
      }
    });
  });

  // Clear inline errors on user edit
  form.addEventListener('input', (event) => {
    const target = event.target;
    if (!(target instanceof win.HTMLElement) || !target.id) return;
    target.removeAttribute('aria-invalid');
    const errEl = doc.getElementById(`${target.id}-error`);
    if (errEl) {
      errEl.textContent = '';
      errEl.classList.remove('is-verified');
    }
  });

  // Step 1: Address verification & advance
  if (addrBtn && addrInput) {
    addrBtn.addEventListener('click', async (event) => {
      event.preventDefault();
      const raw = addrInput.value.trim();
      const { address, externalParsed } = await resolveAddressWithOptionalGeocoder(raw, win);

      const check = controller.verifyAddress(address, externalParsed);
      if (!check.ok) {
        showIssues(doc, sections.addr, check.issues);
        announce(VALIDATION_MESSAGES.fulladdress);
        return;
      }

      addrInput.value = check.address;
      if (addrError) {
        addrError.textContent = VALIDATION_MESSAGES.verifiedAddress;
        addrError.classList.add('is-verified');
      }
      announce('Address verified. Select your property type.');
      controller.advanceStep({ address: check.address });
    });
  }

  // Step 2: Property type buttons
  doc.querySelectorAll('.struct-btn').forEach((btn) => {
    btn.addEventListener('click', (event) => {
      event.preventDefault();
      const val = btn.value;
      const res = controller.selectStructure(val);
      if (res.ok) {
        announce(`Selected ${val}. Enter property details.`);
      }
    });
  });

  // Step 3: Occupancy toggle & Next
  if (occupancySelect) {
    occupancySelect.addEventListener('change', () => {
      controller.setOccupancy(occupancySelect.value);
    });
  }

  const detailsNextBtn = doc.querySelector('.details-submit');
  if (detailsNextBtn) {
    detailsNextBtn.addEventListener('click', (event) => {
      event.preventDefault();
      const res = controller.advanceStep(readDetailsStep(doc));
      if (!res.ok) {
        showIssues(doc, sections.details, res.issues);
        announce('Please fix the highlighted property details.');
        return;
      }
      clearStepErrors(sections.details);
      announce('Step 4 of 5: Tell us about this property.');
    });
  }

  // Step 4: Urgency Next
  const urgencyNextBtn = doc.querySelector('.urgency-submit');
  if (urgencyNextBtn) {
    urgencyNextBtn.addEventListener('click', (event) => {
      event.preventDefault();
      const res = controller.advanceStep(readUrgencyStep(doc));
      if (!res.ok) {
        showIssues(doc, sections.urgency, res.issues);
        announce('Please select your timeframe to sell.');
        return;
      }
      clearStepErrors(sections.urgency);
      announce('Final step: Let us contact you.');
    });
  }

  // Step 5: Contact submit
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const res = controller.submitLead(readContactStep(doc));
    if (!res.ok) {
      showIssues(doc, sections.contact, res.issues);
      announce('Please complete the highlighted contact fields.');
      return;
    }

    clearStepErrors(sections.contact);
    syncHiddenDestinations(doc, res.lead, res.addressParts);

    if (processingSpinner) processingSpinner.hidden = false;
    if (confirmationPanel) confirmationPanel.hidden = true;
    announce('Your property is being processed. Please wait.');

    const actionUrl = form.getAttribute('action');
    const hasEndpoint = actionUrl && actionUrl !== '#';

    const finishConfirmation = () => {
      controller.markSubmitted();
      if (processingSpinner) processingSpinner.hidden = true;
      if (confirmationPanel) confirmationPanel.hidden = false;
      if (confirmationSummary) {
        confirmationSummary.textContent = `Thank you, ${res.lead.seller}! We received your cash offer request for ${res.lead.address} (${res.lead.structure}). Our team will reach out shortly.`;
      }
      announce('Your cash offer request has been submitted.');
      form.dispatchEvent(new win.CustomEvent('lead:submitted', { detail: res.lead, bubbles: true }));
    };

    if (hasEndpoint && typeof win.fetch === 'function') {
      win.fetch(actionUrl, {
        method: form.getAttribute('method') || 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(res.lead),
      }).finally(finishConfirmation);
    } else {
      win.setTimeout(finishConfirmation, 500);
    }
  });

  // Back buttons across steps
  doc.querySelectorAll('.return').forEach((btn) => {
    btn.addEventListener('click', (event) => {
      event.preventDefault();
      controller.goBack();
      announce(`Returned to step ${controller.store.get('stepIndex') + 1}.`);
    });
  });

  // Reset after confirmation
  if (resetBtn) {
    resetBtn.addEventListener('click', (event) => {
      event.preventDefault();
      form.reset();
      Object.values(sections).forEach(clearStepErrors);
      if (processingSpinner) processingSpinner.hidden = false;
      if (confirmationPanel) confirmationPanel.hidden = true;
      controller.reset();
      addrInput?.focus();
    });
  }

  renderStep('addr');
  return controller;
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => mountLeadForm());
  } else {
    mountLeadForm();
  }
}
