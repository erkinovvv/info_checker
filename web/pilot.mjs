// Use only the project's public browser key, without an account/session.
function publicKey(key) {
  if (typeof key !== 'string') return false;
  if (/^sb_publishable_[\w-]+$/.test(key)) return true;
  try {
    const payload = key.split('.')[1].replaceAll('-', '+').replaceAll('_', '/');
    return JSON.parse(atob(payload)).role === 'anon';
  } catch {
    return false;
  }
}

export function createPilot({ url, key }) {
  const base = new URL(url);
  const local = base.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(base.hostname);
  if ((!local && base.protocol !== 'https:') || !publicKey(key)) {
    throw new Error('Invalid pilot configuration');
  }

  async function rpc(name, params) {
    const response = await fetch(`${base.origin}/rest/v1/rpc/${name}`, {
      method: 'POST', cache: 'no-store', credentials: 'omit', redirect: 'error',
      signal: AbortSignal.timeout(15000),
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (!response.ok) throw new Error('Pilot unavailable');
    return response.json();
  }

  return {
    async list(placeId) {
      const rows = await rpc('pilot_list', { p_place_id: placeId });
      if (!Array.isArray(rows)) throw new Error('Invalid pilot response');
      return rows.map(({ sourceId, at, serverAt, status, verified, text }) => {
        if (typeof sourceId !== 'string' || !sourceId || typeof at !== 'string' || typeof serverAt !== 'string' ||
            !['open', 'closed'].includes(status) || verified !== true || typeof text !== 'string') {
          throw new Error('Invalid pilot report');
        }
        return { sourceId, at: new Date(at).toISOString(), serverAt: new Date(serverAt).toISOString(), status, verified, text };
      });
    },

    async submit({ placeId, code, status, text = '' }) {
      const accepted = await rpc('pilot_submit', {
        p_place_id: placeId, p_code: code.trim().toLowerCase(), p_status: status, p_text: text.trim(),
      });
      if (accepted !== true) throw new Error('Pilot report rejected');
    },
  };
}
