const DEFAULT_SETTINGS = {
  capacityTotal: 60,
  slotIntervalMinutes: 60,
  reservationDurationMinutes: 90,
  lateToleranceMinutes: 10,
  openingTime: '17:00',
  closingTime: '23:00',
  lastReservationTime: '21:00',
  workingDays: [4, 5, 6, 0],
  reservationSources: ['WhatsApp', 'Telefone', 'Presencial', 'Instagram'],
  statuses: ['solicitada', 'confirmada', 'aguardando chegada', 'no local', 'concluída', 'cancelada', 'no-show'],
  specialBlocks: [],
};

globalThis.DEFAULT_SETTINGS = DEFAULT_SETTINGS;

const DAYS = [
  { value: 0, label: 'Dom' },
  { value: 1, label: 'Seg' },
  { value: 2, label: 'Ter' },
  { value: 3, label: 'Qua' },
  { value: 4, label: 'Qui' },
  { value: 5, label: 'Sex' },
  { value: 6, label: 'Sáb' },
];

const DAY_LONG_LABELS = {
  0: 'Domingo',
  1: 'Segunda',
  2: 'Terça',
  3: 'Quarta',
  4: 'Quinta',
  5: 'Sexta',
  6: 'Sábado',
};

const DIETARY_RESTRICTIONS = [
  { value: 'gluten',        label: 'Sem glúten',        icon: '🌾' },
  { value: 'lactose',       label: 'Sem lactose',        icon: '🥛' },
  { value: 'frutos_do_mar', label: 'Sem frutos do mar',  icon: '🦐' },
  { value: 'amendoim',      label: 'Sem amendoim',       icon: '🥜' },
  { value: 'vegetariano',   label: 'Vegetariano',        icon: '🥗' },
  { value: 'vegano',        label: 'Vegano',             icon: '🌱' },
  { value: 'alergia',       label: 'Alergia alimentícia',icon: '⚠️' },
  { value: 'halal',         label: 'Halal',              icon: '☪️' },
  { value: 'kosher',        label: 'Kosher',             icon: '✡️' },
];

const statusStyles = {
  'solicitada': 'badge-neutral',
  'confirmada': 'badge-info',
  'aguardando chegada': 'badge-warn',
  'no local': 'badge-safe',
  'concluída': 'badge-safe',
  'cancelada': 'badge-neutral',
  'no-show': 'badge-danger',
};

const actionByStatus = {
  'no local': 'checkin',
  'concluída': 'complete',
  'no-show': 'noshow',
  'cancelada': 'cancel',
};

const actionToStatus = {
  checkin: 'no local',
  complete: 'concluída',
  noshow: 'no-show',
  cancel: 'cancelada',
};

const allowedActionsByStatus = {
  'solicitada': ['checkin', 'cancel', 'edit'],
  'confirmada': ['checkin', 'noshow', 'cancel', 'edit'],
  'aguardando chegada': ['checkin', 'noshow', 'cancel', 'edit'],
  'no local': ['complete', 'edit'],
  'concluída': ['edit'],
  'cancelada': ['edit'],
  'no-show': ['edit'],
};

const reservationFieldLabels = {
  customerName: 'Nome',
  customerPhone: 'Telefone',
  customerEmail: 'E-mail',
  customerBirthday: 'Aniversário',
  customerNotes: 'Observação do cliente',
  reservationDate: 'Data',
  reservationTime: 'Horário',
  partySize: 'Pessoas',
  source: 'Origem',
  status: 'Status',
  notes: 'Observação da reserva',
};

// DAY_MINUTES e utilitários compartilhados agora vivem em js/core-utils.js

const ONBOARDING_KEY = 'crOnboardingDone';

const STORE_PRIMARY_KEYS = {
  settings: 'key',
  customers: 'id',
  reservations: 'id',
  logs: 'id',
  users: 'id',
};

const STORE_NAMES = Object.keys(STORE_PRIMARY_KEYS);
const DEBUG_MODE = readRuntimeFlag('debug');
const DEMO_MODE = readRuntimeFlag('demo');
globalThis.DEBUG_MODE = DEBUG_MODE;
globalThis.DEMO_MODE = DEMO_MODE;

const db = {
  mode: 'indexedDB',
  idb: null,
  lastError: null,
  initReason: '',
  notice: null,
  async init() {
    const preferredMode = this.getStoredModePreference();
    if (preferredMode === 'localStorage') {
      this.activateLocalStorage('preferencia_persistida_localStorage');
      await ensureDefaultSettings(this);
      return;
    }

    try {
      this.idb = await openIndexedDB();
      const idbSnapshot = await collectIndexedDbSnapshot(this.idb);
      const localSnapshot = collectLocalSnapshot(this.readLocal.bind(this));
      const decision = resolveInitialStorageMode({ preferredMode, indexedDbAvailable: true, indexedDbSnapshot: idbSnapshot, localSnapshot });

      if (decision.mode === 'localStorage') {
        this.activateLocalStorage(decision.reason, { snapshot: localSnapshot });
        await ensureDefaultSettings(this);
        debugLog('storage:init', { decision, indexedDbSnapshot: idbSnapshot, localSnapshot });
        return;
      }

      this.mode = 'indexedDB';
      this.notice = null;
      this.persistModePreference('indexedDB');
      this.initReason = decision.reason;
      await ensureDefaultSettings(this);
      debugLog('storage:init', { decision, indexedDbSnapshot: idbSnapshot, localSnapshot });
    } catch (error) {
      this.lastError = error || null;
      this.activateLocalStorage('fallback_init_error');
      await ensureDefaultSettings(this);
      debugLog('storage:init:error', error);
    }
  },
  getStoredModePreference() {
    try {
      const value = localStorage.getItem('cr:storage-mode');
      return value === 'indexedDB' || value === 'localStorage' ? value : '';
    } catch (error) {
      return '';
    }
  },
  persistModePreference(mode) {
    try {
      localStorage.setItem('cr:storage-mode', mode);
    } catch (error) {
      debugLog('storage:mode:persist:error', error);
    }
  },
  activateLocalStorage(reason, { snapshot = null } = {}) {
    this.mode = 'localStorage';
    this.idb = null;
    this.initReason = reason;
    if (snapshot) {
      setLocalDatabase(snapshot);
    } else {
      initLocalStorage();
    }
    this.notice = getStorageModeNotice(reason, 'localStorage');
    this.persistModePreference('localStorage');
  },
  async moveToLocalFallback(reason) {
    let snapshot = null;
    if (this.idb) {
      try {
        snapshot = await collectIndexedDbSnapshot(this.idb);
      } catch (error) {
        debugLog('storage:fallback:snapshot:error', error);
      }
    }
    this.activateLocalStorage(reason, { snapshot });
  },
  readLocal(store) {
    try {
      const database = getLocalDatabase();
      return Array.isArray(database?.[store]) ? database[store] : [];
    } catch (error) {
      this.lastError = error || null;
      debugLog(`storage:read:${store}:error`, error);
      return [];
    }
  },
  writeLocal(store, value) {
    const database = getLocalDatabase();
    database[store] = Array.isArray(value) ? value : [];
    setLocalDatabase(database);
  },
  getPrimaryField(store) {
    return STORE_PRIMARY_KEYS[store] || 'id';
  },
  putLocal(store, value) {
    const items = this.readLocal(store);
    const primaryField = this.getPrimaryField(store);
    const candidate = { ...value };
    if (primaryField === 'id' && !candidate.id) {
      candidate.id = getNextNumericId(items);
    }
    const primaryValue = candidate?.[primaryField];
    const idx = items.findIndex((item) => item?.[primaryField] === primaryValue);
    if (idx >= 0) items[idx] = candidate; else items.push(candidate);
    this.writeLocal(store, items);
    return candidate;
  },
  async getAll(store) {
    if (this.mode === 'indexedDB') {
      try {
        const items = await idbGetAll(this.idb, store);
        return Array.isArray(items) ? items : [];
      } catch (error) {
        this.lastError = error || null;
        debugLog(`storage:getAll:${store}:fallback`, error);
        await this.moveToLocalFallback('fallback_runtime_read');
      }
    }
    return this.readLocal(store);
  },
  async put(store, value) {
    if (this.mode === 'indexedDB') {
      try {
        return await idbPut(this.idb, store, value);
      } catch (error) {
        this.lastError = error || null;
        debugLog(`storage:put:${store}:fallback`, error);
        await this.moveToLocalFallback('fallback_runtime_write');
      }
    }
    return this.putLocal(store, value);
  },
  async bulkReplace(payload) {
    if (this.mode === 'indexedDB') {
      try {
        await idbBulkReplace(this.idb, payload);
        return;
      } catch (error) {
        this.lastError = error || null;
        debugLog('storage:bulkReplace:fallback', error);
        await this.moveToLocalFallback('fallback_runtime_import');
      }
    }
    setLocalDatabase(normalizeLocalDatabase(payload));
  },
  async replaceSettings(settings) {
    if (this.mode === 'indexedDB') {
      try {
        await idbReplaceSettings(this.idb, settings);
        return;
      } catch (error) {
        this.lastError = error || null;
        debugLog('storage:replaceSettings:fallback', error);
        await this.moveToLocalFallback('fallback_runtime_settings');
      }
    }
    localReplaceSettings(settings);
  },
  async saveReservationTransaction({ customerPayload, reservationPayload, actionType, currentUserId, reservationDurationMinutes }) {
    if (this.mode === 'indexedDB') {
      try {
        return await idbSaveReservationTransaction(this.idb, {
          customerPayload,
          reservationPayload,
          actionType,
          currentUserId,
          reservationDurationMinutes,
        });
      } catch (error) {
        this.lastError = error || null;
        debugLog('storage:saveReservationTransaction:fallback', error);
        await this.moveToLocalFallback('fallback_runtime_transaction');
      }
    }
    return localSaveReservationTransaction(this, {
      customerPayload,
      reservationPayload,
      actionType,
      currentUserId,
      reservationDurationMinutes,
    });
  },
};

globalThis.db = db;

const state = {
  currentView: 'dashboard',
  selectedDate: formatDateInput(new Date()),
  blockCalendarMonth: formatDateInput(new Date()).slice(0, 7),
  blockCalendarSelectedDate: formatDateInput(new Date()),
  settings: { ...DEFAULT_SETTINGS },
  customers: [],
  reservations: [],
  logs: [],
  users: [{ id: 1, name: 'Equipe', profile: 'operacao', active: true }],
  currentUserId: 1,
  isSavingReservation: false,
  agendaQuickFilter: 'all',
};

globalThis.state = state;

const el = {};
const confirmState = { resolver: null };
const onboardingState = {
  step: 1,
  workingDays: [...DEFAULT_SETTINGS.workingDays],
  openingTime: DEFAULT_SETTINGS.openingTime,
  closingTime: DEFAULT_SETTINGS.closingTime,
  lastReservationTime: DEFAULT_SETTINGS.lastReservationTime,
  capacityTotal: DEFAULT_SETTINGS.capacityTotal,
  createSamples: true,
};

document.addEventListener('DOMContentLoaded', init);

async function init() {
  cacheElements();
  bindEvents();
  await db.init();
  await loadState();
  if (DEMO_MODE) {
    await seedExampleDataIfEmpty();
    await loadState();
  }
  initStaticUI();
  renderAll();
  showOnboardingIfNeeded();
  debugLog('app:init', { debug: DEBUG_MODE, demo: DEMO_MODE, storageMode: db.mode, initReason: db.initReason });
}

function navigateSelectedDate(offsetDays) {
  const nextDate = new Date(`${state.selectedDate}T00:00:00`);
  nextDate.setDate(nextDate.getDate() + offsetDays);
  state.selectedDate = formatDateInput(nextDate);
  renderAll();
}

function goToToday() {
  state.selectedDate = formatDateInput(new Date());
  renderAll();
}

function resolvePendingConfirm(value, options = {}) {
  if (confirmState.resolver) {
    const resolver = confirmState.resolver;
    confirmState.resolver = null;
    resolver(value);
  }
  if (!options.skipClose && el.confirmModal?.open) {
    el.confirmModal.close();
  }
}

function askConfirm({ title, message, detail = '', confirmLabel = 'Confirmar', tone = 'warn' }) {
  el.confirmModalTitle.textContent = title;
  el.confirmAcceptBtn.textContent = confirmLabel;
  el.confirmAcceptBtn.className = `btn ${tone === 'danger' ? 'btn-danger' : 'btn-primary'}`;
  el.confirmModalMessage.className = `inline-notice notice-${tone}`;
  el.confirmModalMessage.innerHTML = `
    <strong>${escapeHtml(title)}</strong>
    <p>${escapeHtml(message)}</p>
  `;
  if (detail) {
    el.confirmModalDetail.hidden = false;
    el.confirmModalDetail.innerHTML = detail;
  } else {
    el.confirmModalDetail.hidden = true;
    el.confirmModalDetail.innerHTML = '';
  }
  el.confirmModal.showModal();
  return new Promise((resolve) => {
    confirmState.resolver = resolve;
  });
}

function cacheElements() {
  Object.assign(el, {
    navTabs: document.querySelectorAll('.nav-tab'),
    views: document.querySelectorAll('.view'),
    viewTitle: document.getElementById('viewTitle'),
    globalDate: document.getElementById('globalDate'),
    storageModeNotice: document.getElementById('storageModeNotice'),
    prevDateBtn: document.getElementById('prevDateBtn'),
    nextDateBtn: document.getElementById('nextDateBtn'),
    todayDateBtn: document.getElementById('todayDateBtn'),
    dashboardStats: document.getElementById('dashboardStats'),
    timelineBoard: document.getElementById('timelineBoard'),
    alertsBoard: document.getElementById('alertsBoard'),
    weekBoard: document.getElementById('weekBoard'),
    upcomingReservations: document.getElementById('upcomingReservations'),
    agendaTableBody: document.getElementById('agendaTableBody'),
    agendaQuickFilters: document.getElementById('agendaQuickFilters'),
    agendaMeta: document.getElementById('agendaMeta'),
    agendaSearch: document.getElementById('agendaSearch'),
    agendaStatusFilter: document.getElementById('agendaStatusFilter'),
    customerSearch: document.getElementById('customerSearch'),
    customerList: document.getElementById('customerList'),
    reportsStats: document.getElementById('reportsStats'),
    topSlots: document.getElementById('topSlots'),
    topCustomers: document.getElementById('topCustomers'),
    activityList: document.getElementById('activityList'),
    settingsForm: document.getElementById('settingsForm'),
    workingDaysCheckboxes: document.getElementById('workingDaysCheckboxes'),
    customerRestrictionsChecks: document.getElementById('customerRestrictionsChecks'),
    openReservationModalBtn: document.getElementById('openReservationModalBtn'),
    quickWalkInBtn: document.getElementById('quickWalkInBtn'),
    reservationModal: document.getElementById('reservationModal'),
    reservationForm: document.getElementById('reservationForm'),
    reservationModalTitle: document.getElementById('reservationModalTitle'),
    reservationModalEyebrow: document.getElementById('reservationModalEyebrow'),
    reservationImpactPanel: document.getElementById('reservationImpactPanel'),
    reservationModalMessage: document.getElementById('reservationModalMessage'),
    reservationSubmitBtn: document.querySelector('#reservationForm button[type="submit"]'),
    selectedDaySummary: document.getElementById('selectedDaySummary'),
    customerModal: document.getElementById('customerModal'),
    customerModalTitle: document.getElementById('customerModalTitle'),
    customerModalBody: document.getElementById('customerModalBody'),
    confirmModal: document.getElementById('confirmModal'),
    confirmModalTitle: document.getElementById('confirmModalTitle'),
    confirmModalMessage: document.getElementById('confirmModalMessage'),
    confirmModalDetail: document.getElementById('confirmModalDetail'),
    confirmAcceptBtn: document.getElementById('confirmAcceptBtn'),
    confirmCancelBtn: document.getElementById('confirmCancelBtn'),
    exportDataBtn: document.getElementById('exportDataBtn'),
    importDataInput: document.getElementById('importDataInput'),
    blockForm: document.getElementById('blockForm'),
    blockType: document.getElementById('blockType'),
    blocksList: document.getElementById('blocksList'),
    blockCalendar: document.getElementById('blockCalendar'),
    blockCalendarLabel: document.getElementById('blockCalendarLabel'),
    blockPrevMonthBtn: document.getElementById('blockPrevMonthBtn'),
    blockNextMonthBtn: document.getElementById('blockNextMonthBtn'),
    blockTodayMonthBtn: document.getElementById('blockTodayMonthBtn'),
    blockDateSummary: document.getElementById('blockDateSummary'),
    saveBlockBtn: document.getElementById('saveBlockBtn'),
    resetBlockFormBtn: document.getElementById('resetBlockFormBtn'),
    toastStack: document.getElementById('toastStack'),
    onboardingPanel: document.getElementById('onboardingPanel'),
    onboardingBody: document.getElementById('onboardingBody'),
    onboardingProgressFill: document.getElementById('onboardingProgressFill'),
    onboardingNextBtn: document.getElementById('onboardingNextBtn'),
    onboardingSkipBtn: document.getElementById('onboardingSkipBtn'),
    onboardingDismissBtn: document.getElementById('onboardingDismissBtn'),
  });
}

