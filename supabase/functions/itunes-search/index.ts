// Free server-side proxy for Apple's iTunes Search API.
// Avoids iOS Safari's "Load failed" error caused by Apple returning
// `content-disposition: attachment; filename=1.txt` on search responses.

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  const url = new URL(req.url);
  const term = (url.searchParams.get('term') ?? '').trim();
  if (term.length < 2) {
    return new Response(JSON.stringify({ results: [] }), {
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  const appleUrl =
    'https://itunes.apple.com/search?media=music&entity=song&limit=25&country=IL&term=' +
    encodeURIComponent(term);

  try {
    const res = await fetch(appleUrl, {
      headers: { 'User-Agent': 'Snapsong/1.0' },
    });
    if (!res.ok) {
      return new Response(
        JSON.stringify({ error: `Apple Music search failed (${res.status})` }),
        {
          status: res.status,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
        },
      );
    }
    const text = await res.text();
    return new Response(text, {
      status: 200,
      headers: {
        ...CORS_HEADERS,
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
      },
    });
  } catch (e) {
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : 'Search failed' }),
      {
        status: 502,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
      },
    );
  }
});
