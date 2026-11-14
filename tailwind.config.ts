import type { Config } from 'tailwindcss';

/** Colour backed by an "R G B" CSS variable, so Tailwind opacity modifiers work (bg-au/20). */
const token = (name: string) => `rgb(var(${name}) / <alpha-value>)`;

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: token('--nf-bg'),
        'bg-raised': token('--nf-bg-raised'),
        ink: token('--nf-ink'),
        'ink-muted': token('--nf-ink-muted'),
        'ink-faint': token('--nf-ink-faint'),
        line: 'var(--nf-line)',
        glass: 'var(--nf-glass)',
        'glass-strong': 'var(--nf-glass-strong)',
        ag: token('--nf-ag'),
        au: token('--nf-au'),
        pt: token('--nf-pt'),
        accent: token('--nf-accent'),
        info: token('--nf-info'),
        warn: token('--nf-warn'),
        danger: token('--nf-danger'),
        ok: token('--nf-ok'),
      },
      // Type scale (CLAUDE.md, UI layout rules): 12 xs / 14 sm / 16 base / 20 xl / 28 title.
      fontSize: {
        title: ['1.75rem', { lineHeight: '1.3' }],
      },
      fontFamily: {
        sans: ['var(--nf-font-sans)'],
        mono: ['var(--nf-font-mono)'],
      },
      borderRadius: {
        panel: 'var(--nf-radius-panel)',
        control: 'var(--nf-radius-control)',
      },
      backdropBlur: {
        glass: 'var(--nf-blur)',
      },
      boxShadow: {
        panel: 'var(--nf-shadow-panel)',
      },
    },
  },
  plugins: [],
} satisfies Config;
