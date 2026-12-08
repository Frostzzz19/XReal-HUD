// XClaude flight relay: a tiny Cloudflare Worker that fetches live aircraft near a point
// and returns them with a CORS header so the HUD web app can read them.
// Usage: https://<your-worker>.workers.dev/?lat=51.47&lon=-0.45&nm=54
export default {
  async fetch(req) {
    const cors = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
    const u = new URL(req.url);
    const lat = parseFloat(u.searchParams.get('lat')), lon = parseFloat(u.searchParams.get('lon'));
    const nm = Math.min(250, Math.max(1, parseInt(u.searchParams.get('nm') || '54', 10)));
    if (!isFinite(lat) || !isFinite(lon)) return new Response('{"error":"lat and lon required"}', { status: 400, headers: cors });
    const la = lat.toFixed(4), lo = lon.toFixed(4);
    const sources = [
      ['adsb.lol', `https://api.adsb.lol/v2/point/${la}/${lo}/${nm}`],
      ['adsb.fi', `https://opendata.adsb.fi/api/v3/lat/${la}/lon/${lo}/dist/${nm}`],
      ['airplanes.live', `https://api.airplanes.live/v2/point/${la}/${lo}/${nm}`],
    ];
    const errors = [];
    for (const [name, url] of sources) {
      try {
        const r = await fetch(url, { headers: { 'user-agent': 'XClaude-HUD-relay/1.0' }, cf: { cacheTtl: 5 } });
        if (!r.ok) { errors.push(`${name}: HTTP ${r.status}`); continue; }
        const j = await r.json();
        return new Response(JSON.stringify({ src: name, ac: j.ac || j.aircraft || [] }), { headers: cors });
      } catch (e) { errors.push(`${name}: ${e.message}`); }
    }
    return new Response(JSON.stringify({ error: 'all sources failed', errors }), { status: 502, headers: cors });
  },
};
