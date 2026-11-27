/**
 * Configuración de Tailwind CSS (modo CDN).
 *
 * Se carga JUSTO DESPUÉS de https://cdn.tailwindcss.com en index.html.
 * De aquí salen las clases personalizadas que usa el sistema, por ejemplo:
 *   bg-brand-navy, text-brand-gold, bg-brand-dark, font-mono, etc.
 */
tailwind.config = {
  theme: {
    extend: {
      colors: {
        brand: {
          navy: '#0F3C6E',
          dark: '#0A2544',
          gold: '#C89D52',
          pearl: '#EADCC1',
          pearlLight: '#FDFBF7'
        }
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace']
      }
    }
  }
};
