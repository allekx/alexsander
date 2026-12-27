(function () {
  'use strict';

  var STAGES = [
    { id: 'novo', label: 'Novo' },
    { id: 'contato', label: 'Em contato' },
    { id: 'proposta', label: 'Proposta' },
    { id: 'ganho', label: 'Ganho' },
    { id: 'perdido', label: 'Perdido' }
  ];

  var state = {
    module: 'dashboard',
    origin: 'all',
    contacts: [],
    clients: [],
    billing: [],
    query: '',
    sending: false,
    gcalConnected: false,
    gcalEmail: '',
    renewals: [],
    notifySettings: null,
    notifyLog: [],
    financeSetupError: ''
  };

  var els = {};

  function digits(value) {
    return String(value || '').replace(/\D/g, '').slice(0, 11);
  }

  function maskPhone(value) {
    var d = digits(value);
    if (!d) return '';
    if (d.length <= 2) return '(' + d;
    if (d.length <= 7) return '(' + d.slice(0, 2) + ') ' + d.slice(2);
    return '(' + d.slice(0, 2) + ') ' + d.slice(2, 7) + '-' + d.slice(7);
  }

  function maskMoney(value) {
    var d = String(value || '').replace(/\D/g, '').slice(0, 14);
    if (!d) return '';
    var cents = parseInt(d, 10);
    if (!isFinite(cents)) return '';
    return (cents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function parseMoney(value) {
    var d = String(value || '').replace(/\D/g, '');
    if (!d) return null;
    var cents = parseInt(d, 10);
    if (!isFinite(cents)) return null;
    return cents / 100;
  }

  function moneyFromAmount(amount) {
    var n = Number(amount);
    if (!isFinite(n) || n < 0) return '';
    return maskMoney(String(Math.round(n * 100)));
  }

  function formatPhone(value) {
    var d = digits(value);
    return d.length === 11 ? maskPhone(d) : (d || '—');
  }

  var DOMAIN_ALERT_DAYS = 30;

  function parseISODate(value) {
    var m = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return null;
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function toISODate(d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function addDaysISO(value, days) {
    var d = parseISODate(value);
    if (!d) return '';
    d.setDate(d.getDate() + days);
    return toISODate(d);
  }

  function daysUntil(value) {
    var d = parseISODate(value);
    if (!d) return null;
    var today = new Date();
    today = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    return Math.round((d.getTime() - today.getTime()) / 86400000);
  }

  function formatDate(value) {
    if (!value) return '—';
    var d = parseISODate(String(value).slice(0, 10));
    if (d) return d.toLocaleDateString('pt-BR');
    var fallback = new Date(value);
    if (isNaN(fallback.getTime())) return String(value);
    return fallback.toLocaleDateString('pt-BR');
  }

  function expiryTone(days) {
    if (days === null || days > DOMAIN_ALERT_DAYS) return '';
    if (days < 0) return 'expired';
    if (days <= 7) return 'soon';
    return 'warn';
  }

  function expiryLabel(days) {
    if (days === null) return '';
    if (days < 0) return 'Venceu há ' + Math.abs(days) + ' dia' + (Math.abs(days) === 1 ? '' : 's');
    if (days === 0) return 'Vence hoje';
    if (days === 1) return 'Vence amanhã';
    return 'Vence em ' + days + ' dias';
  }

  function clientsWithDomainDate() {
    return state.clients.filter(function (c) { return !!c.domain_expires_on; });
  }

  function domainAlerts() {
    if (window.IWRenewals && state.renewals && state.renewals.length) {
      return window.IWRenewals.alerts();
    }
    return clientsWithDomainDate().map(function (c) {
      var days = daysUntil(c.domain_expires_on);
      return { client: c, days: days, tone: expiryTone(days) };
    }).filter(function (item) {
      return item.days !== null && item.days <= DOMAIN_ALERT_DAYS;
    }).sort(function (a, b) { return a.days - b.days; });
  }

  function domainEventTitle(c) {
    return 'Renovar domínio' + (c.domain ? ': ' + c.domain : '') + (c.name ? ' (' + c.name + ')' : '');
  }

  function domainEventDetails(c) {
    return 'Cliente: ' + (c.name || '') +
      '\nEmpresa: ' + (c.company || '—') +
      '\nDomínio: ' + (c.domain || '—') +
      '\nValidade: ' + formatDate(c.domain_expires_on) +
      '\n\nIdentidade Web. Depois de salvar no Google Agenda, ligue o aviso no celular. Se o Agenda estiver no WhatsApp, o lembrete chega por lá.';
  }

  function googleCalendarUrl(c) {
    var start = String(c.domain_expires_on).replace(/-/g, '');
    var end = addDaysISO(c.domain_expires_on, 1).replace(/-/g, '');
    return 'https://calendar.google.com/calendar/render?action=TEMPLATE' +
      '&text=' + encodeURIComponent(domainEventTitle(c)) +
      '&dates=' + start + '/' + end +
      '&details=' + encodeURIComponent(domainEventDetails(c)) +
      '&ctz=America/Manaus';
  }

  function icsEscape(value) {
    return String(value || '')
      .replace(/\\/g, '\\\\')
      .replace(/\n/g, '\\n')
      .replace(/,/g, '\\,')
      .replace(/;/g, '\\;');
  }

  function icsStamp() {
    var n = new Date();
    return n.getUTCFullYear() +
      pad2(n.getUTCMonth() + 1) +
      pad2(n.getUTCDate()) + 'T' +
      pad2(n.getUTCHours()) +
      pad2(n.getUTCMinutes()) +
      pad2(n.getUTCSeconds()) + 'Z';
  }

  function veventForClient(c) {
    var start = String(c.domain_expires_on).replace(/-/g, '');
    var end = addDaysISO(c.domain_expires_on, 1).replace(/-/g, '');
    var uid = String(c.id || start) + '-dominio@identidadeweb.com';
    return 'BEGIN:VEVENT\n' +
      'UID:' + uid + '\n' +
      'DTSTAMP:' + icsStamp() + '\n' +
      'DTSTART;VALUE=DATE:' + start + '\n' +
      'DTEND;VALUE=DATE:' + end + '\n' +
      'SUMMARY:' + icsEscape(domainEventTitle(c)) + '\n' +
      'DESCRIPTION:' + icsEscape(domainEventDetails(c)) + '\n' +
      'BEGIN:VALARM\nACTION:DISPLAY\nDESCRIPTION:Domínio vence em 30 dias\nTRIGGER:-P30D\nEND:VALARM\n' +
      'BEGIN:VALARM\nACTION:DISPLAY\nDESCRIPTION:Domínio vence em 14 dias\nTRIGGER:-P14D\nEND:VALARM\n' +
      'BEGIN:VALARM\nACTION:DISPLAY\nDESCRIPTION:Domínio vence em 7 dias\nTRIGGER:-P7D\nEND:VALARM\n' +
      'BEGIN:VALARM\nACTION:DISPLAY\nDESCRIPTION:Domínio vence amanhã\nTRIGGER:-P1D\nEND:VALARM\n' +
      'END:VEVENT\n';
  }

  function downloadDomainIcs(list) {
    var events = (list || []).filter(function (c) { return c.domain_expires_on; }).map(veventForClient).join('');
    if (!events) return;
    var ics = 'BEGIN:VCALENDAR\nVERSION:2.0\nPRODID:-//Identidade Web//CRM//PT-BR\nCALSCALE:GREGORIAN\nMETHOD:PUBLISH\n' +
      events + 'END:VCALENDAR\n';
    var blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'dominios-identidade-web.ics';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  function openGoogleCalendar(c) {
    if (!c || !c.domain_expires_on) return;
    window.open(googleCalendarUrl(c), '_blank', 'noopener');
  }

  function formatMoney(value) {
    var n = Number(value);
    if (!isFinite(n)) return '—';
    return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  function escapeHtml(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function badgeHtml(source) {
    if (source === 'Bob') return '<span class="badge badge-bob">Bob</span>';
    if (source === 'Site') return '<span class="badge badge-site">Site</span>';
    return '<span class="badge badge-manual">Manual</span>';
  }

  function clientName(id) {
    for (var i = 0; i < state.clients.length; i++) {
      if (state.clients[i].id === id) return state.clients[i].name;
    }
    return '—';
  }

  function api(url, method, body) {
    return IWAuth.getSession().then(function (session) {
      if (!session || !session.access_token) {
        window.location.replace('/login/');
        return null;
      }
      var opts = {
        method: method,
        headers: {
          Accept: 'application/json',
          Authorization: 'Bearer ' + session.access_token
        }
      };
      if (body) {
        opts.headers['Content-Type'] = 'application/json';
        opts.body = JSON.stringify(body);
      }
      return fetch(url, opts);
    }).then(function (res) {
      if (!res) return null;
      if (res.status === 401) {
        window.location.replace('/login/');
        return null;
      }
      return res;
    });
  }

  function setModal(el, open) {
    el.classList.toggle('is-open', open);
    el.setAttribute('aria-hidden', open ? 'false' : 'true');
    var any = document.querySelector('.modal.is-open');
    document.body.classList.toggle('modal-open', !!any);
  }

  function filteredLeads() {
    var list = state.contacts.slice();
    if (state.origin !== 'all') {
      list = list.filter(function (c) { return c.source === state.origin; });
    }
    var q = String(state.query || '').toLowerCase();
    if (!q) return list;
    var qDigits = digits(q);
    return list.filter(function (c) {
      var name = String(c.name || '').toLowerCase();
      var company = String(c.company || '').toLowerCase();
      var phone = digits(c.phone);
      return name.indexOf(q) !== -1 || company.indexOf(q) !== -1 || (qDigits && phone.indexOf(qDigits) !== -1);
    });
  }

  function setModule(mod) {
    state.module = mod;
    state.query = '';
    if (els.search) els.search.value = '';
    document.querySelectorAll('.nav-item[data-module]').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-module') === mod);
    });
    document.querySelectorAll('[data-module-panel]').forEach(function (panel) {
      panel.hidden = panel.getAttribute('data-module-panel') !== mod;
    });
    if (els.funnelToolbar) els.funnelToolbar.hidden = mod !== 'funnel';
    render();
  }

  function renderFunnel() {
    var board = els.funnelBoard;
    var leads = filteredLeads();
    if (!board) return;
    board.innerHTML = STAGES.map(function (stage) {
      var cards = leads.filter(function (c) {
        return (c.stage || 'novo') === stage.id;
      });
      var cardsHtml = cards.map(function (c) {
        var title = c.company ? escapeHtml(c.company) : escapeHtml(c.name);
        return '<article class="funnel-card" data-id="' + escapeHtml(c.id) + '">' +
          '<div class="funnel-card-top"><strong>' + title + '</strong>' + badgeHtml(c.source) + '</div>' +
          '<p class="funnel-card-meta">' + escapeHtml(c.name) + '<br>' + escapeHtml(formatPhone(c.phone)) + '</p>' +
          '<select class="stage-select" data-stage-change="' + escapeHtml(c.id) + '" aria-label="Etapa">' +
          STAGES.map(function (s) {
            var sel = (c.stage || 'novo') === s.id ? ' selected' : '';
            return '<option value="' + s.id + '"' + sel + '>' + s.label + '</option>';
          }).join('') +
          '</select>' +
          '<div class="funnel-card-actions">' +
          (c.source === 'Site' ? '<button type="button" class="link-btn" data-view-lead="' + escapeHtml(c.id) + '">Ver</button>' : '') +
          '<button type="button" class="link-btn danger" data-delete-lead="' + escapeHtml(c.id) + '">Excluir</button>' +
          '</div></article>';
      }).join('');
      if (!cardsHtml) cardsHtml = '<p class="funnel-empty">—</p>';
      return '<section class="funnel-col"><h3>' + stage.label + ' <span class="funnel-count">' + cards.length + '</span></h3><div class="funnel-col-body">' + cardsHtml + '</div></section>';
    }).join('');

    els.funnelEmpty.hidden = !!leads.length;
  }

  function renderClients() {
    var tbody = els.clientsBody;
    if (!tbody) return;
    var q = state.query.toLowerCase();
    var rows = state.clients.filter(function (c) {
      if (!q) return true;
      return String(c.name || '').toLowerCase().indexOf(q) !== -1 ||
        String(c.company || '').toLowerCase().indexOf(q) !== -1;
    });
    tbody.innerHTML = rows.map(function (c) {
      return '<tr>' +
        '<td class="name">' + escapeHtml(c.name) + '</td>' +
        '<td>' + escapeHtml(c.company || '—') + '</td>' +
        '<td>' + escapeHtml(formatPhone(c.contact_phone) !== '—' ? formatPhone(c.contact_phone) : (c.contact_email || '—')) + '</td>' +
        '<td>' + escapeHtml(c.domain || '—') + '</td>' +
        '<td>' + escapeHtml(formatDate(c.domain_expires_on)) +
        (function () {
          var days = daysUntil(c.domain_expires_on);
          var tone = expiryTone(days);
          if (!tone) return '';
          return ' <span class="exp-tag is-' + tone + '">' + escapeHtml(expiryLabel(days)) + '</span>';
        })() +
        '</td>' +
        '<td><span class="msg-preview" title="' + escapeHtml(c.tools) + '">' + escapeHtml(c.tools || '—') + '</span></td>' +
        '<td><button type="button" class="link-btn" data-edit-client="' + escapeHtml(c.id) + '">Editar</button> ' +
        '<button type="button" class="link-btn danger" data-delete-client="' + escapeHtml(c.id) + '">Excluir</button></td>' +
        '</tr>';
    }).join('');
    els.clientsEmpty.hidden = !!state.clients.length;
    els.clientsNone.hidden = !!rows.length || !state.clients.length;
  }

  function countBy(list, key, value) {
    var n = 0;
    for (var i = 0; i < list.length; i++) {
      if ((list[i][key] || '') === value) n += 1;
    }
    return n;
  }

  function renderDashBars(target, rows, total) {
    if (!target) return;
    var max = total || 1;
    target.innerHTML = rows.map(function (row) {
      var pct = Math.round((row.count / max) * 100);
      if (!row.count) pct = 0;
      return '<div class="dash-row"><span>' + escapeHtml(row.label) + '</span>' +
        '<div class="dash-track"><div class="dash-bar ' + row.bar + '" style="width:' + pct + '%"></div></div>' +
        '<em>' + row.count + '</em></div>';
    }).join('');
  }

  function renderDashboard() {
    var leads = state.contacts.length;
    var clients = state.clients.length;
    var monthly = 0;
    var yearly = 0;
    for (var i = 0; i < state.billing.length; i++) {
      var amt = Number(state.billing[i].amount) || 0;
      if (state.billing[i].cycle === 'anual') yearly += amt;
      else monthly += amt;
    }
    if (els.dashKpis) {
      els.dashKpis.innerHTML =
        '<article class="dash-kpi dash-kpi--navy"><span>Leads</span><strong>' + leads + '</strong></article>' +
        '<article class="dash-kpi dash-kpi--blue"><span>Clientes</span><strong>' + clients + '</strong></article>' +
        '<article class="dash-kpi dash-kpi--green"><span>Mensal</span><strong>' + escapeHtml(formatMoney(monthly)) + '</strong></article>' +
        '<article class="dash-kpi dash-kpi--amber"><span>Anual</span><strong>' + escapeHtml(formatMoney(yearly)) + '</strong></article>';
    }
    var stageNovo = 0;
    for (var s = 0; s < state.contacts.length; s++) {
      if ((state.contacts[s].stage || 'novo') === 'novo') stageNovo += 1;
    }
    renderDashBars(els.dashFunnel, [
      { label: 'Novo', count: stageNovo, bar: 'bar-novo' },
      { label: 'Contato', count: countBy(state.contacts, 'stage', 'contato'), bar: 'bar-contato' },
      { label: 'Proposta', count: countBy(state.contacts, 'stage', 'proposta'), bar: 'bar-proposta' },
      { label: 'Ganho', count: countBy(state.contacts, 'stage', 'ganho'), bar: 'bar-ganho' },
      { label: 'Perdido', count: countBy(state.contacts, 'stage', 'perdido'), bar: 'bar-perdido' }
    ], leads);
    renderDashBars(els.dashOrigin, [
      { label: 'Site', count: countBy(state.contacts, 'source', 'Site'), bar: 'bar-site' },
      { label: 'Bob', count: countBy(state.contacts, 'source', 'Bob'), bar: 'bar-bob' },
      { label: 'Manual', count: countBy(state.contacts, 'source', 'Manual'), bar: 'bar-manual' }
    ], leads);
    if (els.dashDomains) {
      var alerts = domainAlerts();
      if (!alerts.length) {
        els.dashDomains.innerHTML = '<p class="state" style="padding:0">Nenhum serviço vence nos próximos 30 dias.</p>';
      } else {
        els.dashDomains.innerHTML = alerts.map(function (item) {
          var c = item.client;
          return '<p style="margin:0 0 0.7rem;font-size:0.9rem;line-height:1.45">' +
            '<strong>' + escapeHtml(c.domain || c.name) + '</strong> ' +
            '<span class="exp-tag is-' + item.tone + '">' + escapeHtml(expiryLabel(item.days)) + '</span><br>' +
            '<span style="color:var(--muted);font-size:0.82rem">' + escapeHtml(formatDate(c.domain_expires_on)) +
            ' · ' + escapeHtml(c.name) + '</span></p>';
        }).join('');
      }
    }
  }

  function gcalMessageFromQuery() {
    try {
      var params = new URLSearchParams(window.location.search);
      var gcal = params.get('gcal');
      if (!gcal) return '';
      if (window.history && window.history.replaceState) {
        window.history.replaceState({}, '', window.location.pathname);
      }
      if (gcal === 'ok') return 'Google Agenda conectado.';
      if (gcal === 'denied') return 'Conexão com o Google Agenda cancelada.';
      if (gcal === 'sql') return 'Rode o SQL docs/supabase-google-calendar.sql no Supabase.';
      if (gcal === 'config') return 'Faltam GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET na Vercel.';
      return 'Não foi possível conectar o Google Agenda.';
    } catch (err) {
      return '';
    }
  }

  function loadGcalStatus() {
    return api('/api/google/calendar/account', 'GET').then(function (res) {
      if (!res || !res.ok) {
        state.gcalConnected = false;
        state.gcalEmail = '';
        return;
      }
      return res.json().then(function (data) {
        state.gcalConnected = !!(data && data.connected);
        state.gcalEmail = data && data.email ? data.email : '';
      });
    }).catch(function () {
      state.gcalConnected = false;
      state.gcalEmail = '';
    });
  }

  function startGoogleConnect() {
    api('/api/google/calendar/connect', 'GET').then(function (res) {
      return res ? res.json().then(function (data) {
        return { ok: res.ok, data: data };
      }) : null;
    }).then(function (out) {
      if (out && out.ok && out.data && out.data.url) {
        window.location.href = out.data.url;
        return;
      }
      window.alert((out && out.data && out.data.error) || 'Não foi possível iniciar o Google Agenda.');
    }).catch(function () {
      window.alert('Não foi possível iniciar o Google Agenda.');
    });
  }

  function pushToGoogleAgenda(list) {
    var items = (list || []).filter(function (c) { return c && c.domain_expires_on; }).map(function (c) {
      return {
        name: c.name,
        company: c.company,
        domain: c.domain,
        domain_expires_on: c.domain_expires_on
      };
    });
    if (!items.length) return Promise.resolve(false);
    return api('/api/google/calendar/account', 'POST', items.length === 1 ? items[0] : { items: items }).then(function (res) {
      return !!(res && res.ok);
    });
  }

  function renderNotifs() {
    var alerts = domainAlerts();
    var n = alerts.length;
    if (els.notifBadge) {
      els.notifBadge.hidden = n === 0;
      els.notifBadge.textContent = n > 9 ? '9+' : String(n);
    }
    if (els.notifToggle) {
      els.notifToggle.setAttribute('aria-label', n
        ? (n + ' aviso' + (n === 1 ? '' : 's') + ' de domínio')
        : 'Avisos de domínio');
    }
    if (els.notifIcs) {
      els.notifIcs.textContent = state.gcalConnected ? 'Sincronizar' : 'Conectar';
    }
    if (els.notifHint) {
      els.notifHint.textContent = state.gcalConnected
        ? ('Conectado' + (state.gcalEmail ? ' (' + state.gcalEmail + ')' : '') + '. Sincronizar cria os vencimentos na sua agenda. O Google Agenda avisa no celular e no WhatsApp, se estiver ligado.')
        : 'Conecte o Google Agenda. A URL de retorno do sistema é https://www.identidadeweb.com/api/google/calendar/callback';
    }
    if (!els.notifList) return;
    if (!n) {
      els.notifList.innerHTML = '<p class="state" style="padding:0.4rem 0 0">Nenhum domínio a vencer agora.</p>';
      return;
    }
    els.notifList.innerHTML = alerts.map(function (item) {
      var c = item.client;
      return '<article class="notif-item">' +
        '<strong>' + escapeHtml(c.domain || c.name) + '</strong>' +
        ' <span class="exp-tag is-' + item.tone + '">' + escapeHtml(expiryLabel(item.days)) + '</span>' +
        '<p>' + escapeHtml(c.name) + (c.company ? ' · ' + escapeHtml(c.company) : '') +
        ' · ' + escapeHtml(formatDate(c.domain_expires_on)) + '</p>' +
        '<div class="notif-item-actions">' +
        '<button type="button" class="link-btn" data-gcal="' + escapeHtml(c.id) + '">Google Agenda</button>' +
        '<button type="button" class="link-btn" data-edit-client="' + escapeHtml(c.id) + '">Cliente</button>' +
        '</div></article>';
    }).join('');
  }

  function renderFinance() {
    var tbody = els.financeBody;
    if (!tbody) return;
    tbody.innerHTML = state.billing.map(function (b) {
      return '<tr>' +
        '<td class="name">' + escapeHtml(clientName(b.client_id)) + '</td>' +
        '<td>' + escapeHtml(b.cycle === 'anual' ? 'Anual' : 'Mensal') + '</td>' +
        '<td>' + escapeHtml(formatMoney(b.amount)) + '</td>' +
        '<td>' + escapeHtml(formatDate(b.payment_date)) + '</td>' +
        '<td><button type="button" class="link-btn" data-edit-finance="' + escapeHtml(b.id) + '">Editar</button> ' +
        '<button type="button" class="link-btn danger" data-delete-finance="' + escapeHtml(b.id) + '">Excluir</button></td>' +
        '</tr>';
    }).join('');
    if (els.financeSetupHint) {
      if (state.financeSetupError) {
        els.financeSetupHint.textContent = state.financeSetupError;
        els.financeSetupHint.hidden = false;
      } else {
        els.financeSetupHint.hidden = true;
        els.financeSetupHint.textContent = '';
      }
    }
    els.financeEmpty.hidden = !!state.billing.length || !!state.financeSetupError;
  }

  function render() {
    if (state.module === 'dashboard') renderDashboard();
    if (state.module === 'funnel') renderFunnel();
    if (state.module === 'clients') renderClients();
    if (state.module === 'finance') renderFinance();
    if (window.IWRenewals) window.IWRenewals.render();
    renderNotifs();
    if (els.countLeads) els.countLeads.textContent = String(state.contacts.length);
    if (els.countClients) els.countClients.textContent = String(state.clients.length);
  }

  function loadAll() {
    els.globalLoading.hidden = false;
    return Promise.all([
      api('/api/crm', 'GET').then(function (r) { return r && r.ok ? r.json() : []; }),
      api('/api/clients', 'GET').then(function (r) { return r && r.ok ? r.json() : []; }),
      api('/api/finance', 'GET').then(function (r) {
        if (!r || !r.ok) {
          return (r ? r.json().catch(function () { return {}; }) : Promise.resolve({})).then(function (body) {
            state.financeSetupError = (body && body.error) || '';
            return [];
          });
        }
        state.financeSetupError = '';
        return r.json();
      }),
      api('/api/renewals', 'GET').then(function (r) { return r && r.ok ? r.json() : []; }),
      api('/api/notify-settings', 'GET').then(function (r) { return r && r.ok ? r.json() : {}; })
    ]).then(function (data) {
      state.contacts = Array.isArray(data[0]) ? data[0] : [];
      state.clients = Array.isArray(data[1]) ? data[1] : [];
      state.billing = Array.isArray(data[2]) ? data[2] : [];
      if (window.IWRenewals) window.IWRenewals.ingest(data[3], data[4]);
      if (window.IWRenewals) window.IWRenewals.refreshFilters();
      els.globalLoading.hidden = true;
      els.globalError.hidden = true;
      return loadGcalStatus().then(function () { render(); });
    }).catch(function () {
      els.globalLoading.hidden = true;
      els.globalError.hidden = false;
    });
  }

  function openLeadDetail(id) {
    var item = null;
    for (var i = 0; i < state.contacts.length; i++) {
      if (state.contacts[i].id === id) item = state.contacts[i];
    }
    if (!item) return;
    els.detailTitle.textContent = item.company || item.name;
    els.detailBody.innerHTML =
      '<div class="detail-row"><dt>Nome</dt><dd>' + escapeHtml(item.name) + '</dd></div>' +
      '<div class="detail-row"><dt>Empresa</dt><dd>' + escapeHtml(item.company || '—') + '</dd></div>' +
      '<div class="detail-row"><dt>WhatsApp</dt><dd>' + escapeHtml(formatPhone(item.phone)) + '</dd></div>' +
      '<div class="detail-row"><dt>Origem</dt><dd>' + escapeHtml(item.source) + '</dd></div>';
    els.detailWa.href = digits(item.phone) ? 'https://wa.me/55' + digits(item.phone) : '#';
    setModal(els.detailModal, true);
  }

  function fillClientSelect(select) {
    select.innerHTML = '<option value="">Selecione</option>' + state.clients.map(function (c) {
      return '<option value="' + escapeHtml(c.id) + '">' + escapeHtml(c.name) + '</option>';
    }).join('');
  }

  function bindEvents() {
    document.getElementById('logout').addEventListener('click', function () {
      IWAuth.signOut();
    });

    document.querySelectorAll('.nav-item[data-module]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        setModule(btn.getAttribute('data-module'));
      });
    });

    document.querySelectorAll('[data-origin]').forEach(function (chip) {
      chip.addEventListener('click', function () {
        state.origin = chip.getAttribute('data-origin');
        document.querySelectorAll('[data-origin]').forEach(function (c) {
          c.classList.toggle('is-active', c === chip);
        });
        renderFunnel();
      });
    });

    els.search.addEventListener('input', function () {
      state.query = els.search.value || '';
      render();
    });

    if (els.leadPhone) {
      els.leadPhone.addEventListener('input', function () {
        els.leadPhone.value = maskPhone(els.leadPhone.value);
      });
    }
    if (els.clientPhone) {
      els.clientPhone.addEventListener('input', function () {
        els.clientPhone.value = maskPhone(els.clientPhone.value);
      });
    }
    if (els.financeAmount) {
      els.financeAmount.addEventListener('input', function () {
        els.financeAmount.value = maskMoney(els.financeAmount.value);
      });
    }

    document.getElementById('add-lead-btn').addEventListener('click', function () {
      els.leadName.value = '';
      els.leadPhone.value = '';
      els.leadError.classList.remove('is-shown');
      setModal(els.leadModal, true);
    });

    document.getElementById('add-client-btn').addEventListener('click', function () {
      els.clientForm.reset();
      els.clientId.value = '';
      if (els.clientGcal) els.clientGcal.checked = true;
      els.clientModalTitle.textContent = 'Novo cliente';
      setModal(els.clientModal, true);
    });

    function setNotifOpen(open) {
      if (!els.notifPanel || !els.notifToggle) return;
      els.notifPanel.hidden = !open;
      els.notifToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    }

    if (els.notifToggle && els.notifPanel) {
      els.notifToggle.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        setNotifOpen(!!els.notifPanel.hidden);
      });
    }
    if (els.notifIcs) {
      els.notifIcs.addEventListener('click', function (e) {
        e.stopPropagation();
        if (!state.gcalConnected) {
          startGoogleConnect();
          return;
        }
        var list = clientsWithDomainDate();
        if (!list.length) {
          window.alert('Nenhum cliente com validade de domínio.');
          return;
        }
        pushToGoogleAgenda(list).then(function (ok) {
          window.alert(ok ? 'Eventos enviados ao Google Agenda.' : 'Não foi possível sincronizar. Conecte o Google Agenda de novo.');
        });
      });
    }

    document.getElementById('add-finance-btn').addEventListener('click', function () {
      fillClientSelect(els.financeClient);
      els.financeForm.reset();
      els.financeId.value = '';
      els.financeAmount.value = '';
      els.financeFormError.classList.remove('is-shown');
      els.financeModalTitle.textContent = 'Novo lançamento';
      setModal(els.financeModal, true);
    });

    els.leadForm.addEventListener('submit', function (e) {
      e.preventDefault();
      if (state.sending) return;
      var name = els.leadName.value.replace(/^\s+|\s+$/g, '');
      var phone = digits(els.leadPhone.value);
      if (!name || phone.length !== 11) {
        els.leadError.textContent = 'Preencha nome e WhatsApp.';
        els.leadError.classList.add('is-shown');
        return;
      }
      state.sending = true;
      api('/api/crm', 'POST', { name: name, phone: phone }).then(function (res) {
        if (!res || !res.ok) throw new Error('fail');
        setModal(els.leadModal, false);
        return loadAll();
      }).catch(function () {
        els.leadError.textContent = 'Não foi possível salvar.';
        els.leadError.classList.add('is-shown');
      }).finally(function () { state.sending = false; });
    });

    els.clientForm.addEventListener('submit', function (e) {
      e.preventDefault();
      if (state.sending) return;
      var id = els.clientId.value;
      var payload = {
        name: els.clientName.value,
        company: els.clientCompany.value,
        contact_phone: digits(els.clientPhone.value),
        contact_email: els.clientEmail.value,
        domain: els.clientDomain.value,
        domain_expires_on: els.clientDomainExp.value,
        tools: els.clientTools.value
      };
      if (id) payload.id = id;
      state.sending = true;
      var addToGcal = !!(els.clientGcal && els.clientGcal.checked && payload.domain_expires_on);
      api('/api/clients', id ? 'PATCH' : 'POST', payload).then(function (res) {
        if (!res || !res.ok) throw new Error('fail');
        return res.json().then(function (created) {
          setModal(els.clientModal, false);
          var clientId = id || (created && created.id);
          if (addToGcal && clientId) {
            return api('/api/renewals', 'POST', {
              client_id: clientId,
              service_name: 'Domínio',
              service_type: 'dominio',
              identifier: payload.domain,
              expires_on: payload.domain_expires_on,
              remind_days: [30, 15, 7, 1, 0]
            }).then(function () { return loadAll(); });
          }
          return loadAll();
        });
      }).catch(function () {
        els.clientFormError.textContent = 'Não foi possível salvar.';
        els.clientFormError.classList.add('is-shown');
      }).finally(function () { state.sending = false; });
    });

    els.financeForm.addEventListener('submit', function (e) {
      e.preventDefault();
      if (state.sending) return;
      var id = els.financeId.value;
      var amount = parseMoney(els.financeAmount.value);
      if (!els.financeClient.value) {
        els.financeFormError.textContent = 'Selecione um cliente.';
        els.financeFormError.classList.add('is-shown');
        return;
      }
      if (amount === null) {
        els.financeFormError.textContent = 'Informe um valor válido.';
        els.financeFormError.classList.add('is-shown');
        return;
      }
      els.financeFormError.classList.remove('is-shown');
      var payload = {
        client_id: els.financeClient.value,
        cycle: els.financeCycle.value,
        amount: amount,
        payment_date: els.financeDate.value
      };
      if (id) payload.id = id;
      state.sending = true;
      api('/api/finance', id ? 'PATCH' : 'POST', payload).then(function (res) {
        if (!res || !res.ok) {
          return (res ? res.json().catch(function () { return {}; }) : Promise.resolve({})).then(function (body) {
            throw new Error((body && body.error) || 'fail');
          });
        }
        setModal(els.financeModal, false);
        return loadAll();
      }).catch(function (err) {
        var msg = err && err.message && err.message !== 'fail' ? err.message : 'Não foi possível salvar.';
        els.financeFormError.textContent = msg;
        els.financeFormError.classList.add('is-shown');
      }).finally(function () { state.sending = false; });
    });

    document.addEventListener('click', function (e) {
      var t = e.target;
      if (!t) return;
      if (els.notifPanel && !els.notifPanel.hidden) {
        if (!t.closest || !t.closest('.notif-wrap')) {
          setNotifOpen(false);
        }
      }
      if (typeof t.getAttribute !== 'function') return;
      var gcalEl = t.closest ? t.closest('[data-gcal]') : null;
      var gcalId = gcalEl ? gcalEl.getAttribute('data-gcal') : t.getAttribute('data-gcal');
      if (gcalId) {
        var gClient = null;
        for (var gi = 0; gi < state.clients.length; gi++) {
          if (state.clients[gi].id === gcalId) { gClient = state.clients[gi]; break; }
        }
        if (gClient) {
          if (state.gcalConnected) {
            pushToGoogleAgenda([gClient]).then(function (ok) {
              if (!ok) openGoogleCalendar(gClient);
            });
          } else {
            openGoogleCalendar(gClient);
          }
        }
      }
      var close = t.getAttribute('data-close');
      if (close === 'detail') setModal(els.detailModal, false);
      if (close === 'lead') setModal(els.leadModal, false);
      if (close === 'client') setModal(els.clientModal, false);
      if (close === 'finance') setModal(els.financeModal, false);
      var viewLead = t.getAttribute('data-view-lead');
      if (viewLead) openLeadDetail(viewLead);
      var delLead = t.getAttribute('data-delete-lead');
      if (delLead && confirm('Excluir este lead?')) {
        api('/api/crm', 'DELETE', { id: delLead }).then(function () { loadAll(); });
      }
      var editClient = t.getAttribute('data-edit-client');
      if (editClient) {
        var c = null;
        for (var ci = 0; ci < state.clients.length; ci++) {
          if (state.clients[ci].id === editClient) { c = state.clients[ci]; break; }
        }
        if (!c) return;
        els.clientId.value = c.id;
        els.clientName.value = c.name;
        els.clientCompany.value = c.company;
        els.clientPhone.value = maskPhone(c.contact_phone);
        els.clientEmail.value = c.contact_email;
        els.clientDomain.value = c.domain;
        els.clientDomainExp.value = c.domain_expires_on || '';
        els.clientTools.value = c.tools;
        if (els.clientGcal) els.clientGcal.checked = false;
        els.clientModalTitle.textContent = 'Editar cliente';
        setNotifOpen(false);
        setModule('clients');
        setModal(els.clientModal, true);
      }
      var delClient = t.getAttribute('data-delete-client');
      if (delClient && confirm('Excluir cliente?')) {
        api('/api/clients', 'DELETE', { id: delClient }).then(function () { loadAll(); });
      }
      var editFin = t.getAttribute('data-edit-finance');
      if (editFin) {
        var b = null;
        for (var bi = 0; bi < state.billing.length; bi++) {
          if (state.billing[bi].id === editFin) { b = state.billing[bi]; break; }
        }
        if (!b) return;
        fillClientSelect(els.financeClient);
        els.financeId.value = b.id;
        els.financeClient.value = b.client_id;
        els.financeCycle.value = b.cycle;
        els.financeAmount.value = moneyFromAmount(b.amount);
        els.financeFormError.classList.remove('is-shown');
        els.financeDate.value = b.payment_date || '';
        els.financeModalTitle.textContent = 'Editar lançamento';
        setModal(els.financeModal, true);
      }
      var delFin = t.getAttribute('data-delete-finance');
      if (delFin && confirm('Excluir lançamento?')) {
        api('/api/finance', 'DELETE', { id: delFin }).then(function () { loadAll(); });
      }
    });

    document.addEventListener('change', function (e) {
      var sel = e.target;
      if (!sel || !sel.getAttribute || !sel.getAttribute('data-stage-change')) return;
      var id = sel.getAttribute('data-stage-change');
      var nextStage = sel.value;
      var item = null;
      for (var i = 0; i < state.contacts.length; i++) {
        if (state.contacts[i].id === id) { item = state.contacts[i]; break; }
      }
      if (!item) return;
      var prevStage = item.stage || 'novo';
      item.stage = nextStage;
      if (els.funnelError) els.funnelError.hidden = true;
      renderFunnel();
      api('/api/crm', 'PATCH', {
        id: id,
        stage: nextStage
      }).then(function (res) {
        if (!res) return;
        return res.json().then(function (data) {
          return { ok: res.ok, data: data };
        }).catch(function () {
          return { ok: res.ok, data: {} };
        });
      }).then(function (out) {
        if (!out || !out.ok) {
          item.stage = prevStage;
          if (els.funnelError) {
            els.funnelError.textContent = (out && out.data && out.data.error)
              ? out.data.error
              : 'Não foi possível mudar a etapa. Rode o SQL da coluna stage no Supabase.';
            els.funnelError.hidden = false;
          }
          renderFunnel();
          return;
        }
        item.stage = nextStage;
        renderFunnel();
      }).catch(function () {
        item.stage = prevStage;
        if (els.funnelError) {
          els.funnelError.textContent = 'Não foi possível mudar a etapa.';
          els.funnelError.hidden = false;
        }
        renderFunnel();
      });
    });
  }

  function cacheEls() {
    els.dashKpis = document.getElementById('dash-kpis');
    els.dashFunnel = document.getElementById('dash-funnel');
    els.dashOrigin = document.getElementById('dash-origin');
    els.dashDomains = document.getElementById('dash-domains');
    els.notifToggle = document.getElementById('notif-toggle');
    els.notifPanel = document.getElementById('notif-panel');
    els.notifBadge = document.getElementById('notif-badge');
    els.notifList = document.getElementById('notif-list');
    els.notifIcs = document.getElementById('notif-ics');
    els.notifHint = document.querySelector('.notif-hint');
    els.search = document.getElementById('search');
    els.funnelToolbar = document.getElementById('funnel-toolbar');
    els.funnelBoard = document.getElementById('funnel-board');
    els.funnelEmpty = document.getElementById('funnel-empty');
    els.funnelError = document.getElementById('funnel-error');
    els.clientsBody = document.getElementById('clients-body');
    els.clientsEmpty = document.getElementById('clients-empty');
    els.clientsNone = document.getElementById('clients-none');
    els.financeBody = document.getElementById('finance-body');
    els.financeEmpty = document.getElementById('finance-empty');
    els.financeSetupHint = document.getElementById('finance-setup-hint');
    els.globalLoading = document.getElementById('global-loading');
    els.globalError = document.getElementById('global-error');
    els.countLeads = document.getElementById('count-leads');
    els.countClients = document.getElementById('count-clients');
    els.countRenewals = document.getElementById('count-renewals');
    els.renewKpis = document.getElementById('renew-kpis');
    els.renewBody = document.getElementById('renew-body');
    els.renewEmpty = document.getElementById('renew-empty');
    els.renewNone = document.getElementById('renew-none');
    els.addRenewal = document.getElementById('add-renewal-btn');
    els.renewSyncAll = document.getElementById('renew-sync-all');
    els.renewSearch = document.getElementById('renew-search');
    els.renewFilterClient = document.getElementById('renew-filter-client');
    els.renewFilterType = document.getElementById('renew-filter-type');
    els.renewFilterStatus = document.getElementById('renew-filter-status');
    els.renewFilterPeriod = document.getElementById('renew-filter-period');
    els.renewModal = document.getElementById('renewal-modal');
    els.renewForm = document.getElementById('renew-form');
    els.renewId = document.getElementById('renew-id');
    els.renewClient = document.getElementById('renew-client');
    els.renewName = document.getElementById('renew-name');
    els.renewType = document.getElementById('renew-type');
    els.renewIdent = document.getElementById('renew-ident');
    els.renewDate = document.getElementById('renew-date');
    els.renewNotes = document.getElementById('renew-notes');
    els.renewReminds = document.getElementById('renew-reminds');
    els.renewError = document.getElementById('renew-error');
    els.renewTitle = document.getElementById('renew-modal-title');
    els.notifyForm = document.getElementById('notify-form');
    els.notifySender = document.getElementById('notify-sender');
    els.notifyDest = document.getElementById('notify-dest');
    els.notifyEnabled = document.getElementById('notify-enabled');
    els.notifyProvider = document.getElementById('notify-provider');
    els.notifyReady = document.getElementById('notify-ready');
    els.notifyLog = document.getElementById('notify-log');
    els.notifyTest = document.getElementById('notify-test');
    els.detailModal = document.getElementById('detail-modal');
    els.detailTitle = document.getElementById('detail-title');
    els.detailBody = document.getElementById('detail-body');
    els.detailWa = document.getElementById('detail-wa');
    els.leadModal = document.getElementById('lead-modal');
    els.leadForm = document.getElementById('lead-form');
    els.leadName = document.getElementById('lead-name');
    els.leadPhone = document.getElementById('lead-phone');
    els.leadError = document.getElementById('lead-error');
    els.clientModal = document.getElementById('client-modal');
    els.clientForm = document.getElementById('client-form');
    els.clientId = document.getElementById('client-id');
    els.clientName = document.getElementById('client-name');
    els.clientCompany = document.getElementById('client-company');
    els.clientPhone = document.getElementById('client-phone');
    els.clientEmail = document.getElementById('client-email');
    els.clientDomain = document.getElementById('client-domain');
    els.clientDomainExp = document.getElementById('client-domain-exp');
    els.clientTools = document.getElementById('client-tools');
    els.clientModalTitle = document.getElementById('client-modal-title');
    els.clientFormError = document.getElementById('client-form-error');
    els.clientGcal = document.getElementById('client-gcal');
    els.financeModal = document.getElementById('finance-modal');
    els.financeForm = document.getElementById('finance-form');
    els.financeId = document.getElementById('finance-id');
    els.financeClient = document.getElementById('finance-client');
    els.financeCycle = document.getElementById('finance-cycle');
    els.financeAmount = document.getElementById('finance-amount');
    els.financeDate = document.getElementById('finance-date');
    els.financeModalTitle = document.getElementById('finance-modal-title');
    els.financeFormError = document.getElementById('finance-form-error');
  }

  IWAuth.requireAuth().then(function (session) {
    if (!session) return;
    document.documentElement.classList.remove('auth-pending');
    cacheEls();
    bindEvents();
    if (window.IWRenewals) {
      window.IWRenewals.bind({
        api: api,
        state: state,
        els: els,
        escapeHtml: escapeHtml,
        formatDate: formatDate,
        clientName: clientName,
        setModal: setModal,
        fillClientSelect: fillClientSelect,
        maskPhone: maskPhone,
        daysUntil: daysUntil,
        expiryTone: expiryTone,
        expiryLabel: expiryLabel,
        loadAll: loadAll
      });
    }
    setModule('dashboard');
    var gcalNote = gcalMessageFromQuery();
    loadAll().then(function () {
      if (gcalNote) window.alert(gcalNote);
    });
  });
})();