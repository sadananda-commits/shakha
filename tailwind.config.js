/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './pages/**/*.{js,ts,jsx,tsx}',
    './components/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        // Deep navy: headings, nav, dark surfaces. Contrast on paper: 14.9 (ink), 9.0 (light), 5.3 (muted).
        ink: {
          DEFAULT: '#16213E',
          light: '#394560',
          muted: '#5B6781',
        },
        // Warm off-white page, pure white cards (raised) so cards read crisply.
        paper: {
          DEFAULT: '#FAF7F2',
          raised: '#FFFFFF',
        },
        // Saffron: the flame accent. DEFAULT for fills and buttons, dark for text on light
        // backgrounds (contrast 4.7 on paper, 5.0 on white), light for soft tints.
        marigold: {
          DEFAULT: '#F28C28',
          dark: '#B45309',
          light: '#FFF1DC',
        },
        // Flame tip, alerts, "no" states (contrast 5.1 on paper).
        vermilion: '#C2362B',
        // Confirmed / "yes" states (contrast 4.9 on white).
        sage: '#3F7D58',
      },
      // One pair across the whole site: Plus Jakarta Sans for headings, Inter for everything else.
      // font-mono is kept as a class name (labels, counts) but renders in Inter with tabular figures.
      fontFamily: {
        display: ['"Plus Jakarta Sans"', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        mono: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      // One readable scale on every screen size: nothing below 13px, body copy 16px.
      fontSize: {
        xs: ['0.8125rem', { lineHeight: '1.25rem' }],
        sm: ['0.9375rem', { lineHeight: '1.5rem' }],
        base: ['1rem', { lineHeight: '1.65rem' }],
        lg: ['1.125rem', { lineHeight: '1.75rem' }],
        xl: ['1.25rem', { lineHeight: '1.85rem' }],
      },
      borderRadius: {
        card: '0.875rem',
      },
      boxShadow: {
        soft: '0 1px 2px rgba(22, 33, 62, 0.05), 0 4px 16px rgba(22, 33, 62, 0.06)',
      },
    },
  },
  plugins: [],
};