function bindEvents() {
  el.navTabs.forEach((tab) => tab.addEventListener('click', () => setView(tab.dataset.view)));
  document.querySelectorAll('[data-switch-view]').forEach((btn) => btn.addEventListener('click', () => setView(btn.dataset.switchView)));
  el.globalDate.addEventListener('change', () => {
    state.selectedDate = el.globalDate.value;
    renderAll();
  });
  el.prevDateBtn.addEventListener('click', () => navigateSelectedDate(-1));
  el.nextDateBtn.addEventListener('click', () => navigateSelectedDate(1));
  el.todayDateBtn.addEventListener('click', goToToday);
  el.agendaSearch.addEventListener('input', renderAgenda);
  el.agendaStatusFilter.addEventListener('change', renderAgenda);
  el.customerSearch.addEventListener('input', renderCustomers);
  el.openReservationModalBtn.addEventListener('click', () => openReservationModal());
  el.quickWalkInBtn.addEventListener('click', () => openReservationModal({ walkIn: true }));
  el.settingsForm.addEventListener('submit', saveSettings);
  el.workingDaysCheckboxes.addEventListener('change', handleWorkingDaysChange);
  el.workingDaysCheckboxes.addEventListener('click', handleWorkingDaysQuickActions);
  el.customerRestrictionsChecks.addEventListener('change', (event) => {
    const item = event.target.closest('.rest-check-item');
    if (item) item.classList.toggle('is-checked', event.target.checked);
  });
  el.blockForm.addEventListener('submit', saveSpecialBlock);
  el.resetBlockFormBtn.addEventListener('click', resetBlockForm);
  el.blockType.addEventListener('change', toggleBlockTimeFields);
  el.blockPrevMonthBtn.addEventListener('click', () => navigateBlockCalendarMonth(-1));
  el.blockNextMonthBtn.addEventListener('click', () => navigateBlockCalendarMonth(1));
  el.blockTodayMonthBtn.addEventListener('click', resetBlockCalendarMonth);
  el.reservationForm.addEventListener('submit', saveReservation);
  el.reservationForm.elements.reservationDate.addEventListener('input', () => {
    clearReservationMessage();
    clearReservationFieldError('reservationDate');
    validateReservationDateWorkingDay();
    updateReservationImpact();
  });
  ['reservationTime', 'partySize'].forEach((name) => {
    el.reservationForm.elements[name].addEventListener('input', () => {
      clearReservationMessage();
      clearReservationFieldError(name);
      updateReservationImpact();
    });
  });
  ['customerName', 'customerNotes', 'customerEmail', 'customerBirthday', 'source', 'status', 'notes'].forEach((name) => {
    el.reservationForm.elements[name].addEventListener('input', () => {
      clearReservationMessage();
      clearReservationFieldError(name);
    });
    el.reservationForm.elements[name].addEventListener('change', () => {
      clearReservationMessage();
      clearReservationFieldError(name);
    });
  });
  el.reservationForm.elements.customerPhone.addEventListener('input', handleCustomerPhoneInput);
  el.reservationForm.elements.customerPhone.addEventListener('change', () => {
    clearReservationMessage();
    clearReservationFieldError('customerPhone');
  });
  document.addEventListener('click', handleDocumentClick);
  el.exportDataBtn.addEventListener('click', exportBackup);
  el.importDataInput.addEventListener('change', importBackup);
  el.confirmAcceptBtn.addEventListener('click', () => resolvePendingConfirm(true));
  el.confirmCancelBtn.addEventListener('click', () => resolvePendingConfirm(false));
  el.confirmModal.addEventListener('close', () => {
    if (confirmState.resolver) resolvePendingConfirm(false, { skipClose: true });
  });
  el.onboardingNextBtn.addEventListener('click', onboardingNext);
  el.onboardingSkipBtn.addEventListener('click', onboardingSkip);
  el.onboardingDismissBtn.addEventListener('click', onboardingSkip);
}

function initStaticUI() {
  el.globalDate.value = state.selectedDate;
  renderWorkingDays();
  renderRestrictionCheckboxes([]);
  populateStatusFilter();
}

async function loadState() {
  state.customers = await db.getAll('customers');
  state.reservations = await db.getAll('reservations');
  state.logs = await db.getAll('logs');
  const users = await db.getAll('users');
  if (users.length) state.users = users;
  const settingsArr = await db.getAll('settings');
  const settingsObj = settingsArr.reduce((acc, item) => {
    acc[item.key] = item.value;
    return acc;
  }, {});
  const mergedSettings = { ...DEFAULT_SETTINGS, ...settingsObj };
  if (!Array.isArray(mergedSettings.reservationSources) || !mergedSettings.reservationSources.length) mergedSettings.reservationSources = [...DEFAULT_SETTINGS.reservationSources];
  if (!Array.isArray(mergedSettings.statuses) || !mergedSettings.statuses.length) mergedSettings.statuses = [...DEFAULT_SETTINGS.statuses];
  mergedSettings.specialBlocks = sanitizeSpecialBlocks(mergedSettings.specialBlocks);
  const settingsValidationError = validateSettings(mergedSettings);
  if (settingsValidationError) {
    debugLog('settings:invalid:on-load', { settingsValidationError, mergedSettings });
  }
  state.settings = settingsValidationError ? { ...DEFAULT_SETTINGS } : mergedSettings;
  state.settings.specialBlocks = sanitizeSpecialBlocks(state.settings.specialBlocks);
}

async function seedExampleDataIfEmpty() {
  if (state.reservations.length || state.customers.length) return;
  const today = getNextWorkingDateString(new Date());
  const examples = [
    {
      customer: { name: 'Ana Ferreira', phone: '(11) 99999-1000', email: '', birthday: '', notes: 'Mesa com espaço para carrinho.' },
      reservation: { date: today, time: '18:00', partySize: 4, source: 'WhatsApp', status: 'confirmada', notes: 'Aniversário leve.' },
    },
    {
      customer: { name: 'Rafael Costa', phone: '(11) 98888-2000', email: 'rafa@email.com', birthday: '', notes: '' },
      reservation: { date: today, time: '19:00', partySize: 8, source: 'Telefone', status: 'confirmada', notes: 'Pode atrasar alguns minutos.' },
    },
    {
      customer: { name: 'Marina Lopes', phone: '(11) 97777-3000', email: '', birthday: '', notes: 'Cliente recorrente.' },
      reservation: { date: today, time: '20:00', partySize: 2, source: 'Presencial', status: 'aguardando chegada', notes: '' },
    },
  ];

  for (const item of examples) {
    const customer = await upsertCustomer(item.customer);
    await persistReservation({
      customerId: customer.id,
      date: item.reservation.date,
      time: item.reservation.time,
      partySize: item.reservation.partySize,
      source: item.reservation.source,
      status: item.reservation.status,
      notes: item.reservation.notes,
    }, 'created');
  }
}

// ─── Onboarding ───────────────────────────────────────────────────────────────

function showOnboardingIfNeeded() {
  if (localStorage.getItem(ONBOARDING_KEY)) return;
  onboardingState.step = 1;
  onboardingState.workingDays = [...state.settings.workingDays];
  onboardingState.openingTime = state.settings.openingTime;
  onboardingState.closingTime = state.settings.closingTime;
  onboardingState.lastReservationTime = state.settings.lastReservationTime;
  onboardingState.capacityTotal = state.settings.capacityTotal;
  onboardingState.createSamples = !state.reservations.length;
  renderOnboardingStep();
  el.onboardingPanel.hidden = false;
  requestAnimationFrame(() => el.onboardingPanel.classList.add('is-visible'));
}

function renderOnboardingStep() {
  const { step, workingDays, openingTime, closingTime, lastReservationTime, capacityTotal, createSamples } = onboardingState;
  const totalSteps = 3;

  el.onboardingProgressFill.style.width = `${(step / totalSteps) * 100}%`;
  el.onboardingSkipBtn.hidden = step === 3;
  el.onboardingNextBtn.textContent = step < 3 ? 'Próximo →' : 'Começar a usar ✓';

  if (step === 1) {
    const dayPills = DAYS.map(({ value, label }) => {
      const checked = workingDays.includes(value);
      const id = `ob-day-${value}`;
      return `
        <div class="rest-check-item ${checked ? 'is-checked' : ''}">
          <input type="checkbox" class="rest-check-input ob-day-check" id="${id}" value="${value}" ${checked ? 'checked' : ''} />
          <label class="rest-check-label" for="${id}">
            <span class="rest-check-box" aria-hidden="true"></span>
            <span class="rest-check-text">
              <span class="rest-label">${DAY_LONG_LABELS[value]}</span>
            </span>
          </label>
        </div>`;
    }).join('');

    el.onboardingBody.innerHTML = `
      <div class="ob-step-head">
        <div class="ob-step-icon">📅</div>
        <h3>Quais dias vocês atendem?</h3>
        <p>Selecione os dias em que o restaurante está aberto para reservas.</p>
      </div>
      <div class="ob-days-grid">${dayPills}</div>
      <p class="ob-hint">Você pode alterar isso depois em <strong>Configurações</strong>.</p>`;

    el.onboardingBody.querySelectorAll('.ob-day-check').forEach((input) => {
      input.addEventListener('change', (e) => {
        const item = e.target.closest('.rest-check-item');
        if (item) item.classList.toggle('is-checked', e.target.checked);
      });
    });

  } else if (step === 2) {
    el.onboardingBody.innerHTML = `
      <div class="ob-step-head">
        <div class="ob-step-icon">🕐</div>
        <h3>Horários e capacidade</h3>
        <p>O sistema usa esses valores para calcular disponibilidade em tempo real.</p>
      </div>
      <div class="ob-fields">
        <label class="field">
          <span>Abertura</span>
          <input type="time" id="ob-openingTime" value="${openingTime}" />
        </label>
        <label class="field">
          <span>Encerramento</span>
          <input type="time" id="ob-closingTime" value="${closingTime}" />
        </label>
        <label class="field">
          <span>Última reserva</span>
          <input type="time" id="ob-lastResTime" value="${lastReservationTime}" />
        </label>
        <label class="field">
          <span>Capacidade total (pessoas)</span>
          <input type="number" id="ob-capacity" value="${capacityTotal}" min="1" max="9999" />
        </label>
      </div>
      <p class="ob-hint">A <strong>última reserva</strong> define o horário-limite para novas entradas no sistema.</p>`;

  } else if (step === 3) {
    el.onboardingBody.innerHTML = `
      <div class="ob-step-head">
        <div class="ob-step-icon">✅</div>
        <h3>Tudo certo!</h3>
        <p>Suas configurações estão prontas. Você pode ajustá-las a qualquer momento em <strong>Configurações</strong>.</p>
      </div>
      <label class="ob-samples-toggle ${createSamples ? 'is-checked' : ''}">
        <input type="checkbox" id="ob-createSamples" ${createSamples ? 'checked' : ''} />
        <span class="ob-samples-box" aria-hidden="true"></span>
        <span class="ob-samples-text">
          <strong>Criar reservas de exemplo</strong>
          <small>Dados fictícios para explorar todas as funcionalidades da ferramenta.</small>
        </span>
      </label>`;

    el.onboardingBody.querySelector('#ob-createSamples').addEventListener('change', (e) => {
      onboardingState.createSamples = e.target.checked;
      e.target.closest('.ob-samples-toggle').classList.toggle('is-checked', e.target.checked);
    });
  }
}

function readOnboardingCurrentStep() {
  const { step } = onboardingState;
  if (step === 1) {
    const checks = [...el.onboardingBody.querySelectorAll('.ob-day-check:checked')];
    if (!checks.length) {
      toast('Selecione pelo menos um dia de funcionamento.', 'warn');
      return false;
    }
    onboardingState.workingDays = checks.map((c) => Number(c.value));
    return true;
  }
  if (step === 2) {
    const opening = el.onboardingBody.querySelector('#ob-openingTime')?.value;
    const closing = el.onboardingBody.querySelector('#ob-closingTime')?.value;
    const lastRes = el.onboardingBody.querySelector('#ob-lastResTime')?.value;
    const capacity = Number(el.onboardingBody.querySelector('#ob-capacity')?.value);
    if (!opening || !closing || !lastRes || !capacity || capacity < 1) {
      toast('Preencha todos os campos de horário e capacidade.', 'warn');
      return false;
    }
    onboardingState.openingTime = opening;
    onboardingState.closingTime = closing;
    onboardingState.lastReservationTime = lastRes;
    onboardingState.capacityTotal = capacity;
    return true;
  }
  return true;
}

async function onboardingNext() {
  if (!readOnboardingCurrentStep()) return;
  if (onboardingState.step < 3) {
    onboardingState.step += 1;
    renderOnboardingStep();
    return;
  }
  await finishOnboarding();
}

async function onboardingSkip() {
  await finishOnboarding({ skipSettings: true });
}

async function finishOnboarding({ skipSettings = false } = {}) {
  el.onboardingNextBtn.disabled = true;
  el.onboardingSkipBtn.disabled = true;

  let settingsSaved = false;
  let samplesCreated = false;
  try {
    if (!skipSettings) {
      const settings = {
        ...state.settings,
        workingDays: onboardingState.workingDays,
        openingTime: onboardingState.openingTime,
        closingTime: onboardingState.closingTime,
        lastReservationTime: onboardingState.lastReservationTime,
        capacityTotal: onboardingState.capacityTotal,
      };
      const validationError = validateSettings(settings);
      if (!validationError) {
        await db.replaceSettings(settings);
        state.settings = settings;
        renderWorkingDays();
        settingsSaved = true;
      }
    }

    if (onboardingState.createSamples) {
      const hadNoData = !state.reservations.length && !state.customers.length;
      await createOnboardingSamples();
      await loadState();
      samplesCreated = hadNoData;
    }

    renderAll();
  } catch (err) {
    console.error('Onboarding finish error', err);
  } finally {
    el.onboardingNextBtn.disabled = false;
    el.onboardingSkipBtn.disabled = false;
  }

  localStorage.setItem(ONBOARDING_KEY, '1');
  closeOnboarding();

  if (settingsSaved && samplesCreated) {
    toast('Configurações salvas e exemplos criados. Bem-vindo!', 'success');
  } else if (settingsSaved) {
    toast('Configurações salvas! Bem-vindo à Central de Reservas.', 'success');
  } else if (samplesCreated) {
    toast('Reservas de exemplo criadas. Explore à vontade!', 'success');
  }
}

function closeOnboarding() {
  el.onboardingPanel.classList.remove('is-visible');
  el.onboardingPanel.addEventListener('transitionend', () => {
    el.onboardingPanel.hidden = true;
  }, { once: true });
}

function getNextWorkingDates(n) {
  const dates = [];
  const probe = new Date();
  for (let i = 0; i <= 90 && dates.length < n; i++) {
    const d = new Date(probe);
    d.setDate(probe.getDate() + i);
    if (state.settings.workingDays.includes(d.getDay())) {
      dates.push(formatDateInput(d));
    }
  }
  return dates;
}

async function createOnboardingSamples() {
  if (state.reservations.length || state.customers.length) return;

  const dates = getNextWorkingDates(4);
  if (!dates.length) return;

  const [d0 = dates[0], d1 = dates[0], d2 = dates[0], d3 = dates[0]] = dates;
  const openH = Math.min(parseInt(state.settings.openingTime?.split(':')[0] || 17, 10), 20);
  const pad = (h) => `${String(Math.min(h, 22)).padStart(2, '0')}:00`;
  const t = [pad(openH + 1), pad(openH + 2), pad(openH + 3), `${String(openH + 1).padStart(2, '0')}:30`, pad(openH + 4)];

  const samples = [
    {
      customer: { name: 'Modelo — Casal', phone: '11900000001', notes: 'Cliente fidelizado, prefere mesa ao fundo do salão.' },
      reservation: { date: d0, time: t[0], partySize: 2, source: 'WhatsApp', status: 'confirmada', notes: 'Jantar de aniversário de casamento.' },
    },
    {
      customer: { name: 'Modelo — Grupo médio', phone: '11900000002', notes: '' },
      reservation: { date: d0, time: t[1], partySize: 5, source: 'Telefone', status: 'aguardando chegada', notes: 'Confraternização da equipe. Pedir cardápio antecipado.' },
    },
    {
      customer: { name: 'Modelo — Grande grupo', phone: '11900000003', notes: 'Necessita de mesa de cabeceira reservada.' },
      reservation: { date: d0, time: t[2], partySize: 10, source: 'Instagram', status: 'confirmada', notes: 'Formatura. Decoração acordada com a equipe.' },
    },
    {
      customer: { name: 'Modelo — Família', phone: '11900000004', notes: 'Tem criança pequena, precisam de cadeirão.' },
      reservation: { date: d1, time: t[3], partySize: 4, source: 'WhatsApp', status: 'confirmada', notes: 'Criança com restrição a glúten.' },
    },
    {
      customer: { name: 'Modelo — Executivo', phone: '11900000005', notes: 'Sempre pontual. Aprecia privacidade.' },
      reservation: { date: d2, time: t[0], partySize: 3, source: 'Presencial', status: 'confirmada', notes: 'Reunião de negócios.' },
    },
    {
      customer: { name: 'Modelo — Walk-in', phone: '11900000006', notes: '' },
      reservation: { date: d3, time: t[4], partySize: 2, source: 'Presencial', status: 'confirmada', notes: '' },
    },
  ];

  for (const item of samples) {
    const customer = await upsertCustomer(item.customer);
    await persistReservation(
      { customerId: customer.id, date: item.reservation.date, time: item.reservation.time, partySize: item.reservation.partySize, source: item.reservation.source, status: item.reservation.status, notes: item.reservation.notes },
      'created',
    );
  }
}

// ─────────────────────────────────────────────────────────────────────────────

function setView(view) {
  state.currentView = view;
  el.navTabs.forEach((tab) => {
    const isActive = tab.dataset.view === view;
    tab.classList.toggle('active', isActive);
    tab.setAttribute('aria-selected', isActive ? 'true' : 'false');
    tab.tabIndex = isActive ? 0 : -1;
  });
  el.views.forEach((section) => section.classList.toggle('active', section.id === `${view}View`));
  const labels = {
    dashboard: 'Dashboard',
    agenda: 'Agenda',
    clientes: 'Clientes',
    relatorios: 'Relatórios',
    configuracoes: 'Configurações',
  };
  el.viewTitle.textContent = labels[view] || 'Central de Reservas';
}

function renderAll() {
  el.globalDate.value = state.selectedDate;
  renderStorageNotice();
  renderSummaryCard();
  renderDashboard();
  renderAgenda();
  renderCustomers();
  renderReports();
  renderSettings();
}

function renderStorageNotice() {
  if (!el.storageModeNotice) return;
  const notice = db.notice;
  if (!notice) {
    el.storageModeNotice.hidden = true;
    el.storageModeNotice.innerHTML = '';
    return;
  }
  el.storageModeNotice.hidden = false;
  el.storageModeNotice.innerHTML = `
    <div class="inline-notice notice-${escapeHtml(notice.type)}" role="status">
      <strong>${escapeHtml(notice.title)}</strong>
      <p>${escapeHtml(notice.message)}</p>
    </div>
  `;
}

function renderSummaryCard() {
  const reservations = getReservationsByDate(state.selectedDate);
  const totalPeople = reservations.reduce((sum, r) => sum + Number(r.partySize), 0);
  const confirmed = reservations.filter((r) => ['confirmada', 'aguardando chegada', 'no local'].includes(r.status)).length;
  const fullDayBlock = getFullDayBlock(state.selectedDate);
  const partialBlocks = getPartialBlocksForDate(state.selectedDate);
  const closedDayBadge = fullDayBlock
    ? '<span class="badge badge-danger">dia bloqueado</span>'
    : isWorkingDay(state.selectedDate)
      ? '<span class="badge badge-safe">dia aberto</span>'
      : '<span class="badge badge-warn">dia fechado</span>';
  el.selectedDaySummary.innerHTML = `
    <p class="eyebrow">Dia em foco</p>
    <h3>${formatLongDate(state.selectedDate)}</h3>
    <div class="customer-meta">
      ${closedDayBadge}
      ${partialBlocks.length && !fullDayBlock ? `<span class="badge badge-warn">${partialBlocks.length} bloqueio(s) parcial(is)</span>` : ''}
    </div>
    ${fullDayBlock ? `<div class="inline-notice notice-error"><strong>${escapeHtml(fullDayBlock.name)}</strong><p>${escapeHtml(fullDayBlock.notes || 'Reservas indisponíveis para este dia.')}</p></div>` : ''}
    <div class="stack-list">
      <div class="list-item">
        <div class="list-item-head"><strong>${reservations.length}</strong><span class="badge badge-neutral">reservas</span></div>
        <p>${totalPeople} pessoas previstas no total.</p>
      </div>
      <div class="list-item">
        <div class="list-item-head"><strong>${confirmed}</strong><span class="badge badge-info">ativas</span></div>
        <p>Reservas confirmadas ou aguardando movimentação.</p>
      </div>
      ${partialBlocks.length && !fullDayBlock ? `<div class="list-item"><div class="list-item-head"><strong>Bloqueios do dia</strong><span class="badge badge-warn">evento</span></div><p>${escapeHtml(partialBlocks.map((block) => `${block.name} (${formatBlockSchedule(block)})`).join(' · '))}</p></div>` : ''}
    </div>
  `;
}

