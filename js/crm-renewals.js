(function (window) {
  'use strict';

  var TYPE_LABEL = {
    dominio: 'Domínio',
    hospedagem: 'Hospedagem',
    ssl: 'Certificado SSL',
    contrato: 'Contrato',
    licenca: 'Licença',
    manutencao: 'Manutenção',
    outros: 'Outros'
  };
  var STATUS_LABEL = {
    ativo: 'Ativo',
    vencido: 'Vencido',
    renovado: 'Renovado',
    cancelado: 'Cancelado'
  };
  var SYNC_LABEL = {
    pending: 'Pendente',
    synced: 'Sincronizado',
    error: 'Erro',
    revoked: 'Reconectar Agenda'
  };

  var core = null;

  function S() { return core.state; }
  function E() { return core.els; }

  function alerts() {
    var list = (S().renewals || []).filter(function (r) {
      return r.status === 'ativo' || r.status === 'vencido';
    }).map(function (r) {
      var days = core.daysUntil(r.expires_on);
      return {
        client: {
          id: r.client_id,
          name: core.clientName(r.client_id),
          domain: r.identifier || r.service_name,
          domain_expires_on: r.expires_on,
          company: r.service_name
        },
        days: days,
        tone: core.expiryTone(days),
        renewalId: r.id
      };
    }).filter(function (item) {
      return item.days !== null && item.days <= 30;
    }).sort(function (a, b) { return a.days - b.days; });
    return list;
  }

  function kpis() {
    var rows = S().renewals || [];
    var total = rows.length;
    var d30 = 0;
    var d7 = 0;
    var overdue = 0;
    var renewed = 0;
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (r.status === 'renovado') renewed += 1;
      if (r.status === 'cancelado') continue;
      var days = core.daysUntil(r.expires_on);
      if (r.status === 'vencido' || (days !== null && days < 0 && r.status === 'ativo')) overdue += 1;
      else if (days !== null && days >= 0 && days <= 7 && r.status === 'ativo') d7 += 1;
      if (days !== null && days >= 0 && days <= 30 && r.status === 'ativo') d30 += 1;
    }
    return { total: total, d30: d30, d7: d7, overdue: overdue, renewed: renewed };
  }

  function filtered() {
    var f = S().renewalFilter || {};
    var q = String(S().renewalQuery || '').toLowerCase();
    return (S().renewals || []).filter(function (r) {
      if (f.client && r.client_id !== f.client) return false;
      if (f.type && r.service_type !== f.type) return false;
      if (f.status && r.status !== f.status) return false;
      if (f.period === '30') {
        var d = core.daysUntil(r.expires_on);
        if (d === null || d < 0 || d > 30) return false;
      }
      if (f.period === '7') {
        var d7 = core.daysUntil(r.expires_on);
        if (d7 === null || d7 < 0 || d7 > 7) return false;
      }
      if (f.period === 'overdue') {
        var od = core.daysUntil(r.expires_on);
        if (!(r.status === 'vencido' || (od !== null && od < 0))) return false;
      }
      if (!q) return true;
      var blob = (core.clientName(r.client_id) + ' ' + r.service_name + ' ' + r.identifier).toLowerCase();
      return blob.indexOf(q) !== -1;
    });
  }

  function syncClass(status) {
    if (status === 'synced') return 'is-warn';
    if (status === 'error' || status === 'revoked') return 'is-expired';
    return 'is-soon';
  }

  function remindChecks(selected) {
    var days = [30, 15, 7, 1, 0];
    var labels = { 30: '30 dias', 15: '15 dias', 7: '7 dias', 1: '1 dia', 0: 'No dia' };
    return days.map(function (d) {
      var on = selected.indexOf(d) !== -1;
      return '<label class="field-check"><input type="checkbox" name="remind" value="' + d + '"' +
        (on ? ' checked' : '') + ' /> <span>' + labels[d] + '</span></label>';
    }).join('');
  }

  function renderKpis() {
    var box = E().renewKpis;
    if (!box) return;
    var k = kpis();
    box.innerHTML =
      '<article class="dash-kpi dash-kpi--navy"><span>Serviços</span><strong>' + k.total + '</strong></article>' +
      '<article class="dash-kpi dash-kpi--blue"><span>30 dias</span><strong>' + k.d30 + '</strong></article>' +
      '<article class="dash-kpi dash-kpi--amber"><span>7 dias</span><strong>' + k.d7 + '</strong></article>' +
      '<article class="dash-kpi dash-kpi--rose"><span>Vencidos</span><strong>' + k.overdue + '</strong></article>' +
      '<article class="dash-kpi dash-kpi--green"><span>Renovados</span><strong>' + k.renewed + '</strong></article>';
  }

  function renderTable() {
    var tbody = E().renewBody;
    if (!tbody) return;
    var rows = filtered();
    tbody.innerHTML = rows.map(function (r) {
      var days = core.daysUntil(r.expires_on);
      var tone = core.expiryTone(days);
      var tag = tone
        ? ' <span class="exp-tag is-' + tone + '">' + core.escapeHtml(core.expiryLabel(days)) + '</span>'
        : '';
      return '<tr>' +
        '<td class="name">' + core.escapeHtml(core.clientName(r.client_id)) + '</td>' +
        '<td>' + core.escapeHtml(r.service_name) + '</td>' +
        '<td>' + core.escapeHtml(TYPE_LABEL[r.service_type] || r.service_type) + '</td>' +
        '<td>' + core.escapeHtml(r.identifier || '—') + '</td>' +
        '<td>' + core.escapeHtml(core.formatDate(r.expires_on)) + tag + '</td>' +
        '<td>' + core.escapeHtml(STATUS_LABEL[r.status] || r.status) + '</td>' +
        '<td><span class="exp-tag ' + syncClass(r.sync_status) + '" title="' + core.escapeHtml(r.sync_error) + '">' +
        core.escapeHtml(SYNC_LABEL[r.sync_status] || r.sync_status) + '</span></td>' +
        '<td>' +
        '<button type="button" class="link-btn" data-edit-renewal="' + core.escapeHtml(r.id) + '">Editar</button> ' +
        '<button type="button" class="link-btn" data-renew-renewal="' + core.escapeHtml(r.id) + '">Renovar</button> ' +
        '<button type="button" class="link-btn" data-sync-renewal="' + core.escapeHtml(r.id) + '">Sincronizar</button> ' +
        '<button type="button" class="link-btn" data-cancel-renewal="' + core.escapeHtml(r.id) + '">Cancelar</button> ' +
        '<button type="button" class="link-btn danger" data-delete-renewal="' + core.escapeHtml(r.id) + '">Excluir</button>' +
        '</td></tr>';
    }).join('');
    if (E().renewEmpty) E().renewEmpty.hidden = !!(S().renewals || []).length;
    if (E().renewNone) E().renewNone.hidden = !!rows.length || !(S().renewals || []).length;
    if (E().countRenewals) {
      var k = kpis();
      E().countRenewals.textContent = String(k.overdue + k.d7);
    }
  }

  function renderSettings() {
    var s = S().notifySettings || {};
    if (E().notifySender) E().notifySender.value = core.maskPhone(s.sender_phone || '');
    if (E().notifyDest) E().notifyDest.value = core.maskPhone(s.dest_phone || '');
    if (E().notifyEnabled) E().notifyEnabled.checked = s.enabled === true;
    if (E().notifyProvider) E().notifyProvider.value = s.provider || 'none';
    if (E().notifyReady) {
      E().notifyReady.textContent = s.ready
        ? 'Provedor oficial pronto. Os lembretes do Google Agenda seguem ativos.'
        : 'WhatsApp desativado. Lembretes gratuitos do Google Agenda continuam valendo.';
    }
    var log = S().notifyLog || [];
    if (E().notifyLog) {
      if (!log.length) E().notifyLog.innerHTML = '<p class="state" style="padding:0">Nenhum envio registrado.</p>';
      else {
        E().notifyLog.innerHTML = log.map(function (item) {
          return '<p style="margin:0 0 0.45rem;font-size:0.82rem">' +
            core.escapeHtml(core.formatDate(String(item.created_at || '').slice(0, 10))) +
            ' · ' + core.escapeHtml(item.channel) + ' · ' + core.escapeHtml(item.status) +
            (item.detail ? ' · ' + core.escapeHtml(item.detail) : '') + '</p>';
        }).join('');
      }
    }
  }

  function render() {
    if (!core || S().module !== 'renewals') {
      renderTable();
      if (E().countRenewals) {
        var k = kpis();
        E().countRenewals.textContent = String(k.overdue + k.d7);
      }
      return;
    }
    renderKpis();
    renderTable();
    renderSettings();
  }

  function selectedReminds(form) {
    var boxes = form.querySelectorAll('input[name="remind"]:checked');
    var days = [];
    for (var i = 0; i < boxes.length; i++) days.push(Number(boxes[i].value));
    return days;
  }

  function openForm(row) {
    E().renewForm.reset();
    E().renewId.value = row ? row.id : '';
    core.fillClientSelect(E().renewClient);
    E().renewTitle.textContent = row ? 'Editar vencimento' : 'Novo vencimento';
    if (row) {
      E().renewClient.value = row.client_id;
      E().renewName.value = row.service_name;
      E().renewType.value = row.service_type;
      E().renewIdent.value = row.identifier;
      E().renewDate.value = row.expires_on;
      E().renewNotes.value = row.notes;
    }
    E().renewReminds.innerHTML = remindChecks(row ? row.remind_days : [30, 15, 7, 1, 0]);
    E().renewError.classList.remove('is-shown');
    core.setModal(E().renewModal, true);
  }

  function ingest(renewalsRes, notifyRes) {
    S().renewals = Array.isArray(renewalsRes) ? renewalsRes : [];
    if (notifyRes && notifyRes.settings) {
      S().notifySettings = notifyRes.settings;
      S().notifyLog = notifyRes.log || [];
    }
  }

  function wire() {
    S().renewalFilter = { client: '', type: '', status: '', period: '' };
    S().renewalQuery = '';
    if (E().addRenewal) {
      E().addRenewal.addEventListener('click', function () { openForm(null); });
    }
    if (E().renewSearch) {
      E().renewSearch.addEventListener('input', function () {
        S().renewalQuery = E().renewSearch.value || '';
        renderTable();
      });
    }
    ['renewFilterClient', 'renewFilterType', 'renewFilterStatus', 'renewFilterPeriod'].forEach(function (key) {
      if (!E()[key]) return;
      E()[key].addEventListener('change', function () {
        S().renewalFilter.client = E().renewFilterClient.value;
        S().renewalFilter.type = E().renewFilterType.value;
        S().renewalFilter.status = E().renewFilterStatus.value;
        S().renewalFilter.period = E().renewFilterPeriod.value;
        renderTable();
      });
    });
    if (E().renewSyncAll) {
      E().renewSyncAll.addEventListener('click', function () {
        core.api('/api/renewals', 'POST', { action: 'sync' }).then(function () { return core.loadAll(); });
      });
    }
    if (E().renewForm) {
      E().renewForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var id = E().renewId.value;
        var payload = {
          client_id: E().renewClient.value,
          service_name: E().renewName.value,
          service_type: E().renewType.value,
          identifier: E().renewIdent.value,
          expires_on: E().renewDate.value,
          notes: E().renewNotes.value,
          remind_days: selectedReminds(E().renewForm)
        };
        if (id) payload.id = id;
        core.api('/api/renewals', id ? 'PATCH' : 'POST', payload).then(function (res) {
          if (!res || !res.ok) {
            return res && res.json ? res.json().then(function (data) {
              throw new Error((data && data.error) || 'fail');
            }) : Promise.reject();
          }
          core.setModal(E().renewModal, false);
          return core.loadAll();
        }).catch(function (err) {
          E().renewError.textContent = (err && err.message && err.message !== 'fail')
            ? err.message
            : 'Não foi possível salvar.';
          E().renewError.classList.add('is-shown');
        });
      });
    }
    if (E().notifyForm) {
      E().notifyForm.addEventListener('submit', function (e) {
        e.preventDefault();
        core.api('/api/notify-settings', 'PATCH', {
          sender_phone: E().notifySender.value,
          dest_phone: E().notifyDest.value,
          enabled: E().notifyEnabled.checked,
          provider: E().notifyProvider.value,
          remind_days: selectedReminds(E().notifyForm)
        }).then(function (res) {
          if (!res || !res.ok) throw new Error('fail');
          return core.loadAll();
        }).catch(function () {
          window.alert('Não foi possível salvar as notificações.');
        });
      });
    }
    if (E().notifySender) {
      E().notifySender.addEventListener('input', function () {
        E().notifySender.value = core.maskPhone(E().notifySender.value);
      });
    }
    if (E().notifyDest) {
      E().notifyDest.addEventListener('input', function () {
        E().notifyDest.value = core.maskPhone(E().notifyDest.value);
      });
    }
    if (E().notifyTest) {
      E().notifyTest.addEventListener('click', function () {
        E().notifyTest.disabled = true;
        core.api('/api/notify-settings', 'POST', { action: 'test' }).then(function (res) {
          return res ? res.json().then(function (data) {
            return { ok: res.ok, data: data };
          }) : null;
        }).then(function (out) {
          E().notifyTest.disabled = false;
          if (!out || !out.ok) {
            window.alert((out && out.data && out.data.error) || 'Não foi possível enviar o teste.');
            return;
          }
          var cal = out.data.calendar || {};
          var wa = out.data.whatsapp || {};
          var lines = [];
          lines.push(cal.ok
            ? 'Agenda: evento de teste em cerca de 3 minutos. Olhe o Google Agenda e o celular.'
            : ('Agenda: ' + (cal.error || 'falhou.')));
          if (wa.automatic) lines.push('WhatsApp: enviado pela Cloud API para o número cadastrado.');
          else if (wa.wa_link) {
            lines.push('WhatsApp automático está desligado. Vou abrir a conversa com o número pessoal cadastrado. Envie a mensagem para confirmar.');
            window.open(wa.wa_link, '_blank', 'noopener');
          } else {
            lines.push('WhatsApp: cadastre o destinatário e salve antes de testar.');
          }
          window.alert(lines.join('\n'));
          return core.loadAll();
        }).catch(function () {
          E().notifyTest.disabled = false;
          window.alert('Não foi possível enviar o teste.');
        });
      });
    }
    document.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.getAttribute) return;
      if (t.getAttribute('data-close') === 'renewal') core.setModal(E().renewModal, false);
      var edit = t.getAttribute('data-edit-renewal');
      if (edit) {
        var row = null;
        (S().renewals || []).forEach(function (r) { if (r.id === edit) row = r; });
        if (row) openForm(row);
      }
      var sync = t.getAttribute('data-sync-renewal');
      if (sync) core.api('/api/renewals', 'POST', { action: 'sync', id: sync }).then(function () { core.loadAll(); });
      var cancel = t.getAttribute('data-cancel-renewal');
      if (cancel && window.confirm('Cancelar este vencimento e remover da Agenda?')) {
        core.api('/api/renewals', 'POST', { action: 'cancel', id: cancel }).then(function () { core.loadAll(); });
      }
      var del = t.getAttribute('data-delete-renewal');
      if (del && window.confirm('Excluir este vencimento?')) {
        core.api('/api/renewals', 'DELETE', { id: del }).then(function () { core.loadAll(); });
      }
      var renew = t.getAttribute('data-renew-renewal');
      if (renew) {
        var next = window.prompt('Nova data de vencimento (AAAA-MM-DD)');
        if (!next) return;
        core.api('/api/renewals', 'POST', { action: 'renew', id: renew, expires_on: next }).then(function (res) {
          if (!res || !res.ok) window.alert('Não foi possível renovar.');
          return core.loadAll();
        });
      }
    });
  }

  function bind(c) {
    core = c;
    if (E().renewFilterClient) core.fillClientSelect(E().renewFilterClient);
    wire();
  }

  function refreshFilters() {
    if (core && E().renewFilterClient) {
      var current = E().renewFilterClient.value;
      core.fillClientSelect(E().renewFilterClient);
      E().renewFilterClient.value = current;
    }
  }

  window.IWRenewals = {
    bind: bind,
    ingest: ingest,
    render: render,
    alerts: alerts,
    refreshFilters: refreshFilters
  };
})(window);
