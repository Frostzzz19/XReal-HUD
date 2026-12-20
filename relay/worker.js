// XClaude flight relay (Cloudflare Worker). Returns live aircraft near a point, with a CORS header.
// Uses your free OpenSky account first (secrets OPENSKY_ID and OPENSKY_SECRET), then adsb.lol.
// Usage: https://<your-worker>.workers.dev/?lat=51.47&lon=-0.45&nm=54
// Also speech to text for the HUD's mic: POST a WAV to /stt, and spoken answers: POST {text, speaker} to /tts
// (both need a Workers AI binding named AI; free daily allowance).
let tok = null, tokExp = 0;
async function openskyToken(env) {
  if (tok && Date.now() < tokExp) return tok;
  const r = await fetch('https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: env.OPENSKY_ID, client_secret: env.OPENSKY_SECRET }),
  });
  if (!r.ok) throw new Error('login HTTP ' + r.status);
  const j = await r.json(); tok = j.access_token; tokExp = Date.now() + ((j.expires_in || 1800) - 60) * 1000; return tok;
}
export default {
  async fetch(req, env, ctx) {
    const cors = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
    const u = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { headers: { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' } });
    if (u.pathname === '/tts') {
      // spoken answers: Deepgram Aura-2 voices on Workers AI (needs the same AI binding)
      if (!env.AI) return new Response('{"error":"no AI binding: add a Workers AI binding named AI"}', { status: 501, headers: cors });
      if (req.method !== 'POST') return new Response('{"ok":true}', { headers: cors });
      try {
        const j = await req.json();
        const text = String(j.text || '').slice(0, 1200).trim();
        const speaker = /^[a-z]{3,12}$/.test(j.speaker || '') ? j.speaker : 'draco';
        if (!text) return new Response('{"error":"no text"}', { status: 400, headers: cors });
        const audio = await env.AI.run('@cf/deepgram/aura-2-en', { text, speaker, encoding: 'mp3' });
        return new Response(audio, { headers: { 'access-control-allow-origin': '*', 'content-type': 'audio/mpeg' } });
      } catch (e) { return new Response(JSON.stringify({ error: String(e.message || e) }), { status: 500, headers: cors }); }
    }
    if (u.pathname === '/stt') {
      if (!env.AI) return new Response('{"error":"no AI binding: add a Workers AI binding named AI"}', { status: 501, headers: cors });
      if (req.method !== 'POST') return new Response('{"ok":true}', { headers: cors });
      try {
        const buf = new Uint8Array(await req.arrayBuffer());
        if (buf.length > 4e6) return new Response('{"error":"audio too long"}', { status: 413, headers: cors });
        let bin = ''; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
        const opt = { audio: btoa(bin), vad_filter: true };
        const lang = u.searchParams.get('lang'); if (lang && /^[a-z]{2}$/.test(lang)) opt.language = lang;
        const r = await env.AI.run('@cf/openai/whisper-large-v3-turbo', opt);
        return new Response(JSON.stringify({ text: (r.text || '').trim() }), { headers: cors });
      } catch (e) { return new Response(JSON.stringify({ error: String(e.message || e) }), { status: 500, headers: cors }); }
    }
    const lat = parseFloat(u.searchParams.get('lat')), lon = parseFloat(u.searchParams.get('lon'));
    const nm = Math.min(250, Math.max(1, parseInt(u.searchParams.get('nm') || '54', 10)));
    if (!isFinite(lat) || !isFinite(lon)) return new Response('{"error":"lat and lon required"}', { status: 400, headers: cors });
    // share one answer per ~1 km square for 10 s, to save credits
    const key = new Request(`https://cache.xclaude/${lat.toFixed(2)}/${lon.toFixed(2)}/${nm}`);
    const hit = await caches.default.match(key); if (hit) return hit;
    const errors = [];
    const sources = [];
    if (env.OPENSKY_ID && env.OPENSKY_SECRET) sources.push(['OpenSky', async () => {
      const d = nm * 1.852 / 111, dl = d / Math.cos(lat * Math.PI / 180);
      const r = await fetch(`https://opensky-network.org/api/states/all?lamin=${(lat - d).toFixed(3)}&lomin=${(lon - dl).toFixed(3)}&lamax=${(lat + d).toFixed(3)}&lomax=${(lon + dl).toFixed(3)}`,
        { headers: { authorization: 'Bearer ' + await openskyToken(env) } });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      return (j.states || []).filter(s => s[6] != null && !s[8]).map(s => ({ flight: String(s[1] || s[0]).trim(), lat: s[6], lon: s[5],
        alt_baro: Math.round((s[13] ?? s[7] ?? 0) * 3.281), gs: Math.round((s[9] || 0) * 1.944), track: s[10] || 0 }));
    }]);
    else errors.push('OpenSky: add OPENSKY_ID and OPENSKY_SECRET');
    sources.push(['adsb.lol', async () => {
      const r = await fetch(`https://api.adsb.lol/v2/point/${lat.toFixed(4)}/${lon.toFixed(4)}/${nm}`, { headers: { 'user-agent': 'XClaude-HUD-relay/1.1' } });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json(); return j.ac || [];
    }]);
    for (const [name, fn] of sources) {
      try {
        const ac = await fn();
        const res = new Response(JSON.stringify({ src: name, ac }), { headers: { ...cors, 'cache-control': 'max-age=10' } });
        ctx.waitUntil(caches.default.put(key, res.clone()));
        return res;
      } catch (e) { errors.push(`${name}: ${e.message}`); }
    }
    return new Response(JSON.stringify({ error: 'all sources failed', errors }), { status: 502, headers: cors });
  },
};