function renderDashboard() {
  const reservations = getReservationsByDate(state.selectedDate);
  const totals = computeDayMetrics(reservations, state.selectedDate);
  el.dashboardStats.innerHTML = [
    makeStatCard('Reservas do dia', reservations.length, `${totals.totalPeople} pessoas previstas`),
    makeStatCard('Confirmadas', totals.confirmed, `${totals.awaiting} aguardando chegada`),
    makeStatCard('Já no local', totals.onSite, `${totals.completed} concluídas`),
    makeStatCard('No-show/canceladas', totals.noShow + totals.canceled, `${totals.noShow} no-show | ${totals.canceled} canceladas`),
  ].join('');

  renderTimeline();
  renderWeekBoard();
  renderUpcoming();
  renderAlerts();
}

function renderTimeline() {
  const fullDayBlock = getFullDayBlock(state.selectedDate);
  if (fullDayBlock) {
    el.timelineBoard.innerHTML = emptyState(`Dia bloqueado: ${fullDayBlock.name}`, fullDayBlock.notes || 'A operação está fechada para reservas nesta data.');
    return;
  }
  const slots = buildDaySlots(state.selectedDate);
  if (!slots.length) {
    el.timelineBoard.innerHTML = emptyState('Nenhuma faixa disponível.', 'Revise horário de funcionamento nas configurações.');
    return;
  }
  el.timelineBoard.innerHTML = slots.map((slot) => {
    const slotBlock = getSlotBlock(state.selectedDate, slot.startMinutes, slot.endMinutes);
    if (slotBlock) {
      return `
        <article class="timeline-item blocked-slot">
          <div class="timeline-head">
            <strong>${slot.label}</strong>
            <span class="badge badge-danger">bloqueado</span>
          </div>
          <p><strong>${escapeHtml(slotBlock.name)}</strong> · ${escapeHtml(slotBlock.notes || 'Faixa indisponível para reservas.')}</p>
        </article>
      `;
    }
    const usage = calculateCapacityForSlot(state.selectedDate, slot.startMinutes, slot.endMinutes);
    const percent = Math.min(100, Math.round((usage / state.settings.capacityTotal) * 100));
    const level = getCapacityLevel(percent);
    return `
      <article class="timeline-item">
        <div class="timeline-head">
          <strong>${slot.label}</strong>
          <span class="badge ${badgeClass(level)}">${usage}/${state.settings.capacityTotal} pessoas</span>
        </div>
        <div class="progress-track">
          <div class="progress-bar ${level}" style="width:${percent}%"></div>
        </div>
        <p>${capacityMessage(level, usage)}</p>
      </article>
    `;
  }).join('');
}

function renderUpcoming() {
  const reservations = getReservationsByDate(state.selectedDate)
    .filter((r) => !['cancelada', 'concluída', 'no-show'].includes(r.status))
    .sort(compareReservations)
    .slice(0, 6);
  if (!reservations.length) {
    el.upcomingReservations.innerHTML = emptyState('Sem reservas ativas.', 'Quando houver novas reservas, elas aparecem aqui.');
    return;
  }
  el.upcomingReservations.innerHTML = reservations.map(makeReservationListItem).join('');
}

function renderAlerts() {
  const alerts = [];
  const fullDayBlock = getFullDayBlock(state.selectedDate);
  if (fullDayBlock) {
    alerts.push({ level: 'danger', title: `Dia bloqueado: ${fullDayBlock.name}`, text: fullDayBlock.notes || 'A data está fechada para reservas.' });
  }
  getPartialBlocksForDate(state.selectedDate).forEach((block) => {
    alerts.push({ level: 'warn', title: `Bloqueio parcial: ${block.name}`, text: `${formatBlockSchedule(block)}${block.notes ? ` · ${block.notes}` : ''}` });
  });

  buildDaySlots(state.selectedDate).forEach((slot) => {
    if (getSlotBlock(state.selectedDate, slot.startMinutes, slot.endMinutes)) return;
    const usage = calculateCapacityForSlot(state.selectedDate, slot.startMinutes, slot.endMinutes);
    const percent = Math.round((usage / state.settings.capacityTotal) * 100);
    if (percent >= 100) {
      alerts.push({ level: 'danger', title: `Capacidade estourada em ${slot.label}`, text: `${usage} pessoas previstas para uma capacidade de ${state.settings.capacityTotal}.` });
    } else if (percent >= 85) {
      alerts.push({ level: 'warn', title: `Faixa crítica em ${slot.label}`, text: `${usage} pessoas previstas. Atenção ao ritmo do atendimento.` });
    }
  });

  getReservationOperationalConflictsByDate(state.selectedDate).forEach(({ reservation, issues }) => {
    const customer = findCustomer(reservation.customerId);
    alerts.push({
      level: 'danger',
      title: `Reserva em conflito operacional: ${customer?.name || 'Cliente'}`,
      text: `${formatStoredTimeForDisplay(reservation.time)} · ${reservation.partySize} pessoas · ${issues.map((issue) => issue.shortLabel || issue.message).join(' · ')}`,
    });
  });

  const now = new Date();
  if (state.selectedDate === formatDateInput(now)) {
    const lateReservations = getReservationsByDate(state.selectedDate).filter((reservation) => {
      if (!['confirmada', 'aguardando chegada'].includes(reservation.status)) return false;
      const tolerance = state.settings.lateToleranceMinutes;
      return getReservationStartDateTime(reservation).getTime() + tolerance * 60000 < now.getTime();
    });
    lateReservations.forEach((reservation) => {
      alerts.push({
        level: 'warn',
        title: `Atraso potencial: ${findCustomer(reservation.customerId)?.name || 'Cliente'}`,
        text: `Reserva de ${formatStoredTimeForDisplay(reservation.time)} com ${reservation.partySize} pessoas ainda não teve check-in.`,
      });
    });
  }

  if (!alerts.length) {
    el.alertsBoard.innerHTML = emptyState('Nenhum alerta crítico.', 'A operação está sob controle neste momento.');
    return;
  }

  el.alertsBoard.innerHTML = alerts.map((alert) => `
    <article class="alert-item">
      <span class="alert-badge badge ${badgeClass(alert.level)}">${alert.level === 'danger' ? 'Crítico' : 'Atenção'}</span>
      <div>
        <strong>${escapeHtml(alert.title)}</strong>
        <p>${escapeHtml(alert.text)}</p>
      </div>
    </article>
  `).join('');
}

function renderAgenda() {
  populateStatusFilter();
  const search = normalizeSearchText(el.agendaSearch.value.trim());
  const searchPhone = normalizePhone(el.agendaSearch.value);
  const status = el.agendaStatusFilter.value;
  const dayReservations = getReservationsByDate(state.selectedDate).sort(compareReservations);
  renderAgendaQuickFilters(dayReservations);

  const rows = dayReservations
    .filter((reservation) => {
      const customer = findCustomer(reservation.customerId);
      const customerName = normalizeSearchText(customer?.name || '');
      const phone = normalizePhone(customer?.phone || '');
      const matchesSearch = !search || customerName.includes(search) || (searchPhone && phone.includes(searchPhone));
      const matchesStatus = !status || reservation.status === status;
      const matchesQuickFilter = matchesAgendaQuickFilter(reservation, state.agendaQuickFilter);
      return matchesSearch && matchesStatus && matchesQuickFilter;
    })
    .sort(compareReservations);

  renderAgendaMeta(rows, dayReservations);

  if (!rows.length) {
    el.agendaTableBody.innerHTML = `<tr><td colspan="9">${emptyState('Sem reservas encontradas.', 'Revise os filtros ou crie uma nova reserva.')}</td></tr>`;
    return;
  }

  el.agendaTableBody.innerHTML = rows.map((reservation) => {
    const customer = findCustomer(reservation.customerId);
    const flags = getReservationOperationalFlags(reservation);
    const rowClass = ['cancelada', 'no-show'].includes(reservation.status)
      ? 'reservation-row row-muted'
      : reservation.status === 'no local'
        ? 'reservation-row row-active'
        : 'reservation-row';
    return `
      <tr class="${rowClass}">
        <td data-label="Horário">
          <strong>${escapeHtml(formatStoredTimeForDisplay(reservation.time))}</strong><br />
          <span class="muted">até ${escapeHtml(formatStoredTimeForDisplay(reservation.endTime))}</span>
        </td>
        <td data-label="Cliente">
          <strong>${escapeHtml(customer?.name || 'Sem nome')}</strong><br />
          <span class="muted">${escapeHtml(customer?.email || 'Sem e-mail')}</span>
        </td>
        <td data-label="Pessoas">${reservation.partySize}</td>
        <td data-label="Contato">${escapeHtml(formatPhone(customer?.phone) || 'Sem telefone')}</td>
        <td data-label="Origem">${escapeHtml(reservation.source)}</td>
        <td data-label="Status"><span class="badge ${statusStyles[reservation.status] || 'badge-neutral'}">${escapeHtml(reservation.status)}</span></td>
        <td data-label="Sinalização">
          <div class="indicator-stack">
            ${flags.isLate ? '<span class="badge badge-warn">atrasada</span>' : ''}
            ${flags.isCritical ? `<span class="badge ${badgeClass(flags.level)}">carga alta</span>` : ''}
            ${flags.isOverflow ? '<span class="badge badge-warn">fecha depois</span>' : ''}
            ${flags.blockConflict ? '<span class="badge badge-danger">bloqueio</span>' : ''}
            ${reservation.walkIn ? '<span class="badge badge-info">encaixe</span>' : ''}
          </div>
        </td>
        <td data-label="Observação">${escapeHtml(reservation.notes || '—')}</td>
        <td data-label="Ações">
          <div class="inline-actions">
            ${makeAgendaActionButton(reservation, 'checkin', 'Chegou')}
            ${makeAgendaActionButton(reservation, 'complete', 'Concluir')}
            ${makeAgendaActionButton(reservation, 'noshow', 'No-show')}
            ${makeAgendaActionButton(reservation, 'edit', 'Editar')}
            ${makeAgendaActionButton(reservation, 'cancel', 'Cancelar')}
          </div>
        </td>
      </tr>
    `;
  }).join('');
}



function renderWeekBoard() {
  const weekDates = getWeekDates(state.selectedDate, 7);
  el.weekBoard.innerHTML = weekDates.map((date) => {
    const reservations = getReservationsByDate(date);
    const totalPeople = reservations.reduce((sum, reservation) => sum + Number(reservation.partySize), 0);
    const peakUsage = computePeakUsageForDate(date);
    const percentUsage = state.settings.capacityTotal ? Math.round((peakUsage / state.settings.capacityTotal) * 100) : 0;
    const level = getCapacityLevel(percentUsage);
    const isOpen = isWorkingDay(date);
    const fullDayBlock = getFullDayBlock(date);
    const partialBlocks = getPartialBlocksForDate(date);
    return `
      <button type="button" class="week-card ${date === state.selectedDate ? 'is-selected' : ''} ${fullDayBlock ? 'is-blocked' : ''}" data-select-date="${date}" data-go-view="agenda">
        <div class="week-card-head">
          <div>
            <p class="eyebrow">${escapeHtml(formatWeekdayShort(date))}</p>
            <strong>${escapeHtml(formatShortDate(date))}</strong>
          </div>
          <span class="badge ${fullDayBlock ? 'badge-danger' : isOpen ? badgeClass(level) : 'badge-neutral'}">${fullDayBlock ? 'bloqueado' : isOpen ? `${peakUsage}/${state.settings.capacityTotal}` : 'fechado'}</span>
        </div>
        <p>${reservations.length} reservas · ${totalPeople} pessoas</p>
        <div class="customer-meta">
          <span class="badge badge-info">${reservations.filter((reservation) => isActiveReservationStatus(reservation.status)).length} ativas</span>
          ${fullDayBlock ? '<span class="badge badge-danger">sem novas reservas</span>' : isOpen ? `<span class="badge ${badgeClass(level)}">${percentUsage || 0}% do pico</span>` : '<span class="badge badge-neutral">sem operação</span>'}
          ${partialBlocks.length && !fullDayBlock ? `<span class="badge badge-warn">${partialBlocks.length} evento(s)</span>` : ''}
        </div>
      </button>
    `;
  }).join('');
}

function renderAgendaQuickFilters(dayReservations) {
  const options = [
    { key: 'all', label: 'Todas', count: dayReservations.length },
    { key: 'active', label: 'Ativas', count: dayReservations.filter((reservation) => matchesAgendaQuickFilter(reservation, 'active')).length },
    { key: 'late', label: 'Atrasadas', count: dayReservations.filter((reservation) => matchesAgendaQuickFilter(reservation, 'late')).length },
    { key: 'critical', label: 'Críticas', count: dayReservations.filter((reservation) => matchesAgendaQuickFilter(reservation, 'critical')).length },
    { key: 'onsite', label: 'No local', count: dayReservations.filter((reservation) => matchesAgendaQuickFilter(reservation, 'onsite')).length },
  ];

  el.agendaQuickFilters.innerHTML = options.map((option) => `
    <button type="button" class="filter-chip ${state.agendaQuickFilter === option.key ? 'is-active' : ''}" data-quick-filter="${option.key}" aria-pressed="${state.agendaQuickFilter === option.key ? 'true' : 'false'}">
      <span>${escapeHtml(option.label)}</span>
      <span class="badge">${option.count}</span>
    </button>
  `).join('');
}

function renderAgendaMeta(visibleRows, dayReservations) {
  const lateCount = visibleRows.filter((reservation) => isReservationLate(reservation)).length;
  const criticalCount = visibleRows.filter((reservation) => {
    const flags = getReservationOperationalFlags(reservation);
    return flags.isCritical || flags.isOverflow || Boolean(flags.blockConflict);
  }).length;
  const peopleCount = visibleRows.reduce((sum, reservation) => sum + Number(reservation.partySize), 0);
  el.agendaMeta.innerHTML = [
    makeMiniStat('Na tela', `${visibleRows.length}`, `${peopleCount} pessoas filtradas`),
    makeMiniStat('Ativas', `${visibleRows.filter((reservation) => isActiveReservationStatus(reservation.status)).length}`, `${dayReservations.length} reservas no dia`),
    makeMiniStat('Atrasadas', `${lateCount}`, lateCount ? 'Vale retorno da equipe' : 'Nenhuma reserva atrasada'),
    makeMiniStat('Críticas', `${criticalCount}`, criticalCount ? 'Pedir atenção ao atendimento' : 'Carga confortável'),
  ].join('');
}

function makeMiniStat(label, value, text) {
  return `
    <article class="mini-stat">
      <p class="eyebrow">${escapeHtml(label)}</p>
      <strong>${escapeHtml(value)}</strong>
      <p>${escapeHtml(text)}</p>
    </article>
  `;
}

function matchesAgendaQuickFilter(reservation, filterKey) {
  const flags = getReservationOperationalFlags(reservation);
  if (filterKey === 'active') return isActiveReservationStatus(reservation.status);
  if (filterKey === 'late') return flags.isLate;
  if (filterKey === 'critical') return flags.isCritical || flags.isOverflow || Boolean(flags.blockConflict);
  if (filterKey === 'onsite') return reservation.status === 'no local';
  return true;
}

function getReservationOperationalFlags(reservation) {
  const impact = computeImpact(reservation.date, reservation.time, Number(reservation.partySize), reservation.id);
  const blockConflict = getReservationBlockConflict(reservation.date, reservation.time, reservation.id, Number(reservation.partySize));
  return {
    isLate: isReservationLate(reservation),
    isCritical: impact.level === 'warn' || impact.level === 'danger',
    isOverflow: getReservationIntervalForSettings(reservation.time, state.settings.reservationDurationMinutes, state.settings).endMinutes > getOperationWindowForSettings(state.settings).closingMinutes,
    level: impact.level,
    peakUsage: impact.peakUsage,
    blockConflict,
  };
}

function isReservationLate(reservation) {
  if (!['confirmada', 'aguardando chegada'].includes(reservation.status)) return false;
  const now = new Date();
  const reservationStart = getReservationStartDateTime(reservation);
  const sameOperationalDate = reservation.date === formatDateInput(now) || reservationStart.toDateString() === now.toDateString();
  if (!sameOperationalDate) return false;
  return reservationStart.getTime() + state.settings.lateToleranceMinutes * 60000 < now.getTime();
}

function isActiveReservationStatus(status) {
  return ['solicitada', 'confirmada', 'aguardando chegada', 'no local'].includes(status);
}

function getWeekDates(startDate, totalDays = 7) {
  const origin = new Date(`${startDate}T00:00:00`);
  const dates = [];
  for (let i = 0; i < totalDays; i += 1) {
    const probe = new Date(origin);
    probe.setDate(origin.getDate() + i);
    dates.push(formatDateInput(probe));
  }
  return dates;
}

function computePeakUsageForDate(date) {
  const slots = buildDaySlots(date);
  if (!slots.length) return 0;
  return Math.max(...slots.map((slot) => calculateCapacityForSlot(date, slot.startMinutes, slot.endMinutes)), 0);
}

function formatWeekdayShort(dateString) {
  return new Date(`${dateString}T00:00:00`).toLocaleDateString('pt-BR', { weekday: 'short' });
}

