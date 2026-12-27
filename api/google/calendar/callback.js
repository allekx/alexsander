var gcal = require('../../../lib/google-calendar');

function redirect(res, url) {
  res.statusCode = 302;
  res.setHeader('Location', url);
  res.setHeader('Cache-Control', 'no-store');
  res.end();
}

function query(req) {
  var url = new URL(req.url, 'https://www.identidadeweb.com');
  return url.searchParams;
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.end('Method Not Allowed');
    return;
  }

  var env = gcal.googleEnv();
  if (!env) {
    redirect(res, gcal.crmRedirect('config'));
    return;
  }

  var params = query(req);
  if (params.get('error')) {
    redirect(res, gcal.crmRedirect(params.get('error') === 'access_denied' ? 'denied' : 'erro'));
    return;
  }

  var code = params.get('code') || '';
  var state = gcal.verifyState(params.get('state') || '', env.stateSecret);
  if (!code || !state || !state.uid) {
    redirect(res, gcal.crmRedirect('erro'));
    return;
  }

  var supabaseUrl = process.env.SUPABASE_URL;
  var serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    redirect(res, gcal.crmRedirect('config'));
    return;
  }

  try {
    var tokens = await gcal.exchangeCode(code, env);
    if (!tokens) {
      redirect(res, gcal.crmRedirect('erro'));
      return;
    }
    var email = await gcal.googleEmail(tokens.access_token);
    var saved = await gcal.saveTokens(
      { supabaseUrl: supabaseUrl, serviceKey: serviceKey },
      state.uid,
      tokens,
      email
    );
    redirect(res, gcal.crmRedirect(saved ? 'ok' : 'sql'));
  } catch (err) {
    console.error('google calendar callback', err);
    redirect(res, gcal.crmRedirect('erro'));
  }
};
