var crypto = require('crypto');
var auth = require('./crm-auth');
var renewalUtils = require('./renewal-utils');

var SCOPES = 'https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/userinfo.email';
var TABLE = '/rest/v1/google_calendar_accounts';

function siteOrigin() {
  return String(process.env.PUBLIC_SITE_URL || 'https://www.identidadeweb.com').replace(/\/$/, '');
}

function redirectUri() {
  return process.env.GOOGLE_REDIRECT_URI || siteOrigin() + '/api/google/calendar/callback';
}

function googleEnv() {
  var clientId = process.env.GOOGLE_CLIENT_ID || '';
  var clientSecret = process.env.GOOGLE_CLIENT_SECRET || '';
  if (!clientId || !clientSecret) return null;
  return {
    clientId: clientId,
    clientSecret: clientSecret,
    redirectUri: redirectUri(),
    stateSecret: process.env.GOOGLE_STATE_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || ''
  };
}

function b64url(value) {
  var buf = Buffer.isBuffer(value) ? value : Buffer.from(String(value));
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function signState(payload, secret) {
  var body = b64url(JSON.stringify(payload));
  var sig = b64url(crypto.createHmac('sha256', secret).update(body).digest());
  return body + '.' + sig;
}

function verifyState(state, secret) {
  if (!state || typeof state !== 'string') return null;
  var parts = state.split('.');
  if (parts.length !== 2) return null;
  var expected = b64url(crypto.createHmac('sha256', secret).update(parts[0]).digest());
  var a = Buffer.from(expected);
  var b = Buffer.from(parts[1]);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  var padded = parts[0].replace(/-/g, '+').replace(/_/g, '/');
  while (padded.length % 4) padded += '=';
  try {
    var data = JSON.parse(Buffer.from(padded, 'base64').toString('utf8'));
  } catch (err) {
    return null;
  }
  if (!data || !data.uid || !data.exp || Date.now() > data.exp) return null;
  return data;
}

function authUrl(userId, env) {
  var state = signState({ uid: userId, exp: Date.now() + 10 * 60 * 1000 }, env.stateSecret);
  var params = new URLSearchParams({
    client_id: env.clientId,
    redirect_uri: env.redirectUri,
    response_type: 'code',
    scope: SCOPES,
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    state: state
  });
  return 'https://accounts.google.com/o/oauth2/v2/auth?' + params.toString();
}

function crmRedirect(status) {
  return siteOrigin() + '/crm/?gcal=' + encodeURIComponent(status || 'ok');
}

async function exchangeCode(code, env) {
  var body = new URLSearchParams({
    code: code,
    client_id: env.clientId,
    client_secret: env.clientSecret,
    redirect_uri: env.redirectUri,
    grant_type: 'authorization_code'
  });
  var res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString()
  });
  var data = await res.json();
  if (!res.ok || !data.access_token) {
    console.error('google calendar: token exchange failed', res.status, data);
    return null;
  }
  return data;
}

async function refreshAccess(refreshToken, env) {
  var body = new URLSearchParams({
    refresh_token: refreshToken,
    client_id: env.clientId,
    client_secret: env.clientSecret,
    grant_type: 'refresh_token'
  });
  var res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString()
  });
  var data = await res.json();
  if (!res.ok || !data.access_token) {
    console.error('google calendar: refresh failed', res.status, data);
    return null;
  }
  return data;
}

async function googleEmail(accessToken) {
  var res = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
    headers: { Authorization: 'Bearer ' + accessToken }
  });
  if (!res.ok) return '';
  var data = await res.json();
  return data.email || '';
}

async function getAccount(ctx, userId) {
  var res = await fetch(
    auth.restUrl(ctx.supabaseUrl, TABLE + '?user_id=eq.' + encodeURIComponent(userId) + '&select=*'),
    { method: 'GET', headers: auth.serviceHeaders(ctx.serviceKey) }
  );
  if (!res.ok) {
    console.error('google calendar: get account failed', res.status, await res.text());
    return null;
  }
  var rows = await res.json();
  return Array.isArray(rows) && rows[0] ? rows[0] : null;
}

