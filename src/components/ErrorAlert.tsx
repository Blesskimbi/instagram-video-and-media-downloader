import { AlertTriangle, RotateCcw } from 'lucide-react';
import type { ApiErrorCode } from '../lib/api';

interface ErrorCopy {
  title: string;
  hint: string;
}

/** A friendly title and a suggested fix for every error code the API can return. */
const ERROR_COPY: Record<ApiErrorCode, ErrorCopy> = {
  invalid_url: {
    title: "That link isn't an Instagram post",
    hint: 'Copy the link from the Instagram app via Share → Copy link. It should look like instagram.com/reel/XXXXXXX/.',
  },
  private_or_login_required: {
    title: 'This post is private',
    hint: 'Only public posts can be downloaded. If the account is private, or Instagram is asking us to log in, there is nothing we can fetch.',
  },
  not_a_video: {
    title: 'No video in this post',
    hint: 'This looks like a photo post. McLevi Down only downloads videos — try a Reel or a video post.',
  },
  not_found: {
    title: "We couldn't find that post",
    hint: 'It may have been deleted, or the link may be incomplete. Double-check the link and try again.',
  },
  rate_limited: {
    title: 'Too many requests right now',
    hint: 'Instagram is temporarily throttling us. Wait about a minute, then try the same link again.',
  },
  server_error: {
    title: 'Something went wrong',
    hint: 'This is on our side, not yours. Please try again in a moment.',
  },
  network_error: {
    title: "Couldn't reach the server",
    hint: 'Check your internet connection and try again. If you are running McLevi Down locally, make sure the API is running too (npm run dev:api).',
  },
};

interface ErrorAlertProps {
  code: ApiErrorCode;
  message: string;
  onRetry: () => void;
}

export default function ErrorAlert({ code, message, onRetry }: ErrorAlertProps) {
  const copy = ERROR_COPY[code] ?? ERROR_COPY.server_error;

  return (
    <div className="animate-fade-up rounded-card border border-flame/25 bg-flame/[0.07] p-5 sm:p-6">
      <div className="flex gap-4">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-flame" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h3 className="text-xl font-semibold tracking-[-0.01em]">{copy.title}</h3>
          <p className="mt-1.5 text-sm">{message}</p>
          <p className="muted mt-2 text-sm">{copy.hint}</p>
          <button
            type="button"
            onClick={onRetry}
            className="btn-outline mt-5 inline-flex items-center gap-2 px-5 py-2.5 text-sm"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Try another link
          </button>
        </div>
      </div>
    </div>
  );
}
