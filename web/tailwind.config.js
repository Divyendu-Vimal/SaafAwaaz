/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontSize: {
        // Accessibility: nothing smaller than 20px body text.
        base: ["20px", "1.5"],
        lg: ["24px", "1.4"],
        xl: ["30px", "1.3"],
        "2xl": ["38px", "1.2"],
      },
      colors: {
        ink: "#0b1221",
        brand: "#1d4ed8",
        brandDark: "#1e3a8a",
        good: "#15803d",
        warn: "#b45309",
        bad: "#b91c1c",
      },
      minHeight: {
        touch: "64px",
      },
    },
  },
  plugins: [],
};
