import { useCallback, useRef, useState } from 'react';
import { ShieldCheck, Sparkles, Zap } from 'lucide-react';
import Header from './components/Header';
import UrlInput from './components/UrlInput';
import ResultCard from './components/ResultCard';
import ErrorAlert from './components/ErrorAlert';
import HowItWorks from './components/HowItWorks';
import Faq from './components/Faq';
import Footer from './components/Footer';
import { ApiError, fetchInfo } from './lib/api';
import type { ApiErrorCode, InfoResponse } from './lib/api';
import { parseInstagramUrl } from './lib/instagram';

type Status = 'idle' | 'loading' | 'success' | 'error';

interface ErrorState {
  code: ApiErrorCode;
  message: string;
}

const PERKS = [
  { icon: Zap, label: 'Original quality' },
  { icon: ShieldCheck, label: 'Nothing stored' },
  { icon: Sparkles, label: 'No sign-up' },
] as const;

export default function App() {
  const [inputValue, setInputValue] = useState('');
  const [status, setStatus] = useState<Status>('idle');
  const [info, setInfo] = useState<InfoResponse | null>(null);
  const [sourceUrl, setSourceUrl] = useState('');
  const [error, setError] = useState<ErrorState | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const handleSubmit = useCallback(async (url: string) => {
    // A second submit supersedes the first rather than racing it.
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const parsed = parseInstagramUrl(url);
    if (!parsed) {
      setStatus('error');
      setError({ code: 'invalid_url', message: "That doesn't look like an Instagram post or Reel link." });
      return;
    }

    setStatus('loading');
    setError(null);
    setInfo(null);

    try {
      const result = await fetchInfo(parsed.canonicalUrl, controller.signal);
      if (controller.signal.aborted) return;
      setInfo(result);
      setSourceUrl(parsed.canonicalUrl);
      setStatus('success');
    } catch (cause) {
      if (controller.signal.aborted || (cause instanceof DOMException && cause.name === 'AbortError')) {
        return;
      }
      if (cause instanceof ApiError) {
        setError({ code: cause.code, message: cause.message });
      } else {
        setError({ code: 'server_error', message: 'Something went wrong. Please try again.' });
      }
      setStatus('error');
    }
  }, []);

  const handleReset = useCallback(() => {
    abortRef.current?.abort();
    setInputValue('');
    setInfo(null);
    setSourceUrl('');
    setError(null);
    setStatus('idle');
  }, []);

  const statusMessage =
    status === 'loading'
      ? 'Fetching video details, please wait.'
      : status === 'success' && info
        ? `Video ready: ${info.videos.length > 1 ? `${info.videos.length} videos found.` : 'ready to download.'}`
        : status === 'error' && error
          ? `Error: ${error.message}`
          : '';

  return (
    <div className="flex min-h-screen flex-col">
      <Header />

      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden">
          {/* Soft warm glow behind the headline; purely decorative. */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-32 -top-40 h-[30rem] w-[30rem] rounded-full bg-flame/15 blur-[120px] dark:bg-flame/10"
          />

          <div className="relative mx-auto max-w-5xl px-4 pb-8 pt-14 sm:px-6 sm:pt-20">
            <h1 className="max-w-2xl text-[2rem] leading-[1.12] sm:text-5xl lg:text-[3.5rem]">
              Download Instagram Reels &amp; videos in&nbsp;HD.
            </h1>

            <p className="muted mt-5 max-w-lg text-base leading-relaxed sm:text-lg">
              Paste a public link and save the video as an MP4 — free, fast, and straight to your
              device.
            </p>

            <div className="mt-8 max-w-2xl">
              <UrlInput
                value={inputValue}
                onChange={setInputValue}
                onSubmit={handleSubmit}
                loading={status === 'loading'}
              />
            </div>

            <ul className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2">
              {PERKS.map((perk) => (
                <li key={perk.label} className="muted flex items-center gap-1.5 text-xs">
                  <perk.icon className="h-3.5 w-3.5 text-flame" aria-hidden="true" />
                  {perk.label}
                </li>
              ))}
            </ul>

            {/* Single announcement channel for loading, success and failure. */}
            <div aria-live="polite" aria-atomic="true" className="sr-only">
              {statusMessage}
            </div>

            <div className="mt-8 max-w-3xl">
              {status === 'error' && error && (
                <ErrorAlert code={error.code} message={error.message} onRetry={handleReset} />
              )}
              {status === 'success' && info && (
                <ResultCard info={info} sourceUrl={sourceUrl} onReset={handleReset} />
              )}
            </div>
          </div>
        </section>

        <div className="mx-auto max-w-5xl px-4 pb-4 sm:px-6">
          <HowItWorks />
          <Faq />
        </div>
      </main>

      <Footer />
    </div>
  );
}
