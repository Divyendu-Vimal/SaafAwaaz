/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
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
        brand: "#4f46e5",
        brandDark: "#4338ca",
        brand2: "#2563eb",
        accent: "#0d9488",
        good: "#059669",
        warn: "#d97706",
        bad: "#dc2626",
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
        soft: "0 1px 2px rgba(15,23,42,0.04), 0 4px 16px rgba(15,23,42,0.06)",
        card: "0 2px 6px rgba(15,23,42,0.05), 0 12px 32px rgba(15,23,42,0.08)",
        glow: "0 10px 40px rgba(79,70,229,0.35)",
        btn: "0 6px 18px rgba(79,70,229,0.28)",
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
        floaty: {
          "0%,100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-6px)" },
        },
      },
      animation: {
        fadeInUp: "fadeInUp 0.45s cubic-bezier(0.22,1,0.36,1) both",
        pop: "pop 0.4s cubic-bezier(0.22,1,0.36,1) both",
        floaty: "floaty 4s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
