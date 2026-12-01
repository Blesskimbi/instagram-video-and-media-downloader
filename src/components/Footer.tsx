import Logo from './Logo';

export default function Footer() {
  return (
    <footer className="mt-24 border-t border-cream-200 py-12 dark:border-white/10">
      <div className="mx-auto max-w-3xl px-4 text-center sm:px-6">
        <div className="flex items-center justify-center gap-2">
          <Logo className="h-7 w-7" />
          <span className="font-medium tracking-tight">
            McLevi <span className="accent-text">Down</span>
          </span>
        </div>

        <p className="muted mx-auto mt-6 max-w-xl text-xs leading-relaxed">
          McLevi Down is not affiliated with Instagram or Meta. Only download content you own or have
          permission to use, and respect creators&rsquo; rights.
        </p>

        <p className="mt-6 text-xs text-ink-400 dark:text-sand/70">© 2026 McLevi Down</p>
      </div>
    </footer>
  );
}
