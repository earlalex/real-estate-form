import __Protect__, {
  createComputed,
  createReactiveStore,
  defineContract,
  oneOf,
  toPlain,
} from '../protect.esm.js';
import {
  PROPERTY_TYPES,
  WIZARD_STEPS,
  formatDateMMDDYYYY,
  formatTimeHHMMSS,
  requiresMobileYear,
  requiresTenantDetails,
  showsMortgageField,
  validateFullLead,
  validateStep,
} from '../contracts/lead-contract.js';

export const SUBMISSION_STATUSES = Object.freeze(['idle', 'processing', 'submitted', 'error']);

export function createWizardStore() {
  return createReactiveStore(
    {
      stepIndex: 0,
      stepName: 'addr',
      addressVerified: false,
      structure: '',
      occupancy: '',
      showMobileYear: false,
      showMortgage: false,
      showTenantDetails: false,
      submissionStatus: 'idle',
    },
    {
      stepIndex: 'number',
      stepName: { test: (v) => WIZARD_STEPS.includes(v), label: 'WizardStep' },
      addressVerified: 'boolean',
      structure: 'string',
      occupancy: 'string',
      showMobileYear: 'boolean',
      showMortgage: 'boolean',
      showTenantDetails: 'boolean',
      submissionStatus: { test: (v) => SUBMISSION_STATUSES.includes(v), label: 'SubmissionStatus' },
    },
    { name: 'RealEstateWizardStore' }
  );
}

