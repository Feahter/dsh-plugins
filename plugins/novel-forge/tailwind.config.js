export default {
  content: ['./client-src/**/*.{js,jsx}'],
  future: { relativeContentPathsByDefault: true },
  prefix: 'nf-',
  important: ':where(.nf-root)',
  corePlugins: { preflight: false },
  theme: {
    extend: {
      colors: {
        paper: 'var(--nf-paper)',
        ink: 'var(--nf-ink)',
        cinnabar: 'var(--nf-cinnabar)',
        jade: 'var(--nf-ok)',
        gold: 'var(--nf-warn)',
      },
      fontFamily: {
        serif: 'var(--nf-serif)',
        sans: 'var(--nf-sans)',
        mono: 'var(--nf-mono)',
      },
    },
  },
}
