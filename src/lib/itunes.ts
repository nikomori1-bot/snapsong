import { Platform } from 'react-native';

// Apple's free iTunes Search API: no key, returns 30-second previews.
// https://performance-partners.apple.com/search-api

export type Track = {
  trackId: number;
  trackName: string;
  artistName: string;
  artworkUrl100?: string;
  previewUrl?: string;
  trackViewUrl?: string;
};

let jsonpSeq = 0;

function searchViaJsonp(baseUrl: string, signal?: AbortSignal): Promise<Track[]> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('Aborted'));
      return;
    }
    const cbName = `__snapsong_itunes_${Date.now()}_${++jsonpSeq}`;
    const script = document.createElement('script');
    let settled = false;

    const cleanup = () => {
      try {
        delete (window as unknown as Record<string, unknown>)[cbName];
      } catch {
        // Ignore cleanup errors.
      }
      script.remove();
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('Aborted'));
    };

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('Song search timed out. Try again.'));
    }, 10000);

    (window as unknown as Record<string, unknown>)[cbName] = (json: { results?: Track[] }) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve((json?.results ?? []).filter((t) => !!t.previewUrl));
    };

    script.onerror = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('Could not reach Apple Music search. Try again.'));
    };

    signal?.addEventListener('abort', onAbort, { once: true });
    script.src = `${baseUrl}&callback=${encodeURIComponent(cbName)}`;
    script.async = true;
    document.head.appendChild(script);
  });
}

export async function searchSongs(term: string, signal?: AbortSignal): Promise<Track[]> {
  const q = term.trim();
  if (q.length < 2) return [];
  const url =
    'https://itunes.apple.com/search?media=music&entity=song&limit=25&country=IL&term=' +
    encodeURIComponent(q);

  // On iOS Safari / standalone PWAs, fetch() to itunes.apple.com can throw "Load failed".
  // JSONP works natively across all iOS Safari versions without CORS/preflight quirks.
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    return searchViaJsonp(url, signal);
  }

  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Song search failed (${res.status})`);
  const json = (await res.json()) as { results?: Track[] };
  return (json.results ?? []).filter((t) => !!t.previewUrl);
}

/** Bigger cover art than the 100×100 the API returns by default. */
export function largeArtwork(url?: string | null): string | undefined {
  return url ? url.replace(/\/\d+x\d+bb\./, '/600x600bb.') : undefined;
}

export function spotifySearchUrl(track: string, artist: string): string {
  return `https://open.spotify.com/search/${encodeURIComponent(`${track} ${artist}`)}`;
}
