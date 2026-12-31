import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        primary: { DEFAULT: "#7040c6", deep: "#533096", lav: "#e0d2ff", eyebrow: "#d7c3ff" },
        ink: { DEFAULT: "#2d2048", muted80: "#382c52", muted60: "#615570", muted48: "#6d607c" },
        canvas: { DEFAULT: "#ffffff", parchment: "#f8f6fd", lavender: "#eee7ff", chip: "#e6d9ff", tint: "#e8e2f2", pearl: "#fbfaff", toast: "#f2eaff", toastInk: "#2d2048" },
        hairline: { light: "#ded7ed", soft: "#eae5f3" },
        studio: { white: "#ffffff", dim: "#e5dcf7" },
        emerald: { 50: "#e4f7f1", 200: "#a0d8ca", 600: "#197c69", 700: "#176b5b", 800: "#155c50" },
        rose: { 50: "#fff0f2", 100: "#ffe2e8", 200: "#f4b5c3", 600: "#bc4161", 700: "#a43655", 800: "#8e304b" },
        amber: { 50: "#fff4df", 200: "#f6ce86", 500: "#f1a940", 700: "#8a510c", 900: "#633c0c" },
      },
      fontFamily: {
        sans: ["Figtree", "system-ui", "sans-serif"],
        serif: ["EB Garamond", "Georgia", "serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Consolas", "monospace"],
      },
      borderRadius: { sm: "12px", md: "12px", btn: "12px", lg: "32px", modal: "32px" },
    },
  },
  plugins: [],
};

export default config;