function renderCustomers() {
  const search = normalizeSearchText(el.customerSearch.value.trim());
  const searchPhone = normalizePhone(el.customerSearch.value);
  const customers = [...state.customers]
    .filter((customer) => {
      return !search || normalizeSearchText(customer.name || '').includes(search) || (searchPhone && normalizePhone(customer.phone).includes(searchPhone));
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

  if (!customers.length) {
    el.customerList.innerHTML = emptyState('Nenhum cliente cadastrado.', 'Novas reservas alimentam a base automaticamente.');
    return;
  }

  el.customerList.innerHTML = customers.map((customer) => {
    const history = state.reservations.filter((reservation) => reservation.customerId === customer.id).sort((a, b) => compareReservations(b, a));
    const completed = history.filter((reservation) => reservation.status === 'concluída').length;
    const noShow = history.filter((reservation) => reservation.status === 'no-show').length;
    const lastVisit = history[0];
    return `
      <article class="customer-card">
        <div class="customer-head">
          <div>
            <strong>${escapeHtml(customer.name)}</strong>
            <p>${escapeHtml(formatPhone(customer.phone) || 'Sem telefone')}${customer.email ? ` · ${escapeHtml(customer.email)}` : ''}</p>
            <div class="customer-submeta">
              <span class="badge badge-neutral">${lastVisit ? `Última reserva ${escapeHtml(formatShortDate(lastVisit.date))}` : 'Sem histórico recente'}</span>
            </div>
          </div>
          <button class="btn btn-ghost small-btn" data-action="open-customer" data-id="${customer.id}">Ver detalhes</button>
        </div>
        <div class="customer-meta">
          <span class="badge badge-info">${history.length} reservas</span>
          <span class="badge badge-safe">${completed} concluídas</span>
          <span class="badge ${noShow ? 'badge-danger' : 'badge-neutral'}">${noShow} no-show</span>
          ${Array.isArray(customer.restrictions) && customer.restrictions.length ? `<span class="badge badge-warn">⚠️ ${customer.restrictions.length} restrição(ões)</span>` : ''}
        </div>
        ${Array.isArray(customer.restrictions) && customer.restrictions.length ? `<p class="restriction-summary" style="margin-top:8px;">${escapeHtml(formatRestrictionsDisplay(customer.restrictions))}</p>` : ''}
        <p style="margin-top:8px;">${escapeHtml(customer.notes || 'Sem observações registradas.')}</p>
      </article>
    `;
  }).join('');
}

function getReportMetricsData(now = new Date()) {
  const reservations = [...state.reservations];
  const totalPeople = reservations.reduce((sum, reservation) => sum + Number(reservation.partySize), 0);
  const futureActive = reservations.filter((reservation) => !isReservationClosedStatus(reservation.status) && getReservationStartDateTime(reservation) > now);
  const inOperation = reservations.filter((reservation) => !isReservationClosedStatus(reservation.status) && getReservationStartDateTime(reservation) <= now && getReservationEndDateTime(reservation) > now);
  const completed = reservations.filter((reservation) => reservation.status === 'concluída');
  const canceled = reservations.filter((reservation) => reservation.status === 'cancelada');
  const noShow = reservations.filter((reservation) => reservation.status === 'no-show');
  const attendanceBase = completed.length + noShow.length;
  const historicalDemand = reservations.filter((reservation) => reservation.status !== 'cancelada' && getReservationStartDateTime(reservation) <= now);
  return {
    totalReservations: reservations.length,
    totalPeople,
    futureActiveCount: futureActive.length,
    inOperationCount: inOperation.length,
    completedCount: completed.length,
    canceledCount: canceled.length,
    noShowCount: noShow.length,
    attendanceRate: percent(completed.length, attendanceBase),
    attendanceBase,
    historicalDemand,
  };
}

function renderReports() {
  const metrics = getReportMetricsData();
  el.reportsStats.innerHTML = [
    makeStatCard('Total registrado', metrics.totalReservations, `${metrics.totalPeople} pessoas na base`),
    makeStatCard('Futuras ativas', metrics.futureActiveCount, `${metrics.inOperationCount} em andamento agora`),
    makeStatCard('Comparecimento real', metrics.completedCount, metrics.attendanceBase ? `${metrics.attendanceRate} sobre concluídas + no-show` : 'Ainda não há histórico fechado suficiente'),
    makeStatCard('Canceladas / no-show', metrics.canceledCount + metrics.noShowCount, `${metrics.canceledCount} canceladas · ${metrics.noShowCount} no-show`),
  ].join('');

  renderTopSlots(metrics.historicalDemand);
  renderTopCustomers(metrics.historicalDemand);
  renderActivity();
}

function renderTopSlots(historicalReservations = []) {
  const counts = {};
  historicalReservations.forEach((reservation) => {
    counts[reservation.time] = (counts[reservation.time] || 0) + Number(reservation.partySize);
  });
  const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 5);
  if (!entries.length) {
    el.topSlots.innerHTML = emptyState('Sem histórico suficiente.', 'Quando houver reservas concluídas ou atendidas no passado, este painel mostrará a demanda real por faixa.');
    return;
  }
  el.topSlots.innerHTML = entries.map(([slot, volume]) => `
    <article class="list-item">
      <div class="list-item-head">
        <strong>${escapeHtml(formatStoredTimeForDisplay(slot))}</strong>
        <span class="badge badge-neutral">${volume} pessoas</span>
      </div>
      <p>Faixa com maior volume histórico de pessoas atendidas ou efetivamente programadas no passado.</p>
    </article>
  `).join('');
}

function renderTopCustomers(historicalReservations = []) {
  const counts = state.customers.map((customer) => ({
    customer,
    total: historicalReservations.filter((reservation) => reservation.customerId === customer.id).length,
  })).filter((item) => item.total > 0)
    .sort((a, b) => b.total - a.total)
    .slice(0, 5);

  if (!counts.length) {
    el.topCustomers.innerHTML = emptyState('Sem recorrência histórica ainda.', 'Quando a base acumular atendimento real, os clientes mais recorrentes aparecem aqui.');
    return;
  }

  el.topCustomers.innerHTML = counts.map(({ customer, total }) => `
    <article class="list-item">
      <div class="list-item-head">
        <strong>${escapeHtml(customer.name)}</strong>
        <span class="badge badge-info">${total} visitas</span>
      </div>
      <p>${escapeHtml(formatPhone(customer.phone) || 'Sem telefone')}${customer.email ? ` · ${escapeHtml(customer.email)}` : ''}</p>
    </article>
  `).join('');
}

function renderActivity() {
  const items = [...state.logs].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 10);
  if (!items.length) {
    el.activityList.innerHTML = emptyState('Sem movimentações ainda.', 'Ações da equipe aparecerão aqui.');
    return;
  }

  el.activityList.innerHTML = items.map((log) => `
    <article class="list-item">
      <div class="list-item-head">
        <strong>${escapeHtml(log.actionLabel)}</strong>
        <span class="badge badge-neutral">${formatDateTime(log.createdAt)}</span>
      </div>
      <p>${escapeHtml(log.description)}</p>
    </article>
  `).join('');
}

function renderSettings() {
  const form = el.settingsForm;
  form.elements.capacityTotal.value = state.settings.capacityTotal;
  form.elements.slotIntervalMinutes.value = state.settings.slotIntervalMinutes;
  form.elements.reservationDurationMinutes.value = state.settings.reservationDurationMinutes;
  form.elements.lateToleranceMinutes.value = state.settings.lateToleranceMinutes;
  form.elements.openingTime.value = state.settings.openingTime;
  form.elements.closingTime.value = state.settings.closingTime;
  form.elements.lastReservationTime.value = state.settings.lastReservationTime;
  form.elements.reservationSources.value = state.settings.reservationSources.join(', ');
  renderWorkingDays();
  renderSpecialBlocks();
  renderBlockCalendar();
  toggleBlockTimeFields();
}

function renderWorkingDays() {
  const safeWorkingDays = Array.isArray(state.settings.workingDays) && state.settings.workingDays.length
    ? [...state.settings.workingDays]
    : [...DEFAULT_SETTINGS.workingDays];
  state.settings.workingDays = safeWorkingDays;

  const dayPills = DAYS.map((day) => {
    const checked = safeWorkingDays.includes(day.value);
    const id = `wd-check-${day.value}`;
    return `
      <div class="day-check-item ${checked ? 'is-checked' : ''}">
        <input type="checkbox" class="day-check-input" id="${id}" name="workingDays" value="${day.value}" ${checked ? 'checked' : ''} />
        <label class="day-check-label" for="${id}">
          <span class="day-check-box" aria-hidden="true"></span>
          <span class="day-check-text">
            <span class="day-short">${day.label}</span>
            <small class="day-name">${DAY_LONG_LABELS[day.value] || day.label}</small>
          </span>
        </label>
      </div>
    `;
  }).join('');

  el.workingDaysCheckboxes.innerHTML = `
    <div class="working-days-header">
      <p class="working-days-title">Escolha os dias em que a casa estará disponível para reservas.</p>
      <div class="working-days-toolbar" role="toolbar" aria-label="Ações rápidas para dias de funcionamento">
        <button type="button" class="btn btn-ghost btn-chip" data-working-days-preset="all">Todos</button>
        <button type="button" class="btn btn-ghost btn-chip" data-working-days-preset="weekdays">Seg a sex</button>
        <button type="button" class="btn btn-ghost btn-chip" data-working-days-preset="weekend">Fim de semana</button>
      </div>
    </div>
    <div class="working-days-grid" role="group" aria-label="Dias da semana em que a casa funciona">
      ${dayPills}
    </div>
    <p class="field-hint">Selecione os dias em que o restaurante aceita reservas. Pelo menos um dia precisa ficar ativo.</p>
  `;
}

function renderRestrictionCheckboxes(checked = []) {
  if (!el.customerRestrictionsChecks) return;
  el.customerRestrictionsChecks.innerHTML = DIETARY_RESTRICTIONS.map(({ value, label, icon }) => {
    const id = `rest-check-${value}`;
    const isChecked = Array.isArray(checked) && checked.includes(value);
    return `
      <div class="rest-check-item ${isChecked ? 'is-checked' : ''}">
        <input type="checkbox" class="rest-check-input" id="${id}" name="customerRestriction" value="${value}" ${isChecked ? 'checked' : ''} />
        <label class="rest-check-label" for="${id}">
          <span class="rest-check-box" aria-hidden="true"></span>
          <span class="rest-check-text">
            <span class="rest-icon" aria-hidden="true">${icon}</span>
            <span class="rest-label">${escapeHtml(label)}</span>
          </span>
        </label>
      </div>
    `;
  }).join('');
}

function getCheckedRestrictions() {
  if (!el.customerRestrictionsChecks) return [];
  return [...el.customerRestrictionsChecks.querySelectorAll('input[name="customerRestriction"]:checked')]
    .map((input) => input.value);
}

function formatRestrictionsDisplay(restrictions) {
  if (!Array.isArray(restrictions) || !restrictions.length) return '';
  return restrictions
    .map((v) => {
      const r = DIETARY_RESTRICTIONS.find((item) => item.value === v);
      return r ? `${r.icon} ${r.label}` : v;
    })
    .join(' · ');
}

function handleWorkingDaysChange(event) {
  const input = event.target.closest('input[type="checkbox"][name="workingDays"]');
  if (!input) return;
  const item = input.closest('.day-check-item');
  if (item) item.classList.toggle('is-checked', input.checked);
}

function handleWorkingDaysQuickActions(event) {
  const button = event.target.closest('[data-working-days-preset]');
  if (!button) return;
  const preset = button.dataset.workingDaysPreset;
  const inputs = [...el.workingDaysCheckboxes.querySelectorAll('input[type="checkbox"][name="workingDays"]')];
  let targetValues = [];
  if (preset === 'all') targetValues = DAYS.map((day) => day.value);
  if (preset === 'weekdays') targetValues = [1, 2, 3, 4, 5];
  if (preset === 'weekend') targetValues = [0, 6];
  inputs.forEach((input) => {
    input.checked = targetValues.includes(Number(input.value));
    const item = input.closest('.day-check-item');
    if (item) item.classList.toggle('is-checked', input.checked);
  });
}

function handleCustomerPhoneInput(event) {
  const input = event.target;
  const digits = normalizePhone(input.value).slice(0, 11);
  if (input.value !== digits) input.value = digits;
  clearReservationMessage();
  clearReservationFieldError('customerPhone');
}

function renderSpecialBlocks() {
  const blocks = [...state.settings.specialBlocks].sort(compareSpecialBlocks);
  if (!blocks.length) {
    el.blocksList.innerHTML = emptyState('Sem bloqueios cadastrados.', 'Crie bloqueios para datas fechadas, eventos privados ou faixas indisponíveis.');
    return;
  }

  el.blocksList.innerHTML = blocks.map((block) => `
    <article class="block-card">
      <div class="block-card-head">
        <div>
          <div class="list-item-head">
            <strong>${escapeHtml(block.name)}</strong>
            <span class="badge ${block.type === 'full_day' ? 'badge-danger' : 'badge-warn'}">${block.type === 'full_day' ? 'dia inteiro' : 'faixa de horário'}</span>
          </div>
          <p>${escapeHtml(formatBlockDateLabel(block))}</p>
          ${block.notes ? `<p>${escapeHtml(block.notes)}</p>` : ''}
        </div>
      </div>
      <div class="block-card-actions">
        <button type="button" class="btn btn-secondary small-btn" data-action="edit-block" data-id="${block.id}">Editar</button>
        <button type="button" class="btn btn-danger small-btn" data-action="delete-block" data-id="${block.id}">Excluir</button>
      </div>
    </article>
  `).join('');
}


function renderBlockCalendar() {
  const monthKey = state.blockCalendarMonth || state.selectedDate.slice(0, 7);
  const calendarDate = `${monthKey}-01`;
  el.blockCalendarLabel.textContent = formatMonthYear(calendarDate);
  const firstDay = new Date(`${calendarDate}T00:00:00`);
  const gridStart = new Date(firstDay);
  gridStart.setDate(firstDay.getDate() - firstDay.getDay());
  const today = formatDateInput(new Date());
  const selectedDate = state.blockCalendarSelectedDate || state.selectedDate;
  const dayLabels = DAYS.map((day) => `<div class="block-calendar-weekday">${day.label}</div>`).join('');
  const cells = [];

  for (let i = 0; i < 42; i += 1) {
    const current = new Date(gridStart);
    current.setDate(gridStart.getDate() + i);
    const date = formatDateInput(current);
    const isOutside = date.slice(0, 7) !== monthKey;
    const fullDayBlock = getFullDayBlock(date);
    const partialBlocks = getPartialBlocksForDate(date);
    const badges = [];
    if (fullDayBlock) badges.push('<span class="badge badge-danger">dia inteiro</span>');
    if (!fullDayBlock && partialBlocks.length) badges.push(`<span class="badge badge-warn">${partialBlocks.length} evento(s)</span>`);
    if (!fullDayBlock && !partialBlocks.length && !isWorkingDay(date)) badges.push('<span class="badge badge-neutral">fechado</span>');
    const notes = [];
    if (fullDayBlock) {
      notes.push(`<p><strong>${escapeHtml(fullDayBlock.name)}</strong></p>`);
    } else if (partialBlocks.length) {
      partialBlocks.slice(0, 2).forEach((block) => notes.push(`<p><strong>${escapeHtml(block.name)}</strong> · ${escapeHtml(formatBlockSchedule(block))}</p>`));
      if (partialBlocks.length > 2) notes.push(`<p>+${partialBlocks.length - 2} outro(s)</p>`);
    }
    cells.push(`
      <button type="button" class="block-calendar-day ${isOutside ? 'is-outside' : ''} ${date === today ? 'is-today' : ''} ${date === selectedDate ? 'is-selected' : ''} ${fullDayBlock ? 'has-full-day' : ''} ${!fullDayBlock && partialBlocks.length ? 'has-partial' : ''}" data-calendar-date="${date}" aria-pressed="${date === selectedDate}">
        <div class="block-calendar-day-top">
          <span class="block-calendar-day-number">${current.getDate()}</span>
          <div class="block-calendar-flags">${badges.join('')}</div>
        </div>
        <div class="block-calendar-notes">${notes.join('')}</div>
      </button>
    `);
  }

  el.blockCalendar.innerHTML = `
    <div class="block-calendar-head">${dayLabels}</div>
    <div class="block-calendar-grid">${cells.join('')}</div>
  `;
  renderBlockDateSummary();
}

function renderBlockDateSummary() {
  const date = state.blockCalendarSelectedDate || state.selectedDate;
  const fullDayBlock = getFullDayBlock(date);
  const partialBlocks = getPartialBlocksForDate(date);
  const isOpenByDefault = isWorkingDay(date);
  const statusBadge = fullDayBlock
    ? '<span class="badge badge-danger">dia inteiro bloqueado</span>'
    : partialBlocks.length
      ? `<span class="badge badge-warn">${partialBlocks.length} bloqueio(s) parcial(is)</span>`
      : isOpenByDefault
        ? '<span class="badge badge-safe">dia operacional</span>'
        : '<span class="badge badge-neutral">fechado pela configuração</span>';

  const blocksMarkup = [];
  if (fullDayBlock) blocksMarkup.push(makeBlockSummaryItem(fullDayBlock));
  partialBlocks.forEach((block) => blocksMarkup.push(makeBlockSummaryItem(block)));
  if (!blocksMarkup.length) {
    blocksMarkup.push(emptyState('Sem bloqueios cadastrados neste dia.', 'Você pode usar esta data no formulário ao lado para criar um bloqueio novo.'));
  }

  const affectedReservations = getReservationOperationalConflictsByDate(date);

  const affectedMarkup = affectedReservations.length
    ? `
      <article class="list-item">
        <div class="list-item-head">
          <strong>Reservas afetadas neste dia</strong>
          <span class="badge badge-danger">${affectedReservations.length}</span>
        </div>
        <p>Estas reservas entram em conflito com bloqueios ou regras operacionais configuradas para a data.</p>
      </article>
      ${makeAffectedReservationConflictMarkup(affectedReservations)}
    `
    : '';

  el.blockDateSummary.innerHTML = `
    <article class="list-item">
      <div class="calendar-summary-head">
        <div>
          <div class="list-item-head"><strong>${escapeHtml(formatLongDate(date))}</strong>${statusBadge}</div>
          <p>${fullDayBlock ? 'A casa está travada para reservas nesta data.' : partialBlocks.length ? 'Há bloqueios parciais que afetam parte da operação.' : isOpenByDefault ? 'Sem bloqueios extras cadastrados para este dia.' : 'Dia não operacional pela configuração padrão da casa.'}</p>
        </div>
        <div class="inline-actions">
          <button type="button" class="btn btn-secondary small-btn" data-action="use-block-date" data-date="${date}">Usar no formulário</button>
        </div>
      </div>
    </article>
    ${blocksMarkup.join('')}
    ${affectedMarkup}
  `;
}

function makeBlockSummaryItem(block) {
  return `
    <article class="block-card">
      <div class="block-card-head">
        <div>
          <div class="list-item-head">
            <strong>${escapeHtml(block.name)}</strong>
            <span class="badge ${block.type === 'full_day' ? 'badge-danger' : 'badge-warn'}">${block.type === 'full_day' ? 'dia inteiro' : 'faixa de horário'}</span>
          </div>
          <p>${escapeHtml(formatBlockDateLabel(block))}</p>
          ${block.notes ? `<p>${escapeHtml(block.notes)}</p>` : ''}
        </div>
      </div>
      <div class="block-card-actions">
        <button type="button" class="btn btn-secondary small-btn" data-action="edit-block" data-id="${block.id}">Editar</button>
        <button type="button" class="btn btn-danger small-btn" data-action="delete-block" data-id="${block.id}">Excluir</button>
      </div>
    </article>
  `;
}

