/** @type {import('tailwindcss').Config} */
export default {
    content: [
        "./index.html",
        "./src/**/*.{js,ts,jsx,tsx}",
    ],
    theme: {
        extend: {
            colors: {
                'atc-violet': {
                    DEFAULT: '#8B5CF6',
                    light: '#9D6FFF',
                    dark: '#7C3AED',
                },
                'atc-green': {
                    DEFAULT: '#8B5CF6',
                    light: '#9D6FFF',
                    dark: '#7C3AED',
                },
                'atc-gold': {
                    DEFAULT: '#FFD900',
                    light: '#FFE234',
                    dark: '#C7A800',
                },
                bronze: '#cd7f32',
                silver: '#94a3b8',
            },
            fontFamily: {
                sans: ['Nunito', 'system-ui', 'sans-serif'],
                display: ['Nunito', 'system-ui', 'sans-serif'],
                mono: ['JetBrains Mono', 'monospace'],
            },
            animation: {
                'fade-in': 'fadeIn 0.4s ease-out',
                'slide-up': 'slideUp 0.5s ease-out',
                'bounce-in': 'bounceIn 0.5s ease-out',
                'float': 'float 4s ease-in-out infinite',
                'ticker': 'ticker 25s linear infinite',
                'pulse-glow': 'pulseGlow 2s infinite',
            },
            keyframes: {
                fadeIn: { from: { opacity: 0 }, to: { opacity: 1 } },
                slideUp: { from: { opacity: 0, transform: 'translateY(20px)' }, to: { opacity: 1, transform: 'translateY(0)' } },
                bounceIn: {
                    '0%': { transform: 'scale(0.8)', opacity: 0 },
                    '60%': { transform: 'scale(1.05)', opacity: 1 },
                    '100%': { transform: 'scale(1)' },
                },
                float: {
                    '0%, 100%': { transform: 'translateY(0)' },
                    '50%': { transform: 'translateY(-8px)' },
                },
                ticker: { '0%': { transform: 'translateX(0)' }, '100%': { transform: 'translateX(-50%)' } },
                pulseGlow: {
                    '0%, 100%': { boxShadow: '0 0 10px rgba(139,92,246,0.3)' },
                    '50%': { boxShadow: '0 0 30px rgba(139,92,246,0.7)' },
                },
            },
            borderRadius: {
                '3xl': '1.5rem',
                '4xl': '2rem',
            },
        },
    },
    plugins: [],
}
