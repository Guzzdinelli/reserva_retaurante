const fs = require('fs');
const path = require('path');
const assert = require('assert');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
const js = fs.readFileSync(path.join(root, 'app.js'), 'utf8');

function testHtmlAccessibilityHooks() {
  assert.ok(html.includes('role="tablist"'));
  assert.ok(html.includes('id="toastStack" class="toast-stack"'));
  assert.ok(html.includes('role="tabpanel"'));
}

function testNormalizedSearches() {
  assert.ok(js.includes('normalizeSearchText(el.agendaSearch.value.trim())'));
  assert.ok(js.includes('normalizeSearchText(customer?.name || \'\')'));
}

function testCustomerHistoryRecentFirst() {
  assert.ok(js.includes('sort((a, b) => compareReservations(b, a))'));
  assert.ok(js.includes('Última reserva'));
}

function testQuickFiltersAndToasts() {
  assert.ok(js.includes("aria-pressed=\"${state.agendaQuickFilter === option.key ? 'true' : 'false'}\""));
  assert.ok(js.includes('const stack = el.toastStack || document.body;'));
  assert.ok(css.includes('.toast-stack {'));
}

function testMobileAgendaCardsAndStickyActions() {
  assert.ok(js.includes('data-label="Contato"'));
  assert.ok(js.includes('data-label="Observação"'));
  assert.ok(css.includes('.table-wrap td::before'));
  assert.ok(css.includes('position: sticky;'));
}

(async () => {
  testHtmlAccessibilityHooks();
  testNormalizedSearches();
  testCustomerHistoryRecentFirst();
  testQuickFiltersAndToasts();
  testMobileAgendaCardsAndStickyActions();
  console.log('Sprint 5 tests passed');
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
