import { useState } from 'react';
import { Plus } from 'lucide-react';

interface QaItem {
  question: string;
  answer: string;
}

const ITEMS: QaItem[] = [
  {
    question: 'Is McLevi Down free?',
    answer:
      'Yes — completely free, with no account, no sign-up and no download limits beyond a light rate limit that keeps the service responsive for everyone.',
  },
  {
    question: 'Does it work for private accounts?',
    answer:
      'No. Only public posts can be downloaded. Private posts require being logged in as someone who follows that account, and McLevi Down never logs in on your behalf.',
  },
  {
    question: 'Where do my videos get saved?',
    answer:
      'Wherever your browser normally puts downloads — usually the Downloads folder on a computer, or Files / Photos on a phone. The file is named mclevidown-<post-id>.mp4.',
  },
  {
    question: 'Do you store my videos?',
    answer:
      'No. Nothing is saved on our servers. The video is streamed through the server in small chunks straight to your device and nothing is written to disk, logged or cached.',
  },
  {
    question: 'Does it work on iPhone?',
    answer:
      'Yes. In Safari the MP4 is saved to the Files app (or opened in a player, depending on your iOS version) — from there you can move it into Photos. Everything works directly in the browser.',
  },
];

export default function Faq() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section aria-labelledby="faq-heading" className="mt-24">
      <h2 id="faq-heading" className="text-2xl sm:text-3xl">
        Frequently asked questions
      </h2>

      <div className="mt-10 divide-y divide-cream-200 border-y border-cream-200 dark:divide-white/10 dark:border-white/10">
        {ITEMS.map((item, index) => {
          const isOpen = openIndex === index;
          const panelId = `faq-panel-${index}`;
          const buttonId = `faq-button-${index}`;
          return (
            <div key={item.question}>
              <h3>
                <button
                  type="button"
                  id={buttonId}
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => setOpenIndex(isOpen ? null : index)}
                  className="flex w-full items-center justify-between gap-5 py-5 text-left text-base font-semibold tracking-[-0.01em] transition-colors hover:text-flame sm:text-xl"
                >
                  {item.question}
                  <Plus
                    className={`h-5 w-5 shrink-0 text-flame transition-transform duration-200 ${
                      isOpen ? 'rotate-45' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
              </h3>
              <div id={panelId} role="region" aria-labelledby={buttonId} hidden={!isOpen}>
                <p className="muted max-w-2xl pb-5 text-sm leading-relaxed">{item.answer}</p>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
