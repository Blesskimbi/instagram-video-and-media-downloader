import { ClipboardPaste, Download, Link2 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

interface Step {
  icon: LucideIcon;
  title: string;
  body: string;
}

const STEPS: Step[] = [
  {
    icon: Link2,
    title: 'Copy the link',
    body: 'In Instagram, tap the ••• menu on the Reel or post and choose "Copy link".',
  },
  {
    icon: ClipboardPaste,
    title: 'Paste it above',
    body: 'Drop the link into the box and hit Download. We fetch the video details in a second or two.',
  },
  {
    icon: Download,
    title: 'Save the MP4',
    body: 'Press "Download MP4" and the file streams straight to your device in its original quality.',
  },
];

export default function HowItWorks() {
  return (
    <section aria-labelledby="how-it-works-heading" className="mt-24">
      <h2 id="how-it-works-heading" className="text-2xl sm:text-3xl">
        How it works
      </h2>
      <p className="muted mt-2 max-w-md text-sm">
        Three steps, no account, nothing to install.
      </p>

      <ol className="mt-10 grid gap-4 sm:grid-cols-3">
        {STEPS.map((step, position) => (
          <li key={step.title} className="card p-6">
            <div className="flex items-center justify-between">
              <span className="flex h-11 w-11 items-center justify-center rounded-pill bg-flame text-cream">
                <step.icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <span
                className="text-2xl font-semibold text-ink/15 dark:text-cream/15"
                aria-hidden="true"
              >
                {position + 1}
              </span>
            </div>
            <h3 className="mt-5 text-lg font-semibold tracking-[-0.01em]">{step.title}</h3>
            <p className="muted mt-2 text-sm leading-relaxed">{step.body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
