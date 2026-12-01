"""McLevi Down — Instagram video extraction API.

A single FastAPI app exposed as an ASGI handler. Vercel's Python runtime picks up
the module-level `app` object; locally you can run the same module with
`uvicorn api.index:app --reload --port 8000`.

Design notes
------------
* Metadata extraction and direct-URL resolution both go through yt-dlp. We never
  write our own HTML/GraphQL scraper.
* The raw Instagram CDN URL is never returned to the client. `/api/download`
  re-resolves it server-side on every request (those URLs are short-lived and
  signed) and streams the bytes through this function.
* Streaming is mandatory, not an optimisation: a buffered Vercel response body is
  capped at 4.5 MB, and most Reels are larger than that. A StreamingResponse is
  exempt from that cap.
"""

from __future__ import annotations

import logging
import os
import re
import threading
import time
from collections import deque
from typing import Any, Deque, Dict, Iterable, List, Optional, Tuple

import httpx
from fastapi import FastAPI, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from yt_dlp import YoutubeDL

logger = logging.getLogger("mclevidown")
logging.basicConfig(level=logging.INFO)

# --------------------------------------------------------------------------- #
# Configuration
# --------------------------------------------------------------------------- #

# Instagram blocks a lot of data-centre traffic. These two optional environment
# variables are the escape hatch for a deployment that starts getting
# "login required" on public posts; see the README.
IG_COOKIES_FILE = os.environ.get("IG_COOKIES_FILE") or None
YTDLP_PROXY = os.environ.get("YTDLP_PROXY") or None

VERCEL_ENV = os.environ.get("VERCEL_ENV")
IS_DEV = VERCEL_ENV in (None, "", "development")

# Outbound timeouts. Vercel wants the first byte of a response within ~25s, so
# extraction has to stay well under that.
EXTRACT_SOCKET_TIMEOUT = 15
STREAM_CONNECT_TIMEOUT = 10.0
STREAM_READ_TIMEOUT = 30.0
CHUNK_SIZE = 64 * 1024

# Best-effort per-IP rate limit.
RATE_LIMIT_REQUESTS = 10
RATE_LIMIT_WINDOW_SECONDS = 60

BROWSER_UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)

# --------------------------------------------------------------------------- #
# URL validation
# --------------------------------------------------------------------------- #

# Only these shapes are accepted. Anything else is a 400 before we touch the
# network, which is what stops this endpoint from being used as an open proxy:
# yt-dlp is only ever handed a URL we rebuilt ourselves from (kind, shortcode).
#
#   https://instagram.com/p/<shortcode>/
#   https://www.instagram.com/reel/<shortcode>/?igsh=...
#   https://www.instagram.com/reels/<shortcode>/
#   https://www.instagram.com/tv/<shortcode>/
#   https://www.instagram.com/<username>/reel/<shortcode>/   (Instagram emits this form)
INSTAGRAM_URL_RE = re.compile(
    r"""^
    (?:https?://)?                      # scheme optional; we always rebuild as https
    (?:www\.|m\.)?instagram\.com        # host, nothing else is allowed
    /
    (?:[A-Za-z0-9._]{1,40}/)?           # optional /<username>/ prefix
    (?P<kind>p|reel|reels|tv)           # post kind
    /
    (?P<shortcode>[A-Za-z0-9_-]{5,32})  # shortcode
    /?                                  # optional trailing slash
    (?:[?#].*)?                         # query string / fragment ignored
    $""",
    re.IGNORECASE | re.VERBOSE,
)


def parse_instagram_url(raw: str) -> Optional[Tuple[str, str]]:
    """Return (canonical_url, shortcode), or None if `raw` is not an IG post link."""
    if not raw or len(raw) > 2048:
        return None
    match = INSTAGRAM_URL_RE.match(raw.strip())
    if not match:
        return None
    kind = match.group("kind").lower()
    shortcode = match.group("shortcode")
    # "reels" is an alias of "reel"; normalise so yt-dlp always sees one form.
    if kind == "reels":
        kind = "reel"
    return f"https://www.instagram.com/{kind}/{shortcode}/", shortcode


