/**
 * Configuración de Tailwind CSS (modo CDN).
 * Se carga JUSTO DESPUÉS de https://cdn.tailwindcss.com en index.html.
 *
 * Dirección: tinta oscura + papel. Los contenedores no son cajas planas:
 * tienen cabecera, cuerpo y pie con sombras suaves y divisores cálidos.
 */
tailwind.config = {
  theme: {
    extend: {
      colors: {
        brand: {
          navy: '#173247',
          dark: '#0E2231',
          gold: '#D29A5B',
          pearl: '#EFE6D8',
          pearlLight: '#FAF6F0'
        },
        paper: '#F3EDE4',
        ink: '#1F2D38',
        line: '#DCD0C0',
        clay: '#B4632F',
        moss: '#356B4E',
        slate: {
          50: '#FAF6F0',
          100: '#F3EDE4',
          200: '#DCD0C0',
          300: '#C6B8A5',
          400: '#948977',
          500: '#6B6459',
          600: '#4E5558',
          700: '#36434C',
          800: '#27343E',
          900: '#1B2730',
          950: '#131C24'
        },
        emerald: {
          50: '#EAF3ED',
          100: '#D4E8DC',
          200: '#B2D5C0',
          300: '#8CBCA0',
          400: '#639D7C',
          500: '#437C5D',
          600: '#356B4E',
          700: '#2B5741',
          800: '#234634',
          950: '#14291E'
        },
        amber: {
          50: '#FBF0E3',
          100: '#F5DEBF',
          200: '#EDC393',
          300: '#E0A365',
          400: '#D1833E',
          500: '#B4632F',
          600: '#9A5127',
          700: '#7C3E1F',
          800: '#623118',
          950: '#35190D'
        },
        blue: {
          50: '#EDF3F7',
          100: '#D6E5EE',
          200: '#B7D0DE',
          500: '#4A7D9A',
          600: '#3A6A86',
          700: '#2F566F'
        },
        sky: { 400: '#5D8FAB' }
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace']
      },
      boxShadow: {
        panel: '0 1px 2px rgba(31,45,56,.05), 0 14px 30px -22px rgba(31,45,56,.45)',
        insetSoft: 'inset 0 1px 0 rgba(255,255,255,.7)',
        lift: '0 10px 28px -16px rgba(31,45,56,.5)'
      }
    }
  }
};
