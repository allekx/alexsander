var TYPES = {
  dominio: 'domínio',
  hospedagem: 'hospedagem',
  ssl: 'certificado SSL',
  contrato: 'contrato',
  licenca: 'licença',
  manutencao: 'manutenção',
  outros: 'serviço'
};

var TYPE_IDS = Object.keys(TYPES);
var STATUSES = ['ativo', 'vencido', 'renovado', 'cancelado'];
var ALLOWED_REMIND = [30, 15, 7, 1, 0];
var MAX_POPUP_MINUTES = 40320;

function isType(value) {
  return TYPE_IDS.indexOf(value) !== -1 ? value : null;
}

function isStatus(value) {
  return STATUSES.indexOf(value) !== -1 ? value : null;
}

function parseRemindDays(value) {
  var list = Array.isArray(value) ? value : [];
  var out = [];
  for (var i = 0; i < list.length; i++) {
    var n = Number(list[i]);
    if (ALLOWED_REMIND.indexOf(n) !== -1 && out.indexOf(n) === -1) out.push(n);
  }
  if (!out.length) out = [30, 15, 7, 1, 0];
  out.sort(function (a, b) { return b - a; });
  return out;
}

function addDaysISO(value, days) {
  var m = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '';
  var d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days);
  var mm = d.getMonth() + 1;
  var dd = d.getDate();
  return d.getFullYear() + '-' + (mm < 10 ? '0' : '') + mm + '-' + (dd < 10 ? '0' : '') + dd;
}

function todayISO() {
  var n = new Date();
  var mm = n.getMonth() + 1;
  var dd = n.getDate();
  return n.getFullYear() + '-' + (mm < 10 ? '0' : '') + mm + '-' + (dd < 10 ? '0' : '') + dd;
}

function formatBr(iso) {
  var m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return iso || '';
  return m[3] + '/' + m[2] + '/' + m[1];
}

function needsNudge(remindDays, expiresOn) {
  if (parseRemindDays(remindDays).indexOf(30) === -1) return false;
  var when = addDaysISO(expiresOn, -30);
  return !!when && when >= todayISO();
}

function reminderOverrides(remindDays) {
  var days = parseRemindDays(remindDays).filter(function (d) {
    return d !== 30;
  });
  var overrides = [];
  for (var i = 0; i < days.length; i++) {
    var minutes = days[i] * 24 * 60;
    if (minutes > MAX_POPUP_MINUTES) continue;
    if (overrides.length < 4) overrides.push({ method: 'popup', minutes: minutes });
  }
  if (days.indexOf(1) !== -1 && overrides.length < 5) {
    overrides.push({ method: 'email', minutes: 24 * 60 });
  } else if (days.indexOf(0) !== -1 && overrides.length < 5) {
    overrides.push({ method: 'email', minutes: 0 });
  }
  if (!overrides.length) overrides.push({ method: 'popup', minutes: 24 * 60 });
  return overrides.slice(0, 5);
}

function clientLabel(client) {
  if (!client) return 'Cliente';
  return String(client.company || client.name || 'Cliente').replace(/^\s+|\s+$/g, '') || 'Cliente';
}

function typePhrase(type) {
  return TYPES[type] || 'serviço';
}

function eventTitle(row, client) {
  return ('Vencimento de ' + typePhrase(row.service_type) + ': ' + clientLabel(client)).slice(0, 200);
}

function eventDescription(row, client) {
  return (
    'Cliente: ' + clientLabel(client) +
    '\nServiço: ' + (row.service_name || '') +
    '\nTipo: ' + typePhrase(row.service_type) +
    '\nIdentificação: ' + (row.identifier || '-') +
    '\nVencimento: ' + formatBr(row.expires_on) +
    '\nObservação: ' + (row.notes || '-') +
    '\nFuso: America/Manaus'
  ).slice(0, 8000);
}

function mainEventPayload(row, client) {
  return {
    summary: eventTitle(row, client),
    description: eventDescription(row, client),
    start: { date: row.expires_on },
    end: { date: addDaysISO(row.expires_on, 1) },
    reminders: { useDefault: false, overrides: reminderOverrides(row.remind_days) }
  };
}

function nudgeEventPayload(row, client) {
  var when = addDaysISO(row.expires_on, -30);
  var main = mainEventPayload(row, client);
  return {
    summary: ('Lembrete 30 dias: ' + main.summary).slice(0, 200),
    description: main.description,
    start: { date: when },
    end: { date: addDaysISO(when, 1) },
    reminders: {
      useDefault: false,
      overrides: [
        { method: 'popup', minutes: 0 },
        { method: 'email', minutes: 0 }
      ]
    }
  };
}

function nextRetryAt(attempts) {
  var minutes = [5, 15, 60, 360, 1440];
  var idx = Math.min(Math.max(Number(attempts) || 0, 0), minutes.length - 1);
  return new Date(Date.now() + minutes[idx] * 60 * 1000).toISOString();
}

function effectiveStatus(row, today) {
  var status = row.status || 'ativo';
  if (status === 'ativo' && row.expires_on && row.expires_on < (today || todayISO())) return 'vencido';
  return status;
}

module.exports = {
  TYPES: TYPES,
  TYPE_IDS: TYPE_IDS,
  isType: isType,
  isStatus: isStatus,
  parseRemindDays: parseRemindDays,
  addDaysISO: addDaysISO,
  todayISO: todayISO,
  formatBr: formatBr,
  needsNudge: needsNudge,
  reminderOverrides: reminderOverrides,
  eventTitle: eventTitle,
  eventDescription: eventDescription,
  mainEventPayload: mainEventPayload,
  nudgeEventPayload: nudgeEventPayload,
  nextRetryAt: nextRetryAt,
  effectiveStatus: effectiveStatus,
  clientLabel: clientLabel
};
