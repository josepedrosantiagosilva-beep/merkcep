import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SiteHeader } from "@/components/SiteHeader";

export const metadata: Metadata = {
  title: { default: "merkCep: encontre, compare e negocie", template: "%s | merkCep" },
  description: "Marketplace onde você compara preços entre vendedores e negocia o valor do que quer comprar.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0B1B4D" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="min-h-screen">
        <SiteHeader />
        <main>{children}</main>
        <footer className="mt-16 border-t border-linha py-8 text-center text-sm text-azulcinza">
          © {new Date().getFullYear()} merkCep. Todos os direitos reservados.
        </footer>
      </body>
    </html>
  );
}
