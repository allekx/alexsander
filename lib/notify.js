/**
 * Provedores de notificação. WhatsApp Cloud API fica desligado
 * até o administrador configurar token e autorizar o envio.
 * Não usa WhatsApp Web, QR Code nem libs extraoficiais.
 */

function digits(value) {
  return String(value || '').replace(/\D/g, '');
}

function waE164(value) {
  var d = digits(value);
  if (d.length === 11) return '55' + d;
  if (d.length === 12 && d.indexOf('55') !== 0) return '55' + d;
  return d;
}

function waLink(dest, text) {
  var to = waE164(dest);
  if (to.length < 12) return '';
  return 'https://wa.me/' + to + '?text=' + encodeURIComponent(text || '');
}

function publicSettings(row) {
  var s = row || {};
  return {
    sender_phone: s.sender_phone || '',
    dest_phone: s.dest_phone || '',
    enabled: s.enabled === true,
    remind_days: Array.isArray(s.remind_days) ? s.remind_days : [30, 15, 7, 1, 0],
    provider: s.provider === 'whatsapp_cloud' ? 'whatsapp_cloud' : 'none',
    cloud_configured: !!(process.env.WHATSAPP_CLOUD_TOKEN && process.env.WHATSAPP_CLOUD_PHONE_ID),
    ready: false
  };
}

function isWhatsAppReady(settings) {
  var s = publicSettings(settings);
  s.ready = !!(
    s.enabled &&
    s.provider === 'whatsapp_cloud' &&
    s.cloud_configured &&
    digits(s.dest_phone).length >= 10
  );
  return s;
}

async function sendWhatsApp(settings, text) {
  var ready = isWhatsAppReady(settings);
  if (!ready.ready) {
    return { skipped: true, reason: 'WhatsApp desativado ou sem provedor oficial configurado.' };
  }
  var token = process.env.WHATSAPP_CLOUD_TOKEN;
  var phoneId = process.env.WHATSAPP_CLOUD_PHONE_ID || '';
  var to = digits(settings.dest_phone);
  var res = await fetch('https://graph.facebook.com/v21.0/' + encodeURIComponent(phoneId) + '/messages', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: to,
      type: 'text',
      text: { body: String(text || '').slice(0, 1000) }
    })
  });
  if (!res.ok) {
    var errText = await res.text();
    console.error('whatsapp cloud: send failed', res.status);
    return { skipped: false, ok: false, error: 'Falha no envio oficial.' , detailStatus: res.status, detailLen: errText.length };
  }
  return { skipped: false, ok: true };
}

module.exports = {
  publicSettings: publicSettings,
  isWhatsAppReady: isWhatsAppReady,
  sendWhatsApp: sendWhatsApp,
  digits: digits,
  waE164: waE164,
  waLink: waLink
};
