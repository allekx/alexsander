var ALLOWED_ORIGINS = [
  'https://www.identidadeweb.com',
  'https://identidadeweb.com',
  'http://localhost:3000',
  'http://localhost:4173',
  'http://localhost:5173',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:5500'
];

var UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function setCors(req, res) {
  var origin = req.headers.origin || '';
  if (ALLOWED_ORIGINS.indexOf(origin) !== -1) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Vary', 'Origin');
}

function sendJson(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

function unauthorized(res) {
  sendJson(res, 401, { error: 'Não autorizado.' });
}

function getBearerToken(req) {
  var header = req.headers.authorization || '';
  if (typeof header !== 'string') return '';
  var parts = header.replace(/^\s+|\s+$/g, '').split(/\s+/);
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer') return '';
  return parts[1] || '';
}

function readBody(req, maxSize) {
  var limit = maxSize || 8192;
  return new Promise(function (resolve, reject) {
    var chunks = [];
    var size = 0;
    req.on('data', function (chunk) {
      size += chunk.length;
      if (size > limit) {
        reject(new Error('payload-too-large'));
        req.destroy();
        return;
      }
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });
    req.on('end', function () {
      resolve(Buffer.concat(chunks).toString('utf8'));
    });
    req.on('error', reject);
  });
}

function parseJsonBody(raw) {
  if (!raw) return {};
  return JSON.parse(raw);
}

function restUrl(supabaseUrl, path) {
  return String(supabaseUrl).replace(/\/$/, '') + path;
}

function serviceHeaders(serviceKey, prefer) {
  var headers = {
    apikey: serviceKey,
    Authorization: 'Bearer ' + serviceKey,
    'Content-Type': 'application/json'
  };
  if (prefer) headers.Prefer = prefer;
  return headers;
}

async function fetchAuthUser(supabaseUrl, serviceKey, token) {
  var response = await fetch(restUrl(supabaseUrl, '/auth/v1/user'), {
    method: 'GET',
    headers: {
      apikey: serviceKey,
      Authorization: 'Bearer ' + token
    }
  });
  if (!response.ok) return null;
  return response.json();
}

async function requireCrmAuth(req, res) {
  if (req.method === 'OPTIONS') {
    setCors(req, res);
    res.statusCode = 204;
    res.end();
    return null;
  }
  setCors(req, res);
  var token = getBearerToken(req);
  if (!token) {
    unauthorized(res);
    return null;
  }
  var supabaseUrl = process.env.SUPABASE_URL;
  var serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    console.error('crm api: missing Supabase env');
    sendJson(res, 500, { error: 'Não foi possível concluir a operação.' });
    return null;
  }
  var user = null;
  try {
    user = await fetchAuthUser(supabaseUrl, serviceKey, token);
    if (!user || !user.id) {
      unauthorized(res);
      return null;
    }
  } catch (err) {
    console.error('crm api: auth validation failed');
    sendJson(res, 500, { error: 'Não foi possível concluir a operação.' });
    return null;
  }
  return { supabaseUrl: supabaseUrl, serviceKey: serviceKey, user: user };
}

function validateId(value) {
  if (typeof value !== 'string' || !UUID_RE.test(value)) return null;
  return value;
}

function trimText(value, max) {
  if (typeof value !== 'string') return '';
  var t = value.replace(/^\s+|\s+$/g, '');
  if (max && t.length > max) t = t.slice(0, max);
  return t;
}

module.exports = {
  setCors: setCors,
  sendJson: sendJson,
  unauthorized: unauthorized,
  readBody: readBody,
  parseJsonBody: parseJsonBody,
  restUrl: restUrl,
  serviceHeaders: serviceHeaders,
  requireCrmAuth: requireCrmAuth,
  validateId: validateId,
  trimText: trimText
};