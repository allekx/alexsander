var auth = require('../../../lib/crm-auth');
var gcal = require('../../../lib/google-calendar');

function publicStatus(account) {
  if (!account || !account.refresh_token) return { connected: false, email: '' };
  return { connected: true, email: account.google_email || '' };
}

module.exports = async function handler(req, res) {
  var ctx = await auth.requireCrmAuth(req, res);
  if (!ctx) return;

  if (req.method !== 'GET' && req.method !== 'POST' && req.method !== 'DELETE') {
    auth.sendJson(res, 405, { error: 'Method Not Allowed' });
    return;
  }

  try {
    if (req.method === 'GET') {
      var account = await gcal.getAccount(ctx, ctx.user.id);
      auth.sendJson(res, 200, publicStatus(account));
      return;
    }

    if (req.method === 'DELETE') {
      var removed = await gcal.deleteAccount(ctx, ctx.user.id);
      auth.sendJson(res, removed ? 200 : 500, removed
        ? { connected: false }
        : { error: 'Não foi possível desconectar.' });
      return;
    }

    var env = gcal.googleEnv();
    if (!env) {
      auth.sendJson(res, 500, { error: 'Google Agenda não está configurado.' });
      return;
    }
    var linked = await gcal.getAccount(ctx, ctx.user.id);
    var access = await gcal.validAccessToken(ctx, env, linked);
    if (!access) {
      auth.sendJson(res, 409, { error: 'Conecte o Google Agenda no sino do CRM.' });
      return;
    }

    var raw = await auth.readBody(req);
    var data = auth.parseJsonBody(raw);
    var items = Array.isArray(data.items) ? data.items : [data];
    var created = 0;
    var failed = 0;
    for (var i = 0; i < items.length && i < 40; i++) {
      var item = items[i] || {};
      var date = typeof item.domain_expires_on === 'string' ? item.domain_expires_on.slice(0, 10) : '';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        failed += 1;
        continue;
      }
      var event = await gcal.createEvent(access, {
        name: auth.trimText(item.name, 120),
        company: auth.trimText(item.company, 120),
        domain: auth.trimText(item.domain, 200),
        domain_expires_on: date
      });
      if (event) created += 1;
      else failed += 1;
    }
    if (!created) {
      auth.sendJson(res, 400, { error: 'Não foi possível criar o evento no Google Agenda.' });
      return;
    }
    auth.sendJson(res, 200, { created: created, failed: failed });
  } catch (err) {
    console.error('google calendar api', err);
    auth.sendJson(res, 500, { error: 'Não foi possível concluir a operação.' });
  }
};
