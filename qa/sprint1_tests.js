const assert = require('assert');
const { loadApp } = require('./load_app');

function testResolveInitialStorageMode() {
  const { exports } = loadApp(`resolveInitialStorageMode, buildReservationTransactionRecords, localSaveReservationTransaction, getLocalDatabase, initLocalStorage, db, DEMO_MODE, DEBUG_MODE`);
  const empty = { customers: [], reservations: [], logs: [], users: [] };
  assert.equal(exports.resolveInitialStorageMode({ preferredMode: '', indexedDbAvailable: true, indexedDbSnapshot: empty, localSnapshot: empty }).mode, 'indexedDB');
  assert.equal(exports.resolveInitialStorageMode({ preferredMode: 'localStorage', indexedDbAvailable: true, indexedDbSnapshot: empty, localSnapshot: empty }).mode, 'localStorage');
}

function testBuildReservationTransactionRecords() {
  const { exports } = loadApp(`buildReservationTransactionRecords`);
  const base = exports.buildReservationTransactionRecords({
    customers: [{ id: 1, name: 'Ana', phone: '11911111111', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' }],
    reservations: [{ id: 7, customerId: 1, date: '2026-04-20', time: '18:00', partySize: 2, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' }],
    logs: [{ id: 3, reservationId: 7, actionLabel: 'Reserva criada', description: 'x', createdAt: '2026-01-01T00:00:00.000Z' }],
    customerPayload: { name: 'Bruno', phone: '11922223333', email: '', birthday: '', notes: '' },
    reservationPayload: { date: '2026-04-21', time: '19:00', partySize: 4, source: 'WhatsApp', status: 'confirmada', notes: '', walkIn: false },
    actionType: 'created',
    currentUserId: 1,
    reservationDurationMinutes: 90,
  });
  assert.equal(base.customer.id, 2);
  assert.equal(base.reservation.id, 8);
  assert.equal(base.log.id, 4);
  assert.equal(base.reservation.endTime, '20:30');
}

async function testLocalTransactionAndMigration() {
  const legacySeed = {
    'cr:customers': JSON.stringify([{ id: 1, name: 'Legacy', phone: '11999990000' }]),
    'cr:reservations': JSON.stringify([{ id: 1, customerId: 1, date: '2026-04-20', time: '18:00', partySize: 2, endTime: '19:30', source: 'WhatsApp', status: 'confirmada' }]),
    'cr:logs': JSON.stringify([{ id: 1, reservationId: 1, actionLabel: 'Reserva criada', description: 'Legacy', createdAt: '2026-01-01T00:00:00.000Z' }]),
    'cr:settings': JSON.stringify([{ key: 'capacityTotal', value: 60 }]),
    'cr:users': JSON.stringify([{ id: 1, name: 'Equipe', profile: 'operacao', active: true }]),
  };
  const { exports } = loadApp(`getLocalDatabase, initLocalStorage, db, localSaveReservationTransaction`, { localSeed: legacySeed });
  exports.initLocalStorage();
  const storage = { readLocal: exports.db.readLocal.bind(exports.db), writeLocal: exports.db.writeLocal.bind(exports.db) };
  await exports.localSaveReservationTransaction(storage, {
    customerPayload: { name: 'Novo Cliente', phone: '11912345678', email: '', birthday: '', notes: '' },
    reservationPayload: { date: '2026-04-21', time: '19:00', partySize: 5, source: 'WhatsApp', status: 'confirmada', notes: '', walkIn: false },
    actionType: 'created', currentUserId: 1, reservationDurationMinutes: 90,
  });
  const dbAfter = exports.getLocalDatabase();
  assert.equal(dbAfter.customers.length, 2);
  assert.equal(dbAfter.reservations.length, 2);
  assert.equal(dbAfter.logs.length, 2);
}

function testFlagsDefaultOff() {
  const { exports } = loadApp(`DEMO_MODE, DEBUG_MODE`);
  assert.equal(exports.DEMO_MODE, false);
  assert.equal(exports.DEBUG_MODE, false);
}

(async () => {
  testResolveInitialStorageMode();
  testBuildReservationTransactionRecords();
  await testLocalTransactionAndMigration();
  testFlagsDefaultOff();
  console.log('Sprint 1 tests passed');
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
