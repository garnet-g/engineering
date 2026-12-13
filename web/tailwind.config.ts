import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    // md is 720px: below it is "phone" (Demo A breakpoint, bottom tab bar).
    screens: { sm: "640px", md: "720px", lg: "1024px", xl: "1280px" },
    extend: {
      colors: {
        ink: "#1d1a16",
        muted: "#6f685f",
        bg: "#fffdf9",
        sand: "#f7f1e8",
        line: "#e9e2d8",
        // accent fills icons and marks; text and button fills on white use
        // accent.dark or deeper so white/accent text passes WCAG AA (4.5:1).
        accent: { DEFAULT: "#e4581b", dark: "#c4460f", deep: "#a83a0b", soft: "#fdeee6" },
        teal: { DEFAULT: "#0f5b5c", soft: "#e3f0ef" },
        success: { DEFAULT: "#1f7a4d", soft: "#e8f4ee" },
        warning: { DEFAULT: "#8a5a14", soft: "#fdf3e1" },
        danger: { DEFAULT: "#b42318", deep: "#912018", soft: "#fdecea" },
      },
      fontFamily: {
        heading: ["var(--font-heading)", "system-ui", "sans-serif"],
        body: ["var(--font-body)", "system-ui", "sans-serif"],
      },
      borderRadius: { card: "20px", btn: "12px" },
      boxShadow: {
        card: "0 1px 2px rgba(60,40,10,.06), 0 8px 24px rgba(60,40,10,.08)",
      },
    },
  },
  plugins: [],
};

export default config;
