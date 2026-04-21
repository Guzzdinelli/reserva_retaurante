const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { loadApp } = require('./load_app');

const fixturesDir = path.join(__dirname, 'fixtures');

function readFixture(name) {
  return JSON.parse(fs.readFileSync(path.join(fixturesDir, name), 'utf8'));
}

function testQaArtifactsExist() {
  const required = [
    'CHECKLIST_QA_MANUAL.md',
    'MATRIZ_REGRESSAO.md',
    'CENARIOS_BASE.md',
    'run_all_tests.sh',
    'run_all_tests.bat',
    path.join('fixtures', 'base-clean-backup.json'),
    path.join('fixtures', 'base-loaded-backup.json'),
  ];
  required.forEach((file) => {
    assert.ok(fs.existsSync(path.join(__dirname, file)), `Arquivo obrigatório ausente: ${file}`);
  });
}

function testValidBackupFixturesPassValidation() {
  const { exports } = loadApp(`validateBackupPayload`);
  const clean = readFixture('base-clean-backup.json');
  const loaded = readFixture('base-loaded-backup.json');
  assert.equal(exports.validateBackupPayload(clean), '');
  assert.equal(exports.validateBackupPayload(loaded), '');
}

function testInvalidBackupFixtureFailsValidation() {
  const { exports } = loadApp(`validateBackupPayload`);
  const loaded = readFixture('base-loaded-backup.json');
  loaded.reservations[0].customerId = 999;
  const validationError = exports.validateBackupPayload(loaded);
  assert.ok(validationError.includes('cliente inexistente'));
}

async function testCreateBackupPayloadUsesCurrentDatabaseState() {
  const { exports, context } = loadApp(`createBackupPayload, state`);
  context.db.getAll = async (store) => ({
    settings: [{ key: 'capacityTotal', value: 60 }],
    customers: [{ id: 1, name: 'Ana' }],
    reservations: [{ id: 10, customerId: 1, date: '2099-04-24', time: '19:00', partySize: 2, source: 'WhatsApp', status: 'confirmada' }],
    logs: [{ id: 100, reservationId: 10, actionLabel: 'Reserva criada' }],
    users: [{ id: 1, name: 'Equipe', profile: 'operacao', active: true }],
  }[store] || []);
  const payload = await exports.createBackupPayload();
  assert.equal(payload.version, 2);
  assert.equal(payload.customers.length, 1);
  assert.equal(payload.reservations.length, 1);
  assert.equal(payload.logs.length, 1);
}

function testTransactionBuilderKeepsRecordsDistinct() {
  const { exports } = loadApp(`buildReservationTransactionRecords`);
  const records = exports.buildReservationTransactionRecords({
    customers: [{ id: 1, name: 'Ana', phone: '11999990000', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' }],
    reservations: [{ id: 1, customerId: 1, date: '2099-04-24', time: '19:00', partySize: 2, status: 'confirmada', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' }],
    logs: [{ id: 1, reservationId: 1, actionLabel: 'Reserva criada', createdAt: '2026-01-01T00:00:00.000Z' }],
    customerPayload: { name: 'Carlos', phone: '11888887777', email: '', birthday: '', notes: '' },
    reservationPayload: { date: '2099-04-25', time: '20:00', partySize: 4, source: 'WhatsApp', status: 'confirmada', notes: '', walkIn: false },
    actionType: 'created',
    currentUserId: 1,
    reservationDurationMinutes: 90,
  });

  assert.equal(records.customer.id, 2);
  assert.equal(records.reservation.id, 2);
  assert.equal(records.log.id, 2);
  assert.equal(records.reservation.customerId, 2);
}

function testRunAllScriptIncludesAllSprintSuites() {
  const shellScript = fs.readFileSync(path.join(__dirname, 'run_all_tests.sh'), 'utf8');
  assert.ok(shellScript.includes('qa/sprint*_tests.js'));
  const batScript = fs.readFileSync(path.join(__dirname, 'run_all_tests.bat'), 'utf8');
  assert.ok(batScript.includes('qa\\sprint*_tests.js'));
}

(async () => {
  testQaArtifactsExist();
  testValidBackupFixturesPassValidation();
  testInvalidBackupFixtureFailsValidation();
  await testCreateBackupPayloadUsesCurrentDatabaseState();
  testTransactionBuilderKeepsRecordsDistinct();
  testRunAllScriptIncludesAllSprintSuites();
  console.log('Sprint 7 tests passed');
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
