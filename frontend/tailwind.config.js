/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/templates/**/*.html"],
  theme: {
    extend: {
      colors: {
        ink: "#1d1a16",
        muted: "#6f685f",
        bg: "#fffdf9",
        sand: "#f7f1e8",
        line: "#e9e2d8",
        accent: { DEFAULT: "#e4581b", dark: "#c4460f" },
        teal: "#0f5b5c",
        success: "#1f7a4d",
      },
      fontFamily: {
        heading: ['"Bricolage Grotesque Variable"', "system-ui", "sans-serif"],
        body: ['"DM Sans Variable"', "system-ui", "sans-serif"],
      },
      borderRadius: { card: "20px", btn: "12px" },
      boxShadow: {
        card: "0 1px 2px rgba(60,40,10,.06), 0 8px 24px rgba(60,40,10,.08)",
      },
    },
  },
  plugins: [],
};
