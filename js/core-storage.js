(function attachStorageServices(global) {
  function getNextNumericId(items) {
    return items.reduce((max, item) => Math.max(max, Number(item?.id) || 0), 0) + 1;
  }

  function getLatestMutationTimestamp(records) {
    return records.reduce((latest, record) => {
      const candidates = [record?.updatedAt, record?.createdAt, record?.checkinAt].filter(Boolean);
      const current = candidates.reduce((acc, value) => {
        const ts = Date.parse(value);
        return Number.isFinite(ts) && ts > acc ? ts : acc;
      }, 0);
      return current > latest ? current : latest;
    }, 0);
  }

  function getStorageModeNotice(reason, mode = global.db?.mode) {
    if (mode !== 'localStorage') return null;
    const fallbackReasons = new Set([
      'fallback_init_error',
      'fallback_runtime_read',
      'fallback_runtime_write',
      'fallback_runtime_import',
      'fallback_runtime_settings',
      'fallback_runtime_transaction',
    ]);
    const isFallback = fallbackReasons.has(reason);
    return {
      type: isFallback ? 'warn' : 'info',
      title: isFallback ? 'Modo compatível ativado' : 'Modo local ativo',
      message: isFallback
        ? 'O navegador não conseguiu manter a base principal e o sistema passou a operar no armazenamento local deste navegador. Exporte um backup com frequência e evite limpar os dados do site.'
        : 'Esta base está operando no armazenamento local deste navegador. Mantenha backups regulares para evitar perda de dados.',
    };
  }

  function localReplaceSettings(settings) {
    const database = getLocalDatabase();
    database.settings = Object.entries(settings).map(([key, value]) => ({ key, value }));
    setLocalDatabase(database);
  }

  function summarizeSnapshot(snapshot) {
    const counts = {
      customers: Array.isArray(snapshot?.customers) ? snapshot.customers.length : 0,
      reservations: Array.isArray(snapshot?.reservations) ? snapshot.reservations.length : 0,
      logs: Array.isArray(snapshot?.logs) ? snapshot.logs.length : 0,
      users: Array.isArray(snapshot?.users) ? snapshot.users.length : 0,
    };
    const total = counts.customers + counts.reservations + counts.logs;
    const latestMutationAt = Math.max(
      getLatestMutationTimestamp(snapshot?.customers || []),
      getLatestMutationTimestamp(snapshot?.reservations || []),
      getLatestMutationTimestamp(snapshot?.logs || []),
      getLatestMutationTimestamp(snapshot?.users || []),
    );
    return { counts, total, latestMutationAt };
  }

  function resolveInitialStorageMode({ preferredMode, indexedDbAvailable, indexedDbSnapshot, localSnapshot }) {
    if (preferredMode === 'localStorage') return { mode: 'localStorage', reason: 'preferencia_persistida_localStorage' };
    if (preferredMode === 'indexedDB' && indexedDbAvailable) return { mode: 'indexedDB', reason: 'preferencia_persistida_indexedDB' };
    if (!indexedDbAvailable) return { mode: 'localStorage', reason: 'indexeddb_indisponivel' };

    const idbMeta = summarizeSnapshot(indexedDbSnapshot);
    const localMeta = summarizeSnapshot(localSnapshot);

    if (localMeta.total > 0 && idbMeta.total === 0) {
      return { mode: 'localStorage', reason: 'dados_locais_existentes_e_indexeddb_vazio' };
    }
    if (idbMeta.total > 0 && localMeta.total === 0) {
      return { mode: 'indexedDB', reason: 'indexeddb_com_dados_e_local_vazio' };
    }
    if (localMeta.total > 0 && idbMeta.total > 0) {
      if (localMeta.latestMutationAt > idbMeta.latestMutationAt) {
        return { mode: 'localStorage', reason: 'localStorage_mais_recente' };
      }
      return { mode: 'indexedDB', reason: 'indexedDB_mais_recente_ou_equivalente' };
    }
    return { mode: 'indexedDB', reason: 'base_vazia_prioriza_indexedDB' };
  }

  function collectLocalSnapshot(reader) {
    return {
      settings: reader('settings'),
      customers: reader('customers'),
      reservations: reader('reservations'),
      logs: reader('logs'),
      users: reader('users'),
    };
  }

  async function collectIndexedDbSnapshot(dbInstance) {
    return {
      settings: await idbGetAll(dbInstance, 'settings'),
      customers: await idbGetAll(dbInstance, 'customers'),
      reservations: await idbGetAll(dbInstance, 'reservations'),
      logs: await idbGetAll(dbInstance, 'logs'),
      users: await idbGetAll(dbInstance, 'users'),
    };
  }

  function getPayloadField(payload, field, fallback = '') {
    return Object.prototype.hasOwnProperty.call(payload || {}, field) ? payload[field] : fallback;
  }

  function findExistingCustomerForPayload(customers, payload) {
    if (payload?.id) {
      return customers.find((customer) => customer.id === payload.id) || null;
    }
    const normalizedPhone = normalizePhone(getPayloadField(payload, 'phone', ''));
    if (!normalizedPhone) return null;
    const phoneMatches = customers.filter((customer) => normalizePhone(customer?.phone || '') === normalizedPhone);
    if (!phoneMatches.length) return null;
    const normalizedName = normalizeSearchText(getPayloadField(payload, 'name', ''));
    if (phoneMatches.length === 1) {
      const onlyMatch = phoneMatches[0];
      const existingName = normalizeSearchText(onlyMatch?.name || '');
      if (normalizedName && existingName && normalizedName !== existingName) return null;
      return onlyMatch;
    }
    if (!normalizedName) return null;
    const exactNameMatches = phoneMatches.filter((customer) => normalizeSearchText(customer?.name || '') === normalizedName);
    return exactNameMatches.length === 1 ? exactNameMatches[0] : null;
  }

  function buildCustomerRecord(existing, payload, now) {
    const name = String(getPayloadField(payload, 'name', existing?.name || '') || '').trim();
    const phone = normalizePhone(String(getPayloadField(payload, 'phone', existing?.phone || '') || '')).slice(0, 11);
    const email = String(getPayloadField(payload, 'email', existing?.email || '') || '').trim();
    const birthday = String(getPayloadField(payload, 'birthday', existing?.birthday || '') || '').trim();
    const notes = String(getPayloadField(payload, 'notes', existing?.notes || '') || '').trim();
    return {
      ...existing,
      ...payload,
      name: name || existing?.name || 'Cliente sem nome',
      phone,
      email,
      birthday,
      notes,
      updatedAt: now,
      createdAt: existing?.createdAt || now,
    };
  }

  function buildReservationRecord(previous, payload, now, currentUserId, reservationDurationMinutes) {
    return {
      ...previous,
      ...payload,
      endTime: addMinutesToTime(payload.time, reservationDurationMinutes),
      checkinAt: payload.status === 'no local' && !previous?.checkinAt ? now : previous?.checkinAt,
      createdBy: previous?.createdBy || currentUserId,
      updatedBy: currentUserId,
      createdAt: previous?.createdAt || now,
      updatedAt: now,
    };
  }

  function buildReservationTransactionRecords({ customers, reservations, logs, customerPayload, reservationPayload, actionType, currentUserId, reservationDurationMinutes }) {
    const now = new Date().toISOString();
    const existingCustomer = findExistingCustomerForPayload(customers, customerPayload);
    const customer = buildCustomerRecord(existingCustomer, customerPayload, now);
    if (!customer.id) customer.id = getNextNumericId(customers);

    const previousReservation = reservationPayload?.id
      ? reservations.find((reservation) => reservation.id === reservationPayload.id)
      : null;
    const reservation = buildReservationRecord(previousReservation, { ...reservationPayload, customerId: customer.id }, now, currentUserId, reservationDurationMinutes);
    if (!reservation.id) reservation.id = getNextNumericId(reservations);

    const log = {
      id: getNextNumericId(logs),
      reservationId: reservation.id,
      actionLabel: actionType === 'created' ? 'Reserva criada' : 'Reserva atualizada',
      description: `${customer.name || 'Cliente'} em ${reservation.date} às ${reservation.time} para ${reservation.partySize} pessoas.`,
      createdAt: now,
    };

    return { customer, reservation, log };
  }

  async function localSaveReservationTransaction(storage, payload) {
    const database = getLocalDatabase();
    const customers = Array.isArray(database.customers) ? database.customers : [];
    const reservations = Array.isArray(database.reservations) ? database.reservations : [];
    const logs = Array.isArray(database.logs) ? database.logs : [];
    const records = buildReservationTransactionRecords({
      customers,
      reservations,
      logs,
      ...payload,
    });

    const nextDatabase = {
      ...database,
      customers: upsertRecordByPrimary(customers, records.customer, 'id'),
      reservations: upsertRecordByPrimary(reservations, records.reservation, 'id'),
      logs: upsertRecordByPrimary(logs, records.log, 'id'),
    };

    setLocalDatabase(nextDatabase);
    return records;
  }

  function upsertRecordByPrimary(items, record, primaryField) {
    const next = [...items];
    const idx = next.findIndex((item) => item?.[primaryField] === record?.[primaryField]);
    if (idx >= 0) next[idx] = record; else next.push(record);
    return next;
  }

  function idbSaveReservationTransaction(dbInstance, payload) {
    return new Promise((resolve, reject) => {
      const tx = dbInstance.transaction(['customers', 'reservations', 'logs'], 'readwrite');
      const customersStore = tx.objectStore('customers');
      const reservationsStore = tx.objectStore('reservations');
      const logsStore = tx.objectStore('logs');

      let customers = null;
      let reservations = null;
      let logs = null;
      let records = null;
      let rejected = false;

      const fail = (error) => {
        if (rejected) return;
        rejected = true;
        reject(error);
        try { tx.abort(); } catch (abortError) {}
      };

      const maybeWrite = () => {
        if (rejected || records || !customers || !reservations || !logs) return;
        try {
          records = buildReservationTransactionRecords({
            customers,
            reservations,
            logs,
            ...payload,
          });
          customersStore.put(records.customer);
          reservationsStore.put(records.reservation);
          logsStore.put(records.log);
        } catch (error) {
          fail(error);
        }
      };

      const customersRequest = customersStore.getAll();
      customersRequest.onsuccess = () => {
        customers = customersRequest.result || [];
        maybeWrite();
      };
      customersRequest.onerror = () => fail(customersRequest.error || new Error('Falha ao ler clientes na transação.'));

      const reservationsRequest = reservationsStore.getAll();
      reservationsRequest.onsuccess = () => {
        reservations = reservationsRequest.result || [];
        maybeWrite();
      };
      reservationsRequest.onerror = () => fail(reservationsRequest.error || new Error('Falha ao ler reservas na transação.'));

      const logsRequest = logsStore.getAll();
      logsRequest.onsuccess = () => {
        logs = logsRequest.result || [];
        maybeWrite();
      };
      logsRequest.onerror = () => fail(logsRequest.error || new Error('Falha ao ler logs na transação.'));

      tx.oncomplete = () => {
        if (!rejected) resolve(records);
      };
      tx.onerror = () => fail(tx.error || new Error('Falha na transação de salvamento da reserva.'));
      tx.onabort = () => {
        if (!rejected) reject(tx.error || new Error('A transação da reserva foi abortada.'));
      };
    });
  }

  async function idbBulkReplace(dbInstance, payload) {
    return new Promise((resolve, reject) => {
      const tx = dbInstance.transaction(['settings', 'customers', 'reservations', 'logs', 'users'], 'readwrite');
      const stores = {
        settings: tx.objectStore('settings'),
        customers: tx.objectStore('customers'),
        reservations: tx.objectStore('reservations'),
        logs: tx.objectStore('logs'),
        users: tx.objectStore('users'),
      };
      for (const store of Object.values(stores)) {
        store.clear();
      }
      for (const item of payload.settings || []) stores.settings.put(item);
      for (const item of payload.customers || []) stores.customers.put(item);
      for (const item of payload.reservations || []) stores.reservations.put(item);
      for (const item of payload.logs || []) stores.logs.put(item);
      for (const item of payload.users || []) stores.users.put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Falha ao substituir os dados no IndexedDB.'));
      tx.onabort = () => reject(tx.error || new Error('A importação foi abortada no IndexedDB.'));
    });
  }

  async function idbReplaceSettings(dbInstance, settings) {
    const entries = Object.entries(settings).map(([key, value]) => ({ key, value }));
    return new Promise((resolve, reject) => {
      const tx = dbInstance.transaction(['settings'], 'readwrite');
      const store = tx.objectStore('settings');
      store.clear();
      for (const entry of entries) {
        store.put(entry);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Falha ao salvar configurações no IndexedDB.'));
      tx.onabort = () => reject(tx.error || new Error('A gravação das configurações foi abortada no IndexedDB.'));
    });
  }

  function openIndexedDB() {
    return new Promise((resolve, reject) => {
      const request = global.indexedDB.open('central-reservas-db', 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        createStore(db, 'settings', 'key');
        createStore(db, 'customers', 'id', true);
        createStore(db, 'reservations', 'id', true);
        createStore(db, 'logs', 'id', true);
        createStore(db, 'users', 'id', true);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  function createStore(dbInstance, name, keyPath, autoIncrement = false) {
    if (!dbInstance.objectStoreNames.contains(name)) {
      dbInstance.createObjectStore(name, { keyPath, autoIncrement });
    }
  }

  function idbGetAll(dbInstance, storeName) {
    return new Promise((resolve, reject) => {
      const tx = dbInstance.transaction(storeName, 'readonly');
      const request = tx.objectStore(storeName).getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  function idbPut(dbInstance, storeName, value) {
    return new Promise((resolve, reject) => {
      const tx = dbInstance.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      const request = store.put(value);
      request.onsuccess = () => {
        if (!value.id && store.keyPath === 'id' && typeof request.result !== 'undefined') {
          value.id = request.result;
        }
        resolve(value);
      };
      request.onerror = () => reject(request.error);
    });
  }

  function idbClear(dbInstance, storeName) {
    return new Promise((resolve, reject) => {
      const tx = dbInstance.transaction(storeName, 'readwrite');
      const request = tx.objectStore(storeName).clear();
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  async function ensureDefaultSettings(storage) {
    const settingsArr = await storage.getAll('settings');
    if (settingsArr.length) return;
    for (const [key, value] of Object.entries(global.DEFAULT_SETTINGS)) {
      await storage.put('settings', { key, value });
    }
    await storage.put('users', { id: 1, name: 'Equipe', profile: 'operacao', active: true });
  }

  function createDefaultLocalDatabase() {
    return {
      settings: Object.entries(global.DEFAULT_SETTINGS).map(([key, value]) => ({ key, value })),
      customers: [],
      reservations: [],
      logs: [],
      users: [{ id: 1, name: 'Equipe', profile: 'operacao', active: true }],
    };
  }

  function normalizeLocalDatabase(payload = {}) {
    const defaults = createDefaultLocalDatabase();
    return {
      settings: Array.isArray(payload.settings) && payload.settings.length ? payload.settings : defaults.settings,
      customers: Array.isArray(payload.customers) ? payload.customers : defaults.customers,
      reservations: Array.isArray(payload.reservations) ? payload.reservations : defaults.reservations,
      logs: Array.isArray(payload.logs) ? payload.logs : defaults.logs,
      users: Array.isArray(payload.users) && payload.users.length ? payload.users : defaults.users,
    };
  }

  function migrateLegacyLocalStorage() {
    const legacy = {
      settings: JSON.parse(global.localStorage.getItem('cr:settings') || 'null'),
      customers: JSON.parse(global.localStorage.getItem('cr:customers') || 'null'),
      reservations: JSON.parse(global.localStorage.getItem('cr:reservations') || 'null'),
      logs: JSON.parse(global.localStorage.getItem('cr:logs') || 'null'),
      users: JSON.parse(global.localStorage.getItem('cr:users') || 'null'),
    };
    return normalizeLocalDatabase(legacy);
  }

  function getLocalDatabase() {
    try {
      const raw = global.localStorage.getItem('cr:database');
      if (raw) {
        return normalizeLocalDatabase(JSON.parse(raw));
      }
      const migrated = migrateLegacyLocalStorage();
      setLocalDatabase(migrated);
      return migrated;
    } catch (error) {
      debugLog('storage:localDatabase:error', error);
      const fallback = createDefaultLocalDatabase();
      setLocalDatabase(fallback);
      return fallback;
    }
  }

  function setLocalDatabase(database) {
    global.localStorage.setItem('cr:database', JSON.stringify(normalizeLocalDatabase(database)));
  }

  function initLocalStorage() {
    setLocalDatabase(getLocalDatabase());
  }

  const api = {
    getNextNumericId,
    getLatestMutationTimestamp,
    getStorageModeNotice,
    localReplaceSettings,
    summarizeSnapshot,
    resolveInitialStorageMode,
    collectLocalSnapshot,
    collectIndexedDbSnapshot,
    getPayloadField,
    findExistingCustomerForPayload,
    buildCustomerRecord,
    buildReservationRecord,
    buildReservationTransactionRecords,
    localSaveReservationTransaction,
    upsertRecordByPrimary,
    idbSaveReservationTransaction,
    idbBulkReplace,
    idbReplaceSettings,
    openIndexedDB,
    createStore,
    idbGetAll,
    idbPut,
    idbClear,
    ensureDefaultSettings,
    createDefaultLocalDatabase,
    normalizeLocalDatabase,
    migrateLegacyLocalStorage,
    getLocalDatabase,
    setLocalDatabase,
    initLocalStorage,
  };

  global.CentralReservasStorage = api;
  Object.assign(global, api);
})(typeof globalThis !== 'undefined' ? globalThis : window);
