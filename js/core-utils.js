(function attachCoreUtils(global) {
  const DAY_MINUTES = 1440;

  function intervalsOverlap(startA, endA, startB, endB) {
    return startA < endB && endA > startB;
  }

  function overlaps(startA, endA, startB, endB) {
    return intervalsOverlap(timeToMinutes(startA), timeToMinutes(endA), timeToMinutes(startB), timeToMinutes(endB));
  }

  function getOperationWindowForSettings(settings) {
    const openingMinutes = timeToMinutes(settings.openingTime);
    let closingMinutes = timeToMinutes(settings.closingTime);
    if (closingMinutes <= openingMinutes) closingMinutes += DAY_MINUTES;
    let lastReservationMinutes = timeToMinutes(settings.lastReservationTime);
    if (lastReservationMinutes < openingMinutes) lastReservationMinutes += DAY_MINUTES;
    return {
      openingMinutes,
      closingMinutes,
      lastReservationMinutes,
      wrapsMidnight: closingMinutes > DAY_MINUTES,
    };
  }

  function resolveTimeToOperationalMinutes(time, settings) {
    const minutes = timeToMinutes(time);
    if (!settings) return minutes;
    const { openingMinutes, wrapsMidnight } = getOperationWindowForSettings(settings);
    if (wrapsMidnight && minutes < openingMinutes) return minutes + DAY_MINUTES;
    return minutes;
  }

  function getReservationIntervalForSettings(time, durationMinutes, settings) {
    const startMinutes = resolveTimeToOperationalMinutes(time, settings);
    const endMinutes = startMinutes + Number(durationMinutes || 0);
    return { startMinutes, endMinutes };
  }

  function formatMinutesToClock(totalMinutes) {
    const normalized = ((Number(totalMinutes) % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
    const hh = String(Math.floor(normalized / 60)).padStart(2, '0');
    const mm = String(normalized % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  function formatOperationalTime(totalMinutes) {
    const absolute = Number(totalMinutes);
    const days = Math.floor(absolute / DAY_MINUTES);
    const clock = formatMinutesToClock(absolute);
    return days > 0 ? `${clock} (+${days})` : clock;
  }

  function formatStoredTimeForDisplay(time) {
    const raw = String(time || '00:00');
    if (raw.includes('(+')) return raw;
    const minutes = timeToMinutes(raw);
    return formatOperationalTime(minutes);
  }

  function roundMinutesUpToInterval(totalMinutes, interval) {
    const safeInterval = Math.max(15, Number(interval) || 15);
    return Math.ceil(Number(totalMinutes) / safeInterval) * safeInterval;
  }

  function roundTimeUpToInterval(time, interval) {
    const total = timeToMinutes(time);
    return formatMinutesToClock(roundMinutesUpToInterval(total, interval));
  }

  function addMinutesToTime(time, minutes) {
    const total = timeToMinutes(time) + Number(minutes);
    const hh = String(Math.floor(total / 60)).padStart(2, '0');
    const mm = String(total % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  function timeToMinutes(time) {
    const match = String(time || '00:00').match(/(\d{1,2}):(\d{2})/);
    if (!match) return 0;
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    return hours * 60 + minutes;
  }

  function combineDateAndTime(date, time, settings = global.state?.settings) {
    const base = new Date(`${date}T00:00:00`);
    const minutes = resolveTimeToOperationalMinutes(time, settings);
    return new Date(base.getTime() + minutes * 60000);
  }

  function normalizePhone(value) {
    return (value || '').replace(/\D/g, '');
  }

  function normalizeSearchText(value) {
    return String(value || '')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  function formatPhone(value) {
    const digits = normalizePhone(value);
    if (!digits) return '';
    if (digits.length === 11) return digits.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3');
    if (digits.length === 10) return digits.replace(/(\d{2})(\d{4})(\d{4})/, '($1) $2-$3');
    return digits;
  }

  function isValidPhone(value) {
    const digits = normalizePhone(value);
    return digits.length === 10 || digits.length === 11;
  }

  function isValidEmail(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || '').trim());
  }

  function percent(part, total) {
    if (!total) return '0%';
    return `${Math.round((part / total) * 100)}%`;
  }

  function formatDateInput(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  function getNextWorkingDateString(startDate = new Date()) {
    const probe = new Date(startDate);
    for (let i = 0; i < 30; i += 1) {
      const candidate = new Date(probe);
      candidate.setDate(probe.getDate() + i);
      const dateString = formatDateInput(candidate);
      if (global.state?.settings?.workingDays?.includes(candidate.getDay()) && !(global.getFullDayBlock && global.getFullDayBlock(dateString))) {
        return dateString;
      }
    }
    return formatDateInput(startDate);
  }

  function formatMonthYear(dateString) {
    return new Date(`${dateString}T00:00:00`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  }

  function shiftMonthKey(monthKey, offset) {
    const base = new Date(`${monthKey}-01T00:00:00`);
    base.setMonth(base.getMonth() + Number(offset));
    return formatDateInput(base).slice(0, 7);
  }

  function formatLongDate(dateString) {
    return new Date(`${dateString}T00:00:00`).toLocaleDateString('pt-BR', { dateStyle: 'full' });
  }

  function formatShortDate(dateString) {
    return new Date(`${dateString}T00:00:00`).toLocaleDateString('pt-BR');
  }

  function formatDateTime(dateString) {
    return new Date(dateString).toLocaleString('pt-BR');
  }

  function readRuntimeFlag(name) {
    try {
      const params = typeof global.window !== 'undefined' ? new URLSearchParams(global.window.location.search) : null;
      return params?.get(name) === '1' || global.localStorage?.getItem(`cr:${name}`) === '1';
    } catch (error) {
      return false;
    }
  }

  function debugLog(scope, payload) {
    if (!global.DEBUG_MODE) return;
    console.info(`[CR DEBUG] ${scope}`, payload);
  }

  function formatDebugError(error) {
    if (!global.DEBUG_MODE || !error) return '';
    const base = error?.stack || error?.message || String(error);
    return String(base).slice(0, 800);
  }

  const api = {
    DAY_MINUTES,
    intervalsOverlap,
    overlaps,
    getOperationWindowForSettings,
    resolveTimeToOperationalMinutes,
    getReservationIntervalForSettings,
    formatMinutesToClock,
    formatOperationalTime,
    formatStoredTimeForDisplay,
    roundMinutesUpToInterval,
    roundTimeUpToInterval,
    addMinutesToTime,
    timeToMinutes,
    combineDateAndTime,
    normalizePhone,
    normalizeSearchText,
    formatPhone,
    isValidPhone,
    isValidEmail,
    percent,
    formatDateInput,
    getNextWorkingDateString,
    formatMonthYear,
    shiftMonthKey,
    formatLongDate,
    formatShortDate,
    formatDateTime,
    readRuntimeFlag,
    debugLog,
    formatDebugError,
  };

  global.CentralReservasCoreUtils = api;
  Object.assign(global, api);
})(typeof globalThis !== 'undefined' ? globalThis : window);
