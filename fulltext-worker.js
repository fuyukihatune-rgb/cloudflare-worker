// Cloudflare Workers (or similar) serverless endpoint to fetch full HTML for your own note articles
// Deploy: wrangler publish
// Usage: GET /?url=https://note.com/USERNAME/n/XXXXXXXX

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const target = url.searchParams.get('url');
    if (!target) return new Response(JSON.stringify({ error: 'missing url' }), { status: 400, headers: cors() });

    // Basic allowlist: Only fetch note.com for safety
    try {
      const u = new URL(target);
      if (!/^(?:www\.)?note\.com$/.test(u.hostname)) {
        return new Response(JSON.stringify({ error: 'forbidden host' }), { status: 403, headers: cors() });
      }
    } catch {
      return new Response(JSON.stringify({ error: 'invalid url' }), { status: 400, headers: cors() });
    }

    try {
      const res = await fetch(target, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125 Safari/537.36'
        }
      });
      if (!res.ok) return new Response(JSON.stringify({ error: 'upstream '+res.status }), { status: 502, headers: cors() });
      const html = await res.text();

      // Extract main article content
      const extracted = extractNoteMain(html);
      return new Response(JSON.stringify({ html: extracted }), { headers: { ...cors(), 'Content-Type': 'application/json; charset=utf-8' } });
    } catch (e) {
      return new Response(JSON.stringify({ error: 'fetch failed' }), { status: 500, headers: cors() });
    }
  }
}

function cors(){
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  }
}

function extractNoteMain(html){
  // Naive extraction: try common containers; fallback to full body
  // You can refine selectors based on note.com DOM
  const startMarkers = [
    '<div class="o-noteContent',
    '<div class="p-article',
    '<article',
    '<div id="js-article-body"'
  ];
  const endMarkers = [
    '<div class="o-noteFooter',
    '<footer',
    '<div id="js-article-footer"'
  ];

  let start = -1;
  for (const m of startMarkers){
    start = html.indexOf(m);
    if (start !== -1) break;
  }
  if (start === -1) start = html.indexOf('<body');
  if (start === -1) return sanitizeBasic(html);

  let sub = html.slice(start);
  let end = -1;
  for (const m of endMarkers){
    end = sub.indexOf(m);
    if (end !== -1) break;
  }
  if (end !== -1) sub = sub.slice(0, end);

  return sanitizeBasic(sub);
}

function sanitizeBasic(html){
  // Remove scripts and risky tags roughly; frontend also sanitizes
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/<link[\s\S]*?>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '');
}