# --------------------------------------------------------------------------- #
# Errors
# --------------------------------------------------------------------------- #

ERROR_MESSAGES: Dict[str, Tuple[int, str]] = {
    "invalid_url": (400, "That doesn't look like an Instagram post or Reel link."),
    "private_or_login_required": (
        403,
        "This post is private, or Instagram is asking us to log in. Only public posts can be downloaded.",
    ),
    "not_a_video": (422, "This post doesn't contain a video — it looks like a photo."),
    "not_found": (404, "This post doesn't exist any more, or the link is wrong."),
    "rate_limited": (
        429,
        "Instagram is temporarily blocking our requests. Please wait a minute and try again.",
    ),
    "server_error": (500, "Something went wrong on our side. Please try again."),
}


class ApiError(Exception):
    """An error that maps onto one of the documented error codes."""

    def __init__(self, code: str, message: Optional[str] = None) -> None:
        status, default_message = ERROR_MESSAGES.get(code, ERROR_MESSAGES["server_error"])
        self.code = code
        self.status = status
        self.message = message or default_message
        super().__init__(self.message)


def error_response(code: str, message: Optional[str] = None) -> JSONResponse:
    status, default_message = ERROR_MESSAGES.get(code, ERROR_MESSAGES["server_error"])
    return JSONResponse(
        status_code=status,
        content={"error": code, "message": message or default_message},
    )


# Ordered most-specific first: the first pattern found in the yt-dlp message wins.
_ERROR_PATTERNS: List[Tuple[str, Tuple[str, ...]]] = [
    (
        "rate_limited",
        ("rate-limit", "rate limit", "too many requests", "http error 429", "try again later"),
    ),
    (
        "not_found",
        (
            "http error 404",
            "page not found",
            "post not found",
            "does not exist",
            "no longer available",
            "has been removed",
            "unable to extract shared data",
        ),
    ),
    (
        "private_or_login_required",
        (
            "login required",
            "requires login",
            "log in",
            "sign in",
            "private",
            "cookies",
            "authenticat",
            "http error 401",
            "http error 403",
            "restricted",
            # Spelled out rather than a bare "age", which would also match
            # "unable to download webpage" and mislabel a network failure.
            "age-restricted",
            "age restricted",
            "age verification",
            "checkpoint",
        ),
    ),
    (
        "not_a_video",
        ("no video", "there is no video", "only images", "no formats found", "no media found"),
    ),
]


def classify_ytdlp_error(raw_message: str) -> str:
    """Map a yt-dlp exception message onto one of our error codes."""
    message = (raw_message or "").lower()
    for code, needles in _ERROR_PATTERNS:
        if any(needle in message for needle in needles):
            return code
    return "server_error"


# --------------------------------------------------------------------------- #
# Rate limiting
# --------------------------------------------------------------------------- #

# In-memory, per-instance, best-effort only. This resets on every cold start and
# is not shared between concurrent Vercel instances, so it is a speed bump for
# casual abuse rather than a real quota. A durable limit would need Redis/KV,
# which this project deliberately doesn't have.
_rate_buckets: Dict[str, Deque[float]] = {}
_rate_lock = threading.Lock()


def client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "")
    if forwarded:
        # Left-most entry is the original client; Vercel appends its own hops.
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def rate_limit_exceeded(ip: str) -> bool:
    now = time.monotonic()
    cutoff = now - RATE_LIMIT_WINDOW_SECONDS
    with _rate_lock:
        bucket = _rate_buckets.setdefault(ip, deque())
        while bucket and bucket[0] < cutoff:
            bucket.popleft()
        if len(bucket) >= RATE_LIMIT_REQUESTS:
            return True
        bucket.append(now)
        # Keep the map from growing without bound across a warm instance's life.
        if len(_rate_buckets) > 2048:
            for stale_ip in [k for k, v in _rate_buckets.items() if not v or v[-1] < cutoff]:
                _rate_buckets.pop(stale_ip, None)
    return False