const LeadFormControllerBase = class LeadFormController {
  constructor(store = createWizardStore()) {
    this.store = store;
    this.progressPercent = createComputed(
      [this.store],
      () => {
        const idx = this.store.get('stepIndex');
        const interactiveSteps = WIZARD_STEPS.length - 1;
        return Math.min(100, Math.round((idx / interactiveSteps) * 100));
      },
      'number',
      { name: 'progressPercent' }
    );
    this.__draft = {};
    this.__addressParts = null;
    this.__submittedLeads = [];
    this.__Interface__ = defineContract({
      verifyAddress: {
        __boundary: true,
        __params: ['string', 'object?'],
        __return: 'object',
      },
      selectStructure: {
        __boundary: true,
        __params: [oneOf(PROPERTY_TYPES)],
        __return: 'object',
      },
      setOccupancy: {
        __boundary: true,
        __params: ['string'],
        __return: 'boolean',
      },
      advanceStep: {
        __boundary: true,
        __params: ['object?'],
        __return: 'object',
      },
      goBack: {
        __boundary: true,
        __params: [],
        __return: 'number',
      },
      submitLead: {
        __boundary: true,
        __params: ['object'],
        __return: 'object',
      },
    });
  }

  verifyAddress(rawAddress, externalParsed) {
    const check = validateStep('addr', { address: rawAddress });
    if (!check.ok) {
      this.store.set('addressVerified', false);
      return check;
    }

    const parts = externalParsed || check.data.parsed;
    this.__addressParts = parts;
    this.__draft.address = parts.formatted || check.data.address;
    this.__draft.street = parts.street || `${parts.street_number || ''} ${parts.route || ''}`.trim();
    this.__draft.city = parts.locality || '';
    this.__draft.state = parts.administrative_area_level_1 || '';
    this.__draft.zip = parts.postal_code || '';
    this.__draft.country = parts.country || 'United States';
    this.__draft.streetNumber = parts.street_number || '';
    this.__draft.route = parts.route || '';

    this.store.set('addressVerified', true);
    return {
      ok: true,
      address: this.__draft.address,
      parts,
    };
  }

  selectStructure(structure) {
    const check = validateStep('structure', { structure });
    if (!check.ok) return check;

    const showYear = requiresMobileYear(structure);
    const showMortgage = showsMortgageField(structure);
    this.__draft.structure = structure;

    if (!showYear) delete this.__draft.year;
    if (!showMortgage) delete this.__draft.mortgage;

    const nextIndex = WIZARD_STEPS.indexOf('details');
    this.store.batch((s) => {
      s.set('structure', structure);
      s.set('showMobileYear', showYear);
      s.set('showMortgage', showMortgage);
      s.set('stepIndex', nextIndex);
      s.set('stepName', WIZARD_STEPS[nextIndex]);
    });

    return {
      ok: true,
      structure,
      stepName: 'details',
      showMobileYear: showYear,
      showMortgage,
    };
  }

  setOccupancy(occupancy) {
    const showTenant = requiresTenantDetails(occupancy);
    this.__draft.occupancy = occupancy;
    if (!showTenant) {
      delete this.__draft.rent;
      delete this.__draft.lease;
      delete this.__draft.term;
      delete this.__draft.current;
    }
    this.store.batch((s) => {
      s.set('occupancy', occupancy);
      s.set('showTenantDetails', showTenant);
    });
    return showTenant;
  }

  advanceStep(stepData = {}) {
    const currentIndex = this.store.get('stepIndex');
    const stepName = WIZARD_STEPS[currentIndex];
    const check = validateStep(stepName, stepData, { structure: this.store.get('structure') });

    if (!check.ok) {
      return check;
    }

    if (stepName === 'addr') {
      const verified = this.verifyAddress(check.data.address, check.data.parsed);
      if (!verified.ok) return verified;
    } else if (stepName === 'details') {
      Object.assign(this.__draft, check.data);
      this.store.batch((s) => {
        s.set('occupancy', check.data.occupancy);
        s.set('showTenantDetails', requiresTenantDetails(check.data.occupancy));
      });
    } else {
      Object.assign(this.__draft, check.data);
    }

    const nextIndex = Math.min(WIZARD_STEPS.length - 1, currentIndex + 1);
    this.store.batch((s) => {
      s.set('stepIndex', nextIndex);
      s.set('stepName', WIZARD_STEPS[nextIndex]);
    });

    return {
      ok: true,
      stepIndex: nextIndex,
      stepName: WIZARD_STEPS[nextIndex],
    };
  }

  goBack() {
    const currentIndex = this.store.get('stepIndex');
    const prevIndex = Math.max(0, currentIndex - 1);
    this.store.batch((s) => {
      s.set('stepIndex', prevIndex);
      s.set('stepName', WIZARD_STEPS[prevIndex]);
      if (prevIndex === 0) {
        s.set('submissionStatus', 'idle');
      }
    });
    return prevIndex;
  }

  submitLead(contactData) {
    const contactCheck = validateStep('contact', contactData);
    if (!contactCheck.ok) {
      this.store.set('submissionStatus', 'error');
      return contactCheck;
    }

    const now = new Date();
    const assembled = {
      ...this.__draft,
      ...contactCheck.data,
      seller: `${contactCheck.data.fname} ${contactCheck.data.lname}`.trim(),
      date: formatDateMMDDYYYY(now),
      time: formatTimeHHMMSS(now),
    };

    delete assembled.streetNumber;
    delete assembled.route;

    const fullCheck = validateFullLead(assembled);
    if (!fullCheck.ok) {
      this.store.set('submissionStatus', 'error');
      return fullCheck;
    }

    this.__submittedLeads.push(fullCheck.lead);
    const processingIndex = WIZARD_STEPS.indexOf('processing');
    this.store.batch((s) => {
      s.set('stepIndex', processingIndex);
      s.set('stepName', 'processing');
      s.set('submissionStatus', 'processing');
    });

    return {
      ok: true,
      lead: toPlain(fullCheck.lead),
      addressParts: this.__addressParts ? toPlain(this.__addressParts) : null,
      totalSubmitted: this.__submittedLeads.length,
    };
  }

  markSubmitted() {
    this.store.set('submissionStatus', 'submitted');
    return 'submitted';
  }

  reset() {
    this.__draft = {};
    this.__addressParts = null;
    this.store.batch((s) => {
      s.set('stepIndex', 0);
      s.set('stepName', 'addr');
      s.set('addressVerified', false);
      s.set('structure', '');
      s.set('occupancy', '');
      s.set('showMobileYear', false);
      s.set('showMortgage', false);
      s.set('showTenantDetails', false);
      s.set('submissionStatus', 'idle');
    });
  }

  getSnapshot() {
    return toPlain({
      ...this.store.snapshot(),
      progressPercent: this.progressPercent.get(),
    });
  }
};

export const LeadFormController = __Protect__(false, LeadFormControllerBase, {
  mode: 'fast',
  onViolation: 'throw',
});
