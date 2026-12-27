var auth = require('./crm-auth');
var gcal = require('./google-calendar');
var utils = require('./renewal-utils');

var FIELDS =
  'id,client_id,service_name,service_type,identifier,expires_on,notes,remind_days,status,' +
  'google_event_id,google_nudge_event_id,sync_status,sync_error,sync_attempts,next_retry_at,created_at,updated_at';

function missingTable(text) {
  return /does not exist|PGRST205|Could not find the table/i.test(String(text || ''));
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

function renewalsEndpoint(ctx) {
  return auth.restUrl(ctx.supabaseUrl, '/rest/v1/service_renewals');
}

async function getClient(ctx, clientId) {
  var res = await fetchJson(
    auth.restUrl(ctx.supabaseUrl, '/rest/v1/clients?id=eq.' + encodeURIComponent(clientId) + '&select=id,name,company,domain'),
    auth.serviceHeaders(ctx.serviceKey)
  );
  if (!res.ok || !Array.isArray(res.data) || !res.data[0]) return null;
  return res.data[0];
}

async function getById(ctx, id) {
  var res = await fetchJson(
    renewalsEndpoint(ctx) + '?id=eq.' + encodeURIComponent(id) + '&select=' + FIELDS,
    auth.serviceHeaders(ctx.serviceKey)
  );
  if (!res.ok || !Array.isArray(res.data)) return null;
  return res.data[0] || null;
}

async function patchRow(ctx, id, fields) {
  fields.updated_at = new Date().toISOString();
  var res = await fetchJson(
    renewalsEndpoint(ctx) + '?id=eq.' + encodeURIComponent(id),
    auth.serviceHeaders(ctx.serviceKey, 'return=representation'),
    'PATCH',
    fields
  );
  var row = Array.isArray(res.data) ? res.data[0] : res.data;
  return { ok: res.ok, row: row, text: res.text };
}

async function syncRow(ctx, userId, row) {
  if (!row || !row.id) return row;
  var access = await gcal.accessForUser(ctx, userId);
  if (access.error === 'disconnected' || access.error === 'config') {
    await patchRow(ctx, row.id, {
      sync_status: 'pending',
      sync_error: 'Google Agenda não conectado. Use o sino no CRM para conectar.',
      next_retry_at: null
    });
    return (await getById(ctx, row.id)) || row;
  }
  if (access.error === 'revoked' || access.error === 'refresh') {
    await patchRow(ctx, row.id, {
      sync_status: 'revoked',
      sync_error: 'Autorize o Google Agenda de novo pelo sino do CRM.',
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

async function findDomainRenewal(ctx, clientId) {
  var res = await fetchJson(
    renewalsEndpoint(ctx) +
      '?client_id=eq.' + encodeURIComponent(clientId) +
      '&service_type=eq.dominio&status=neq.cancelado&order=updated_at.desc&limit=1&select=' + FIELDS,
    auth.serviceHeaders(ctx.serviceKey)
  );
  if (!res.ok || !Array.isArray(res.data) || !res.data[0]) return null;
  return res.data[0];
}

function normalizeDate(value) {
  if (!value) return '';
  return String(value).slice(0, 10);
}

async function ensureClientDomainRenewal(ctx, userId, client, opts) {
  opts = opts || {};
  var syncGoogle = opts.syncGoogle !== false;
  if (!client || !client.id) return { status: 'skipped' };
  var expires = normalizeDate(client.domain_expires_on);
  if (!expires || !/^\d{4}-\d{2}-\d{2}$/.test(expires)) return { status: 'skipped' };

  var identifier = auth.trimText(client.domain, 200);
  var existing = await findDomainRenewal(ctx, client.id);
  if (existing === null) {
    var probe = await fetchJson(
      renewalsEndpoint(ctx) + '?limit=1&select=id',
      auth.serviceHeaders(ctx.serviceKey)
    );
    if (!probe.ok && missingTable(probe.text)) return { status: 'missing-table' };
  }

  var row = existing;
  if (row) {
    var same = row.expires_on === expires && (row.identifier || '') === identifier;
    if (!same) {
      var patched = await patchRow(ctx, row.id, {
        expires_on: expires,
        identifier: identifier,
        service_name: 'Domínio',
        status: 'ativo',
        sync_status: 'pending',
        sync_error: ''
      });
      if (!patched.ok || !patched.row) return { status: 'error' };
      row = patched.row;
    }
  } else {
    var created = await fetchJson(
      renewalsEndpoint(ctx),
      auth.serviceHeaders(ctx.serviceKey, 'return=representation'),
      'POST',
      {
        client_id: client.id,
        service_name: 'Domínio',
        service_type: 'dominio',
        identifier: identifier,
        expires_on: expires,
        remind_days: [30, 15, 7, 1, 0],
        status: 'ativo',
        sync_status: 'pending',
        updated_at: new Date().toISOString()
      }
    );
    if (!created.ok) {
      if (missingTable(created.text)) return { status: 'missing-table' };
      return { status: 'error' };
    }
    row = Array.isArray(created.data) ? created.data[0] : created.data;
  }

  if (syncGoogle && row.sync_status !== 'synced') {
    row = await syncRow(ctx, userId, row);
  } else if (syncGoogle && row.sync_status === 'synced' && existing && (existing.expires_on !== expires || (existing.identifier || '') !== identifier)) {
    row = await syncRow(ctx, userId, row);
  }

  return { status: 'ok', row: row };
}

async function importMissingDomainRenewals(ctx, userId) {
  var res = await fetchJson(
    auth.restUrl(ctx.supabaseUrl, '/rest/v1/clients?domain_expires_on=not.is.null&select=id,name,company,domain,domain_expires_on&order=updated_at.desc&limit=40'),
    auth.serviceHeaders(ctx.serviceKey)
  );
  if (!res.ok || !Array.isArray(res.data)) return;
  for (var i = 0; i < res.data.length; i++) {
    var c = res.data[i];
    var existing = await findDomainRenewal(ctx, c.id);
    if (existing) continue;
    await ensureClientDomainRenewal(ctx, userId, c, { syncGoogle: true });
  }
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

function publicRenewalHint(result) {
  if (!result || result.status === 'skipped') return null;
  if (result.status === 'missing-table') {
    return {
      sync_status: 'missing-table',
      sync_error: 'Rode docs/supabase-service-renewals.sql no Supabase (tabela de vencimentos).'
    };
  }
  if (result.status !== 'ok' || !result.row) {
    return { sync_status: 'error', sync_error: 'Não foi possível registrar o vencimento do domínio.' };
  }
  return {
    sync_status: result.row.sync_status || 'pending',
    sync_error: result.row.sync_error || ''
  };
}

module.exports = {
  FIELDS: FIELDS,
  missingTable: missingTable,
  fetchJson: fetchJson,
  getById: getById,
  patchRow: patchRow,
  syncRow: syncRow,
  unsyncRow: unsyncRow,
  retryDue: retryDue,
  ensureClientDomainRenewal: ensureClientDomainRenewal,
  importMissingDomainRenewals: importMissingDomainRenewals,
  publicRenewalHint: publicRenewalHint
};