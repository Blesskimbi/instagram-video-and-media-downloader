import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, ClipboardPaste, X } from 'lucide-react';
import Spinner from './Spinner';
import { isValidInstagramUrl } from '../lib/instagram';

interface UrlInputProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (url: string) => void;
  loading: boolean;
}

export default function UrlInput({ value, onChange, onSubmit, loading }: UrlInputProps) {
  const [clientError, setClientError] = useState<string | null>(null);
  const [canPaste, setCanPaste] = useState(false);

  useEffect(() => {
    // The Paste button is hidden unless the Clipboard API is actually available
    // (it needs a secure context, and Safari/Firefox gate readText()).
    setCanPaste(typeof navigator !== 'undefined' && typeof navigator.clipboard?.readText === 'function');
  }, []);

  const submit = useCallback(() => {
    const trimmed = value.trim();
    if (!trimmed) {
      setClientError('Paste an Instagram link first.');
      return;
    }
    // Same patterns as the server, checked here to save a pointless round trip.
    if (!isValidInstagramUrl(trimmed)) {
      setClientError("That doesn't look like an Instagram post or Reel link.");
      return;
    }
    setClientError(null);
    onSubmit(trimmed);
  }, [value, onSubmit]);

  const handlePaste = useCallback(async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        onChange(text.trim());
        setClientError(null);
      }
    } catch {
      setClientError('Clipboard access was blocked. Paste the link manually instead.');
    }
  }, [onChange]);

  return (
    <div className="animate-fade-up">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <label htmlFor="instagram-url" className="sr-only">
          Instagram post or Reel link
        </label>

        {/*
          One continuous pill on desktop, with the action tucked inside it.
          Below `sm` the controls stack so nothing is cramped at 375px.
          `.field` gives it a lifted surface + border so it reads as an input.
        */}
        <div className="field flex flex-col gap-2.5 rounded-card p-2.5 sm:flex-row sm:items-center sm:rounded-pill sm:p-2">
          <div className="relative flex-1">
            <input
              id="instagram-url"
              name="url"
              type="url"
              inputMode="url"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              value={value}
              disabled={loading}
              placeholder="Paste Instagram Reel or post link..."
              aria-invalid={clientError !== null}
              aria-describedby={clientError ? 'url-error' : undefined}
              onChange={(event) => {
                onChange(event.target.value);
                if (clientError) setClientError(null);
              }}
              className="w-full rounded-pill bg-transparent py-3.5 pl-5 pr-10 text-base text-ink placeholder:text-ink-400 focus:outline-none disabled:opacity-60 dark:text-cream dark:placeholder:text-sand"
            />
            {value && !loading && (
              <button
                type="button"
                onClick={() => {
                  onChange('');
                  setClientError(null);
                }}
                aria-label="Clear the link"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-pill p-2 text-ink-400 transition-colors hover:bg-ink/[0.06] hover:text-ink dark:text-sand dark:hover:bg-cream/10 dark:hover:text-cream"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex gap-2.5">
            {canPaste && (
              <button
                type="button"
                onClick={handlePaste}
                disabled={loading}
                className="btn-outline flex items-center justify-center gap-2 px-5 py-3.5 text-sm disabled:opacity-60 sm:py-3"
              >
                <ClipboardPaste className="h-4 w-4" aria-hidden="true" />
                Paste
              </button>
            )}
            <button
              type="submit"
              disabled={loading}
              className="btn-accent flex flex-1 items-center justify-center gap-2 px-6 py-3.5 text-sm sm:flex-none sm:py-3"
            >
              {loading ? (
                <>
                  <Spinner className="h-4 w-4" />
                  Fetching
                </>
              ) : (
                <>
                  Download
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </>
              )}
            </button>
          </div>
        </div>

        {clientError ? (
          <p id="url-error" role="alert" className="mt-3 pl-1 text-sm text-flame">
            {clientError}
          </p>
        ) : (
          <p className="muted mt-3 pl-1 text-xs">
            Works with public Reels, posts and IGTV videos. Press Enter to submit.
          </p>
        )}
      </form>
    </div>
  );
}
