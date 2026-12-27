var auth = require('../../../lib/crm-auth');
var gcal = require('../../../lib/google-calendar');

module.exports = async function handler(req, res) {
  var ctx = await auth.requireCrmAuth(req, res);
  if (!ctx) return;

  if (req.method !== 'GET') {
    auth.sendJson(res, 405, { error: 'Method Not Allowed' });
    return;
  }

  var env = gcal.googleEnv();
  if (!env) {
    auth.sendJson(res, 500, {
      error: 'Configure GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET na Vercel.',
      redirect_uri: gcal.redirectUri()
    });
    return;
  }

  auth.sendJson(res, 200, {
    url: gcal.authUrl(ctx.user.id, env),
    redirect_uri: env.redirectUri
  });
};
