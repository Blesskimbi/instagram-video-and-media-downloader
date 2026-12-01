interface LogoProps {
  className?: string;
}

/**
 * Brand mark: a rounded square in the accent orange with a download arrow cut
 * out of it. Original artwork — only the palette follows the reference style.
 */
export default function Logo({ className = 'h-9 w-9' }: LogoProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 48 48"
      fill="none"
      role="img"
      aria-label="McLevi Down logo"
    >
      <rect x="2" y="2" width="44" height="44" rx="14" className="fill-flame" />
      <path
        d="M24 13v16m0 0 7-7m-7 7-7-7"
        className="stroke-cream"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M14 33h20" className="stroke-cream" strokeWidth="3.2" strokeLinecap="round" />
    </svg>
  );
}
