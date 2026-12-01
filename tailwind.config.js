/** @type {import('tailwindcss').Config} */

/*
 * Palette adapted from the cloaked.com aesthetic: near-black "ink", a warm
 * cream, and a single hot-orange accent, with generous pill and card radii.
 * Colour values were read from the live site's computed styles.
 *
 * Type is plain Inter throughout — no display serif.
 */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          'Inter',
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          'Segoe UI',
          'Roboto',
          'Helvetica Neue',
          'Arial',
          'sans-serif',
        ],
      },
      colors: {
        // Warm paper tones (light mode surfaces)
        cream: {
          DEFAULT: '#FBF8EF',
          100: '#F3EFE2',
          200: '#E9E6DA',
        },
        // Near-black with a warm cast (text in light mode, surfaces in dark)
        ink: {
          DEFAULT: '#130F02',
          800: '#1C180B',
          600: '#454030',
          400: '#6B6553',
        },
        // Muted warm grey, legible on ink
        sand: '#A8A290',
        // The single accent
        flame: {
          DEFAULT: '#FF550C',
          600: '#E64A08',
        },
      },
      borderRadius: {
        pill: '999px',
        card: '32px',
      },
      keyframes: {
        'fade-up': {
          from: { opacity: '0', transform: 'translateY(8px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'fade-up': 'fade-up 0.35s cubic-bezier(0.16, 1, 0.3, 1) both',
      },
    },
  },
  plugins: [],
};
