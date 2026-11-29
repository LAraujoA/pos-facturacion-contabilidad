/**
 * Tokens visuales alineados al sitio de Keyvo (Host Grotesk, bosque, menta).
 * Se carga justo después de https://cdn.tailwindcss.com.
 */
tailwind.config = {
  theme: {
    extend: {
      colors: {
        brand: {
          navy: '#032304',
          dark: '#021a03',
          gold: '#C5FBC6',
          pearl: '#F7F8F6',
          pearlLight: '#F7F8F6'
        },
        paper: '#F4F6F3',
        ink: '#032304',
        line: '#E3E7E2',
        clay: '#C45C1A',
        moss: '#095F0A',
        slate: {
          50: '#F7F8F6',
          100: '#F4F6F3',
          200: '#E3E7E2',
          300: '#C9D0C8',
          400: '#8B918A',
          500: '#6E746D',
          600: '#4A4E49',
          700: '#2B372A',
          800: '#132013',
          900: '#032304',
          950: '#021a03'
        },
        emerald: {
          50: '#F3FBF3',
          100: '#DDF8DE',
          200: '#C5FBC6',
          300: '#8BF78D',
          400: '#3DDC40',
          500: '#12BE15',
          600: '#0E8F10',
          700: '#095F0A',
          800: '#063F07',
          950: '#032304'
        },
        amber: {
          50: '#FFF4EC',
          100: '#FFE4D2',
          200: '#F8C7A4',
          300: '#E99A62',
          400: '#D4763A',
          500: '#C45C1A',
          600: '#A34A14',
          700: '#7C3810',
          800: '#5C2A0C',
          950: '#2E1406'
        },
        blue: {
          50: '#F3F6F3',
          100: '#E3E7E2',
          200: '#C9D0C8',
          500: '#4A4E49',
          600: '#2B372A',
          700: '#032304'
        },
        sky: { 400: '#6E746D' }
      },
      fontFamily: {
        sans: ['"Host Grotesk"', 'system-ui', 'sans-serif'],
        mono: ['"Azeret Mono"', 'ui-monospace', 'monospace']
      },
      boxShadow: {
        panel: 'none',
        insetSoft: 'none',
        lift: 'none'
      },
      borderRadius: {
        xl: '12px',
        '2xl': '16px'
      }
    }
  }
};
