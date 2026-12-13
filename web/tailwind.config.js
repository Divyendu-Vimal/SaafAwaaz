/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Hind"', '"Noto Sans Devanagari"', "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
      },
      fontSize: {
        // Accessibility: nothing smaller than 20px body text.
        xs: ["16px", "1.5"],
        sm: ["18px", "1.5"],
        base: ["20px", "1.55"],
        lg: ["24px", "1.4"],
        xl: ["30px", "1.3"],
        "2xl": ["38px", "1.15"],
        "3xl": ["46px", "1.1"],
      },
      colors: {
        // Semantic, theme-aware tokens (flip via CSS vars under .dark).
        ink: "rgb(var(--ink) / <alpha-value>)",
        muted: "rgb(var(--muted) / <alpha-value>)",
        surface: "rgb(var(--surface) / <alpha-value>)",
        surface2: "rgb(var(--surface2) / <alpha-value>)",
        line: "rgb(var(--line) / <alpha-value>)",
        brandText: "rgb(var(--brand-text) / <alpha-value>)",
        accentText: "rgb(var(--accent-text) / <alpha-value>)",
        goodText: "rgb(var(--good-text) / <alpha-value>)",
        warnText: "rgb(var(--warn-text) / <alpha-value>)",
        badText: "rgb(var(--bad-text) / <alpha-value>)",
        // Fixed brand hues (used for fills, gradients, rings on both themes).
        paper: "rgb(var(--paper) / <alpha-value>)",
        brand: "#0e6b5c",
        brandDark: "#0a5246",
        brand2: "#13917d",
        accent: "#e8761e",
        good: "#1e8e4e",
        warn: "#b7791f",
        bad: "#c0392b",
      },
      minHeight: {
        touch: "64px",
      },
      borderRadius: {
        "2xl": "1.1rem",
        "3xl": "1.6rem",
        "4xl": "2.2rem",
      },
      boxShadow: {
        soft: "0 1px 2px rgba(40,30,10,0.05), 0 3px 10px rgba(40,30,10,0.05)",
        card: "0 1px 2px rgba(40,30,10,0.05), 0 8px 24px rgba(40,30,10,0.07)",
        glow: "0 12px 36px rgba(14,107,92,0.30)",
        btn: "0 4px 14px rgba(14,107,92,0.28)",
        orb: "0 14px 40px rgba(14,107,92,0.38), inset 0 2px 0 rgba(255,255,255,0.18)",
        orbLive: "0 14px 44px rgba(232,118,30,0.45), inset 0 2px 0 rgba(255,255,255,0.2)",
      },
      keyframes: {
        fadeInUp: {
          "0%": { opacity: "0", transform: "translateY(10px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        pop: {
          "0%": { transform: "scale(0.9)", opacity: "0" },
          "60%": { transform: "scale(1.03)" },
          "100%": { transform: "scale(1)", opacity: "1" },
        },
        slideInRight: {
          "0%": { opacity: "0", transform: "translateX(36px)" },
          "100%": { opacity: "1", transform: "translateX(0)" },
        },
        slideInLeft: {
          "0%": { opacity: "0", transform: "translateX(-36px)" },
          "100%": { opacity: "1", transform: "translateX(0)" },
        },
        fadeIn: { "0%": { opacity: "0" }, "100%": { opacity: "1" } },
        breathe: {
          "0%,100%": { transform: "scale(1)", boxShadow: "0 14px 40px rgba(14,107,92,0.34)" },
          "50%": { transform: "scale(1.045)", boxShadow: "0 18px 52px rgba(14,107,92,0.5)" },
        },
        wave: {
          "0%,100%": { transform: "scaleY(0.45)" },
          "50%": { transform: "scaleY(1)" },
        },
        drift: {
          "0%,100%": { transform: "translate(0,0)" },
          "50%": { transform: "translate(14px,-18px)" },
        },
        ripple: {
          "0%": { transform: "scale(1)", opacity: "0.45" },
          "100%": { transform: "scale(1.9)", opacity: "0" },
        },
        floaty: {
          "0%,100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-6px)" },
        },
      },
      animation: {
        fadeInUp: "fadeInUp 0.45s cubic-bezier(0.22,1,0.36,1) both",
        pop: "pop 0.4s cubic-bezier(0.22,1,0.36,1) both",
        floaty: "floaty 4s ease-in-out infinite",
        slideInRight: "slideInRight 0.45s cubic-bezier(0.22,1,0.36,1) both",
        slideInLeft: "slideInLeft 0.45s cubic-bezier(0.22,1,0.36,1) both",
        fadeIn: "fadeIn 0.6s ease both",
        breathe: "breathe 3.2s ease-in-out infinite",
        wave: "wave 1.3s ease-in-out infinite",
        drift: "drift 9s ease-in-out infinite",
        ripple: "ripple 1.8s cubic-bezier(0.2,0.6,0.3,1) infinite",
      },
    },
  },
  plugins: [],
};
