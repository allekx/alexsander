var auth = require('../lib/crm-auth');
var notify = require('../lib/notify');
var utils = require('../lib/renewal-utils');

function missingTable(text) {
  return /does not exist|PGRST205|Could not find the table/i.test(String(text || ''));
}

async function readSettings(ctx) {
  var res = await fetch(
    auth.restUrl(ctx.supabaseUrl, '/rest/v1/notification_settings?id=eq.1&select=*'),
    { headers: auth.serviceHeaders(ctx.serviceKey) }
  );
  var text = await res.text();
  if (!res.ok) return { ok: false, text: text, row: null };
  var rows = [];
  try { rows = JSON.parse(text); } catch (err) { rows = []; }
  return { ok: true, row: Array.isArray(rows) ? rows[0] : null };
}

async function readLog(ctx) {
  var res = await fetch(
    auth.restUrl(ctx.supabaseUrl, '/rest/v1/notification_log?select=id,renewal_id,channel,status,detail,created_at&order=created_at.desc&limit=50'),
    { headers: auth.serviceHeaders(ctx.serviceKey) }
  );
  if (!res.ok) return [];
  var rows = await res.json();
  return Array.isArray(rows) ? rows : [];
}

module.exports = async function handler(req, res) {
  var ctx = await auth.requireCrmAuth(req, res);
  if (!ctx) return;

  if (req.method !== 'GET' && req.method !== 'PATCH') {
    auth.sendJson(res, 405, { error: 'Method Not Allowed' });
    return;
  }

  try {
    if (req.method === 'GET') {
      var current = await readSettings(ctx);
      if (!current.ok) {
        if (missingTable(current.text)) {
          auth.sendJson(res, 200, {
            settings: notify.publicSettings(null),
            log: [],
            hint: 'Rode docs/supabase-service-renewals.sql no Supabase.'
          });
          return;
        }
        auth.sendJson(res, 500, { error: 'Não foi possível concluir a operação.' });
        return;
      }
      var settings = notify.isWhatsAppReady(current.row);
      auth.sendJson(res, 200, { settings: settings, log: await readLog(ctx) });
      return;
    }

    var raw = await auth.readBody(req);
    var data = auth.parseJsonBody(raw);
    var row = {
      id: 1,
      sender_phone: notify.digits(data.sender_phone).slice(0, 20),
      dest_phone: notify.digits(data.dest_phone).slice(0, 20),
      enabled: data.enabled === true,
      remind_days: utils.parseRemindDays(data.remind_days),
      provider: data.provider === 'whatsapp_cloud' ? 'whatsapp_cloud' : 'none',
      updated_at: new Date().toISOString()
    };
    if (row.enabled && row.provider === 'whatsapp_cloud' && !process.env.WHATSAPP_CLOUD_TOKEN) {
      row.enabled = false;
      row.provider = 'none';
    }
    var saved = await fetch(
      auth.restUrl(ctx.supabaseUrl, '/rest/v1/notification_settings?on_conflict=id'),
      {
        method: 'POST',
        headers: auth.serviceHeaders(ctx.serviceKey, 'resolution=merge-duplicates,return=representation'),
        body: JSON.stringify(row)
      }
    );
    var text = await saved.text();
    if (!saved.ok) {
      if (missingTable(text)) {
        auth.sendJson(res, 500, { error: 'Rode docs/supabase-service-renewals.sql no Supabase.' });
        return;
      }
      auth.sendJson(res, 500, { error: 'Não foi possível salvar.' });
      return;
    }
    var parsed = [];
    try { parsed = JSON.parse(text); } catch (err) { parsed = []; }
    var stored = Array.isArray(parsed) ? parsed[0] : parsed;
    auth.sendJson(res, 200, { settings: notify.isWhatsAppReady(stored), log: await readLog(ctx) });
  } catch (err) {
    console.error('notify-settings api', err);
    auth.sendJson(res, 500, { error: 'Não foi possível concluir a operação.' });
  }
};