function expiryIso(expiresIn) {
  var ms = (Number(expiresIn) || 3600) * 1000;
  return new Date(Date.now() + ms - 30000).toISOString();
}

async function upsertAccount(ctx, row) {
  var res = await fetch(auth.restUrl(ctx.supabaseUrl, TABLE + '?on_conflict=user_id'), {
    method: 'POST',
    headers: auth.serviceHeaders(ctx.serviceKey, 'resolution=merge-duplicates,return=representation'),
    body: JSON.stringify(row)
  });
  if (!res.ok) {
    console.error('google calendar: upsert failed', res.status, await res.text());
    return false;
  }
  return true;
}

async function saveTokens(ctx, userId, tokens, email) {
  var existing = await getAccount(ctx, userId);
  var refresh = tokens.refresh_token || (existing && existing.refresh_token) || '';
  if (!refresh) return false;
  return upsertAccount(ctx, {
    user_id: userId,
    refresh_token: refresh,
    access_token: tokens.access_token || '',
    access_token_expires_at: expiryIso(tokens.expires_in),
    google_email: email || (existing && existing.google_email) || '',
    updated_at: new Date().toISOString()
  });
}

async function validAccessToken(ctx, env, account) {
  if (!account || !account.refresh_token) return null;
  var exp = account.access_token_expires_at ? Date.parse(account.access_token_expires_at) : 0;
  if (account.access_token && exp && Date.now() < exp) return account.access_token;
  var refreshed = await refreshAccess(account.refresh_token, env);
  if (!refreshed) return null;
  await saveTokens(ctx, account.user_id, refreshed, account.google_email);
  return refreshed.access_token;
}

function isRevokedError(data) {
  var err = data && (data.error || data.error_description || '');
  return /invalid_grant|revoked|unauthorized/i.test(String(err));
}

async function accessForUser(ctx, userId) {
  var env = googleEnv();
  if (!env) return { error: 'config' };
  var account = await getAccount(ctx, userId);
  if (!account || !account.refresh_token) return { error: 'disconnected' };
  var exp = account.access_token_expires_at ? Date.parse(account.access_token_expires_at) : 0;
  if (account.access_token && exp && Date.now() < exp) {
    return { token: account.access_token, email: account.google_email || '' };
  }
  var refreshed = await refreshAccess(account.refresh_token, env);
  if (!refreshed) {
    return { error: isRevokedError({}) ? 'revoked' : 'refresh' };
  }
  await saveTokens(ctx, userId, refreshed, account.google_email);
  return { token: refreshed.access_token, email: account.google_email || '' };
}

async function calendarRequest(accessToken, method, eventId, payload) {
  var url = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
  if (eventId) url += '/' + encodeURIComponent(eventId);
  var res = await fetch(url, {
    method: method,
    headers: {
      Authorization: 'Bearer ' + accessToken,
      'Content-Type': 'application/json'
    },
    body: payload ? JSON.stringify(payload) : undefined
  });
  var text = await res.text();
  var data = {};
  try { data = text ? JSON.parse(text) : {}; } catch (err) { data = { raw: text }; }
  return { ok: res.ok, status: res.status, data: data };
}

async function upsertEvent(accessToken, eventId, payload) {
  if (eventId) {
    var patched = await calendarRequest(accessToken, 'PATCH', eventId, payload);
    if (patched.ok && patched.data && patched.data.id) return { id: patched.data.id };
    if (patched.status !== 404) return { error: true, status: patched.status };
  }
  var created = await calendarRequest(accessToken, 'POST', '', payload);
  if (created.ok && created.data && created.data.id) return { id: created.data.id };
  return { error: true, status: created.status };
}

