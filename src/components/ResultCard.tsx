import { Clock, Download, Film, RotateCcw, User } from 'lucide-react';
import type { InfoResponse, VideoItem } from '../lib/api';
import { buildDownloadUrl } from '../lib/api';
import { formatDuration } from '../lib/instagram';

interface ResultCardProps {
  info: InfoResponse;
  /** The canonical URL that produced `info`; reused to build download links. */
  sourceUrl: string;
  onReset: () => void;
}

function DurationBadge({ duration }: { duration: number | null }) {
  const label = formatDuration(duration);
  if (!label) return null;
  return (
    <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-pill bg-ink/80 px-2.5 py-1 text-xs font-normal text-cream backdrop-blur-sm">
      <Clock className="h-3 w-3" aria-hidden="true" />
      {label}
    </span>
  );
}

function Thumbnail({ src, alt, duration }: { src: string | null; alt: string; duration: number | null }) {
  return (
    <div className="relative aspect-[4/5] w-full overflow-hidden rounded-[20px] bg-cream-200 dark:bg-white/5">
      {src ? (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-ink-400 dark:text-sand">
          <Film className="h-10 w-10" aria-hidden="true" />
        </div>
      )}
      <DurationBadge duration={duration} />
    </div>
  );
}

function CarouselItem({ video, sourceUrl }: { video: VideoItem; sourceUrl: string }) {
  return (
    <li className="flex flex-col gap-2.5">
      <Thumbnail src={video.thumbnail} alt={`Video ${video.index + 1} preview`} duration={video.duration} />
      <a
        href={buildDownloadUrl(sourceUrl, video.index)}
        className="btn-accent flex items-center justify-center gap-2 px-3 py-2.5 text-sm"
      >
        <Download className="h-4 w-4" aria-hidden="true" />
        Video {video.index + 1}
      </a>
    </li>
  );
}

export default function ResultCard({ info, sourceUrl, onReset }: ResultCardProps) {
  const first = info.videos[0];
  const isCarousel = info.is_carousel && info.videos.length > 1;

  return (
    <div className="card animate-fade-up overflow-hidden p-4 sm:p-6">
      {isCarousel ? (
        <>
          <div className="mb-5">
            <h2 className="text-xl">{info.videos.length} videos in this post</h2>
            <p className="muted mt-1.5 flex items-center gap-1.5 text-sm">
              <User className="h-3.5 w-3.5" aria-hidden="true" />
              {info.uploader}
            </p>
          </div>
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            {info.videos.map((video) => (
              <CarouselItem key={video.index} video={video} sourceUrl={sourceUrl} />
            ))}
          </ul>
        </>
      ) : (
        <div className="flex flex-col gap-5 sm:flex-row sm:gap-6">
          <div className="w-full shrink-0 sm:w-40">
            <Thumbnail
              src={info.thumbnail}
              alt={`Preview of ${info.title}`}
              duration={info.duration ?? first?.duration ?? null}
            />
          </div>

          <div className="flex min-w-0 flex-1 flex-col">
            {/* line-clamp keeps a long caption from pushing the button off-screen */}
            <h2 className="line-clamp-3 text-lg leading-snug sm:text-xl">{info.title}</h2>
            <p className="muted mt-2.5 flex items-center gap-1.5 text-sm">
              <User className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{info.uploader}</span>
            </p>
            {info.width && info.height ? (
              <p className="mt-1 text-xs text-ink-400 dark:text-sand/70">
                {info.width} × {info.height}
              </p>
            ) : null}

            <div className="mt-auto flex flex-col gap-2.5 pt-6 sm:flex-row">
              {/*
                A plain anchor, deliberately: the browser consumes the streamed
                response directly, so nothing is buffered into a blob in memory.
              */}
              <a
                href={buildDownloadUrl(sourceUrl)}
                className="btn-accent flex items-center justify-center gap-2 px-6 py-3 text-sm"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Download MP4
              </a>
              <button
                type="button"
                onClick={onReset}
                className="btn-outline flex items-center justify-center gap-2 px-6 py-3 text-sm"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Download another
              </button>
            </div>
          </div>
        </div>
      )}

      {isCarousel && (
        <button
          type="button"
          onClick={onReset}
          className="btn-outline mt-5 flex w-full items-center justify-center gap-2 px-6 py-3 text-sm"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          Download another
        </button>
      )}
    </div>
  );
}
