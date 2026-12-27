var auth = require('../lib/crm-auth');
var renewalSync = require('../lib/renewal-sync');

var FIELDS =
  'id,name,company,contact_phone,contact_email,domain,domain_expires_on,tools,created_at,updated_at';

function publicClient(row, extra) {
  if (!row) return null;
  var out = {
    id: row.id,
    name: row.name,
    company: row.company || '',
    contact_phone: row.contact_phone || '',
    contact_email: row.contact_email || '',
    domain: row.domain || '',
    domain_expires_on: row.domain_expires_on || '',
    tools: row.tools || '',
    created_at: row.created_at,
    updated_at: row.updated_at
  };
  if (extra && extra.domain_renewal) out.domain_renewal = extra.domain_renewal;
  return out;
}

async function attachDomainRenewal(ctx, userId, clientRow, data) {
  if (!clientRow || !clientRow.domain_expires_on) return publicClient(clientRow);
  var syncGoogle = data && data.sync_google !== false;
  var result = await renewalSync.ensureClientDomainRenewal(ctx, userId, clientRow, { syncGoogle: syncGoogle });
  return publicClient(clientRow, { domain_renewal: renewalSync.publicRenewalHint(result) });
}

function validateName(value) {
  var name = auth.trimText(value, 120);
  return name || null;
}

function validateDate(value) {
  if (typeof value !== 'string' || !value) return '';
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value)) return null;
  return value;
}

function buildClientRow(data, partial) {
  var row = {};
  if (!partial || data.name !== undefined) {
    var name = validateName(data.name);
    if (!name) return { error: 'Nome é obrigatório.' };
    row.name = name;
  }
  if (!partial || data.company !== undefined) row.company = auth.trimText(data.company, 120);
  if (!partial || data.contact_phone !== undefined) {
    row.contact_phone = auth.trimText(data.contact_phone, 20);
  }
  if (!partial || data.contact_email !== undefined) {
    row.contact_email = auth.trimText(data.contact_email, 120);
  }
  if (!partial || data.domain !== undefined) row.domain = auth.trimText(data.domain, 200);
  if (!partial || data.domain_expires_on !== undefined) {
    var d = data.domain_expires_on ? validateDate(data.domain_expires_on) : '';
    if (data.domain_expires_on && d === null) return { error: 'Data de validade inválida.' };
    row.domain_expires_on = d || null;
  }
  if (!partial || data.tools !== undefined) row.tools = auth.trimText(data.tools, 500);
  row.updated_at = new Date().toISOString();
  return { row: row };
}

module.exports = async function handler(req, res) {
  var ctx = await auth.requireCrmAuth(req, res);
  if (!ctx) return;

  if (req.method !== 'GET' && req.method !== 'POST' && req.method !== 'PATCH' && req.method !== 'DELETE') {
    auth.sendJson(res, 405, { error: 'Method Not Allowed' });
    return;
  }

  var endpoint = auth.restUrl(ctx.supabaseUrl, '/rest/v1/clients');

  try {
    if (req.method === 'GET') {
      var listRes = await fetch(endpoint + '?select=' + FIELDS + '&order=name.asc', {
        method: 'GET',
        headers: auth.serviceHeaders(ctx.serviceKey)
      });
      if (!listRes.ok) {
        console.error('clients api: list failed', listRes.status, await listRes.text());
        auth.sendJson(res, 500, { error: 'Não foi possível concluir a operação.' });
        return;
      }
      var rows = await listRes.json();
      auth.sendJson(res, 200, Array.isArray(rows) ? rows.map(publicClient) : []);
      return;
    }

    var raw = await auth.readBody(req);
    var data = auth.parseJsonBody(raw);

    if (req.method === 'POST') {
      var built = buildClientRow(data, false);
      if (built.error) {
        auth.sendJson(res, 400, { error: built.error });
        return;
      }
      var createRes = await fetch(endpoint, {
        method: 'POST',
        headers: auth.serviceHeaders(ctx.serviceKey, 'return=representation'),
        body: JSON.stringify(built.row)
      });
      if (!createRes.ok) {
        console.error('clients api: insert failed', createRes.status, await createRes.text());
        auth.sendJson(res, 500, { error: 'Não foi possível concluir a operação.' });
        return;
      }
      var created = await createRes.json();
      var createdRow = Array.isArray(created) ? created[0] : created;
      auth.sendJson(res, 201, await attachDomainRenewal(ctx, ctx.user.id, createdRow, data));
      return;
    }

    var id = auth.validateId(data.id);
    if (!id) {
      auth.sendJson(res, 400, { error: 'Cliente inválido.' });
      return;
    }

    if (req.method === 'PATCH') {
      var patchBuilt = buildClientRow(data, true);
      if (patchBuilt.error) {
        auth.sendJson(res, 400, { error: patchBuilt.error });
        return;
      }
      var patchRes = await fetch(endpoint + '?id=eq.' + encodeURIComponent(id), {
        method: 'PATCH',
        headers: auth.serviceHeaders(ctx.serviceKey, 'return=representation'),
        body: JSON.stringify(patchBuilt.row)
      });
      if (!patchRes.ok) {
        console.error('clients api: update failed', patchRes.status, await patchRes.text());
        auth.sendJson(res, 500, { error: 'Não foi possível concluir a operação.' });
        return;
      }
      var patched = await patchRes.json();
      var patchedRow = Array.isArray(patched) ? patched[0] : patched;
      if (!patchedRow) {
        auth.sendJson(res, 400, { error: 'Cliente inválido.' });
        return;
      }
      auth.sendJson(res, 200, await attachDomainRenewal(ctx, ctx.user.id, patchedRow, data));
      return;
    }

    var deleteRes = await fetch(endpoint + '?id=eq.' + encodeURIComponent(id), {
      method: 'DELETE',
      headers: auth.serviceHeaders(ctx.serviceKey, 'return=representation')
    });
    if (!deleteRes.ok) {
      auth.sendJson(res, 500, { error: 'Não foi possível concluir a operação.' });
      return;
    }
    auth.sendJson(res, 200, { success: true });
  } catch (err) {
    console.error('clients api: unexpected error', err);
    auth.sendJson(res, 500, { error: 'Não foi possível concluir a operação.' });
  }
};