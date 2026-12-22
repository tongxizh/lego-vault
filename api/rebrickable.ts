/**
 * Vercel Serverless Function: GET /api/rebrickable?set=10316-1
 *
 * Keeps REBRICKABLE_API_KEY safely on the server (never exposed in browser JS
 * and never lost when Safari/mobile clears localStorage).
 */

interface Req {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
}

interface Res {
  status: (code: number) => Res;
  setHeader: (name: string, value: string) => void;
  json: (body: unknown) => void;
}

export default async function handler(req: Req, res: Res) {
  if (req.method && req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.REBRICKABLE_API_KEY?.trim();
  if (!apiKey) {
    return res.status(501).json({ error: 'NOT_CONFIGURED' });
  }

  const rawSet = Array.isArray(req.query?.set) ? req.query?.set[0] : req.query?.set;
  const cleaned = (rawSet || '').trim().toUpperCase().replace(/^#/, '');
  const base = cleaned.replace(/-\d+$/, '');
  const catalog = cleaned.includes('-') ? cleaned : `${base}-1`;

  if (!base || !/^[A-Z0-9-]+$/.test(catalog)) {
    return res.status(400).json({ error: 'Invalid LEGO set number.' });
  }

  const headers = {
    Authorization: `key ${apiKey}`,
    Accept: 'application/json',
  };

  try {
    const setRes = await fetch(
      `https://rebrickable.com/api/v3/lego/sets/${encodeURIComponent(catalog)}/`,
      { headers }
    );

    if (setRes.status === 401 || setRes.status === 403) {
      return res.status(502).json({ error: 'Invalid server REBRICKABLE_API_KEY.' });
    }
    if (setRes.status === 404) {
      return res.status(404).json({ error: `Set "${catalog}" was not found on Rebrickable.` });
    }
    if (!setRes.ok) {
      return res.status(502).json({ error: `Rebrickable API error (HTTP ${setRes.status}).` });
    }

    const setData = (await setRes.json()) as {
      name?: string;
      year?: number;
      theme_id?: number;
      num_parts?: number;
      set_img_url?: string | null;
    };

    let themeName = 'Other';
    if (setData.theme_id) {
      try {
        const themeRes = await fetch(
          `https://rebrickable.com/api/v3/lego/themes/${setData.theme_id}/`,
          { headers }
        );
        if (themeRes.ok) {
          const themeData = (await themeRes.json()) as { name?: string };
          if (themeData.name) themeName = themeData.name;
        }
      } catch {
        // Non-blocking fallback
      }
    }

    // Cache official LEGO catalog metadata at the edge for 7 days
    res.setHeader('Cache-Control', 's-maxage=604800, stale-while-revalidate=86400');
    return res.status(200).json({
      set_number: base,
      name: setData.name || '',
      release_year: setData.year || null,
      pieces: setData.num_parts || null,
      theme: themeName,
      image_url: setData.set_img_url || '',
    });
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to reach Rebrickable.',
    });
  }
}
