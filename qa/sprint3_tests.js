const assert = require('assert');
const { loadApp } = require('./load_app');

function makeSettings(overrides = {}) {
  return {
    capacityTotal: 60,
    slotIntervalMinutes: 60,
    reservationDurationMinutes: 90,
    lateToleranceMinutes: 10,
    openingTime: '17:00',
    closingTime: '23:00',
    lastReservationTime: '21:00',
    workingDays: [4, 5, 6, 0],
    reservationSources: ['WhatsApp'],
    statuses: ['solicitada', 'confirmada', 'aguardando chegada', 'no local', 'concluída', 'cancelada', 'no-show'],
    specialBlocks: [],
    ...overrides,
  };
}

function testSettingsConflictWorkingDayAndHours() {
  const { exports, context } = loadApp(`state, getReservationsAffectedBySettingsChange, validateReservationForm, getReservationOperationalConflictsByDate, getSettingsDifferences`);
  context.state.settings = makeSettings();
  context.state.reservations = [
    { id: 1, customerId: 1, date: '2099-04-26', time: '19:00', partySize: 2, status: 'confirmada' },
    { id: 2, customerId: 2, date: '2099-04-27', time: '22:00', partySize: 2, status: 'confirmada' },
  ];
  const previous = makeSettings({ workingDays: [4, 5, 6, 0], openingTime: '17:00', closingTime: '23:00', lastReservationTime: '21:00' });
  const next = makeSettings({ workingDays: [5, 6], openingTime: '18:00', closingTime: '22:00', lastReservationTime: '20:00' });
  const impacted = exports.getReservationsAffectedBySettingsChange(previous, next, context.state.reservations);
  assert.equal(impacted.length, 1);
  const conflicts = exports.getReservationOperationalConflictsByDate('2099-04-26', next);
  assert.equal(conflicts.length, 1);
  const diffs = exports.getSettingsDifferences(previous, next);
  assert.ok(diffs.some((item) => item.key === 'workingDays'));
}

function testEditingConflictingReservationKeepsWorking() {
  const { exports, context } = loadApp(`state, validateReservationForm`);
  context.state.settings = makeSettings({ workingDays: [6], specialBlocks: [{ id: 9, name: 'Evento fechado', type: 'full_day', startDate: '2099-04-25', endDate: '2099-04-25', notes: '' }] });
  context.state.reservations = [{ id: 10, customerId: 1, date: '2099-04-25', time: '19:00', partySize: 2, status: 'confirmada' }];
  const sameErrors = exports.validateReservationForm({ reservationDate: '2099-04-25', reservationTime: '19:00', partySize: 2, reservationId: 10, customerName: 'Ana', customerPhone: '11999990000', customerEmail: '', customerBirthday: '', walkIn: false, source: 'WhatsApp', status: 'confirmada' });
  assert.equal(sameErrors.length, 0);
}

(async () => {
  testSettingsConflictWorkingDayAndHours();
  testEditingConflictingReservationKeepsWorking();
  console.log('Sprint 3 tests passed');
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