async function deleteEvent(accessToken, eventId) {
  if (!eventId) return true;
  var res = await calendarRequest(accessToken, 'DELETE', eventId);
  return res.ok || res.status === 404 || res.status === 410;
}

async function syncServiceRenewal(accessToken, row, client) {
  var main = await upsertEvent(accessToken, row.google_event_id, renewalUtils.mainEventPayload(row, client));
  if (main.error) return { error: true, status: main.status };
  var nudgeId = row.google_nudge_event_id || '';
  if (renewalUtils.needsNudge(row.remind_days, row.expires_on)) {
    var nudge = await upsertEvent(accessToken, nudgeId, renewalUtils.nudgeEventPayload(row, client));
    if (nudge.error) return { error: true, status: nudge.status, google_event_id: main.id };
    nudgeId = nudge.id;
  } else if (nudgeId) {
    await deleteEvent(accessToken, nudgeId);
    nudgeId = '';
  }
  return { google_event_id: main.id, google_nudge_event_id: nudgeId };
}

async function unsyncServiceRenewal(accessToken, row) {
  await deleteEvent(accessToken, row.google_event_id);
  await deleteEvent(accessToken, row.google_nudge_event_id);
  return true;
}

function addDaysISO(value, days) {
  var m = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '';
  var d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days);
  var mm = d.getMonth() + 1;
  var dd = d.getDate();
  return d.getFullYear() + '-' + (mm < 10 ? '0' : '') + mm + '-' + (dd < 10 ? '0' : '') + dd;
}

function eventPayload(item) {
  var start = String(item.domain_expires_on || '').slice(0, 10);
  var domain = String(item.domain || '').replace(/^\s+|\s+$/g, '');
  var name = String(item.name || '').replace(/^\s+|\s+$/g, '');
  var company = String(item.company || '').replace(/^\s+|\s+$/g, '');
  var title = 'Renovar domínio' + (domain ? ': ' + domain : '') + (name ? ' (' + name + ')' : '');
  var description = 'Cliente: ' + name +
    '\nEmpresa: ' + (company || '—') +
    '\nDomínio: ' + (domain || '—') +
    '\nValidade: ' + start +
    '\n\nIdentidade Web. Lembrete do CRM. O Google Agenda pode avisar no celular e no WhatsApp.';
  return {
    summary: title.slice(0, 200),
    description: description.slice(0, 2000),
    start: { date: start },
    end: { date: addDaysISO(start, 1) },
    reminders: {
      useDefault: false,
      overrides: [
        { method: 'popup', minutes: 60 * 24 },
        { method: 'popup', minutes: 60 * 24 * 7 },
        { method: 'email', minutes: 60 * 24 }
      ]
    }
  };
}

async function createEvent(accessToken, item) {
  var payload = eventPayload(item);
  var res = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + accessToken,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });
  if (!res.ok) {
    console.error('google calendar: create event failed', res.status, await res.text());
    return null;
  }
  return res.json();
}

async function deleteAccount(ctx, userId) {
  var res = await fetch(
    auth.restUrl(ctx.supabaseUrl, TABLE + '?user_id=eq.' + encodeURIComponent(userId)),
    { method: 'DELETE', headers: auth.serviceHeaders(ctx.serviceKey) }
  );
  return res.ok;
}

module.exports = {
  googleEnv: googleEnv,
  redirectUri: redirectUri,
  authUrl: authUrl,
  verifyState: verifyState,
  exchangeCode: exchangeCode,
  googleEmail: googleEmail,
  getAccount: getAccount,
  saveTokens: saveTokens,
  validAccessToken: validAccessToken,
  createEvent: createEvent,
  upsertEvent: upsertEvent,
  deleteEvent: deleteEvent,
  syncServiceRenewal: syncServiceRenewal,
  unsyncServiceRenewal: unsyncServiceRenewal,
  accessForUser: accessForUser,
  crmRedirect: crmRedirect,
  deleteAccount: deleteAccount,
  addDaysISO: addDaysISO
};