# --------------------------------------------------------------------------- #
# yt-dlp extraction
# --------------------------------------------------------------------------- #


def ydl_options() -> Dict[str, Any]:
    options: Dict[str, Any] = {
        "skip_download": True,
        "quiet": True,
        "no_warnings": True,
        "noprogress": True,
        "nocheckcertificate": False,
        "socket_timeout": EXTRACT_SOCKET_TIMEOUT,
        "retries": 1,
        "extractor_retries": 1,
        "ignoreerrors": False,
        "http_headers": {"User-Agent": BROWSER_UA},
    }
    if IG_COOKIES_FILE:
        options["cookiefile"] = IG_COOKIES_FILE
    if YTDLP_PROXY:
        options["proxy"] = YTDLP_PROXY
    return options


def extract(canonical_url: str) -> Dict[str, Any]:
    """Run yt-dlp against a URL we built ourselves. Raises ApiError on failure."""
    try:
        with YoutubeDL(ydl_options()) as ydl:
            info = ydl.extract_info(canonical_url, download=False)
            if info is None:
                raise ApiError("not_found")
            # sanitize_info resolves lazy playlist entries and strips internals.
            sanitized = ydl.sanitize_info(info)
    except ApiError:
        raise
    except Exception as exc:  # yt-dlp raises DownloadError/ExtractorError subclasses
        raw = str(exc)
        code = classify_ytdlp_error(raw)
        # Full detail stays server-side; the client only ever sees our own text.
        logger.warning("yt-dlp failed for %s -> %s: %s", canonical_url, code, raw)
        raise ApiError(code) from exc

    if not isinstance(sanitized, dict):
        raise ApiError("server_error")
    return sanitized


def _audio_rank(fmt: Dict[str, Any]) -> int:
    """How confident we are that this format carries sound.

    yt-dlp distinguishes two things that are easy to conflate:
      'none' (the string) -- the track is definitively absent
      None   (the value)  -- the codec is simply unknown
    Instagram's progressive MP4 renditions report BOTH codecs as unknown, so
    treating unknown as absent throws away the only streams that have audio and
    leaves a silent DASH video-only rendition as the pick.
    """
    acodec = fmt.get("acodec")
    if acodec == "none":
        return 0  # silent; last resort, since we can't mux in a separate track
    if acodec is None:
        return 1  # unknown -- in practice Instagram's progressive files
    return 2  # a named audio codec


def _format_sort_key(item: Tuple[int, Dict[str, Any]]) -> Tuple[int, int, int, float, int]:
    order, fmt = item
    is_mp4 = 1 if (fmt.get("ext") == "mp4") else 0
    height = int(fmt.get("height") or 0)
    tbr = float(fmt.get("tbr") or 0)
    # `order` breaks ties: yt-dlp lists formats worst-first, so later is better.
    return (_audio_rank(fmt), is_mp4, height, tbr, order)


