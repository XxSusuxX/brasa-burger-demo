import type { Metadata } from "next";
import "./globals.css";
import { StoreProvider } from "@/lib/store";

export const metadata: Metadata = {
  title: "Brasa Burger — Cardápio Online e Delivery em Douradina/PR",
  description:
    "Sistema demonstrativo de cardápio online: monte o pedido, acompanhe o status e conheça a área do lojista com pedidos, estoque e relatórios. Projeto de portfólio de Gabriel Suenaga.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        <StoreProvider>{children}</StoreProvider>
      </body>
    </html>
  );
}
