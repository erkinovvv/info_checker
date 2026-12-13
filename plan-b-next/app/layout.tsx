import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/onest";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Plan B — выходные без сюрпризов", template: "%s · Plan B" },
  description: "Сравните Чарвак и Чимган по свежим сообщениям гостей. Демонстрация Plan B для Ташкентской области.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="ru"><body>{children}</body></html>;
}
