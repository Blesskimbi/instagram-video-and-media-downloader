/**
 * Instagram link validation.
 *
 * This mirrors `INSTAGRAM_URL_RE` in `api/index.py` so the client can reject a
 * bad link without a round trip. The server validates independently and is the
 * real gate — this copy is purely a UX nicety, so keep the two in sync.
 */
const INSTAGRAM_URL_RE =
  /^(?:https?:\/\/)?(?:www\.|m\.)?instagram\.com\/(?:[A-Za-z0-9._]{1,40}\/)?(p|reel|reels|tv)\/([A-Za-z0-9_-]{5,32})\/?(?:[?#].*)?$/i;

export interface ParsedInstagramUrl {
  /** Canonical `https://www.instagram.com/<kind>/<shortcode>/` form. */
  canonicalUrl: string;
  shortcode: string;
  kind: 'p' | 'reel' | 'tv';
}

export function parseInstagramUrl(raw: string): ParsedInstagramUrl | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return null;

  const match = INSTAGRAM_URL_RE.exec(trimmed);
  if (!match) return null;

  const rawKind = (match[1] ?? '').toLowerCase();
  const shortcode = match[2] ?? '';
  if (!shortcode) return null;

  const kind: ParsedInstagramUrl['kind'] = rawKind === 'reels' ? 'reel' : (rawKind as 'p' | 'reel' | 'tv');

  return {
    canonicalUrl: `https://www.instagram.com/${kind}/${shortcode}/`,
    shortcode,
    kind,
  };
}

export function isValidInstagramUrl(raw: string): boolean {
  return parseInstagramUrl(raw) !== null;
}

/** `83` -> `1:23`, for the duration badge. */
export function formatDuration(seconds: number | null): string | null {
  if (seconds === null || !Number.isFinite(seconds) || seconds <= 0) return null;
  const total = Math.round(seconds);
  const minutes = Math.floor(total / 60);
  const remainder = total % 60;
  return `${minutes}:${String(remainder).padStart(2, '0')}`;
}