function navigateBlockCalendarMonth(offset) {
  state.blockCalendarMonth = shiftMonthKey(state.blockCalendarMonth || state.selectedDate.slice(0, 7), offset);
  renderBlockCalendar();
}

function resetBlockCalendarMonth() {
  const today = formatDateInput(new Date());
  state.blockCalendarMonth = today.slice(0, 7);
  state.blockCalendarSelectedDate = today;
  renderBlockCalendar();
}

function applyDateToBlockForm(date) {
  state.blockCalendarSelectedDate = date;
  state.blockCalendarMonth = date.slice(0, 7);
  el.blockForm.elements.blockStartDate.value = date;
  const currentEndDate = el.blockForm.elements.blockEndDate.value;
  if (!currentEndDate || currentEndDate < date) {
    el.blockForm.elements.blockEndDate.value = date;
  }
  if (!el.blockForm.elements.blockName.value) {
    el.blockForm.elements.blockName.focus();
  }
  renderBlockCalendar();
  toast({ title: 'Data aplicada ao formulário', message: `O bloqueio agora está apontando para ${formatShortDate(date)}.` }, 'info');
}

function toggleBlockTimeFields() {
  const blockType = el.blockType?.value || 'full_day';
  document.querySelectorAll('.block-time-field').forEach((field) => {
    field.hidden = blockType !== 'time_range';
  });
  if (blockType !== 'time_range') {
    el.blockForm.elements.blockStartTime.value = '';
    el.blockForm.elements.blockEndTime.value = '';
  }
}

function resetBlockForm() {
  el.blockForm.reset();
  el.blockForm.elements.blockId.value = '';
  el.blockForm.elements.blockType.value = 'full_day';
  el.saveBlockBtn.textContent = 'Salvar bloqueio';
  toggleBlockTimeFields();
}

function fillBlockForm(blockId) {
  const block = state.settings.specialBlocks.find((item) => item.id === blockId);
  if (!block) return;
  el.blockForm.elements.blockId.value = String(block.id);
  el.blockForm.elements.blockName.value = block.name;
  el.blockForm.elements.blockType.value = block.type;
  el.blockForm.elements.blockStartDate.value = block.startDate;
  el.blockForm.elements.blockEndDate.value = block.endDate || '';
  el.blockForm.elements.blockStartTime.value = block.startTime || '';
  el.blockForm.elements.blockEndTime.value = block.endTime || '';
  el.blockForm.elements.blockNotes.value = block.notes || '';
  el.saveBlockBtn.textContent = 'Atualizar bloqueio';
  state.blockCalendarSelectedDate = block.startDate;
  state.blockCalendarMonth = block.startDate.slice(0, 7);
  toggleBlockTimeFields();
  renderBlockCalendar();
}

async function saveSpecialBlock(event) {
  event.preventDefault();
  const form = new FormData(event.target);
  const block = {
    id: Number(form.get('blockId')) || Date.now(),
    name: String(form.get('blockName')).trim(),
    type: String(form.get('blockType')),
    startDate: String(form.get('blockStartDate')),
    endDate: String(form.get('blockEndDate')) || String(form.get('blockStartDate')),
    startTime: String(form.get('blockStartTime')),
    endTime: String(form.get('blockEndTime')),
    notes: String(form.get('blockNotes')).trim(),
  };

  const validationError = validateSpecialBlock(block);
  if (validationError) {
    toast({ title: 'Bloqueio inválido', message: validationError }, 'error');
    return;
  }

  const affectedReservations = getReservationsAffectedByBlock(block);
  if (affectedReservations.length) {
    const proceed = await askConfirm({
      title: 'Bloqueio afeta reservas existentes',
      message: `Este bloqueio entra em conflito com ${affectedReservations.length} reserva(s) já cadastrada(s).`,
      detail: `
        <div class="stack-list">
          <article class="list-item">
            <div class="list-item-head">
              <strong>${escapeHtml(block.name)}</strong>
              <span class="badge badge-danger">atenção</span>
            </div>
            <p>${escapeHtml(formatBlockDateLabel(block))}</p>
            <p>Revise as reservas afetadas antes de fechar o evento.</p>
          </article>
          ${makeAffectedReservationsMarkup(affectedReservations.slice(0, 6))}
          ${affectedReservations.length > 6 ? `<article class="list-item"><p>+ ${affectedReservations.length - 6} reserva(s) adicional(is) afetada(s).</p></article>` : ''}
        </div>
      `,
      confirmLabel: 'Salvar bloqueio assim mesmo',
      tone: 'danger',
    });
    if (!proceed) return;
  }

  const blocks = sanitizeSpecialBlocks(state.settings.specialBlocks);
  const index = blocks.findIndex((item) => item.id === block.id);
  if (index >= 0) blocks[index] = block; else blocks.push(block);
  await persistSpecialBlocks(blocks);
  try {
    await writeOperationalLog(
      index >= 0 ? 'Bloqueio operacional atualizado' : 'Bloqueio operacional criado',
      `${block.name} · ${formatBlockDateLabel(block)}${affectedReservations.length ? ` | Reservas impactadas: ${affectedReservations.length}` : ''}`,
    );
  } catch (logError) {
    console.warn('Falha ao registrar log de bloqueio', logError);
  }
  state.blockCalendarSelectedDate = block.startDate;
  state.blockCalendarMonth = block.startDate.slice(0, 7);
  resetBlockForm();
  renderAll();
  if (affectedReservations.length) {
    toast({
      title: index >= 0 ? 'Bloqueio atualizado com conflitos' : 'Bloqueio criado com conflitos',
      message: `${affectedReservations.length} reserva(s) existente(s) ficaram em conflito com este bloqueio.`,
      type: 'warn',
    }, 'warn');
  } else {
    toast(index >= 0 ? 'Bloqueio atualizado.' : 'Bloqueio criado.', 'success');
  }
}

async function deleteSpecialBlock(blockId) {
  const block = state.settings.specialBlocks.find((item) => item.id === blockId);
  if (!block) return;
  const proceed = await askConfirm({
    title: 'Excluir bloqueio',
    message: `O bloqueio ${block.name} será removido e as datas voltarão a aceitar reservas conforme a configuração normal.`,
    detail: `<div class="stack-list"><div class="list-item"><strong>${escapeHtml(block.name)}</strong><p>${escapeHtml(formatBlockDateLabel(block))}</p></div></div>`,
    confirmLabel: 'Sim, excluir',
    tone: 'danger',
  });
  if (!proceed) return;
  const blocks = state.settings.specialBlocks.filter((item) => item.id !== blockId);
  await persistSpecialBlocks(blocks);
  try {
    await writeOperationalLog('Bloqueio operacional removido', `${block.name} · ${formatBlockDateLabel(block)}`);
  } catch (logError) {
    console.warn('Falha ao registrar remoção de bloqueio', logError);
  }
  if (Number(el.blockForm.elements.blockId.value) === blockId) resetBlockForm();
  renderAll();
  toast('Bloqueio removido.', 'success');
}

async function persistSpecialBlocks(blocks) {
  const safeBlocks = sanitizeSpecialBlocks(blocks);
  await db.put('settings', { key: 'specialBlocks', value: safeBlocks });
  state.settings.specialBlocks = safeBlocks;
}

function populateStatusFilter() {
  const currentValue = el.agendaStatusFilter.value;
  el.agendaStatusFilter.innerHTML = `<option value="">Todos</option>` + state.settings.statuses.map((status) => `<option value="${escapeHtml(status)}">${escapeHtml(status)}</option>`).join('');
  el.agendaStatusFilter.value = currentValue;
  el.reservationForm.elements.status.innerHTML = state.settings.statuses.map((status) => `<option value="${escapeHtml(status)}">${escapeHtml(status)}</option>`).join('');
  el.reservationForm.elements.source.innerHTML = state.settings.reservationSources.map((source) => `<option value="${escapeHtml(source)}">${escapeHtml(source)}</option>`).join('');
}

function openReservationModal(options = {}) {
  populateStatusFilter();
  el.reservationForm.reset();
  clearReservationMessage();
  clearReservationFieldErrors();
  el.reservationForm.elements.reservationId.value = '';
  el.reservationForm.elements.customerId.value = '';
  const suggested = getSuggestedReservationDateTime({
    baseDate: options.walkIn ? formatDateInput(new Date()) : state.selectedDate,
    preferCurrentTime: Boolean(options.walkIn),
  });
  el.reservationForm.elements.reservationDate.value = suggested.date;
  el.reservationForm.elements.reservationTime.value = suggested.time;
  el.reservationForm.elements.status.value = options.walkIn ? 'no local' : 'confirmada';
  el.reservationForm.elements.source.value = state.settings.reservationSources[0] || 'WhatsApp';
  el.reservationForm.elements.walkIn.value = String(Boolean(options.walkIn));
  el.reservationForm.elements.customerPhone.required = !options.walkIn;
  el.reservationForm.elements.customerPhone.placeholder = options.walkIn ? 'Opcional no encaixe' : 'DDD + número, só dígitos';
  el.reservationForm.elements.customerPhone.value = '';
  el.reservationForm.elements.customerPhone.maxLength = 11;
  el.reservationModalTitle.textContent = options.walkIn ? 'Encaixe rápido' : 'Nova reserva';
  el.reservationModalEyebrow.textContent = options.walkIn ? 'Operação imediata' : 'Reserva';
  el.reservationSubmitBtn.disabled = false;
  el.reservationSubmitBtn.textContent = 'Salvar reserva';
  renderRestrictionCheckboxes([]);
  updateReservationImpact();
  el.reservationModal.showModal();
}

function openEditReservationModal(reservationId) {
  clearReservationMessage();
  clearReservationFieldErrors();
  const reservation = state.reservations.find((item) => item.id === reservationId);
  if (!reservation) return;
  const customer = findCustomer(reservation.customerId) || {};
  populateStatusFilter();
  el.reservationModalTitle.textContent = 'Editar reserva';
  el.reservationModalEyebrow.textContent = 'Ajuste operacional';
  el.reservationForm.elements.reservationId.value = reservation.id;
  el.reservationForm.elements.customerId.value = reservation.customerId;
  el.reservationForm.elements.walkIn.value = String(Boolean(reservation.walkIn));
  el.reservationForm.elements.customerName.value = customer.name || '';
  el.reservationForm.elements.customerPhone.value = normalizePhone(customer.phone || '');
  el.reservationForm.elements.customerEmail.value = customer.email || '';
  el.reservationForm.elements.customerBirthday.value = customer.birthday || '';
  el.reservationForm.elements.customerNotes.value = customer.notes || '';
  renderRestrictionCheckboxes(customer.restrictions || []);
  el.reservationForm.elements.reservationDate.value = reservation.date;
  el.reservationForm.elements.reservationTime.value = reservation.time;
  el.reservationForm.elements.partySize.value = reservation.partySize;
  el.reservationForm.elements.source.value = reservation.source;
  el.reservationForm.elements.status.value = reservation.status;
  el.reservationForm.elements.notes.value = reservation.notes || '';
  el.reservationForm.elements.customerPhone.required = !reservation.walkIn;
  el.reservationForm.elements.customerPhone.placeholder = reservation.walkIn ? 'Opcional no encaixe' : 'DDD + número, só dígitos';
  el.reservationForm.elements.customerPhone.maxLength = 11;
  el.reservationModal.showModal();
  updateReservationImpact();
}

function updateReservationImpact() {
  const reservationId = Number(el.reservationForm.elements.reservationId.value || 0);
  const date = el.reservationForm.elements.reservationDate.value;
  const time = el.reservationForm.elements.reservationTime.value;
  const partySize = Number(el.reservationForm.elements.partySize.value || 0);

  if (!date || !time || !partySize) {
    el.reservationImpactPanel.className = 'impact-panel impact-neutral';
    el.reservationImpactPanel.innerHTML = '<strong>Preencha data, horário e pessoas.</strong><p>O sistema calcula o impacto da reserva automaticamente.</p>';
    return;
  }

  const currentReservation = reservationId ? state.reservations.find((item) => item.id === reservationId) : null;
  const currentDraft = {
    id: reservationId || null,
    date,
    time,
    partySize,
    status: currentReservation?.status || 'confirmada',
  };
  const preservingSchedule = currentReservation && sameReservationSchedule(currentReservation, currentDraft);
  const operationalIssues = getReservationOperationalIssuesForSettings(currentDraft, state.settings, {
    ignoreReservationId: reservationId || null,
    includeCapacity: false,
  });

  if (operationalIssues.length) {
    const title = preservingSchedule
      ? 'Reserva já existente em conflito operacional'
      : 'Data ou horário indisponível';
    const message = preservingSchedule
      ? 'Você pode ajustar dados desta reserva sem mudar data, horário ou pessoas. Para trocar a agenda, primeiro resolva o conflito operacional abaixo.'
      : operationalIssues[0].message;
    const badges = operationalIssues.slice(0, 3).map((issue) => `<span class="badge ${issue.type === 'block' ? 'badge-danger' : 'badge-warn'}">${escapeHtml(issue.shortLabel || issue.message)}</span>`).join('');
    el.reservationImpactPanel.className = 'impact-panel impact-danger';
    el.reservationImpactPanel.innerHTML = `
      <strong>${title}</strong>
      <p>${escapeHtml(message)}</p>
      <div class="customer-meta">${badges}</div>
    `;
    return;
  }

  const impact = computeImpact(date, time, partySize, reservationId);
  const closingOverflow = getReservationIntervalForSettings(time, state.settings.reservationDurationMinutes, state.settings).endMinutes > getOperationWindowForSettings(state.settings).closingMinutes;
  el.reservationImpactPanel.className = `impact-panel impact-${impact.level}`;
  el.reservationImpactPanel.innerHTML = `
    <strong>${impact.level === 'danger' ? 'Impacto crítico da reserva' : impact.level === 'warn' ? 'Impacto com atenção' : 'Impacto da reserva'}</strong>
    <p>${impact.text}</p>
    <div class="customer-meta">
      <span class="badge ${badgeClass(impact.level)}">${impact.peakUsage}/${state.settings.capacityTotal} pessoas no pico</span>
      <span class="badge badge-neutral">até ${escapeHtml(formatStoredTimeForDisplay(impact.endTime))}</span>
      ${closingOverflow ? '<span class="badge badge-warn">termina após o fechamento cadastrado</span>' : ''}
    </div>
  `;
}

async function saveSettings(event) {
  event.preventDefault();
  const form = new FormData(event.target);
  const workingDays = [...el.workingDaysCheckboxes.querySelectorAll('input:checked')].map((input) => Number(input.value));
  const previousSettings = {
    ...state.settings,
    reservationSources: [...state.settings.reservationSources],
    statuses: [...state.settings.statuses],
    specialBlocks: sanitizeSpecialBlocks(state.settings.specialBlocks),
  };
  const settings = {
    capacityTotal: Number(form.get('capacityTotal')),
    slotIntervalMinutes: Number(form.get('slotIntervalMinutes')),
    reservationDurationMinutes: Number(form.get('reservationDurationMinutes')),
    lateToleranceMinutes: Number(form.get('lateToleranceMinutes')),
    openingTime: String(form.get('openingTime')),
    closingTime: String(form.get('closingTime')),
    lastReservationTime: String(form.get('lastReservationTime')),
    workingDays,
    reservationSources: String(form.get('reservationSources')).split(',').map((item) => item.trim()).filter(Boolean),
    statuses: state.settings.statuses,
    specialBlocks: sanitizeSpecialBlocks(state.settings.specialBlocks),
  };

  const validationError = validateSettings(settings);
  if (validationError) {
    toast({ title: 'Configurações inválidas', message: validationError }, 'error');
    return;
  }

  if (!settings.reservationSources.length) {
    settings.reservationSources = [...DEFAULT_SETTINGS.reservationSources];
  }

  const impactedReservations = getReservationsAffectedBySettingsChange(previousSettings, settings);
  if (impactedReservations.length) {
    const proceed = await askConfirm(buildSettingsConflictConfirmation(previousSettings, settings, impactedReservations));
    if (!proceed) return;
  }

  const differences = getSettingsDifferences(previousSettings, settings);

  try {
    await db.replaceSettings(settings);
    state.settings = settings;
    if (differences.length) {
      try {
        await writeOperationalLog('Configurações operacionais atualizadas', buildSettingsChangeLogDescription(differences, impactedReservations));
      } catch (logError) {
        console.warn('Falha ao registrar log de configuração', logError);
      }
    }
    populateStatusFilter();
    renderAll();
    if (impactedReservations.length) {
      toast({
        title: 'Configurações salvas com conflitos',
        message: `${impactedReservations.length} reserva(s) futura(s) ficaram em conflito com a operação configurada.`,
        type: 'warn',
      }, 'warn');
    } else {
      toast('Configurações salvas.', 'success');
    }
  } catch (error) {
    console.error('Erro ao salvar configurações', error);
    toast({
      title: 'Falha ao salvar configurações',
      message: DEBUG_MODE ? formatDebugError(error) || 'Ocorreu um erro ao gravar as configurações.' : 'Ocorreu um erro ao gravar as configurações.',
    }, 'error');
  }
}

