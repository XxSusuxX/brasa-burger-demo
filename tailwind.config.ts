import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        coal: "#14100d",
        panel: "#1f1915",
        panel2: "#292019",
        cream: "#f7ead9",
        sand: "#c9b8a3",
        brasa: "#ff7a1a",
        brasa2: "#ffb347",
      },
      fontFamily: {
        sans: ["system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
      },
    },
  },
  plugins: [],
};
export default config;
