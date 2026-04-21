const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { loadApp } = require('./load_app');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const appJs = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const coreUtils = fs.readFileSync(path.join(root, 'js', 'core-utils.js'), 'utf8');
const coreStorage = fs.readFileSync(path.join(root, 'js', 'core-storage.js'), 'utf8');

function testHtmlLoadsSharedModules() {
  const utilsPos = html.indexOf('src="js/core-utils.js"');
  const storagePos = html.indexOf('src="js/core-storage.js"');
  const appPos = html.indexOf('src="app.js"');
  assert.ok(utilsPos >= 0, 'core-utils.js deve ser carregado no HTML');
  assert.ok(storagePos >= 0, 'core-storage.js deve ser carregado no HTML');
  assert.ok(appPos >= 0, 'app.js deve continuar carregado');
  assert.ok(utilsPos < appPos && storagePos < appPos, 'scripts compartilhados devem vir antes do app.js');
}

function testAppJsSlimmedAndDelegatesToSharedFiles() {
  assert.ok(appJs.includes('extraídos para js/core-utils.js'));
  assert.ok(appJs.includes('extraídos para js/core-storage.js'));
  assert.ok(!appJs.includes('function openIndexedDB() {'));
  assert.ok(!appJs.includes('function normalizePhone(value) {'));
  assert.ok(!appJs.includes('function getNextNumericId(items) {'));
}

function testSharedFilesExposeNamespacesAndFunctions() {
  assert.ok(coreUtils.includes('global.CentralReservasCoreUtils = api;'));
  assert.ok(coreStorage.includes('global.CentralReservasStorage = api;'));
  const { exports } = loadApp(`CentralReservasCoreUtils, CentralReservasStorage, getOperationWindowForSettings, getNextNumericId, normalizeSearchText, findExistingCustomerForPayload, DEFAULT_SETTINGS, state, db`);
  assert.ok(exports.CentralReservasCoreUtils);
  assert.ok(exports.CentralReservasStorage);
  assert.equal(typeof exports.getOperationWindowForSettings, 'function');
  assert.equal(typeof exports.getNextNumericId, 'function');
  assert.equal(exports.DEFAULT_SETTINGS.capacityTotal, 60);
  assert.ok(exports.state);
  assert.ok(exports.db);
}

function testModuleBehaviorStillWorks() {
  const { exports } = loadApp(`getOperationWindowForSettings, getNextNumericId, normalizeSearchText, findExistingCustomerForPayload`);
  const windowData = exports.getOperationWindowForSettings({ openingTime: '18:00', closingTime: '02:00', lastReservationTime: '01:00' });
  assert.equal(windowData.closingMinutes, 1560);
  assert.equal(exports.getNextNumericId([{ id: 2 }, { id: 7 }]), 8);
  assert.equal(exports.normalizeSearchText(' João   da  Silva '), 'joao da silva');
  const customer = exports.findExistingCustomerForPayload([
    { id: 1, name: 'Ana Silva', phone: '11999990000' },
    { id: 2, name: 'Carlos Souza', phone: '11888887777' },
  ], { name: 'Ana Silva', phone: '(11) 99999-0000' });
  assert.equal(customer.id, 1);
}

(async () => {
  testHtmlLoadsSharedModules();
  testAppJsSlimmedAndDelegatesToSharedFiles();
  testSharedFilesExposeNamespacesAndFunctions();
  testModuleBehaviorStillWorks();
  console.log('Sprint 6 tests passed');
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
