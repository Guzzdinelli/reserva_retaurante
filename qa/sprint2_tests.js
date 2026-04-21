const assert = require('assert');
const { loadApp } = require('./load_app');

function testSafeCustomerMatch() {
  const { exports } = loadApp(`findExistingCustomerForPayload, buildCustomerRecord`);
  const customers = [
    { id: 1, name: 'Ana Silva', phone: '11999990000' },
    { id: 2, name: 'Carlos Souza', phone: '11888887777' },
    { id: 3, name: 'Ana Silva', phone: '11777776666' },
  ];
  assert.equal(exports.findExistingCustomerForPayload(customers, { phone: '11999990000', name: 'Ana Silva' }).id, 1);
  assert.equal(exports.findExistingCustomerForPayload(customers, { phone: '11999990000', name: 'Bruna Silva' }), null);
  const updated = exports.buildCustomerRecord({ id: 1, name: 'Ana', phone: '11999990000', email: 'a@a.com', birthday: '2026-01-01', notes: 'x', createdAt: '2026-01-01', updatedAt: '2026-01-01' }, { name: 'Ana', phone: '11999990000', email: '', birthday: '', notes: '' }, '2026-02-01');
  assert.equal(updated.email, '');
  assert.equal(updated.birthday, '');
  assert.equal(updated.notes, '');
}

function testBackupValidationAndDuplicates() {
  const { exports, context } = loadApp(`validateBackupPayload, buildDuplicateReservationConfirmation, findProbableDuplicateReservations, state`);
  context.state.customers = [{ id: 1, name: 'Ana', phone: '11999990000', email: '' }];
  context.state.reservations = [{ id: 10, customerId: 1, date: '2099-04-24', time: '19:00', partySize: 2, status: 'confirmada' }];
  const duplicate = exports.buildDuplicateReservationConfirmation({ reservationId: null, reservationDate: '2099-04-24', reservationTime: '19:00', partySize: 2, customerName: 'Ana', customerPhone: '11999990000' });
  assert.ok(duplicate);
  const invalidPayload = { settings: [], customers: [{ id: 1, name: 'Ana', phone: '11' }], reservations: [], logs: [], users: [] };
  assert.ok(exports.validateBackupPayload(invalidPayload));
}

function testStorageModeNotice() {
  const { exports } = loadApp(`getStorageModeNotice`);
  const notice = exports.getStorageModeNotice('fallback_runtime_write', 'localStorage');
  assert.equal(notice.type, 'warn');
}

(async () => {
  testSafeCustomerMatch();
  testBackupValidationAndDuplicates();
  testStorageModeNotice();
  console.log('Sprint 2 tests passed');
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
