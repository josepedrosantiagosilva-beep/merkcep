import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        cep: { DEFAULT: "#2347D9", dark: "#1A37AE", soft: "#E8EDFD" },
        noite: "#0B1B4D",
        oferta: { DEFAULT: "#12B76A", deep: "#067647", soft: "#E3F8EE" },
        pechincha: { DEFAULT: "#FF7A1A", soft: "#FFEEDD" },
        nevoa: "#F6F8FC",
        tinta: "#0B1220",
        azulcinza: "#5B6478",
        linha: "#E2E7F0",
        ambar: "#F5A524",
        erro: { DEFAULT: "#E5484D", soft: "#FDECEC" },
      },
      fontFamily: {
        display: ["var(--font-display)", "system-ui", "sans-serif"],
        sans: ["var(--font-body)", "system-ui", "sans-serif"],
      },
      borderRadius: { card: "14px", ctl: "10px" },
    },
  },
  plugins: [],
};
export default config;
