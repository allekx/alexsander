var gcal = require('../lib/google-calendar');
var utils = require('../lib/renewal-utils');
var auth = require('../lib/crm-auth');

function allowed(req) {
  var secret = process.env.CRON_SECRET || '';
  var header = req.headers.authorization || '';
  if (secret && header === 'Bearer ' + secret) return true;
  var ua = String(req.headers['user-agent'] || '');
  if (/vercel-cron/i.test(ua)) return true;
  return false;
}

async function listDue(ctx) {
  var now = new Date().toISOString();
  var res = await fetch(
    auth.restUrl(
      ctx.supabaseUrl,
      '/rest/v1/service_renewals?sync_status=in.(pending,error)&status=eq.ativo&or=(next_retry_at.is.null,next_retry_at.lte.' +
        encodeURIComponent(now) +
        ')&select=*&order=updated_at.asc&limit=20'
    ),
    { headers: auth.serviceHeaders(ctx.serviceKey) }
  );
  if (!res.ok) return [];
  var rows = await res.json();
  return Array.isArray(rows) ? rows : [];
}

async function accounts(ctx) {
  var res = await fetch(
    auth.restUrl(ctx.supabaseUrl, '/rest/v1/google_calendar_accounts?select=user_id'),
    { headers: auth.serviceHeaders(ctx.serviceKey) }
  );
  if (!res.ok) return [];
  var rows = await res.json();
  return Array.isArray(rows) ? rows : [];
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') {
    auth.sendJson(res, 405, { error: 'Method Not Allowed' });
    return;
  }
  if (!allowed(req)) {
    auth.sendJson(res, 401, { error: 'Não autorizado.' });
    return;
  }
  var supabaseUrl = process.env.SUPABASE_URL;
  var serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    auth.sendJson(res, 500, { error: 'Configuração indisponível.' });
    return;
  }
  var ctx = { supabaseUrl: supabaseUrl, serviceKey: serviceKey };
  try {
    var users = await accounts(ctx);
    var due = await listDue(ctx);
    var n = 0;
    for (var i = 0; i < due.length; i++) {
      var userId = users[0] && users[0].user_id;
      if (!userId) break;
      var access = await gcal.accessForUser(ctx, userId);
      if (!access.token) continue;
      var synced = await gcal.syncServiceRenewal(access.token, due[i], { name: '', company: '' });
      var fields = { updated_at: new Date().toISOString() };
      if (synced.error) {
        fields.sync_status = 'error';
        fields.sync_attempts = (due[i].sync_attempts || 0) + 1;
        fields.next_retry_at = utils.nextRetryAt(fields.sync_attempts);
        fields.sync_error = 'Falha ao sincronizar com o Google Agenda.';
      } else {
        fields.google_event_id = synced.google_event_id || '';
        fields.google_nudge_event_id = synced.google_nudge_event_id || '';
        fields.sync_status = 'synced';
        fields.sync_error = '';
        fields.sync_attempts = 0;
        fields.next_retry_at = null;
        n += 1;
      }
      await fetch(
        auth.restUrl(ctx.supabaseUrl, '/rest/v1/service_renewals?id=eq.' + encodeURIComponent(due[i].id)),
        {
          method: 'PATCH',
          headers: auth.serviceHeaders(ctx.serviceKey),
          body: JSON.stringify(fields)
        }
      );
    }
    auth.sendJson(res, 200, { retried: due.length, synced: n });
  } catch (err) {
    console.error('renewals-retry cron', err);
    auth.sendJson(res, 500, { error: 'Não foi possível concluir a operação.' });
  }
};
