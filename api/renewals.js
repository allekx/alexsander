var auth = require('../lib/crm-auth');
var gcal = require('../lib/google-calendar');
var utils = require('../lib/renewal-utils');

var FIELDS =
  'id,client_id,service_name,service_type,identifier,expires_on,notes,remind_days,status,' +
  'google_event_id,google_nudge_event_id,sync_status,sync_error,sync_attempts,next_retry_at,created_at,updated_at';

function missingTable(text) {
  return /does not exist|PGRST205|Could not find the table/i.test(String(text || ''));
}

function tableHint() {
  return 'Rode docs/supabase-service-renewals.sql no Supabase.';
}

function publicRow(row) {
  if (!row) return null;
  var status = utils.effectiveStatus(row);
  return {
    id: row.id,
    client_id: row.client_id,
    service_name: row.service_name || '',
    service_type: row.service_type,
    identifier: row.identifier || '',
    expires_on: row.expires_on || '',
    notes: row.notes || '',
    remind_days: utils.parseRemindDays(row.remind_days),
    status: status,
    stored_status: row.status,
    google_event_id: row.google_event_id || '',
    google_nudge_event_id: row.google_nudge_event_id || '',
    sync_status: row.sync_status || 'pending',
    sync_error: row.sync_error || '',
    sync_attempts: row.sync_attempts || 0,
    next_retry_at: row.next_retry_at || '',
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

async function fetchJson(url, headers, method, body) {
  var res = await fetch(url, {
    method: method || 'GET',
    headers: headers,
    body: body ? JSON.stringify(body) : undefined
  });
  var text = await res.text();
  var data = null;
  try { data = text ? JSON.parse(text) : null; } catch (err) { data = { raw: text }; }
  return { ok: res.ok, status: res.status, data: data, text: text };
}

async function getClient(ctx, clientId) {
  var res = await fetchJson(
    auth.restUrl(ctx.supabaseUrl, '/rest/v1/clients?id=eq.' + encodeURIComponent(clientId) + '&select=id,name,company,domain'),
    auth.serviceHeaders(ctx.serviceKey)
  );
  if (!res.ok || !Array.isArray(res.data) || !res.data[0]) return null;
  return res.data[0];
}

async function patchRow(ctx, id, fields) {
  fields.updated_at = new Date().toISOString();
  var res = await fetchJson(
    auth.restUrl(ctx.supabaseUrl, '/rest/v1/service_renewals?id=eq.' + encodeURIComponent(id)),
    auth.serviceHeaders(ctx.serviceKey, 'return=representation'),
    'PATCH',
    fields
  );
  var row = Array.isArray(res.data) ? res.data[0] : res.data;
  return { ok: res.ok, row: row, text: res.text };
}

async function syncRow(ctx, userId, row) {
  var access = await gcal.accessForUser(ctx, userId);
  if (access.error === 'disconnected' || access.error === 'config') {
    await patchRow(ctx, row.id, {
      sync_status: 'pending',
      sync_error: 'Google Agenda não conectado.',
      next_retry_at: null
    });
    return (await getById(ctx, row.id)) || row;
  }
  if (access.error === 'revoked' || access.error === 'refresh') {
    await patchRow(ctx, row.id, {
      sync_status: 'revoked',
      sync_error: 'Autorize o Google Agenda de novo.',
      next_retry_at: null
    });
    return (await getById(ctx, row.id)) || row;
  }
  var client = await getClient(ctx, row.client_id);
  var synced = await gcal.syncServiceRenewal(access.token, row, client);
  if (synced.error) {
    var attempts = (row.sync_attempts || 0) + 1;
    await patchRow(ctx, row.id, {
      sync_status: 'error',
      sync_error: 'Falha ao sincronizar com o Google Agenda.',
      sync_attempts: attempts,
      next_retry_at: utils.nextRetryAt(attempts)
    });
    return (await getById(ctx, row.id)) || row;
  }
  await patchRow(ctx, row.id, {
    google_event_id: synced.google_event_id || '',
    google_nudge_event_id: synced.google_nudge_event_id || '',
    sync_status: 'synced',
    sync_error: '',
    sync_attempts: 0,
    next_retry_at: null
  });
  return (await getById(ctx, row.id)) || row;
}

async function unsyncRow(ctx, userId, row) {
  var access = await gcal.accessForUser(ctx, userId);
  if (access.token) await gcal.unsyncServiceRenewal(access.token, row);
}

async function getById(ctx, id) {
  var res = await fetchJson(
    auth.restUrl(ctx.supabaseUrl, '/rest/v1/service_renewals?id=eq.' + encodeURIComponent(id) + '&select=' + FIELDS),
    auth.serviceHeaders(ctx.serviceKey)
  );
  if (!res.ok || !Array.isArray(res.data)) return null;
  return res.data[0] || null;
}

function buildFields(data, partial) {
  var row = {};
  if (!partial || data.client_id !== undefined) {
    var clientId = auth.validateId(data.client_id);
    if (!clientId) return { error: 'Cliente inválido.' };
    row.client_id = clientId;
  }
  if (!partial || data.service_name !== undefined) {
    var name = auth.trimText(data.service_name, 160);
    if (!name) return { error: 'Informe o nome do serviço.' };
    row.service_name = name;
  }
  if (!partial || data.service_type !== undefined) {
    var type = utils.isType(data.service_type);
    if (!type) return { error: 'Tipo de serviço inválido.' };
    row.service_type = type;
  }
  if (!partial || data.identifier !== undefined) row.identifier = auth.trimText(data.identifier, 200);
  if (!partial || data.expires_on !== undefined) {
    var date = typeof data.expires_on === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.expires_on)
      ? data.expires_on
      : null;
    if (!date) return { error: 'Data de vencimento inválida.' };
    row.expires_on = date;
  }
  if (!partial || data.notes !== undefined) row.notes = auth.trimText(data.notes, 2000);
  if (!partial || data.remind_days !== undefined) row.remind_days = utils.parseRemindDays(data.remind_days);
  if (!partial || data.status !== undefined) {
    var status = utils.isStatus(data.status);
    if (data.status && !status) return { error: 'Status inválido.' };
    if (status) row.status = status;
  }
  row.updated_at = new Date().toISOString();
  return { row: row };
}

async function retryDue(ctx, userId) {
  var now = new Date().toISOString();
  var res = await fetchJson(
    auth.restUrl(
      ctx.supabaseUrl,
      '/rest/v1/service_renewals?sync_status=in.(pending,error)&status=eq.ativo&or=(next_retry_at.is.null,next_retry_at.lte.' +
        encodeURIComponent(now) +
        ')&select=' + FIELDS + '&order=updated_at.asc&limit=8'
    ),
    auth.serviceHeaders(ctx.serviceKey)
  );
  if (!res.ok || !Array.isArray(res.data)) return;
  for (var i = 0; i < res.data.length; i++) {
    await syncRow(ctx, userId, res.data[i]);
  }
}

module.exports = async function handler(req, res) {
  var ctx = await auth.requireCrmAuth(req, res);
  if (!ctx) return;

  if (req.method !== 'GET' && req.method !== 'POST' && req.method !== 'PATCH' && req.method !== 'DELETE') {
    auth.sendJson(res, 405, { error: 'Method Not Allowed' });
    return;
  }

  var endpoint = auth.restUrl(ctx.supabaseUrl, '/rest/v1/service_renewals');

  try {
    if (req.method === 'GET') {
      await retryDue(ctx, ctx.user.id);
      var list = await fetchJson(
        endpoint + '?select=' + FIELDS + '&order=expires_on.asc',
        auth.serviceHeaders(ctx.serviceKey)
      );
      if (!list.ok) {
        if (missingTable(list.text)) {
          auth.sendJson(res, 500, { error: tableHint(), code: 'missing-table' });
          return;
        }
        console.error('renewals api: list failed', list.status);
        auth.sendJson(res, 500, { error: 'Não foi possível concluir a operação.' });
        return;
      }
      var rows = Array.isArray(list.data) ? list.data : [];
      auth.sendJson(res, 200, rows.map(publicRow));
      return;
    }

    var raw = await auth.readBody(req);
    var data = auth.parseJsonBody(raw);

    if (req.method === 'POST' && data.action === 'sync') {
      if (data.id) {
        var one = await getById(ctx, auth.validateId(data.id) || '');
        if (!one) {
          auth.sendJson(res, 400, { error: 'Vencimento inválido.' });
          return;
        }
        var syncedOne = await syncRow(ctx, ctx.user.id, one);
        auth.sendJson(res, 200, publicRow(syncedOne));
        return;
      }
      await retryDue(ctx, ctx.user.id);
      auth.sendJson(res, 200, { ok: true });
      return;
    }

    if (req.method === 'POST' && data.action === 'renew') {
      var renewId = auth.validateId(data.id);
      var newDate = typeof data.expires_on === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.expires_on)
        ? data.expires_on
        : null;
      if (!renewId || !newDate) {
        auth.sendJson(res, 400, { error: 'Informe o vencimento e a nova data.' });
        return;
      }
      var current = await getById(ctx, renewId);
      if (!current) {
        auth.sendJson(res, 400, { error: 'Vencimento inválido.' });
        return;
      }
      var renewed = await patchRow(ctx, renewId, {
        expires_on: newDate,
        status: 'ativo',
        sync_status: 'pending'
      });
      if (!renewed.ok || !renewed.row) {
        auth.sendJson(res, 500, { error: 'Não foi possível renovar.' });
        return;
      }
      auth.sendJson(res, 200, publicRow(await syncRow(ctx, ctx.user.id, renewed.row)));
      return;
    }

    if (req.method === 'POST' && data.action === 'cancel') {
      var cancelId = auth.validateId(data.id);
      var cancelRow = cancelId ? await getById(ctx, cancelId) : null;
      if (!cancelRow) {
        auth.sendJson(res, 400, { error: 'Vencimento inválido.' });
        return;
      }
      await unsyncRow(ctx, ctx.user.id, cancelRow);
      var cancelled = await patchRow(ctx, cancelId, {
        status: 'cancelado',
        google_event_id: '',
        google_nudge_event_id: '',
        sync_status: 'synced',
        sync_error: ''
      });
      auth.sendJson(res, 200, publicRow(cancelled.row || cancelRow));
      return;
    }

    if (req.method === 'POST') {
      var built = buildFields(data, false);
      if (built.error) {
        auth.sendJson(res, 400, { error: built.error });
        return;
      }
      var client = await getClient(ctx, built.row.client_id);
      if (!client) {
        auth.sendJson(res, 400, { error: 'Cliente inválido.' });
        return;
      }
      built.row.status = built.row.status || 'ativo';
      built.row.sync_status = 'pending';
      var created = await fetchJson(
        endpoint,
        auth.serviceHeaders(ctx.serviceKey, 'return=representation'),
        'POST',
        built.row
      );
      if (!created.ok) {
        if (missingTable(created.text)) {
          auth.sendJson(res, 500, { error: tableHint(), code: 'missing-table' });
          return;
        }
        console.error('renewals api: insert failed', created.status);
        auth.sendJson(res, 500, { error: 'Não foi possível concluir a operação.' });
        return;
      }
      var createdRow = Array.isArray(created.data) ? created.data[0] : created.data;
      auth.sendJson(res, 201, publicRow(await syncRow(ctx, ctx.user.id, createdRow)));
      return;
    }

    var id = auth.validateId(data.id);
    if (!id) {
      auth.sendJson(res, 400, { error: 'Vencimento inválido.' });
      return;
    }

    if (req.method === 'PATCH') {
      var patchBuilt = buildFields(data, true);
      if (patchBuilt.error) {
        auth.sendJson(res, 400, { error: patchBuilt.error });
        return;
      }
      patchBuilt.row.sync_status = 'pending';
      var patched = await patchRow(ctx, id, patchBuilt.row);
      if (!patched.ok || !patched.row) {
        auth.sendJson(res, 400, { error: 'Vencimento inválido.' });
        return;
      }
      auth.sendJson(res, 200, publicRow(await syncRow(ctx, ctx.user.id, patched.row)));
      return;
    }

    var existing = await getById(ctx, id);
    if (existing) await unsyncRow(ctx, ctx.user.id, existing);
    var deleted = await fetchJson(
      endpoint + '?id=eq.' + encodeURIComponent(id),
      auth.serviceHeaders(ctx.serviceKey),
      'DELETE'
    );
    if (!deleted.ok) {
      auth.sendJson(res, 500, { error: 'Não foi possível concluir a operação.' });
      return;
    }
    auth.sendJson(res, 200, { success: true });
  } catch (err) {
    console.error('renewals api: unexpected error', err);
    auth.sendJson(res, 500, { error: 'Não foi possível concluir a operação.' });
  }
};