async function saveReservation(event) {
  event.preventDefault();
  if (state.isSavingReservation) return;

  clearReservationMessage();
  clearReservationFieldErrors();

  const form = new FormData(event.target);
  const reservationDate = String(form.get('reservationDate'));
  const reservationTime = String(form.get('reservationTime'));
  const partySize = Number(form.get('partySize'));
  const reservationId = Number(form.get('reservationId')) || undefined;
  const customerName = String(form.get('customerName')).trim();
  const customerPhone = normalizePhone(String(form.get('customerPhone')).trim()).slice(0, 11);
  el.reservationForm.elements.customerPhone.value = customerPhone;
  const walkIn = String(form.get('walkIn')) === 'true';
  const customerEmail = String(form.get('customerEmail')).trim();
  const customerBirthday = String(form.get('customerBirthday')).trim();
  const validationErrors = validateReservationForm({
    reservationDate,
    reservationTime,
    partySize,
    reservationId,
    customerName,
    customerPhone,
    customerEmail,
    customerBirthday,
    walkIn,
    source: String(form.get('source')).trim(),
    status: String(form.get('status')).trim(),
  });

  if (validationErrors.length) {
    applyReservationValidationErrors(validationErrors);
    return;
  }

  const isNewReservation = !reservationId;

  state.isSavingReservation = true;
  el.reservationSubmitBtn.disabled = true;
  el.reservationSubmitBtn.textContent = 'Salvando...';

  const reservationPayload = {
    id: reservationId,
    customerId: null,
    date: reservationDate,
    time: reservationTime,
    partySize,
    source: String(form.get('source')).trim() || (state.settings.reservationSources[0] || 'WhatsApp'),
    status: String(form.get('status')).trim() || 'confirmada',
    notes: String(form.get('notes')).trim(),
    walkIn,
  };

  try {
    const impact = computeImpact(reservationDate, reservationTime, partySize, reservationId || null);
    const duplicateConfirmation = buildDuplicateReservationConfirmation({
      reservationId,
      reservationDate,
      reservationTime,
      partySize,
      customerName,
      customerPhone,
    });
    if (duplicateConfirmation) {
      const proceedDuplicate = await askConfirm(duplicateConfirmation);
      if (!proceedDuplicate) return;
    }
    const confirmation = getReservationSaveConfirmation(impact);
    if (confirmation) {
      const proceed = await askConfirm(confirmation);
      if (!proceed) return;
    }

    const transaction = await db.saveReservationTransaction({
      customerPayload: {
        id: Number(form.get('customerId')) || undefined,
        name: customerName,
        phone: customerPhone,
        email: customerEmail,
        birthday: customerBirthday,
        notes: String(form.get('customerNotes')).trim(),
        restrictions: getCheckedRestrictions(),
      },
      reservationPayload,
      actionType: reservationPayload.id ? 'updated' : 'created',
      currentUserId: state.currentUserId,
      reservationDurationMinutes: state.settings.reservationDurationMinutes,
    });

    reservationPayload.id = transaction.reservation.id;
    reservationPayload.customerId = transaction.customer.id;
  } catch (error) {
    console.error('Erro ao persistir reserva', error);
    handleReservationPersistenceError(error);
    return;
  } finally {
    state.isSavingReservation = false;
    el.reservationSubmitBtn.disabled = false;
    el.reservationSubmitBtn.textContent = 'Salvar reserva';
  }

  // Data is persisted — always close the modal regardless of what happens next
  el.reservationModal.close();

  let loadOk = false;
  let renderOk = false;

  try {
    await loadState();
    loadOk = true;
  } catch (err) {
    console.error('Falha ao recarregar estado após salvar reserva', err);
  }

  try {
    renderAll();
    renderOk = true;
  } catch (err) {
    console.error('Falha ao re-renderizar após salvar reserva', err);
  }

  if (loadOk || renderOk) {
    toast(isNewReservation ? 'Reserva criada.' : 'Reserva atualizada.', 'success');
  } else {
    toast({
      title: 'Reserva salva com alerta',
      message: 'Os dados foram gravados. Recarregue a página para ver as mudanças.',
    }, 'warn');
  }
}

async function persistReservation(payload, actionType) {
  const endTime = addMinutesToTime(payload.time, state.settings.reservationDurationMinutes);
  const now = new Date().toISOString();
  const previous = payload.id ? state.reservations.find((item) => item.id === payload.id) : null;
  const reservation = {
    ...previous,
    ...payload,
    endTime,
    checkinAt: payload.status === 'no local' && !previous?.checkinAt ? now : previous?.checkinAt,
    createdBy: previous?.createdBy || state.currentUserId,
    updatedBy: state.currentUserId,
    createdAt: previous?.createdAt || now,
    updatedAt: now,
  };
  const saved = await db.put('reservations', reservation);
  await writeLog({
    reservationId: saved.id,
    actionLabel: actionType === 'created' ? 'Reserva criada' : 'Reserva atualizada',
    description: `${findCustomer(reservation.customerId)?.name || 'Cliente'} em ${reservation.date} às ${reservation.time} para ${reservation.partySize} pessoas.`,
  });
  return saved;
}

async function upsertCustomer(payload) {
  const existing = findExistingCustomerForPayload(state.customers, payload);
  const now = new Date().toISOString();
  const customer = buildCustomerRecord(existing, payload, now);
  const saved = await db.put('customers', customer);
  return saved;
}

function makeAgendaActionButton(reservation, action, label) {
  const activeAction = actionByStatus[reservation.status];
  const isActive = activeAction === action;
  const isAllowed = action === 'edit' || isActionAllowed(reservation.status, action);
  const isDisabled = isActive || !isAllowed;
  const buttonClasses = [
    'btn',
    action === 'cancel' ? 'btn-danger' : 'btn-secondary',
    'small-btn',
    'status-action-btn',
    `action-${action}`,
    isActive ? 'is-active' : '',
  ].filter(Boolean).join(' ');
  const pressed = isActive ? 'true' : 'false';
  const title = isActive
    ? `${label}, status atual: ${reservation.status}`
    : !isAllowed
      ? getDisabledActionHint(reservation.status, action)
      : label;
  return `<button class="${buttonClasses}" data-action="${action}" data-id="${reservation.id}" aria-pressed="${pressed}" title="${escapeHtml(title)}" ${isDisabled ? 'disabled' : ''}>${label}</button>`;
}

function isActionAllowed(status, action) {
  return (allowedActionsByStatus[status] || []).includes(action);
}

function getDisabledActionHint(status, action) {
  const labels = {
    checkin: 'Check-in',
    complete: 'Concluir',
    noshow: 'No-show',
    cancel: 'Cancelar',
  };
  return `${labels[action] || 'Ação'} indisponível quando a reserva está em ${status}.`;
}

async function updateReservationStatus(id, status) {
  const reservation = state.reservations.find((item) => item.id === id);
  if (!reservation) return;
  if (reservation.status === status) return;

  const action = Object.entries(actionToStatus).find(([, mappedStatus]) => mappedStatus === status)?.[0];
  if (action && !isActionAllowed(reservation.status, action)) {
    toast({ title: 'Mudança de status bloqueada', message: getDisabledActionHint(reservation.status, action) }, 'error');
    return;
  }

  const customer = findCustomer(reservation.customerId);
  if (status === 'cancelada' || status === 'no-show') {
    const proceed = await askConfirm({
      title: status === 'cancelada' ? 'Cancelar reserva' : 'Marcar como no-show',
      message: status === 'cancelada'
        ? `A reserva de ${customer?.name || 'Cliente'} será retirada da operação ativa.`
        : `A reserva de ${customer?.name || 'Cliente'} será registrada como ausência.` ,
      detail: `<div class="stack-list"><div class="list-item"><strong>${escapeHtml(customer?.name || 'Cliente')}</strong><p>${escapeHtml(reservation.date)} às ${escapeHtml(formatStoredTimeForDisplay(reservation.time))} · ${reservation.partySize} pessoas</p></div></div>`,
      confirmLabel: status === 'cancelada' ? 'Sim, cancelar' : 'Sim, marcar no-show',
      tone: 'danger',
    });
    if (!proceed) return;
  }

  const updated = { ...reservation, status, updatedAt: new Date().toISOString() };
  if (status === 'no local') updated.checkinAt = new Date().toISOString();
  await db.put('reservations', updated);
  await writeLog({
    reservationId: id,
    actionLabel: `Status alterado para ${status}`,
    description: `${customer?.name || 'Cliente'} agora está com a reserva em ${status}.`,
  });
  await loadState();
  renderAll();
  toast(`Reserva marcada como ${status}.`, 'success');
}

async function writeLog({ reservationId, actionLabel, description }) {
  await db.put('logs', {
    reservationId,
    actionLabel,
    description,
    createdAt: new Date().toISOString(),
  });
}

function handleDocumentClick(event) {
  const dateTarget = event.target.closest('[data-select-date]');
  if (dateTarget) {
    state.selectedDate = dateTarget.dataset.selectDate;
    renderAll();
    if (dateTarget.dataset.goView) setView(dateTarget.dataset.goView);
    return;
  }
  const quickFilterTarget = event.target.closest('[data-quick-filter]');
  if (quickFilterTarget) {
    state.agendaQuickFilter = quickFilterTarget.dataset.quickFilter || 'all';
    renderAgenda();
    return;
  }
  const calendarDateTarget = event.target.closest('[data-calendar-date]');
  if (calendarDateTarget) {
    const date = calendarDateTarget.dataset.calendarDate;
    state.blockCalendarSelectedDate = date;
    state.blockCalendarMonth = date.slice(0, 7);
    state.selectedDate = date;
    if (el.blockForm?.elements?.blockStartDate) {
      el.blockForm.elements.blockStartDate.value = date;
      const endDateEl = el.blockForm.elements.blockEndDate;
      if (endDateEl && (!endDateEl.value || endDateEl.value < date)) endDateEl.value = date;
      if (!el.blockForm.elements.blockName.value) el.blockForm.elements.blockName.focus();
    }
    renderAll();
    return;
  }
  const actionTarget = event.target.closest('[data-action]');
  if (actionTarget) {
    const action = actionTarget.dataset.action;
    const id = Number(actionTarget.dataset.id);
    if (action === 'edit') return openEditReservationModal(id);
    if (action === 'checkin') return updateReservationStatus(id, 'no local');
    if (action === 'complete') return updateReservationStatus(id, 'concluída');
    if (action === 'noshow') return updateReservationStatus(id, 'no-show');
    if (action === 'cancel') return updateReservationStatus(id, 'cancelada');
    if (action === 'open-customer') return openCustomerModal(id);
    if (action === 'edit-block') return fillBlockForm(id);
    if (action === 'delete-block') return deleteSpecialBlock(id);
    if (action === 'use-block-date') return applyDateToBlockForm(actionTarget.dataset.date);
  }
  const closeBtn = event.target.closest('[data-close-modal]');
  if (closeBtn) {
    document.getElementById(closeBtn.dataset.closeModal).close();
  }
}

function openCustomerModal(customerId) {
  const customer = findCustomer(customerId);
  if (!customer) return;
  const reservations = state.reservations.filter((reservation) => reservation.customerId === customerId).sort((a, b) => compareReservations(b, a));
  el.customerModalTitle.textContent = customer.name;
  const restrictionsDisplay = formatRestrictionsDisplay(customer.restrictions);
  el.customerModalBody.innerHTML = `
    <article class="list-item">
      <div class="list-item-head"><strong>Contato</strong></div>
      <p>${escapeHtml(formatPhone(customer.phone) || 'Sem telefone')}${customer.email ? ` · ${escapeHtml(customer.email)}` : ''}</p>
      <p>${customer.birthday ? `Aniversário: ${escapeHtml(formatShortDate(customer.birthday))}` : 'Sem aniversário cadastrado.'}</p>
      ${restrictionsDisplay ? `<p class="restriction-summary"><strong>Restrições:</strong> ${escapeHtml(restrictionsDisplay)}</p>` : ''}
      <p>${escapeHtml(customer.notes || 'Sem observações registradas.')}</p>
    </article>
    ${reservations.length ? reservations.map((reservation) => makeReservationListItem(reservation)).join('') : emptyState('Sem histórico de reserva.', 'Esse cliente ainda não tem movimentações registradas.')}
  `;
  el.customerModal.showModal();
}

function getReservationsByDate(date) {
  return state.reservations.filter((reservation) => reservation.date === date);
}

function isReservationClosedStatus(status) {
  return ['cancelada', 'concluída', 'no-show'].includes(status);
}

function isWorkingDayForSettings(date, settings) {
  const target = new Date(`${date}T00:00:00`);
  return settings.workingDays.includes(target.getDay());
}

function isWorkingDay(date) {
  return isWorkingDayForSettings(date, state.settings);
}

function validateReservationDateWorkingDay() {
  const input = el.reservationForm?.elements?.reservationDate;
  if (!input) return;
  const date = input.value;
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    input.removeAttribute('data-non-working');
    return;
  }
  const dayIndex = new Date(`${date}T00:00:00`).getDay();
  if (!isWorkingDay(date)) {
    const dayName = DAY_LONG_LABELS[dayIndex] || 'Este dia';
    input.setAttribute('data-non-working', '');
    setReservationFieldError('reservationDate', `${dayName} não é dia de funcionamento. Escolha outra data.`);
  } else {
    input.removeAttribute('data-non-working');
  }
}

function getBlocksForDateFromSettings(date, settings) {
  return sanitizeSpecialBlocks(settings?.specialBlocks || []).filter((block) => isDateWithinRange(date, block.startDate, block.endDate));
}

function getFullDayBlockFromSettings(date, settings) {
  return getBlocksForDateFromSettings(date, settings).find((block) => block.type === 'full_day') || null;
}

function getPartialBlocksForDateFromSettings(date, settings) {
  return getBlocksForDateFromSettings(date, settings).filter((block) => block.type === 'time_range');
}

function getReservationEndTimeForSettings(reservation, settings) {
  const interval = getReservationIntervalForSettings(reservation.time, settings.reservationDurationMinutes, settings);
  return formatOperationalTime(interval.endMinutes);
}

function buildDaySlotsForSettings(date, settings) {
  if (!date) return [];
  if (!isWorkingDayForSettings(date, settings)) return [];
  if (getFullDayBlockFromSettings(date, settings)) return [];
  const slots = [];
  const { openingMinutes, closingMinutes } = getOperationWindowForSettings(settings);
  const interval = Math.max(15, Number(settings.slotIntervalMinutes) || 0);
  let current = openingMinutes;
  while (current < closingMinutes) {
    const next = Math.min(current + interval, closingMinutes);
    if (next <= current) break;
    slots.push({
      startMinutes: current,
      endMinutes: next,
      start: formatOperationalTime(current),
      end: formatOperationalTime(next),
      label: `${formatOperationalTime(current)} — ${formatOperationalTime(next)}`,
    });
    current = next;
  }
  return slots;
}

function calculateCapacityForSlotForSettings(date, slotStart, slotEnd, settings, ignoreReservationId = null, extraReservation = null) {
  const slotStartMinutes = typeof slotStart === 'number' ? slotStart : resolveTimeToOperationalMinutes(slotStart, settings);
  const slotEndMinutes = typeof slotEnd === 'number' ? slotEnd : resolveTimeToOperationalMinutes(slotEnd, settings);
  const activeReservations = getReservationsByDate(date)
    .filter((reservation) => reservation.id !== ignoreReservationId)
    .filter((reservation) => !isReservationClosedStatus(reservation.status))
    .filter((reservation) => {
      const interval = getReservationIntervalForSettings(reservation.time, settings.reservationDurationMinutes, settings);
      return intervalsOverlap(interval.startMinutes, interval.endMinutes, slotStartMinutes, slotEndMinutes);
    });

  const base = activeReservations.reduce((sum, reservation) => sum + Number(reservation.partySize), 0);
  if (extraReservation) {
    const extraInterval = getReservationIntervalForSettings(extraReservation.time, settings.reservationDurationMinutes, settings);
    if (intervalsOverlap(extraInterval.startMinutes, extraInterval.endMinutes, slotStartMinutes, slotEndMinutes)) {
      return base + Number(extraReservation.partySize);
    }
  }
  return base;
}

function computeImpactForSettings(date, time, partySize, reservationId, settings) {
  const tempReservation = { time, partySize };
  const tempInterval = getReservationIntervalForSettings(time, settings.reservationDurationMinutes, settings);
  const impactedSlots = buildDaySlotsForSettings(date, settings)
    .filter((slot) => intervalsOverlap(tempInterval.startMinutes, tempInterval.endMinutes, slot.startMinutes, slot.endMinutes));
  const peaks = impactedSlots.map((slot) => calculateCapacityForSlotForSettings(date, slot.startMinutes, slot.endMinutes, settings, reservationId, tempReservation));
  const peakUsage = peaks.length ? Math.max(...peaks) : Number(partySize);
  const percentUsage = Math.round((peakUsage / settings.capacityTotal) * 100);
  const level = getCapacityLevel(percentUsage);
  const text = percentUsage >= 100
    ? `A reserva ultrapassa a capacidade simultânea e exigirá decisão manual da equipe.`
    : percentUsage >= 85
      ? `A reserva deixa a operação em faixa crítica. Vale atenção ao atendimento.`
      : `A reserva cabe dentro da capacidade atual da casa.`;
  return { peakUsage, level, text, endTime: formatOperationalTime(tempInterval.endMinutes), endMinutes: tempInterval.endMinutes };
}

function getBlockIntervalForSettings(block, settings) {
  const startMinutes = resolveTimeToOperationalMinutes(block.startTime, settings);
  let endMinutes = resolveTimeToOperationalMinutes(block.endTime, settings);
  if (endMinutes <= startMinutes) endMinutes += DAY_MINUTES;
  return { startMinutes, endMinutes };
}

function getReservationBlockConflictForSettings(date, time, settings, reservationId = null, partySize = 1) {
  if (reservationId) {
    const reservation = state.reservations.find((item) => item.id === reservationId);
    if (reservation && ['cancelada', 'no-show'].includes(reservation.status)) return null;
  }
  const fullDayBlock = getFullDayBlockFromSettings(date, settings);
  if (fullDayBlock) {
    return {
      block: fullDayBlock,
      message: `${fullDayBlock.name}: ${fullDayBlock.notes || 'a casa está fechada para reservas nesta data.'}`,
    };
  }
  const reservationInterval = getReservationIntervalForSettings(time, settings.reservationDurationMinutes, settings);
  const partialBlock = getPartialBlocksForDateFromSettings(date, settings).find((block) => {
    const blockInterval = getBlockIntervalForSettings(block, settings);
    return intervalsOverlap(reservationInterval.startMinutes, reservationInterval.endMinutes, blockInterval.startMinutes, blockInterval.endMinutes);
  });
  if (partialBlock) {
    return {
      block: partialBlock,
      message: `${partialBlock.name}: a reserva entre ${formatOperationalTime(reservationInterval.startMinutes)} e ${formatOperationalTime(reservationInterval.endMinutes)} entra na faixa bloqueada ${formatOperationalTime(getBlockIntervalForSettings(partialBlock, settings).startMinutes)}–${formatOperationalTime(getBlockIntervalForSettings(partialBlock, settings).endMinutes)}${partialBlock.notes ? ` (${partialBlock.notes})` : ''}.`,
    };
  }
  return null;
}

