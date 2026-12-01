import type { Config } from "tailwindcss";

export default {
  darkMode: "class",
  content: ["./src/**/*.{tsx,ts,html}", "./public/**/*.js"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#eef2ff",
          100: "#e0e7ff",
          500: "#6366f1",
          600: "#4f46e5",
          700: "#4338ca",
          900: "#312e81"
        }
      }
    }
  },
  plugins: []
} satisfies Config;
