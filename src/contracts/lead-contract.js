import {
  createBoundary,
  defineContract,
  email,
  minLength,
  oneOf,
  optional,
  pattern,
  range,
  refine,
  validateBoundary,
} from '../protect.esm.js';

export const WIZARD_STEPS = Object.freeze([
  'addr',
  'structure',
  'details',
  'urgency',
  'contact',
  'processing',
]);

export const PROPERTY_TYPES = Object.freeze([
  'Single Family Home',
  'Multi Family Home',
  'Townhome or Condo',
  'Commercial',
  'Mobile Home in Lot',
  'Mobile Home with Land',
]);

export const OCCUPANCY_TYPES = Object.freeze([
  'Vacant',
  'Tenant Occupied',
  'Owner Occupied',
]);

export const LEASE_TYPES = Object.freeze([
  'No Lease',
  'Month to Month',
  'Year',
]);

export const RENT_CURRENT_VALUES = Object.freeze(['1', '0']);
export const MLS_LISTED_VALUES = Object.freeze(['Yes', 'No']);
export const TIMEFRAME_VALUES = Object.freeze([
  'ASAP',
  'Next 3 Months',
  'Next 6 Months',
  "I'm in no rush.",
]);

export const NAME_REGEX = /^[a-zA-Z][a-zA-Z0-9._-]{1,52}$/;
export const PHONE_10_REGEX = /^\d{10}$/;
export const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const US_STATE_CODES = new Set([
  'AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'FL', 'GA',
  'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD',
  'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ',
  'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC',
  'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY', 'DC',
]);

export function parseCurrency(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  const cleaned = String(value ?? '').replace(/[$,\s]/g, '').trim();
  if (!cleaned) return NaN;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : NaN;
}

export function formatCurrency(value) {
  const num = parseCurrency(value);
  if (!Number.isFinite(num) || num < 0) return '';
  return num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function normalizePhoneDigits(value) {
  const digits = String(value ?? '').replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('1')) {
    return digits.slice(1);
  }
  return digits;
}

export function formatDateMMDDYYYY(date = new Date()) {
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const yyyy = String(date.getFullYear());
  return `${mm}/${dd}/${yyyy}`;
}

