/**
 * Modernized validation message catalog (replaces legacy js/validate.msgs.js).
 */
export const VALIDATION_MESSAGES = Object.freeze({
  required: 'This field is required.',
  remote: 'Please fix this field.',
  email: 'Please enter a valid email address.',
  url: 'Please enter a valid URL.',
  date: 'Please enter a valid date.',
  dateISO: 'Please enter a valid date (YYYY-MM-DD).',
  number: 'Please enter a valid number.',
  digits: 'Please enter only digits.',
  creditcard: 'Please enter a valid credit card number.',
  equalTo: 'Please enter the same value again.',
  accept: 'Please enter a value with a valid extension.',
  maxlength: 'Please enter no more than {0} characters.',
  minlength: 'Please enter at least {0} characters.',
  rangelength: 'Please enter a value between {0} and {1} characters long.',
  range: 'Please enter a value between {0} and {1}.',
  max: 'Please enter a value less than or equal to {0}.',
  min: 'Please enter a value greater than or equal to {0}.',
  fulladdress: 'Please enter a full US street address (e.g. 123 Main St, Austin, TX 78701).',
  verifiedAddress: 'We have verified this address.',
  phone: 'Please enter a valid 10-digit phone number (e.g. 5555555555).',
  currency: 'Please enter a valid dollar amount.',
  namePattern: 'Must start with a letter and be 2-53 valid characters.',
  selectRequired: 'Please choose an option.',
});

/**
 * Replaces positional placeholders ({0}, {1}, ...) in a message template.
 * @param {string} template
 * @param {...(string|number)} args
 * @returns {string}
 */
export function formatMessage(template, ...args) {
  return String(template).replace(/\{(\d+)\}/g, (_, index) => {
    const val = args[Number(index)];
    return val === undefined ? `{${index}}` : String(val);
  });
}

const FIELD_FRIENDLY_ERRORS = Object.freeze({
  address: () => VALIDATION_MESSAGES.fulladdress,
  structure: () => 'Please select a property type.',
  year: () => formatMessage(VALIDATION_MESSAGES.range, 1950, new Date().getFullYear()),
  mortgage: () => VALIDATION_MESSAGES.currency,
  beds: () => formatMessage(VALIDATION_MESSAGES.range, 1, 5),
  baths: () => formatMessage(VALIDATION_MESSAGES.range, 1, 5),
  sqft: () => formatMessage(VALIDATION_MESSAGES.min, 88),
  occupancy: () => VALIDATION_MESSAGES.selectRequired,
  rent: () => VALIDATION_MESSAGES.currency,
  lease: () => VALIDATION_MESSAGES.selectRequired,
  term: () => VALIDATION_MESSAGES.dateISO,
  current: () => VALIDATION_MESSAGES.selectRequired,
  listed: () => VALIDATION_MESSAGES.selectRequired,
  asking: () => VALIDATION_MESSAGES.currency,
  timeframe: () => VALIDATION_MESSAGES.selectRequired,
  fname: () => VALIDATION_MESSAGES.namePattern,
  lname: () => VALIDATION_MESSAGES.namePattern,
  phone: () => VALIDATION_MESSAGES.phone,
  email: () => VALIDATION_MESSAGES.email,
});

export function getFieldErrorMessage(fieldKey, fallbackMessage) {
  const resolver = FIELD_FRIENDLY_ERRORS[fieldKey];
  return resolver ? resolver() : (fallbackMessage || VALIDATION_MESSAGES.required);
}