function getReservationOperationalIssuesForSettings(reservation, settings, { ignoreReservationId = reservation?.id || null, includeCapacity = true } = {}) {
  if (!reservation) return [];
  if (isReservationClosedStatus(reservation.status)) return [];
  const issues = [];
  const { openingMinutes, closingMinutes, lastReservationMinutes } = getOperationWindowForSettings(settings);
  const interval = getReservationIntervalForSettings(reservation.time, settings.reservationDurationMinutes, settings);
  if (!isWorkingDayForSettings(reservation.date, settings)) {
    issues.push({
      key: `working_day:${reservation.date}`,
      type: 'working_day',
      field: 'reservationDate',
      message: 'A data selecionada não está marcada como dia de funcionamento.',
      shortLabel: 'dia fechado',
    });
  }
  if (interval.startMinutes < openingMinutes) {
    issues.push({
      key: `opening:${reservation.date}:${reservation.time}`,
      type: 'opening',
      field: 'reservationTime',
      message: `A reserva começa antes da abertura (${settings.openingTime}).`,
      shortLabel: 'antes da abertura',
    });
  }
  if (interval.startMinutes > lastReservationMinutes) {
    issues.push({
      key: `lastReservation:${reservation.date}:${reservation.time}`,
      type: 'lastReservation',
      field: 'reservationTime',
      message: `A reserva começa depois do último horário permitido (${settings.lastReservationTime}).`,
      shortLabel: 'após último horário',
    });
  }
  if (interval.endMinutes > closingMinutes) {
    issues.push({
      key: `closing:${reservation.date}:${interval.endMinutes}`,
      type: 'closing',
      field: 'reservationTime',
      message: `A reserva termina às ${formatOperationalTime(interval.endMinutes)}, após o fechamento configurado (${formatOperationalTime(closingMinutes)}).`,
      shortLabel: 'após fechamento',
    });
  }
  const blockConflict = getReservationBlockConflictForSettings(reservation.date, reservation.time, settings, ignoreReservationId, Number(reservation.partySize));
  if (blockConflict) {
    issues.push({
      key: `block:${blockConflict.block.id}`,
      type: 'block',
      field: blockConflict.block.type === 'full_day' ? 'reservationDate' : 'reservationTime',
      message: blockConflict.message,
      shortLabel: blockConflict.block.name,
      block: blockConflict.block,
    });
  }
  if (includeCapacity) {
    const impact = computeImpactForSettings(reservation.date, reservation.time, Number(reservation.partySize), ignoreReservationId, settings);
    if (impact.peakUsage > settings.capacityTotal) {
      issues.push({
        key: `capacity:${reservation.date}:${reservation.time}:${settings.capacityTotal}`,
        type: 'capacity',
        field: 'partySize',
        message: `A faixa desta reserva ultrapassa a capacidade configurada (${impact.peakUsage}/${settings.capacityTotal}).`,
        shortLabel: 'capacidade excedida',
        peakUsage: impact.peakUsage,
      });
    }
  }
  return issues;
}

function sameReservationSchedule(existingReservation, draftReservation) {
  if (!existingReservation || !draftReservation) return false;
  return existingReservation.date === draftReservation.date
    && existingReservation.time === draftReservation.time
    && Number(existingReservation.partySize) === Number(draftReservation.partySize);
}

function getReservationOperationalConflictsByDate(date, settings = state.settings) {
  return getReservationsByDate(date)
    .filter((reservation) => !isReservationClosedStatus(reservation.status))
    .map((reservation) => ({ reservation, issues: getReservationOperationalIssuesForSettings(reservation, settings) }))
    .filter((entry) => entry.issues.length)
    .sort((a, b) => compareReservations(a.reservation, b.reservation));
}

function buildReservationStartOptionsForSettings(date, settings, { baseTime = '' } = {}) {
  if (!date || !isWorkingDayForSettings(date, settings) || getFullDayBlockFromSettings(date, settings)) return [];
  const { openingMinutes, lastReservationMinutes } = getOperationWindowForSettings(settings);
  const interval = Math.max(15, Number(settings.slotIntervalMinutes) || 0);
  let startMinutes = openingMinutes;
  if (baseTime) {
    let baseMinutes = resolveTimeToOperationalMinutes(baseTime, settings);
    baseMinutes = roundMinutesUpToInterval(baseMinutes, interval);
    startMinutes = Math.max(openingMinutes, baseMinutes);
  }
  const options = [];
  for (let current = startMinutes; current <= lastReservationMinutes; current += interval) {
    const time = formatMinutesToClock(current);
    if (getReservationBlockConflictForSettings(date, time, settings, null, 1)) continue;
    const impact = computeImpactForSettings(date, time, 1, null, settings);
    const severity = impact.peakUsage > settings.capacityTotal ? 3 : impact.level === 'danger' ? 2 : impact.level === 'warn' ? 1 : 0;
    options.push({ date, time, severity, peakUsage: impact.peakUsage, relativeStartMinutes: current });
  }
  return options.sort((a, b) => a.severity - b.severity || a.peakUsage - b.peakUsage || a.relativeStartMinutes - b.relativeStartMinutes);
}

function getSuggestedReservationDateTime({ baseDate = state.selectedDate, preferCurrentTime = false } = {}) {
  let probeDate = new Date(`${baseDate}T00:00:00`);
  if (Number.isNaN(probeDate.getTime())) {
    probeDate = new Date();
  }

  for (let i = 0; i < 30; i += 1) {
    const candidateDate = new Date(probeDate);
    candidateDate.setDate(probeDate.getDate() + i);
    const dateString = formatDateInput(candidateDate);
    const baseTime = i === 0 && preferCurrentTime ? new Date().toTimeString().slice(0, 5) : '';
    const options = buildReservationStartOptionsForSettings(dateString, state.settings, { baseTime });
    if (options.length) {
      return { date: dateString, time: options[0].time };
    }
  }

  const nextDate = getNextWorkingDateString(probeDate);
  return { date: nextDate, time: state.settings.openingTime };
}

function buildDaySlots(date) {
  return buildDaySlotsForSettings(date, state.settings);
}

function calculateCapacityForSlot(date, slotStart, slotEnd, ignoreReservationId = null, extraReservation = null) {
  return calculateCapacityForSlotForSettings(date, slotStart, slotEnd, state.settings, ignoreReservationId, extraReservation);
}

function computeImpact(date, time, partySize, reservationId) {
  return computeImpactForSettings(date, time, partySize, reservationId, state.settings);
}

function getReservationSaveConfirmation(impact) {
  const details = [
    `<div class="customer-meta">`,
    `<span class="badge ${badgeClass(impact.level)}">${impact.peakUsage}/${state.settings.capacityTotal} pessoas no pico</span>`,
    `<span class="badge badge-neutral">até ${escapeHtml(formatStoredTimeForDisplay(impact.endTime))}</span>`,
  ];

  const closingOverflow = Number(impact.endMinutes || 0) > getOperationWindowForSettings(state.settings).closingMinutes;
  if (closingOverflow) {
    details.push('<span class="badge badge-warn">termina após o fechamento</span>');
  }
  details.push('</div>');

  const detail = details.join('');
  if (impact.peakUsage > state.settings.capacityTotal) {
    return {
      title: 'Capacidade simultânea ultrapassada',
      message: 'Essa reserva excede o limite configurado da casa. Salvar mesmo assim deixa o risco registrado e depende de decisão consciente da equipe.',
      detail,
      confirmLabel: 'Salvar mesmo assim',
      tone: 'danger',
    };
  }
  if (impact.level === 'warn' || closingOverflow) {
    return {
      title: closingOverflow ? 'Reserva termina após o fechamento' : 'Faixa crítica de operação',
      message: closingOverflow
        ? 'O atendimento desta reserva ultrapassa o horário de fechamento cadastrado. Confirme apenas se a operação realmente comporta esse encerramento tardio.'
        : 'Essa reserva leva a operação para uma faixa crítica. Ainda é possível salvar, mas a equipe precisa aceitar o risco.',
      detail,
      confirmLabel: 'Entendi, salvar',
      tone: 'warn',
    };
  }
  return null;
}

function sanitizeSpecialBlocks(blocks) {
  if (!Array.isArray(blocks)) return [];
  return blocks
    .filter((block) => block && block.name && block.startDate)
    .map((block) => ({
      id: Number(block.id) || Date.now() + Math.floor(Math.random() * 1000),
      name: String(block.name).trim(),
      type: block.type === 'time_range' ? 'time_range' : 'full_day',
      startDate: String(block.startDate),
      endDate: String(block.endDate || block.startDate),
      startTime: block.type === 'time_range' ? String(block.startTime || '') : '',
      endTime: block.type === 'time_range' ? String(block.endTime || '') : '',
      notes: String(block.notes || '').trim(),
    }))
    .filter((block) => !validateSpecialBlock(block))
    .sort(compareSpecialBlocks);
}

function validateSpecialBlock(block) {
  if (!block.name) return 'Informe um nome para o bloqueio.';
  if (!block.startDate) return 'Informe a data inicial do bloqueio.';
  if (block.endDate && block.endDate < block.startDate) return 'A data final não pode ser anterior à data inicial.';
  if (block.type === 'time_range') {
    if (!block.startTime || !block.endTime) return 'Bloqueios por faixa exigem hora inicial e final.';
    if (timeToMinutes(block.endTime) === timeToMinutes(block.startTime)) return 'A hora final do bloqueio precisa ser diferente da hora inicial.';
  }
  return '';
}

function reservationConflictsWithBlock(reservation, block) {
  if (!reservation || !block) return false;
  if (!isDateWithinRange(reservation.date, block.startDate, block.endDate)) return false;
  if (block.type === 'full_day') return true;
  const reservationInterval = getReservationIntervalForSettings(reservation.time, state.settings.reservationDurationMinutes, state.settings);
  const blockInterval = getBlockIntervalForSettings(block, state.settings);
  return intervalsOverlap(reservationInterval.startMinutes, reservationInterval.endMinutes, blockInterval.startMinutes, blockInterval.endMinutes);
}

function getReservationsAffectedByBlock(block, { activeOnly = true, excludeReservationStatuses = ['cancelada', 'concluída', 'no-show'] } = {}) {
  return state.reservations
    .filter((reservation) => {
      if (activeOnly && excludeReservationStatuses.includes(reservation.status)) return false;
      return reservationConflictsWithBlock(reservation, block);
    })
    .sort(compareReservations);
}

function makeAffectedReservationsMarkup(reservations) {
  if (!reservations.length) {
    return emptyState('Nenhuma reserva afetada.', 'Não existem reservas ativas em conflito com este bloqueio.');
  }
  return reservations.map((reservation) => {
    const customer = findCustomer(reservation.customerId);
    return `
      <article class="list-item">
        <div class="list-item-head">
          <strong>${escapeHtml(customer?.name || 'Cliente')}</strong>
          <span class="badge badge-danger">${escapeHtml(reservation.status)}</span>
        </div>
        <p>${escapeHtml(formatShortDate(reservation.date))} · ${escapeHtml(formatStoredTimeForDisplay(reservation.time))} às ${escapeHtml(formatStoredTimeForDisplay(reservation.endTime))} · ${reservation.partySize} pessoas</p>
        <p>${escapeHtml(formatPhone(customer?.phone) || 'Sem telefone')} ${customer?.email ? `· ${escapeHtml(customer.email)}` : ''}</p>
        <div class="inline-actions">
          <button type="button" class="btn btn-ghost small-btn" data-select-date="${reservation.date}" data-go-view="agenda">Abrir agenda</button>
          <button type="button" class="btn btn-secondary small-btn" data-action="edit" data-id="${reservation.id}">Editar reserva</button>
        </div>
      </article>
    `;
  }).join('');
}

function formatWorkingDaysList(workingDays) {
  return DAYS
    .filter((day) => workingDays.includes(day.value))
    .map((day) => day.label)
    .join(', ');
}

function getSettingsDifferences(previousSettings, nextSettings) {
  const differences = [];
  const pushDiff = (key, label, before, after) => {
    if (before === after) return;
    differences.push({ key, label, before, after });
  };
  pushDiff('capacityTotal', 'Capacidade total', String(previousSettings.capacityTotal), String(nextSettings.capacityTotal));
  pushDiff('slotIntervalMinutes', 'Intervalo da agenda', `${previousSettings.slotIntervalMinutes} min`, `${nextSettings.slotIntervalMinutes} min`);
  pushDiff('reservationDurationMinutes', 'Duração padrão da reserva', `${previousSettings.reservationDurationMinutes} min`, `${nextSettings.reservationDurationMinutes} min`);
  pushDiff('lateToleranceMinutes', 'Tolerância de atraso', `${previousSettings.lateToleranceMinutes} min`, `${nextSettings.lateToleranceMinutes} min`);
  pushDiff('openingTime', 'Abertura', previousSettings.openingTime, nextSettings.openingTime);
  pushDiff('closingTime', 'Fechamento', previousSettings.closingTime, nextSettings.closingTime);
  pushDiff('lastReservationTime', 'Último horário de reserva', previousSettings.lastReservationTime, nextSettings.lastReservationTime);
  pushDiff('workingDays', 'Dias de funcionamento', formatWorkingDaysList(previousSettings.workingDays), formatWorkingDaysList(nextSettings.workingDays));
  pushDiff('reservationSources', 'Origens de reserva', previousSettings.reservationSources.join(', '), nextSettings.reservationSources.join(', '));
  return differences;
}

function getFutureOperationalReservations(reservations = state.reservations) {
  const today = formatDateInput(new Date());
  return reservations
    .filter((reservation) => !isReservationClosedStatus(reservation.status))
    .filter((reservation) => reservation.date >= today)
    .sort(compareReservations);
}

function getReservationsAffectedBySettingsChange(previousSettings, nextSettings, reservations = state.reservations) {
  return getFutureOperationalReservations(reservations)
    .map((reservation) => {
      const previousIssues = getReservationOperationalIssuesForSettings(reservation, previousSettings);
      const nextIssues = getReservationOperationalIssuesForSettings(reservation, nextSettings);
      const previousKeys = new Set(previousIssues.map((issue) => issue.key));
      const newIssues = nextIssues.filter((issue) => !previousKeys.has(issue.key));
      return newIssues.length ? { reservation, reasons: newIssues } : null;
    })
    .filter(Boolean);
}

function makeAffectedReservationConflictMarkup(entries) {
  if (!entries.length) {
    return emptyState('Nenhuma reserva afetada.', 'Não existem reservas futuras em conflito com esta alteração.');
  }
  return entries.map(({ reservation, reasons }) => {
    const customer = findCustomer(reservation.customerId);
    const reasonText = reasons.map((reason) => reason.shortLabel || reason.message).join(' · ');
    return `
      <article class="list-item">
        <div class="list-item-head">
          <strong>${escapeHtml(customer?.name || 'Cliente')}</strong>
          <span class="badge badge-danger">${reasons.length} conflito(s)</span>
        </div>
        <p>${escapeHtml(formatShortDate(reservation.date))} · ${escapeHtml(formatStoredTimeForDisplay(reservation.time))} · ${reservation.partySize} pessoas</p>
        <p>${escapeHtml(reasonText)}</p>
        <div class="inline-actions">
          <button type="button" class="btn btn-ghost small-btn" data-select-date="${reservation.date}" data-go-view="agenda">Abrir agenda</button>
          <button type="button" class="btn btn-secondary small-btn" data-action="edit" data-id="${reservation.id}">Editar reserva</button>
        </div>
      </article>
    `;
  }).join('');
}

function buildSettingsConflictConfirmation(previousSettings, nextSettings, impactedReservations) {
  if (!impactedReservations.length) return null;
  const differences = getSettingsDifferences(previousSettings, nextSettings);
  const changesMarkup = differences.length
    ? `<article class="list-item"><div class="list-item-head"><strong>Alterações propostas</strong><span class="badge badge-warn">${differences.length}</span></div><p>${escapeHtml(differences.map((diff) => `${diff.label}: ${diff.before} → ${diff.after}`).join(' · '))}</p></article>`
    : '';
  return {
    title: 'Configuração afeta reservas existentes',
    message: `As mudanças propostas entram em conflito com ${impactedReservations.length} reserva(s) futura(s) já cadastrada(s).`,
    detail: `
      <div class="stack-list">
        ${changesMarkup}
        ${makeAffectedReservationConflictMarkup(impactedReservations.slice(0, 6))}
        ${impactedReservations.length > 6 ? `<article class="list-item"><p>+ ${impactedReservations.length - 6} reserva(s) adicional(is) afetada(s).</p></article>` : ''}
      </div>
    `,
    confirmLabel: 'Salvar mesmo assim',
    tone: 'danger',
  };
}

function buildSettingsChangeLogDescription(differences, impactedReservations) {
  const changesText = differences.length
    ? differences.map((diff) => `${diff.label}: ${diff.before} → ${diff.after}`).join(' | ')
    : 'sem alterações detectadas';
  const impactedText = impactedReservations.length ? ` | Reservas impactadas: ${impactedReservations.length}` : '';
  return `${changesText}${impactedText}`;
}

async function writeOperationalLog(actionLabel, description) {
  await writeLog({ reservationId: null, actionLabel, description });
}

function compareSpecialBlocks(a, b) {
  const dateCompare = a.startDate.localeCompare(b.startDate);
  if (dateCompare !== 0) return dateCompare;
  return (a.startTime || '00:00').localeCompare(b.startTime || '00:00');
}

function isDateWithinRange(date, startDate, endDate) {
  return date >= startDate && date <= endDate;
}

function getBlocksForDate(date) {
  return sanitizeSpecialBlocks(state.settings.specialBlocks).filter((block) => isDateWithinRange(date, block.startDate, block.endDate));
}

function getFullDayBlock(date) {
  return getBlocksForDate(date).find((block) => block.type === 'full_day') || null;
}

function getPartialBlocksForDate(date) {
  return getBlocksForDate(date).filter((block) => block.type === 'time_range');
}

function getSlotBlock(date, slotStart, slotEnd) {
  if (getFullDayBlock(date)) return getFullDayBlock(date);
  const slotStartMinutes = typeof slotStart === 'number' ? slotStart : resolveTimeToOperationalMinutes(slotStart, state.settings);
  const slotEndMinutes = typeof slotEnd === 'number' ? slotEnd : resolveTimeToOperationalMinutes(slotEnd, state.settings);
  return getPartialBlocksForDate(date).find((block) => {
    const blockInterval = getBlockIntervalForSettings(block, state.settings);
    return intervalsOverlap(blockInterval.startMinutes, blockInterval.endMinutes, slotStartMinutes, slotEndMinutes);
  }) || null;
}

function getReservationBlockConflict(date, time, reservationId = null, partySize = 1) {
  return getReservationBlockConflictForSettings(date, time, state.settings, reservationId, partySize);
}

function formatBlockDateLabel(block) {
  const datePart = block.startDate === block.endDate
    ? formatShortDate(block.startDate)
    : `${formatShortDate(block.startDate)} até ${formatShortDate(block.endDate)}`;
  return `${datePart} · ${formatBlockSchedule(block)}`;
}

function formatBlockSchedule(block) {
  if (block.type === 'full_day') return 'dia inteiro';
  const interval = getBlockIntervalForSettings(block, state.settings);
  return `${formatOperationalTime(interval.startMinutes)} às ${formatOperationalTime(interval.endMinutes)}`;
}

function computeDayMetrics(reservations, date) {
  return {
    totalPeople: reservations.reduce((sum, reservation) => sum + Number(reservation.partySize), 0),
    confirmed: reservations.filter((reservation) => ['confirmada', 'solicitada'].includes(reservation.status)).length,
    awaiting: reservations.filter((reservation) => reservation.status === 'aguardando chegada').length,
    onSite: reservations.filter((reservation) => reservation.status === 'no local').length,
    completed: reservations.filter((reservation) => reservation.status === 'concluída').length,
    canceled: reservations.filter((reservation) => reservation.status === 'cancelada').length,
    noShow: reservations.filter((reservation) => reservation.status === 'no-show').length,
  };
}

function getReservationStartDateTime(reservation, settings = state.settings) {
  return combineDateAndTime(reservation.date, reservation.time, settings);
}