export function formatTimeHHMMSS(date = new Date()) {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

/**
 * Parses a standard US street address into structured components.
 * Supports: "123 Main St, Austin, TX 78701[, USA]"
 */
export function parseUsAddress(rawInput) {
  const input = String(rawInput ?? '').replace(/\s+/g, ' ').trim();
  const match = input.match(
    /^(\d+[A-Za-z0-9-]*)\s+([^,]+?),\s*([^,]+?),\s*([A-Za-z]{2})(?:\s+(\d{5}(?:-\d{4})?))?(?:,\s*(?:USA|US|United States))?$/i
  );

  if (!match) {
    return null;
  }

  const streetNumber = match[1].trim();
  const route = match[2].trim();
  const locality = match[3].trim();
  const state = match[4].toUpperCase();
  const postalCode = (match[5] || '').trim();

  if (!US_STATE_CODES.has(state) || route.length < 2 || locality.length < 2) {
    return null;
  }

  const formatted = `${streetNumber} ${route}, ${locality}, ${state}${postalCode ? ` ${postalCode}` : ''}, USA`;

  return {
    street_number: streetNumber,
    route,
    locality,
    administrative_area_level_1: state,
    postal_code: postalCode,
    country: 'United States',
    street: `${streetNumber} ${route}`,
    formatted,
  };
}

const PositiveCurrency = refine(
  'string|number',
  (v) => {
    const n = parseCurrency(v);
    return Number.isFinite(n) && n > 0;
  },
  'positive dollar amount'
);

const NonNegativeCurrency = refine(
  'string|number',
  (v) => {
    const n = parseCurrency(v);
    return Number.isFinite(n) && n >= 0;
  },
  'non-negative dollar amount'
);

const ValidUsAddress = refine(
  'string',
  (v) => parseUsAddress(v) !== null,
  'valid US street address'
);

export const AddressStepSchema = defineContract({
  address: ValidUsAddress,
});

export const StructureStepSchema = defineContract({
  structure: oneOf(PROPERTY_TYPES),
});

export const DetailsBaseSchema = defineContract({
  beds: range(1, 5, 'beds (1-5)'),
  baths: range(1, 5, 'baths (1-5)'),
  sqft: optional(range(88, 1000000, 'square footage (>= 88)')),
  occupancy: oneOf(OCCUPANCY_TYPES),
  listed: oneOf(MLS_LISTED_VALUES),
  asking: PositiveCurrency,
  mortgage: optional(NonNegativeCurrency),
});

export const MobileHomeYearSchema = defineContract({
  year: range(1950, new Date().getFullYear(), 'mobile home make year'),
});

export const TenantDetailsSchema = defineContract({
  rent: PositiveCurrency,
  lease: oneOf(LEASE_TYPES),
  term: optional(pattern(ISO_DATE_REGEX, 'ISO date (YYYY-MM-DD)')),
  current: oneOf(RENT_CURRENT_VALUES),
});

export const UrgencyStepSchema = defineContract({
  reason: optional('string'),
  upgrade: optional('string'),
  ready: optional('string'),
  timeframe: oneOf(TIMEFRAME_VALUES),
});

export const ContactStepSchema = defineContract({
  fname: pattern(NAME_REGEX, 'valid first name'),
  lname: pattern(NAME_REGEX, 'valid last name'),
  phone: pattern(PHONE_10_REGEX, '10-digit phone number'),
  email: email('valid email address'),
});

export const FullLeadSchema = defineContract({
  address: ValidUsAddress,
  street: minLength(3, 'street address'),
  city: minLength(2, 'city'),
  state: pattern(/^[A-Z]{2}$/, 'US state code'),
  zip: optional('string'),
  country: minLength(2, 'country'),
  structure: oneOf(PROPERTY_TYPES),
  year: optional(range(1950, new Date().getFullYear(), 'mobile home make year')),
  mortgage: optional(NonNegativeCurrency),
  beds: range(1, 5, 'beds (1-5)'),
  baths: range(1, 5, 'baths (1-5)'),
  sqft: optional(range(88, 1000000, 'square footage (>= 88)')),
  occupancy: oneOf(OCCUPANCY_TYPES),
  rent: optional(PositiveCurrency),
  lease: optional(oneOf(LEASE_TYPES)),
  term: optional(pattern(ISO_DATE_REGEX, 'ISO date (YYYY-MM-DD)')),
  current: optional(oneOf(RENT_CURRENT_VALUES)),
  listed: oneOf(MLS_LISTED_VALUES),
  asking: PositiveCurrency,
  reason: optional('string'),
  upgrade: optional('string'),
  ready: optional('string'),
  timeframe: oneOf(TIMEFRAME_VALUES),
  fname: pattern(NAME_REGEX, 'valid first name'),
  lname: pattern(NAME_REGEX, 'valid last name'),
  seller: minLength(4, 'seller full name'),
  phone: pattern(PHONE_10_REGEX, '10-digit phone number'),
  email: email('valid email address'),
  date: pattern(/^\d{2}\/\d{2}\/\d{4}$/, 'submission date'),
  time: pattern(/^\d{2}:\d{2}:\d{2}$/, 'submission time'),
});

export function requiresMobileYear(structure) {
  return structure === 'Mobile Home in Lot' || structure === 'Mobile Home with Land';
}

export function showsMortgageField(structure) {
  return Boolean(structure) && structure !== 'Mobile Home in Lot';
}

export function requiresTenantDetails(occupancy) {
  return occupancy === 'Tenant Occupied';
}

function toOptionalNumber(raw) {
  if (raw === '' || raw === null || raw === undefined) return undefined;
  const num = Number(raw);
  return Number.isFinite(num) ? num : raw;
}

function toOptionalString(raw) {
  if (raw === null || raw === undefined) return undefined;
  const trimmed = String(raw).trim();
  return trimmed === '' ? undefined : trimmed;
}

export function normalizeStepData(stepId, raw = {}) {
  switch (stepId) {
    case 'addr':
      return {
        address: String(raw.address ?? '').trim(),
      };
    case 'structure':
      return {
        structure: String(raw.structure ?? '').trim(),
      };
    case 'details': {
      const normalized = {
        beds: toOptionalNumber(raw.beds),
        baths: toOptionalNumber(raw.baths),
        occupancy: String(raw.occupancy ?? '').trim(),
        listed: String(raw.listed ?? '').trim(),
        asking: String(raw.asking ?? '').trim(),
      };
      const sqft = toOptionalNumber(raw.sqft);
      if (sqft !== undefined) normalized.sqft = sqft;
      const mortgage = toOptionalString(raw.mortgage);
      if (mortgage !== undefined) normalized.mortgage = mortgage;
      const year = toOptionalNumber(raw.year);
      if (year !== undefined) normalized.year = year;
      const rent = toOptionalString(raw.rent);
      if (rent !== undefined) normalized.rent = rent;
      const lease = toOptionalString(raw.lease);
      if (lease !== undefined) normalized.lease = lease;
      const term = toOptionalString(raw.term);
      if (term !== undefined) normalized.term = term;
      const current = toOptionalString(raw.current);
      if (current !== undefined) normalized.current = current;
      return normalized;
    }
    case 'urgency': {
      const normalized = {
        timeframe: String(raw.timeframe ?? '').trim(),
      };
      const reason = toOptionalString(raw.reason);
      if (reason !== undefined) normalized.reason = reason;
      const upgrade = toOptionalString(raw.upgrade);
      if (upgrade !== undefined) normalized.upgrade = upgrade;
      const ready = toOptionalString(raw.ready);
      if (ready !== undefined) normalized.ready = ready;
      return normalized;
    }
    case 'contact':
      return {
        fname: String(raw.fname ?? '').trim(),
        lname: String(raw.lname ?? '').trim(),
        phone: normalizePhoneDigits(raw.phone),
        email: String(raw.email ?? '').trim(),
      };
    default:
      return { ...raw };
  }
}

export function validateStep(stepId, rawData, context = {}) {
  const data = normalizeStepData(stepId, rawData);

  if (stepId === 'addr') {
    const result = validateBoundary(AddressStepSchema, data, 'AddressStep');
    if (!result.ok) return { ok: false, issues: result.issues };
    const parsed = parseUsAddress(data.address);
    return { ok: true, data: { ...data, parsed } };
  }

  if (stepId === 'structure') {
    const result = validateBoundary(StructureStepSchema, data, 'StructureStep');
    return result.ok ? { ok: true, data: result.data } : { ok: false, issues: result.issues };
  }

  if (stepId === 'details') {
    const issues = [];
    const baseCheck = validateBoundary(DetailsBaseSchema, data, 'DetailsStep');
    if (!baseCheck.ok) issues.push(...baseCheck.issues);

    if (requiresMobileYear(context.structure)) {
      const yearCheck = validateBoundary(MobileHomeYearSchema, { year: data.year }, 'DetailsStep');
      if (!yearCheck.ok) issues.push(...yearCheck.issues);
    }

    if (requiresTenantDetails(data.occupancy)) {
      const tenantPayload = {
        rent: data.rent,
        lease: data.lease,
        current: data.current,
      };
      if (data.term !== undefined) tenantPayload.term = data.term;
      const tenantCheck = validateBoundary(TenantDetailsSchema, tenantPayload, 'DetailsStep');
      if (!tenantCheck.ok) issues.push(...tenantCheck.issues);
    }

    return issues.length === 0 ? { ok: true, data } : { ok: false, issues };
  }

  if (stepId === 'urgency') {
    const result = validateBoundary(UrgencyStepSchema, data, 'UrgencyStep');
    return result.ok ? { ok: true, data: result.data } : { ok: false, issues: result.issues };
  }

  if (stepId === 'contact') {
    const result = validateBoundary(ContactStepSchema, data, 'ContactStep');
    return result.ok ? { ok: true, data: result.data } : { ok: false, issues: result.issues };
  }

  return { ok: true, data };
}

export const submitLeadBoundary = createBoundary(
  FullLeadSchema,
  (validatedLead) => ({
    ok: true,
    lead: validatedLead,
  }),
  {
    name: 'RealEstateLeadBoundary',
    onViolation: 'silent',
    fallback: (_err, ctx) => ({
      ok: false,
      issues: ctx?.issues ?? [],
    }),
  }
);

export function validateFullLead(rawLead) {
  const check = validateBoundary(FullLeadSchema, rawLead, 'FullLead');
  if (!check.ok) {
    return { ok: false, issues: check.issues };
  }

  const extraIssues = [];
  if (requiresMobileYear(rawLead.structure)) {
    const yearCheck = validateBoundary(MobileHomeYearSchema, { year: rawLead.year }, 'FullLead');
    if (!yearCheck.ok) extraIssues.push(...yearCheck.issues);
  }
  if (requiresTenantDetails(rawLead.occupancy)) {
    const tenantPayload = {
      rent: rawLead.rent,
      lease: rawLead.lease,
      current: rawLead.current,
    };
    if (rawLead.term !== undefined) tenantPayload.term = rawLead.term;
    const tenantCheck = validateBoundary(TenantDetailsSchema, tenantPayload, 'FullLead');
    if (!tenantCheck.ok) extraIssues.push(...tenantCheck.issues);
  }

  if (extraIssues.length > 0) {
    return { ok: false, issues: extraIssues };
  }

  return submitLeadBoundary(rawLead);
}
