var auth = require('../lib/crm-auth');
var notify = require('../lib/notify');
var utils = require('../lib/renewal-utils');
var gcal = require('../lib/google-calendar');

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

  if (req.method !== 'GET' && req.method !== 'PATCH' && req.method !== 'POST') {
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

    if (req.method === 'POST' && data.action === 'test') {
      var currentTest = await readSettings(ctx);
      var storedSettings = currentTest.row || {};
      var dest = storedSettings.dest_phone || '';
      var message = 'Teste Identidade Web: fluxo de aviso de vencimento. Se você recebeu isso, o número cadastrado no CRM está certo.';
      var calendar = { ok: false, error: '' };
      var access = await gcal.accessForUser(ctx, ctx.user.id);
      if (access.token) {
        var manausStamp = function (ms) {
          var parts = new Intl.DateTimeFormat('en-GB', {
            timeZone: 'America/Manaus',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hourCycle: 'h23'
          }).formatToParts(new Date(ms));
          var get = function (type) {
            for (var i = 0; i < parts.length; i++) if (parts[i].type === type) return parts[i].value;
            return '00';
          };
          return get('year') + '-' + get('month') + '-' + get('day') + 'T' + get('hour') + ':' + get('minute') + ':' + get('second');
        };
        var startMs = Date.now() + 3 * 60 * 1000;
        var created = await gcal.upsertEvent(access.token, '', {
          summary: 'Teste Identidade Web: aviso de vencimento',
          description: message + '\nFuso: America/Manaus',
          start: { dateTime: manausStamp(startMs), timeZone: 'America/Manaus' },
          end: { dateTime: manausStamp(startMs + 15 * 60 * 1000), timeZone: 'America/Manaus' },
          reminders: {
            useDefault: false,
            overrides: [
              { method: 'popup', minutes: 0 },
              { method: 'email', minutes: 0 }
            ]
          }
        });
        calendar.ok = !created.error && !!created.id;
        if (!calendar.ok) calendar.error = 'Não foi possível criar o evento de teste na Agenda.';
      } else {
        calendar.error = 'Google Agenda não conectado.';
      }

      var cloud = await notify.sendWhatsApp(storedSettings, message);
      var link = notify.waLink(dest, message);
      await fetch(auth.restUrl(ctx.supabaseUrl, '/rest/v1/notification_log'), {
        method: 'POST',
        headers: auth.serviceHeaders(ctx.serviceKey),
        body: JSON.stringify([
          {
            channel: 'google_calendar',
            status: calendar.ok ? 'ok' : 'erro',
            detail: calendar.ok ? 'Evento de teste criado.' : calendar.error
          },
          {
            channel: 'whatsapp',
            status: cloud.ok ? 'ok' : (link ? 'manual' : 'erro'),
            detail: cloud.ok
              ? 'Enviado pela Cloud API.'
              : (link ? 'Cloud API desligada. Abrir conversa no número cadastrado.' : 'Cadastre o WhatsApp destinatário.')
          }
        ])
      });
      auth.sendJson(res, 200, {
        calendar: calendar,
        whatsapp: {
          automatic: !!cloud.ok,
          skipped: !cloud.ok,
          reason: cloud.reason || cloud.error || '',
          wa_link: cloud.ok ? '' : link,
          dest: dest ? notify.waE164(dest) : ''
        },
        settings: notify.isWhatsAppReady(storedSettings),
        log: await readLog(ctx)
      });
      return;
    }

    if (req.method === 'POST') {
      auth.sendJson(res, 400, { error: 'Ação inválida.' });
      return;
    }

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
