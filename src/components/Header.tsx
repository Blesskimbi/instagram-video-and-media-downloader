import Logo from './Logo';
import ThemeToggle from './ThemeToggle';

export default function Header() {
  return (
    <header className="sticky top-0 z-20 border-b border-cream-200 bg-cream/85 backdrop-blur-md transition-colors dark:border-white/10 dark:bg-ink/85">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
        <a href="/" className="flex items-center gap-2.5 rounded-lg" aria-label="McLevi Down home">
          <Logo className="h-8 w-8 shrink-0" />
          <span className="text-lg font-medium tracking-tight sm:text-xl">
            McLevi <span className="accent-text">Down</span>
          </span>
        </a>
        <ThemeToggle />
      </div>
    </header>
  );
}
