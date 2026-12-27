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
    sending: false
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

  function formatPhone(value) {
    var d = digits(value);
    return d.length === 11 ? maskPhone(d) : (d || '—');
  }

  function formatDate(value) {
    if (!value) return '—';
    var d = new Date(value);
    if (isNaN(d.getTime())) return String(value);
    return d.toLocaleDateString('pt-BR');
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
        '<td>' + escapeHtml(formatDate(c.domain_expires_on)) + '</td>' +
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
    els.financeEmpty.hidden = !!state.billing.length;
  }

  function render() {
    if (state.module === 'dashboard') renderDashboard();
    if (state.module === 'funnel') renderFunnel();
    if (state.module === 'clients') renderClients();
    if (state.module === 'finance') renderFinance();
    if (els.countLeads) els.countLeads.textContent = String(state.contacts.length);
    if (els.countClients) els.countClients.textContent = String(state.clients.length);
  }

  function loadAll() {
    els.globalLoading.hidden = false;
    return Promise.all([
      api('/api/crm', 'GET').then(function (r) { return r && r.ok ? r.json() : []; }),
      api('/api/clients', 'GET').then(function (r) { return r && r.ok ? r.json() : []; }),
      api('/api/finance', 'GET').then(function (r) { return r && r.ok ? r.json() : []; })
    ]).then(function (data) {
      state.contacts = Array.isArray(data[0]) ? data[0] : [];
      state.clients = Array.isArray(data[1]) ? data[1] : [];
      state.billing = Array.isArray(data[2]) ? data[2] : [];
      els.globalLoading.hidden = true;
      els.globalError.hidden = true;
      render();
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

    document.getElementById('add-lead-btn').addEventListener('click', function () {
      els.leadName.value = '';
      els.leadPhone.value = '';
      els.leadError.classList.remove('is-shown');
      setModal(els.leadModal, true);
    });

    document.getElementById('add-client-btn').addEventListener('click', function () {
      els.clientForm.reset();
      els.clientId.value = '';
      els.clientModalTitle.textContent = 'Novo cliente';
      setModal(els.clientModal, true);
    });

    document.getElementById('add-finance-btn').addEventListener('click', function () {
      fillClientSelect(els.financeClient);
      els.financeForm.reset();
      els.financeId.value = '';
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
      api('/api/clients', id ? 'PATCH' : 'POST', payload).then(function (res) {
        if (!res || !res.ok) throw new Error('fail');
        setModal(els.clientModal, false);
        return loadAll();
      }).catch(function () {
        els.clientFormError.textContent = 'Não foi possível salvar.';
        els.clientFormError.classList.add('is-shown');
      }).finally(function () { state.sending = false; });
    });

    els.financeForm.addEventListener('submit', function (e) {
      e.preventDefault();
      if (state.sending) return;
      var id = els.financeId.value;
      var payload = {
        client_id: els.financeClient.value,
        cycle: els.financeCycle.value,
        amount: els.financeAmount.value,
        payment_date: els.financeDate.value
      };
      if (id) payload.id = id;
      state.sending = true;
      api('/api/finance', id ? 'PATCH' : 'POST', payload).then(function (res) {
        if (!res || !res.ok) throw new Error('fail');
        setModal(els.financeModal, false);
        return loadAll();
      }).catch(function () {
        els.financeFormError.textContent = 'Não foi possível salvar.';
        els.financeFormError.classList.add('is-shown');
      }).finally(function () { state.sending = false; });
    });

    document.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.getAttribute) return;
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
        els.clientModalTitle.textContent = 'Editar cliente';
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
        els.financeAmount.value = b.amount;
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
        name: item.name,
        phone: digits(item.phone),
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
        if (out.data && out.data.stage) item.stage = out.data.stage;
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
    els.globalLoading = document.getElementById('global-loading');
    els.globalError = document.getElementById('global-error');
    els.countLeads = document.getElementById('count-leads');
    els.countClients = document.getElementById('count-clients');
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
    setModule('dashboard');
    loadAll();
  });
})();