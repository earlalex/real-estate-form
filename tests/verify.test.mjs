import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { VERSION } from '../src/protect.esm.js';
import {
  formatCurrency,
  parseUsAddress,
  validateFullLead,
  validateStep,
} from '../src/contracts/lead-contract.js';
import { LeadFormController } from '../src/controllers/form-controller.js';
import { formatMessage, VALIDATION_MESSAGES } from '../src/messages.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

test('ProtectJS v3.1.0, message formatters, and address/currency parsers work accurately', () => {
  assert.equal(VERSION, '3.1.0');
  assert.equal(formatMessage(VALIDATION_MESSAGES.range, 1, 5), 'Please enter a value between 1 and 5.');
  assert.equal(formatCurrency('250000'), '250,000.00');

  const parsed = parseUsAddress('742 Evergreen Terrace, Austin, TX 78701');
  assert.ok(parsed);
  assert.equal(parsed.street_number, '742');
  assert.equal(parsed.route, 'Evergreen Terrace');
  assert.equal(parsed.locality, 'Austin');
  assert.equal(parsed.administrative_area_level_1, 'TX');
  assert.equal(parsed.postal_code, '78701');

  assert.equal(parseUsAddress('invalid address'), null);
});

test('ProtectJS lead step contracts validate valid inputs and catch invalid or missing conditional fields', () => {
  assert.equal(validateStep('addr', { address: '123 Main St, Phoenix, AZ 85004' }).ok, true);
  assert.equal(validateStep('addr', { address: 'Phoenix' }).ok, false);

  assert.equal(validateStep('structure', { structure: 'Single Family Home' }).ok, true);
  assert.equal(validateStep('structure', { structure: 'Spaceship' }).ok, false);

  // Mobile Home in Lot requires make year >= 1950
  const mobileMissingYear = validateStep(
    'details',
    { beds: 3, baths: 2, occupancy: 'Vacant', listed: 'No', asking: '85000' },
    { structure: 'Mobile Home in Lot' }
  );
  assert.equal(mobileMissingYear.ok, false);

  const mobileWithYear = validateStep(
    'details',
    { year: 2012, beds: 3, baths: 2, occupancy: 'Vacant', listed: 'No', asking: '85,000.00' },
    { structure: 'Mobile Home in Lot' }
  );
  assert.equal(mobileWithYear.ok, true);

  // Tenant Occupied requires rent, lease, current
  const tenantMissingFields = validateStep(
    'details',
    { beds: 3, baths: 2, occupancy: 'Tenant Occupied', listed: 'Yes', asking: '310000' },
    { structure: 'Single Family Home' }
  );
  assert.equal(tenantMissingFields.ok, false);

  const tenantValid = validateStep(
    'details',
    {
      beds: 3,
      baths: 2,
      sqft: 1850,
      occupancy: 'Tenant Occupied',
      rent: '2,100.00',
      lease: 'Year',
      term: '2027-06-30',
      current: '1',
      listed: 'No',
      asking: '310,000.00',
      mortgage: '140,000.00',
    },
    { structure: 'Single Family Home' }
  );
  assert.equal(tenantValid.ok, true);

  // Contact step validation
  const badContact = validateStep('contact', {
    fname: '1Bad',
    lname: 'X',
    phone: '555',
    email: 'not-email',
  });
  assert.equal(badContact.ok, false);
  assert.ok(badContact.issues.length >= 3);

  const goodContact = validateStep('contact', {
    fname: 'Morgan',
    lname: 'Hayes',
    phone: '(512) 555-0144',
    email: 'morgan.hayes@example.com',
  });
  assert.equal(goodContact.ok, true);
  assert.equal(goodContact.data.phone, '5125550144');
});

test('LeadFormController drives full 5-step wizard state machine with ProtectJS fast-mode encapsulation', () => {
  const controller = new LeadFormController();

  assert.equal(controller.store.get('stepName'), 'addr');
  assert.equal(controller.progressPercent.get(), 0);
  assert.throws(() => controller.__draft, ReferenceError);
  assert.throws(() => controller.__submittedLeads, ReferenceError);

  const s1 = controller.advanceStep({ address: '1600 Congress Ave, Austin, TX 78701' });
  assert.equal(s1.ok, true);
  assert.equal(s1.stepName, 'structure');
  assert.equal(controller.progressPercent.get(), 20);

  const s2 = controller.selectStructure('Mobile Home with Land');
  assert.equal(s2.ok, true);
  assert.equal(controller.store.get('showMobileYear'), true);
  assert.equal(controller.store.get('showMortgage'), true);
  assert.equal(controller.store.get('stepName'), 'details');

  // Test Back navigation without losing structure state
  assert.equal(controller.goBack(), 1);
  assert.equal(controller.store.get('stepName'), 'structure');
  controller.selectStructure('Single Family Home');
  assert.equal(controller.store.get('showMobileYear'), false);
  assert.equal(controller.store.get('showMortgage'), true);

  assert.equal(controller.setOccupancy('Tenant Occupied'), true);
  assert.equal(controller.store.get('showTenantDetails'), true);

  const s3 = controller.advanceStep({
    mortgage: '120,000.00',
    beds: 4,
    baths: 3,
    sqft: 2200,
    occupancy: 'Tenant Occupied',
    rent: '2,400.00',
    lease: 'Month to Month',
    term: '2027-01-15',
    current: '1',
    listed: 'No',
    asking: '385,000.00',
  });
  assert.equal(s3.ok, true);
  assert.equal(s3.stepName, 'urgency');

  const s4 = controller.advanceStep({
    reason: 'Relocating for work',
    upgrade: 'New roof in 2024',
    ready: 'Minor exterior paint',
    timeframe: 'Next 3 Months',
  });
  assert.equal(s4.ok, true);
  assert.equal(s4.stepName, 'contact');
  assert.equal(controller.progressPercent.get(), 80);

  const s5 = controller.submitLead({
    fname: 'Jordan',
    lname: 'Rivera',
    phone: '512-555-0192',
    email: 'jordan.rivera@example.com',
  });
  assert.equal(s5.ok, true);
  assert.equal(s5.totalSubmitted, 1);
  assert.equal(s5.lead.seller, 'Jordan Rivera');
  assert.equal(s5.lead.street, '1600 Congress Ave');
  assert.equal(controller.store.get('stepName'), 'processing');
  assert.equal(controller.progressPercent.get(), 100);

  const directCheck = validateFullLead(s5.lead);
  assert.equal(directCheck.ok, true);

  controller.reset();
  assert.equal(controller.store.get('stepName'), 'addr');
  assert.equal(controller.store.get('addressVerified'), false);
});

test('All referenced local assets exist and no .DS_Store files remain', () => {
  assert.equal(fs.existsSync(path.join(repoRoot, '.DS_Store')), false);
  assert.equal(fs.existsSync(path.join(repoRoot, 'img', '.DS_Store')), false);

  const html = fs.readFileSync(path.join(repoRoot, 'index.html'), 'utf8');
  const refs = [...html.matchAll(/(?:src|href|content)="(\.\/[^"]+)"/g)].map((m) => m[1]);
  assert.ok(refs.length >= 4);

  for (const ref of refs) {
    const resolved = path.join(repoRoot, ref);
    assert.equal(fs.existsSync(resolved), true, `Missing asset referenced in index.html: ${ref}`);
  }
});
