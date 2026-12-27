var auth = require('../lib/crm-auth');

var FIELDS = 'id,client_id,cycle,amount,payment_date,created_at,updated_at';

function publicBilling(row) {
  if (!row) return null;
  return {
    id: row.id,
    client_id: row.client_id,
    cycle: row.cycle,
    amount: row.amount,
    payment_date: row.payment_date || '',
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

function validateCycle(value) {
  return value === 'mensal' || value === 'anual' ? value : null;
}

function validateAmount(value) {
  var n;
  if (typeof value === 'number') {
    n = value;
  } else if (typeof value === 'string') {
    var digits = value.replace(/\D/g, '');
    if (digits) {
      n = parseInt(digits, 10) / 100;
    } else {
      var s = value.replace(/\s/g, '');
      if (s.indexOf(',') !== -1) {
        s = s.replace(/\./g, '').replace(',', '.');
      }
      n = Number(s);
    }
  } else {
    return null;
  }
  if (!isFinite(n) || n < 0) return null;
  return Math.round(n * 100) / 100;
}

function validateDate(value) {
  if (!value) return '';
  if (typeof value !== 'string' || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value)) return null;
  return value;
}

function missingTable(text) {
  return /does not exist|PGRST205|Could not find the table/i.test(String(text || ''));
}

function dbSetupError(detail) {
  if (missingTable(detail)) {
    return 'Módulo financeiro não está no banco. No Supabase SQL Editor, rode docs/supabase-crm-funnel-clients.sql ou docs/supabase-service-renewals.sql.';
  }
  if (/23503|foreign key/i.test(String(detail || ''))) {
    return 'Cliente não encontrado. Atualize a página e tente de novo.';
  }
  return 'Não foi possível concluir a operação.';
}

module.exports = async function handler(req, res) {
  var ctx = await auth.requireCrmAuth(req, res);
  if (!ctx) return;

  if (req.method !== 'GET' && req.method !== 'POST' && req.method !== 'PATCH' && req.method !== 'DELETE') {
    auth.sendJson(res, 405, { error: 'Method Not Allowed' });
    return;
  }

  var endpoint = auth.restUrl(ctx.supabaseUrl, '/rest/v1/client_billing');

  try {
    if (req.method === 'GET') {
      var listRes = await fetch(endpoint + '?select=' + FIELDS + '&order=payment_date.desc.nullslast', {
        method: 'GET',
        headers: auth.serviceHeaders(ctx.serviceKey)
      });
      if (!listRes.ok) {
        var listDetail = await listRes.text();
        console.error('finance api: list failed', listRes.status, listDetail);
        auth.sendJson(res, missingTable(listDetail) ? 503 : 500, { error: dbSetupError(listDetail) });
        return;
      }
      var rows = await listRes.json();
      auth.sendJson(res, 200, Array.isArray(rows) ? rows.map(publicBilling) : []);
      return;
    }

    var raw = await auth.readBody(req);
    var data = auth.parseJsonBody(raw);

    if (req.method === 'POST') {
      var clientId = auth.validateId(data.client_id);
      var cycle = validateCycle(data.cycle);
      var amount = validateAmount(data.amount);
      var payDate = data.payment_date ? validateDate(data.payment_date) : '';
      if (!clientId) {
        auth.sendJson(res, 400, { error: 'Cliente inválido.' });
        return;
      }
      if (!cycle) {
        auth.sendJson(res, 400, { error: 'Ciclo inválido.' });
        return;
      }
      if (amount === null) {
        auth.sendJson(res, 400, { error: 'Valor inválido.' });
        return;
      }
      if (data.payment_date && payDate === null) {
        auth.sendJson(res, 400, { error: 'Data inválida.' });
        return;
      }
      var createRes = await fetch(endpoint, {
        method: 'POST',
        headers: auth.serviceHeaders(ctx.serviceKey, 'return=representation'),
        body: JSON.stringify({
          client_id: clientId,
          cycle: cycle,
          amount: amount,
          payment_date: payDate || null,
          updated_at: new Date().toISOString()
        })
      });
      if (!createRes.ok) {
        var createDetail = await createRes.text();
        console.error('finance api: insert failed', createRes.status, createDetail);
        auth.sendJson(res, missingTable(createDetail) ? 503 : 500, { error: dbSetupError(createDetail) });
        return;
      }
      var created = await createRes.json();
      var createdRow = Array.isArray(created) ? created[0] : created;
      auth.sendJson(res, 201, publicBilling(createdRow));
      return;
    }

    var id = auth.validateId(data.id);
    if (!id) {
      auth.sendJson(res, 400, { error: 'Registro inválido.' });
      return;
    }

    if (req.method === 'PATCH') {
      var patch = { updated_at: new Date().toISOString() };
      if (data.client_id !== undefined) {
        var nextClient = auth.validateId(data.client_id);
        if (!nextClient) {
          auth.sendJson(res, 400, { error: 'Cliente inválido.' });
          return;
        }
        patch.client_id = nextClient;
      }
      if (data.cycle !== undefined) {
        var nextCycle = validateCycle(data.cycle);
        if (!nextCycle) {
          auth.sendJson(res, 400, { error: 'Ciclo inválido.' });
          return;
        }
        patch.cycle = nextCycle;
      }
      if (data.amount !== undefined) {
        var nextAmount = validateAmount(data.amount);
        if (nextAmount === null) {
          auth.sendJson(res, 400, { error: 'Valor inválido.' });
          return;
        }
        patch.amount = nextAmount;
      }
      if (data.payment_date !== undefined) {
        var nextDate = data.payment_date ? validateDate(data.payment_date) : '';
        if (data.payment_date && nextDate === null) {
          auth.sendJson(res, 400, { error: 'Data inválida.' });
          return;
        }
        patch.payment_date = nextDate || null;
      }
      var patchRes = await fetch(endpoint + '?id=eq.' + encodeURIComponent(id), {
        method: 'PATCH',
        headers: auth.serviceHeaders(ctx.serviceKey, 'return=representation'),
        body: JSON.stringify(patch)
      });
      if (!patchRes.ok) {
        auth.sendJson(res, 500, { error: 'Não foi possível concluir a operação.' });
        return;
      }
      var patched = await patchRes.json();
      var patchedRow = Array.isArray(patched) ? patched[0] : patched;
      if (!patchedRow) {
        auth.sendJson(res, 400, { error: 'Registro inválido.' });
        return;
      }
      auth.sendJson(res, 200, publicBilling(patchedRow));
      return;
    }

    var deleteRes = await fetch(endpoint + '?id=eq.' + encodeURIComponent(id), {
      method: 'DELETE',
      headers: auth.serviceHeaders(ctx.serviceKey)
    });
    if (!deleteRes.ok) {
      auth.sendJson(res, 500, { error: 'Não foi possível concluir a operação.' });
      return;
    }
    auth.sendJson(res, 200, { success: true });
  } catch (err) {
    console.error('finance api: unexpected error', err);
    auth.sendJson(res, 500, { error: 'Não foi possível concluir a operação.' });
  }
};