function getReservationEndDateTime(reservation, settings = state.settings) {
  const base = new Date(`${reservation.date}T00:00:00`);
  const interval = getReservationIntervalForSettings(reservation.time, settings.reservationDurationMinutes, settings);
  return new Date(base.getTime() + interval.endMinutes * 60000);
}

function compareReservations(a, b) {
  return getReservationStartDateTime(a) - getReservationStartDateTime(b);
}

function findCustomer(id) {
  return state.customers.find((customer) => customer.id === id);
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function validateSettings(settings) {
  if (!Number.isFinite(settings.capacityTotal) || settings.capacityTotal < 1) return 'A capacidade total precisa ser maior que zero.';
  if (!Number.isFinite(settings.slotIntervalMinutes) || settings.slotIntervalMinutes < 15) return 'O intervalo da agenda precisa ser de pelo menos 15 minutos.';
  if (!Number.isFinite(settings.reservationDurationMinutes) || settings.reservationDurationMinutes < 30) return 'A duração da reserva precisa ser de pelo menos 30 minutos.';
  if (!Array.isArray(settings.workingDays) || !settings.workingDays.length) return 'Selecione ao menos um dia de funcionamento.';
  if (!settings.openingTime || !settings.closingTime || !settings.lastReservationTime) return 'Preencha abertura, fechamento e último horário de reserva.';
  const { openingMinutes, closingMinutes, lastReservationMinutes } = getOperationWindowForSettings(settings);
  if (closingMinutes === openingMinutes) return 'A abertura e o fechamento não podem ser iguais.';
  if (lastReservationMinutes < openingMinutes) return 'O último horário não pode ficar antes da abertura operacional.';
  if (lastReservationMinutes > closingMinutes) return 'O último horário de reserva não pode ultrapassar o fechamento.';
  return '';
}

function makeStatCard(label, value, text) {
  return `
    <article class="stat-card">
      <p class="eyebrow">${escapeHtml(String(label))}</p>
      <strong>${escapeHtml(String(value))}</strong>
      <p>${escapeHtml(String(text))}</p>
    </article>
  `;
}

function makeReservationListItem(reservation) {
  const customer = findCustomer(reservation.customerId);
  return `
    <article class="list-item">
      <div class="list-item-head">
        <strong>${escapeHtml(formatShortDate(reservation.date))} · ${escapeHtml(formatStoredTimeForDisplay(reservation.time))} · ${escapeHtml(customer?.name || 'Cliente')}</strong>
        <span class="badge ${statusStyles[reservation.status] || 'badge-neutral'}">${escapeHtml(reservation.status)}</span>
      </div>
      <p>${reservation.partySize} pessoas · ${escapeHtml(formatPhone(customer?.phone) || 'Sem telefone')} · ${escapeHtml(reservation.source)}</p>
      <p>${escapeHtml(reservation.notes || 'Sem observação.')}</p>
    </article>
  `;
}

function badgeClass(level) {
  if (level === 'danger') return 'badge-danger';
  if (level === 'warn') return 'badge-warn';
  if (level === 'safe') return 'badge-safe';
  return 'badge-neutral';
}

function getCapacityLevel(percent) {
  if (percent >= 100) return 'danger';
  if (percent >= 85) return 'warn';
  return 'safe';
}

function capacityMessage(level, usage) {
  if (level === 'danger') return 'Acima da capacidade. Só aceite com decisão consciente da equipe.';
  if (level === 'warn') return 'Faixa crítica. Atendimento pode sobrecarregar.';
  return usage ? 'Faixa saudável para a operação.' : 'Sem movimento previsto nesta faixa.';
}

function emptyState(title, text) {
  return `<div class="empty-state"><strong>${escapeHtml(title)}</strong><p>${escapeHtml(text)}</p></div>`;
}

// utilitários compartilhados extraídos para js/core-utils.js

function showInlineNotice(container, { title, message, type = 'info', list = [] }) {
  if (!container) return;
  container.innerHTML = `
    <div class="inline-notice notice-${escapeHtml(type)}" role="status">
      <strong>${escapeHtml(title)}</strong>
      ${message ? `<p>${escapeHtml(message)}</p>` : ''}
      ${Array.isArray(list) && list.length ? `<ul>${list.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>` : ''}
    </div>
  `;
}

function getReservationFieldWrapper(fieldName) {
  return el?.reservationForm?.querySelector(`[data-field="${fieldName}"]`) || null;
}

function clearReservationFieldError(fieldName) {
  const wrapper = getReservationFieldWrapper(fieldName);
  if (!wrapper) return;
  wrapper.classList.remove('has-error');
  const help = wrapper.querySelector(`[data-field-error="${fieldName}"]`);
  if (help) {
    help.textContent = '';
    help.hidden = true;
  }
}

function clearReservationFieldErrors() {
  if (!el?.reservationForm) return;
  Object.keys(reservationFieldLabels).forEach((fieldName) => clearReservationFieldError(fieldName));
  el.reservationForm.elements.reservationDate?.removeAttribute('data-non-working');
}

function setReservationFieldError(fieldName, message) {
  const wrapper = getReservationFieldWrapper(fieldName);
  if (!wrapper) return;
  wrapper.classList.add('has-error');
  const help = wrapper.querySelector(`[data-field-error="${fieldName}"]`);
  if (help) {
    help.textContent = message;
    help.hidden = false;
  }
}

function applyReservationValidationErrors(errors) {
  clearReservationFieldErrors();
  if (!Array.isArray(errors) || !errors.length) return;
  const uniqueErrors = [];
  const seen = new Set();
  errors.forEach((error) => {
    if (!error?.field || !error?.message) return;
    const key = `${error.field}:${error.message}`;
    if (seen.has(key)) return;
    seen.add(key);
    uniqueErrors.push(error);
    setReservationFieldError(error.field, error.message);
  });
  const summaryList = uniqueErrors.map((error) => `${reservationFieldLabels[error.field] || error.field}: ${error.message}`);
  showReservationMessage({
    title: uniqueErrors.length === 1 ? 'Revise o campo destacado' : 'Revise os campos destacados',
    message: uniqueErrors.length === 1
      ? 'O sistema marcou em vermelho exatamente o campo que precisa de ajuste para salvar a reserva.'
      : 'O sistema marcou em vermelho os campos que precisam de ajuste antes de salvar a reserva.',
    type: 'error',
    list: summaryList,
  });
  const firstField = uniqueErrors[0]?.field;
  if (firstField && el.reservationForm.elements[firstField]) {
    el.reservationForm.elements[firstField].focus();
  }
}

function validateReservationForm({ reservationDate, reservationTime, partySize, reservationId, customerName, customerPhone, customerEmail, customerBirthday, walkIn, source, status }) {
  const errors = [];
  const addError = (field, message) => errors.push({ field, message });

  if (!customerName) addError('customerName', 'Informe o nome do cliente.');
  if (!walkIn && !customerPhone) {
    addError('customerPhone', 'Informe o telefone com DDD para contato.');
  } else if (customerPhone && !isValidPhone(customerPhone)) {
    addError('customerPhone', 'Use apenas números, com DDD + telefone (10 ou 11 dígitos).');
  }
  if (customerEmail && !isValidEmail(customerEmail)) addError('customerEmail', 'Revise o e-mail informado. Ex.: nome@dominio.com.');
  if (customerBirthday && !/^\d{4}-\d{2}-\d{2}$/.test(customerBirthday)) addError('customerBirthday', 'Escolha uma data de aniversário válida.');
  if (!reservationDate || !/^\d{4}-\d{2}-\d{2}$/.test(reservationDate)) addError('reservationDate', 'Escolha uma data válida.');
  if (!reservationTime || !/^\d{2}:\d{2}$/.test(reservationTime)) addError('reservationTime', 'Escolha um horário válido.');
  if (!source) addError('source', 'Selecione a origem da reserva.');
  if (!status) addError('status', 'Selecione um status para a reserva.');
  if (!partySize || partySize < 1) addError('partySize', 'Informe pelo menos 1 pessoa.');

  const existingReservation = reservationId ? state.reservations.find((item) => item.id === reservationId) : null;
  const preservingSchedule = existingReservation && sameReservationSchedule(existingReservation, {
    date: reservationDate,
    time: reservationTime,
    partySize,
  });

  if (!preservingSchedule) {
    const operationalIssues = getReservationOperationalIssuesForSettings({
      id: reservationId || null,
      date: reservationDate,
      time: reservationTime,
      partySize,
      status: status || existingReservation?.status || 'confirmada',
    }, state.settings, {
      ignoreReservationId: reservationId || null,
      includeCapacity: false,
    });
    operationalIssues.forEach((issue) => addError(issue.field, issue.message));
  }

  return errors;
}

function handleReservationPersistenceError(error) {
  const message = String(error?.message || '');
  let list = ['Tente novamente após revisar os campos destacados.', 'Se o problema continuar, exporte um backup antes de atualizar a base.'];
  if (/quota/i.test(message) || error?.name === 'QuotaExceededError') {
    list = ['O armazenamento local do navegador parece cheio.', 'Exporte um backup, limpe dados antigos e tente novamente.'];
  }
  const debugDetail = formatDebugError(error);
  if (debugDetail) {
    list.push(`Detalhe técnico: ${debugDetail}`);
  }
  showReservationMessage({
    title: 'Não foi possível salvar a reserva',
    message: 'A gravação encontrou um erro interno. Os campos destacados em vermelho mostram o que precisa ser corrigido ou conferido.',
    type: 'error',
    list,
  });
}

function clearReservationMessage() {
  if (el?.reservationModalMessage) el.reservationModalMessage.innerHTML = '';
}

function showReservationMessage(payload) {
  showInlineNotice(el.reservationModalMessage, payload);
}

function toast(input, type = 'info') {
  const payload = typeof input === 'string'
    ? { title: input, message: '', type }
    : { ...input, type: input?.type || type };
  const node = document.createElement('div');
  node.className = `toast toast-${payload.type}`;
  node.setAttribute('role', payload.type === 'error' ? 'alert' : 'status');
  node.innerHTML = `
    <div class="toast-inner">
      <div class="toast-body">
        <strong>${escapeHtml(payload.title || '')}</strong>
        ${payload.message ? `<p>${escapeHtml(payload.message)}</p>` : ''}
      </div>
      <button type="button" class="toast-close" aria-label="Fechar notificação">×</button>
    </div>
  `;
  node.querySelector('.toast-close').addEventListener('click', () => node.remove());
  const stack = el.toastStack || document.body;
  stack.appendChild(node);
  const timer = setTimeout(() => node.remove(), 4200);
  node.querySelector('.toast-close').addEventListener('click', () => clearTimeout(timer));
}

async function exportBackup() {
  const payload = await createBackupPayload();
  downloadBackupPayload(payload, `central-reservas-backup-${state.selectedDate}.json`);
}

async function importBackup(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const payload = JSON.parse(text);
    const validationError = validateBackupPayload(payload);
    if (validationError) {
      throw new Error(validationError);
    }
    const proceed = await askConfirm({
      title: 'Importar backup e substituir dados atuais',
      message: 'Os dados atuais da operação local serão substituídos pelo arquivo importado. Um backup automático do estado atual será exportado antes da troca.',
      detail: `<div class="customer-meta"><span class="badge badge-neutral">${payload.customers.length} clientes</span><span class="badge badge-neutral">${payload.reservations.length} reservas</span><span class="badge badge-neutral">versão ${escapeHtml(payload.version || 'desconhecida')}</span></div>`,
      confirmLabel: 'Importar e substituir',
      tone: 'danger',
    });
    if (!proceed) return;
    const preImportBackup = await createBackupPayload();
    downloadBackupPayload(preImportBackup, `central-reservas-backup-pre-import-${formatFileTimestamp(new Date())}.json`);
    await db.bulkReplace(payload);
    await loadState();
    renderAll();
    toast('Backup importado com sucesso. O estado anterior foi exportado automaticamente.', 'success');
  } catch (error) {
    console.error(error);
    toast({ title: 'Falha ao importar backup', message: error?.message || 'O arquivo não está no formato esperado.' }, 'error');
  } finally {
    event.target.value = '';
  }
}

async function createBackupPayload() {
  return {
    settings: await db.getAll('settings'),
    customers: await db.getAll('customers'),
    reservations: await db.getAll('reservations'),
    logs: await db.getAll('logs'),
    users: await db.getAll('users'),
    exportedAt: new Date().toISOString(),
    version: 2,
  };
}

function downloadBackupPayload(payload, filename) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  if (typeof a.click === 'function') a.click();
  URL.revokeObjectURL(url);
}

function formatFileTimestamp(date) {
  return date.toISOString().replace(/[:.]/g, '-');
}

function validateBackupPayload(payload) {
  if (!payload || typeof payload !== 'object') {
    return 'Backup inválido: o arquivo não contém um objeto JSON válido.';
  }
  const requiredStores = ['settings', 'customers', 'reservations', 'logs', 'users'];
  const invalidStore = requiredStores.find((store) => !Array.isArray(payload?.[store]));
  if (invalidStore) {
    return `Backup inválido: bloco ${invalidStore} ausente ou malformado.`;
  }

  const invalidSetting = payload.settings.find((item) => !item || typeof item.key !== 'string');
  if (invalidSetting) return 'Backup inválido: existe configuração sem chave válida.';
  const settingsObj = payload.settings.reduce((acc, item) => {
    acc[item.key] = item.value;
    return acc;
  }, {});
  const mergedSettings = {
    ...DEFAULT_SETTINGS,
    ...settingsObj,
    specialBlocks: sanitizeSpecialBlocks(settingsObj.specialBlocks || []),
  };
  const settingsValidationError = validateSettings(mergedSettings);
  if (settingsValidationError) {
    return `Backup inválido em configurações: ${settingsValidationError}`;
  }

  const customerIds = new Set();
  for (const customer of payload.customers) {
    if (!customer || !Number.isFinite(Number(customer.id)) || Number(customer.id) < 1) return 'Backup inválido: cliente com id ausente ou inválido.';
    if (customerIds.has(Number(customer.id))) return 'Backup inválido: ids de cliente duplicados.';
    customerIds.add(Number(customer.id));
    if (typeof customer.name !== 'string') return 'Backup inválido: cliente com nome malformado.';
    if (customer.phone && !isValidPhone(customer.phone)) return 'Backup inválido: cliente com telefone fora do padrão esperado.';
    if (customer.email && !isValidEmail(customer.email)) return 'Backup inválido: cliente com e-mail inválido.';
    if (customer.birthday && !/^\d{4}-\d{2}-\d{2}$/.test(customer.birthday)) return 'Backup inválido: cliente com aniversário malformado.';
  }

  const reservationIds = new Set();
  const allowedStatuses = new Set(mergedSettings.statuses || DEFAULT_SETTINGS.statuses);
  for (const reservation of payload.reservations) {
    if (!reservation || !Number.isFinite(Number(reservation.id)) || Number(reservation.id) < 1) return 'Backup inválido: reserva com id ausente ou inválido.';
    if (reservationIds.has(Number(reservation.id))) return 'Backup inválido: ids de reserva duplicados.';
    reservationIds.add(Number(reservation.id));
    if (!customerIds.has(Number(reservation.customerId))) return 'Backup inválido: reserva aponta para cliente inexistente.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(reservation.date || ''))) return 'Backup inválido: reserva com data malformada.';
    if (!/^\d{2}:\d{2}$/.test(String(reservation.time || ''))) return 'Backup inválido: reserva com horário malformado.';
    if (!Number.isFinite(Number(reservation.partySize)) || Number(reservation.partySize) < 1) return 'Backup inválido: reserva com quantidade de pessoas inválida.';
    if (typeof reservation.source !== 'string' || !reservation.source.trim()) return 'Backup inválido: reserva com origem malformada.';
    if (!allowedStatuses.has(String(reservation.status || ''))) return 'Backup inválido: reserva com status desconhecido.';
  }

  const logIds = new Set();
  for (const log of payload.logs) {
    if (!log || !Number.isFinite(Number(log.id)) || Number(log.id) < 1) return 'Backup inválido: log com id ausente ou inválido.';
    if (logIds.has(Number(log.id))) return 'Backup inválido: ids de log duplicados.';
    logIds.add(Number(log.id));
    if (!reservationIds.has(Number(log.reservationId))) return 'Backup inválido: log aponta para reserva inexistente.';
    if (typeof log.actionLabel !== 'string' || !log.actionLabel.trim()) return 'Backup inválido: log com ação malformada.';
  }

  const userIds = new Set();
  for (const user of payload.users) {
    if (!user || !Number.isFinite(Number(user.id)) || Number(user.id) < 1) return 'Backup inválido: usuário com id ausente ou inválido.';
    if (userIds.has(Number(user.id))) return 'Backup inválido: ids de usuário duplicados.';
    userIds.add(Number(user.id));
    if (typeof user.name !== 'string' || !user.name.trim()) return 'Backup inválido: usuário com nome malformado.';
  }

  return '';
}

function buildDuplicateReservationConfirmation({ reservationId, reservationDate, reservationTime, partySize, customerName, customerPhone }) {
  const duplicates = findProbableDuplicateReservations({ reservationId, reservationDate, reservationTime, partySize, customerName, customerPhone });
  if (!duplicates.length) return null;
  const detail = duplicates.slice(0, 4).map((reservation) => {
    const customer = findCustomer(reservation.customerId);
    return `<div class="list-item"><strong>${escapeHtml(customer?.name || 'Cliente')}</strong><p>${escapeHtml(reservation.date)} às ${escapeHtml(formatStoredTimeForDisplay(reservation.time))} · ${reservation.partySize} pessoas · ${escapeHtml(reservation.status)}</p></div>`;
  }).join('');
  return {
    title: 'Reserva possivelmente duplicada',
    message: 'Já existe uma reserva muito parecida para este cliente no mesmo dia e horário. Continue apenas se tiver certeza de que não é duplicidade.',
    detail: `<div class="stack-list">${detail}</div>`,
    confirmLabel: 'Salvar mesmo assim',
    tone: 'warn',
  };
}

function findProbableDuplicateReservations({ reservationId, reservationDate, reservationTime, partySize, customerName, customerPhone }) {
  const normalizedPhone = normalizePhone(customerPhone || '');
  const normalizedName = normalizeSearchText(customerName || '');
  return state.reservations.filter((reservation) => {
    if (reservation.id === reservationId) return false;
    if (['cancelada', 'no-show'].includes(reservation.status)) return false;
    if (reservation.date !== reservationDate || reservation.time !== reservationTime) return false;
    if (Number(reservation.partySize) !== Number(partySize)) return false;
    const customer = findCustomer(reservation.customerId);
    const samePhone = normalizedPhone && normalizePhone(customer?.phone || '') === normalizedPhone;
    const sameName = normalizedName && normalizeSearchText(customer?.name || '') === normalizedName;
    return samePhone || sameName;
  });
}

// storage services extraídos para js/core-storage.js