def video_formats(entry: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Directly-streamable video formats for one media item, best first."""
    candidates: List[Tuple[int, Dict[str, Any]]] = []
    for order, fmt in enumerate(entry.get("formats") or []):
        if not isinstance(fmt, dict) or not fmt.get("url"):
            continue
        if fmt.get("vcodec") == "none":
            continue  # audio-only (an unknown vcodec is NOT the same thing)
        if (fmt.get("protocol") or "https") not in ("https", "http"):
            continue  # m3u8/dash fragments would need ffmpeg; we only pass bytes through
        candidates.append((order, fmt))
    candidates.sort(key=_format_sort_key, reverse=True)
    return [fmt for _, fmt in candidates]


def is_video(entry: Dict[str, Any]) -> bool:
    if video_formats(entry):
        return True
    # Single-format responses sometimes carry the URL on the entry itself.
    return bool(entry.get("url")) and entry.get("vcodec") != "none"


def pick_video_url(entry: Dict[str, Any]) -> str:
    """Best streamable MP4 URL for a media item. Never returned to the client."""
    formats = video_formats(entry)
    if formats:
        url = formats[0].get("url")
        if isinstance(url, str) and url:
            return url
    url = entry.get("url")
    if isinstance(url, str) and url and entry.get("vcodec") != "none":
        return url
    raise ApiError("not_a_video")


def media_items(info: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Flatten a yt-dlp result into the list of video items, in post order.

    A carousel comes back as a playlist. Non-video slides (photos) are dropped,
    so `index` is a position within the *videos* of the post — which is exactly
    what /api/info reports and what /api/download expects back.
    """
    if info.get("_type") == "playlist" or info.get("entries") is not None:
        entries: Iterable[Any] = info.get("entries") or []
        items = [e for e in entries if isinstance(e, dict) and is_video(e)]
    else:
        items = [info] if is_video(info) else []
    if not items:
        raise ApiError("not_a_video")
    return items


def thumbnail_of(entry: Dict[str, Any]) -> Optional[str]:
    thumb = entry.get("thumbnail")
    if isinstance(thumb, str) and thumb:
        return thumb
    thumbnails = entry.get("thumbnails") or []
    best: Optional[str] = None
    best_area = -1
    for candidate in thumbnails:
        if not isinstance(candidate, dict):
            continue
        url = candidate.get("url")
        if not isinstance(url, str) or not url:
            continue
        area = int(candidate.get("width") or 0) * int(candidate.get("height") or 0)
        if area >= best_area:
            best_area, best = area, url
    return best


def as_int(value: Any) -> Optional[int]:
    try:
        if value is None:
            return None
        return int(round(float(value)))
    except (TypeError, ValueError):
        return None


# --------------------------------------------------------------------------- #
# App
# --------------------------------------------------------------------------- #

app = FastAPI(
    title="McLevi Down API",
    description="Metadata and streaming download for public Instagram videos.",
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
)

# In production the frontend is served from the same origin, so no cross-origin
# access is granted at all. In development Vite serves on :5173.
app.add_middleware(
    CORSMiddleware,
    allow_origins=(
        ["http://localhost:5173", "http://127.0.0.1:5173"] if IS_DEV else []
    ),
    allow_credentials=False,
    allow_methods=["GET"],
    allow_headers=["*"],
)


# Every endpoint is registered twice: once with the /api prefix and once
# without. Locally (uvicorn, and Vite's proxy) the prefix is present. On Vercel
# the vercel.json rewrite sends /api/(.*) to this file, and whether the function
# is handed the original path or the rewritten one is a platform detail we
# can't pin down from here — registering both makes the routing work either way.
@app.get("/api/health")
@app.get("/health")
async def health() -> Dict[str, str]:
    return {"status": "ok"}


@app.get("/api/info")
@app.get("/info")
async def info_endpoint(request: Request, url: str = Query(default="")) -> Any:
    parsed = parse_instagram_url(url)
    if not parsed:
        return error_response("invalid_url")
    canonical_url, shortcode = parsed

    if rate_limit_exceeded(client_ip(request)):
        return error_response(
            "rate_limited", "You've made a lot of requests. Please wait a minute and try again."
        )

    try:
        info = extract(canonical_url)
        items = media_items(info)
    except ApiError as exc:
        return error_response(exc.code, exc.message)
    except Exception:
        logger.exception("unexpected failure in /api/info")
        return error_response("server_error")

    first = items[0]
    videos = [
        {
            "index": index,
            "thumbnail": thumbnail_of(entry),
            "duration": as_int(entry.get("duration")),
            "width": as_int(entry.get("width")),
            "height": as_int(entry.get("height")),
        }
        for index, entry in enumerate(items)
    ]

    title = (info.get("title") or first.get("title") or "").strip()
    description = (info.get("description") or first.get("description") or "").strip()
    uploader = (
        info.get("uploader")
        or info.get("channel")
        or first.get("uploader")
        or first.get("channel")
        or ""
    ).strip()

    # Note: no CDN/`formats` data crosses this boundary — only our own fields.
    return {
        "post_id": shortcode,
        "title": title or description or "Instagram video",
        "uploader": uploader or "Unknown",
        "thumbnail": thumbnail_of(first) or thumbnail_of(info),
        "duration": as_int(first.get("duration")),
        "width": as_int(first.get("width")),
        "height": as_int(first.get("height")),
        "is_carousel": len(items) > 1,
        "videos": videos,
    }


@app.get("/api/download")
@app.get("/download")
async def download_endpoint(
    request: Request,
    url: str = Query(default=""),
    index: int = Query(default=0, ge=0, le=50),
) -> Any:
    parsed = parse_instagram_url(url)
    if not parsed:
        return error_response("invalid_url")
    canonical_url, shortcode = parsed

    if rate_limit_exceeded(client_ip(request)):
        return error_response(
            "rate_limited", "You've made a lot of requests. Please wait a minute and try again."
        )

    # CDN URLs are signed and short-lived, so they are resolved per request and
    # never cached or handed to the client.
    try:
        info = extract(canonical_url)
        items = media_items(info)
        if index >= len(items):
            return error_response("not_found", "That video isn't part of this post.")
        video_url = pick_video_url(items[index])
    except ApiError as exc:
        return error_response(exc.code, exc.message)
    except Exception:
        logger.exception("unexpected failure resolving /api/download")
        return error_response("server_error")

    suffix = f"-{index + 1}" if len(items) > 1 else ""
    filename = f"mclevidown-{shortcode}{suffix}.mp4"

    timeout = httpx.Timeout(
        connect=STREAM_CONNECT_TIMEOUT,
        read=STREAM_READ_TIMEOUT,
        write=STREAM_READ_TIMEOUT,
        pool=STREAM_CONNECT_TIMEOUT,
    )
    client = httpx.AsyncClient(timeout=timeout, follow_redirects=True)
    try:
        # Opened eagerly (rather than inside the generator) so that upstream
        # failures become a clean JSON error and Content-Length can be passed
        # through for a real browser progress bar.
        upstream = await client.send(
            client.build_request(
                "GET",
                video_url,
                headers={"User-Agent": BROWSER_UA, "Referer": "https://www.instagram.com/"},
            ),
            stream=True,
        )
    except httpx.HTTPError:
        await client.aclose()
        logger.exception("upstream connection failed for %s", shortcode)
        return error_response("server_error", "Couldn't reach Instagram's servers. Please retry.")

    if upstream.status_code >= 400:
        status = upstream.status_code
        await upstream.aclose()
        await client.aclose()
        logger.warning("upstream returned %s for %s", status, shortcode)
        if status in (401, 403):
            return error_response("private_or_login_required")
        if status == 404:
            return error_response("not_found", "The video link expired. Please try again.")
        if status == 429:
            return error_response("rate_limited")
        return error_response("server_error")

    async def body() -> Any:
        try:
            async for chunk in upstream.aiter_bytes(CHUNK_SIZE):
                yield chunk
        finally:
            await upstream.aclose()
            await client.aclose()

    headers = {
        "Content-Disposition": f'attachment; filename="{filename}"',
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
    }
    content_length = upstream.headers.get("content-length")
    if content_length:
        headers["Content-Length"] = content_length

    return StreamingResponse(body(), media_type="video/mp4", headers=headers)


@app.exception_handler(404)
async def unknown_route(request: Request, exc: Exception) -> JSONResponse:
    """Keep the {error, message} shape for unrouted paths under either prefix.

    This only fires on a raised 404 (no matching route). The endpoints above
    return their JSONResponses directly rather than raising, so a genuine
    `not_found` from /api/info still carries its own message.
    """
    del request, exc
    return JSONResponse(status_code=404, content={"error": "not_found", "message": "Unknown endpoint."})
