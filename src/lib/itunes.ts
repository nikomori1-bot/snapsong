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

export async function searchSongs(term: string, signal?: AbortSignal): Promise<Track[]> {
  const q = term.trim();
  if (q.length < 2) return [];
  const url =
    'https://itunes.apple.com/search?media=music&entity=song&limit=25&country=IL&term=' +
    encodeURIComponent(q);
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
