# McLevi Down

Paste a public Instagram Reel or post link, preview the video, and download it as an MP4.

McLevi Down is a single Vercel project: a React + Vite front end and one Python serverless
function that does the extraction and streams the file back. No database, no accounts, nothing
stored on the server.

---

## Features

- **Paste → preview → download.** One input, a thumbnail/caption/uploader preview, then a single
  download button.
- **Streams the file through the function**, so videos far larger than Vercel's 4.5 MB response
  cap download fine (see [Why streaming](#why-streaming-is-mandatory)).
- **Carousel support.** A post with several videos shows a grid, each slide downloadable on its own.
- **No CDN URLs leak.** `/api/info` returns only our own fields; the signed Instagram URL is
  re-resolved per request and never reaches the browser.
- **Friendly errors** for private posts, photo-only posts, deleted posts and rate limiting.
- **Dark by default** with a cream light-mode toggle that persists in `localStorage`. To flip the
  default, invert the two checks against `'mclevi-theme'` in `index.html` and
  `src/components/ThemeToggle.tsx`.
- **Accessible:** labelled input, visible focus rings, an `aria-live` status region, full keyboard
  operation.
- Mobile-first responsive layout (checked at 375 / 768 / 1440 px).

## Tech stack

| Layer | Choice |
| --- | --- |
| Front end | React 18, Vite 6, TypeScript (strict), Tailwind CSS 3 |
| Type | Inter (400/500/600/700), via Google Fonts |
| Icons | `lucide-react` |
| API | Python 3.12, FastAPI (ASGI, on Vercel's Python runtime) |
| Extraction | `yt-dlp` |
| Streaming | `httpx` (async) |
| Hosting | Vercel (works on the free Hobby plan) |

## Project layout

```
mclevi-down/
├── api/
│   └── index.py            # FastAPI app — all endpoints
├── src/
│   ├── components/         # Header, UrlInput, ResultCard, ErrorAlert, HowItWorks, Faq, Footer, …
│   ├── lib/
│   │   ├── api.ts          # typed API client
│   │   └── instagram.ts    # URL validation (mirrors the server regex) + helpers
│   ├── App.tsx
│   ├── main.tsx
│   └── index.css
├── public/                 # favicon.svg, og-image.svg
├── index.html
├── requirements.txt
├── vercel.json
├── package.json
├── tailwind.config.js
└── README.md
```

## API

| Endpoint | Returns |
| --- | --- |
| `GET /api/health` | `{ "status": "ok" }` |
| `GET /api/info?url=<instagram_url>` | `{ post_id, title, uploader, thumbnail, duration, width, height, is_carousel, videos[] }` |
| `GET /api/download?url=<instagram_url>&index=<n>` | The MP4, streamed, as `attachment; filename="mclevidown-<post_id>.mp4"` |

`index` is optional and defaults to `0`. It is a position within the **videos** of a post (photo
slides in a carousel are skipped), matching the `index` values `/api/info` reports.

Errors are always `{ "error": "<code>", "message": "<human text>" }`:

| Code | HTTP | When |
| --- | --- | --- |
| `invalid_url` | 400 | Not an Instagram post/Reel/IGTV link |
| `private_or_login_required` | 403 | Private post, or Instagram demands a login |
| `not_a_video` | 422 | Photo post, or a carousel with no videos |
| `not_found` | 404 | Deleted or non-existent post |
| `rate_limited` | 429 | Instagram is throttling us, or the per-IP limit tripped |
| `server_error` | 500 | Anything else (details are logged server-side only) |

Accepted link shapes — anything else is rejected before any network call, which is what stops the
endpoint being used as an open proxy:

```
instagram.com/p/<shortcode>/
instagram.com/reel/<shortcode>/
instagram.com/reels/<shortcode>/
instagram.com/tv/<shortcode>/
instagram.com/<username>/reel/<shortcode>/     ← Instagram emits this form too
```

`www.` / `m.` prefixes and query strings are fine. The URL handed to `yt-dlp` is always rebuilt by
us from the matched `(kind, shortcode)` — raw user input is never passed through.

---

## Local development

### Option A — `vercel dev` (closest to production)

Runs the front end and the Python function together on one port, with the same routing as the
deployed app.

```bash
npm install
pip install -r requirements.txt
npx vercel dev          # http://localhost:3000
```

### Option B — Vite + uvicorn (faster reloads)

Two terminals. `vite.config.ts` already proxies `/api` → `127.0.0.1:8000`.

```bash
# terminal 1 — API
python -m venv .venv
.venv/Scripts/activate          # Windows;  source .venv/bin/activate on macOS/Linux
pip install -r requirements.txt
uvicorn api.index:app --reload --port 8000

# terminal 2 — front end
npm install
npm run dev                     # http://localhost:5173
```

`npm run dev:api` is a shortcut for the uvicorn command.

### Scripts

| Command | Does |
| --- | --- |
| `npm run dev` | Vite dev server on :5173 (proxies `/api` to :8000) |
| `npm run dev:api` | uvicorn on :8000 with reload |
| `npm run build` | `tsc --noEmit` then `vite build` → `dist/` |
| `npm run typecheck` | Types only |
| `npm run preview` | Serve the production build |

---

## Deploying to Vercel

1. **Push to GitHub**

   ```bash
   git init
   git add .
   git commit -m "McLevi Down"
   git branch -M main
   git remote add origin https://github.com/<you>/mclevi-down.git
   git push -u origin main
   ```

2. **Import in Vercel** — [vercel.com/new](https://vercel.com/new) → pick the repo. Vercel detects
   Vite (build `npm run build`, output `dist`) and picks up `api/index.py` as a Python function on
   its own. No settings to change.

3. **Deploy.** `vercel.json` handles the rest: `/api/(.*)` is rewritten to `api/index.py` and the
   function gets `maxDuration: 300` and 1 GB of memory.

4. **Check it:** open `https://<your-app>.vercel.app/api/health` — it should return
   `{"status":"ok"}` — then try a public Reel on the home page.

Or from the CLI: `npx vercel --prod`.

### Optional environment variables

Neither is required, and neither is needed locally. Set them in **Project → Settings →
Environment Variables** if the deployment starts failing on public posts (see below).

| Variable | Effect |
| --- | --- |
| `IG_COOKIES_FILE` | Path to a Netscape-format cookie file for `yt-dlp` to use. |
| `YTDLP_PROXY` | Proxy URL (`http://user:pass@host:port`) for all `yt-dlp` traffic. |

A note on cookies: Vercel's filesystem is read-only apart from `/tmp`, so a cookie file has to be
committed into the repo (never do that with a real account's session) or written to `/tmp` at
runtime. Treat this as a diagnostic lever, and be aware that using a logged-in session to automate
downloads is likely to violate Instagram's terms and can get the account actioned. The
proxy route is usually the better fix.

---

## Why streaming is mandatory

A Vercel serverless function can only return about **4.5 MB** in a buffered response body. A
30-second Reel is routinely 5–20 MB, so the obvious implementation — download the video into
memory, then return it — fails on most real inputs with a `FUNCTION_RESPONSE_PAYLOAD_TOO_LARGE`
error.

`/api/download` therefore opens an `httpx` streaming request to the CDN and forwards it through a
FastAPI `StreamingResponse` in 64 KB chunks. Streamed responses aren't subject to that cap, memory
use stays flat regardless of file size, and the upstream `Content-Length` is passed through so the
browser still shows a real progress bar. The upstream connection is opened *before* the response
starts so that a failure there can still be reported as clean JSON rather than a truncated file.

Two related constraints shaped the code:

- **First byte within ~25 s.** Extraction has to be quick, so `yt-dlp` runs with a 15 s socket
  timeout and only one retry.
- **No `ffmpeg`.** Only progressive formats (video *and* audio in one file) are considered, since
  merging separate streams isn't possible in this environment.

On the front end the download is a plain `<a href="/api/download?...">` rather than a `fetch`, so
the browser consumes the stream natively and nothing is buffered into a blob in JS memory.

---

## Known limitations

- **Private posts are not supported.** Only public content can be fetched. McLevi Down never logs
  in on your behalf, and there is no plan to.
- **Instagram blocks data-centre IPs.** This is the big one. Instagram aggressively rate-limits and
  challenges AWS/Vercel IP ranges, so a deployment can start returning
  `private_or_login_required` or `rate_limited` on posts that are definitely public, and the same
  link may work locally but not in production. Mitigations, in order of preference:
  1. Set `YTDLP_PROXY` to a residential proxy.
  2. **Move just the API off Vercel.** Deploy `api/` to Railway, Render or Fly (they also hand out
     cloud IPs, but are blocked less often), keep the front end on Vercel, and point it at the new
     host — set the API base in `src/lib/api.ts` and enable CORS for your Vercel origin in
     `api/index.py`. This also removes the 4.5 MB and 300 s ceilings entirely.
  3. Set `IG_COOKIES_FILE`, with the caveats above.
- **Rate limiting is best-effort.** It's an in-memory per-IP counter (10 requests/minute). It resets
  on every cold start and isn't shared between concurrent instances. A real quota needs Redis or
  Vercel KV.
- **`maxDuration: 300` needs Fluid compute**, which is on by default for new Vercel projects. On an
  older project without it, the Hobby ceiling is 60 s — enough for typical Reels, not for very
  large videos.
- **No audio-less or DASH-only posts.** If Instagram serves a post only as separate video/audio
  streams, it's skipped rather than downloaded without sound.
- **`yt-dlp` needs updating.** Instagram changes its internals often; a deployment that worked last
  month may need a `yt-dlp` version bump in `requirements.txt`.
- **`og-image.svg` is an SVG.** Some social platforms only render raster OG images — convert it to a
  1200×630 PNG if link previews matter to you.

---

## Responsible use

McLevi Down is not affiliated with Instagram or Meta.

Only download content you own or have permission to use, and respect creators' rights. Downloading
and redistributing someone else's video without permission may infringe their copyright, and
automated downloading may conflict with Instagram's Terms of Service. You are responsible for how
you use this tool and for anything you do with the files it produces.

© 2026 McLevi Down
