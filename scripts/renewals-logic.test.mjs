import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const utils = require('../api/lib/renewal-utils.js');

assert.equal(utils.addDaysISO('2027-03-20', 1), '2027-03-21');
assert.equal(utils.addDaysISO('2027-03-20', -30), '2027-02-18');
assert.equal(utils.formatBr('2027-03-20'), '20/03/2027');
assert.deepEqual(utils.parseRemindDays([30, 15, 7, 1, 0, 99]), [30, 15, 7, 1, 0]);
assert.equal(utils.isType('dominio'), 'dominio');
assert.equal(utils.isType('foo'), null);

const payload = utils.mainEventPayload({
  service_type: 'dominio',
  service_name: 'Registro de domínio',
  identifier: 'exemplo.com.br',
  expires_on: '2027-03-20',
  notes: 'Providenciar renovação.',
  remind_days: [30, 15, 7, 1, 0]
}, { name: 'Gurgel Advogados', company: 'Gurgel Advogados' });

assert.match(payload.summary, /Vencimento de domínio: Gurgel Advogados/);
assert.match(payload.description, /Cliente: Gurgel Advogados/);
assert.equal(payload.start.date, '2027-03-20');
assert.equal(payload.end.date, '2027-03-21');
assert.match(payload.description, /America\/Manaus/);
assert.ok(payload.reminders.overrides.every(function (item) { return item.minutes <= 40320; }));
assert.ok(!payload.reminders.overrides.some(function (item) { return item.minutes === 30 * 24 * 60; }));

const future = '2099-12-01';
assert.equal(utils.needsNudge([30, 7], future), true);
assert.equal(utils.needsNudge([15, 7], future), false);

const nudge = utils.nudgeEventPayload({
  service_type: 'dominio',
  service_name: 'Domínio',
  expires_on: '2099-12-31',
  remind_days: [30],
  notes: ''
}, { name: 'Cliente X' });
assert.match(nudge.summary, /Lembrete 30 dias/);
assert.equal(nudge.start.date, '2099-12-01');

assert.equal(utils.effectiveStatus({ status: 'ativo', expires_on: '2000-01-01' }, '2026-12-27'), 'vencido');
assert.equal(utils.effectiveStatus({ status: 'renovado', expires_on: '2000-01-01' }, '2026-12-27'), 'renovado');

console.log('renewals-logic.test.mjs ok');
