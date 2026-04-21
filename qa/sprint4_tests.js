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

function testOvernightSettingsValidation() {
  const { exports } = loadApp(`validateSettings, getOperationWindowForSettings, buildDaySlotsForSettings, formatBlockSchedule, getReservationOperationalIssuesForSettings, getReportMetricsData, state, getSuggestedReservationDateTime, makeAffectedReservationConflictMarkup`);
  const settings = makeSettings({ openingTime: '18:00', closingTime: '02:00', lastReservationTime: '01:00', workingDays: [0,1,2,3,4,5,6] });
  assert.equal(exports.validateSettings(settings), '');
  const windowData = exports.getOperationWindowForSettings(settings);
  assert.equal(windowData.closingMinutes, 1560);
}

function testSuggestedReservationAndMetrics() {
  const { exports, context } = loadApp(`state, getSuggestedReservationDateTime, getReportMetricsData, makeAffectedReservationConflictMarkup`);
  context.state.settings = makeSettings({ capacityTotal: 4, reservationDurationMinutes: 60, workingDays: [0,1,2,3,4,5,6] });
  context.state.selectedDate = '2099-04-24';
  context.state.reservations = [{ id: 1, customerId: 1, date: '2099-04-24', time: '17:00', partySize: 4, status: 'confirmada' }];
  const suggestion = exports.getSuggestedReservationDateTime({ baseDate: '2099-04-24', preferCurrentTime: false });
  assert.equal(suggestion.time, '18:00');
  context.state.reservations = [
    { id: 1, customerId: 1, date: '2020-04-24', time: '19:00', partySize: 2, status: 'concluída' },
    { id: 2, customerId: 2, date: '2020-04-24', time: '20:00', partySize: 2, status: 'no-show' },
    { id: 3, customerId: 3, date: '2099-04-24', time: '21:00', partySize: 2, status: 'confirmada' },
  ];
  const metrics = exports.getReportMetricsData(new Date('2025-01-01T12:00:00'));
  assert.equal(metrics.attendanceBase, 2);
  assert.equal(metrics.futureActiveCount, 1);
}

(async () => {
  testOvernightSettingsValidation();
  testSuggestedReservationAndMetrics();
  console.log('Sprint 4 tests passed');
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
