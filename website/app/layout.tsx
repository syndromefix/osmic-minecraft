import type { Metadata } from 'next';
import localFont from "next/font/local";
import './globals.css';
import { Providers } from '@/components/Providers';

const manrope = localFont({
  src: "../fonts/Manrope-VariableFont_wght.ttf",
  display: "swap",
  variable: "--font-manrope",
  weight: "200 800",});

export const metadata: Metadata = {
  title: 'OSMIC — Minecraft-проект',
  description: 'Игровая сеть OSMIC: режимы, профили, форум и лаунчер.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" className={manrope.variable}>
      <body className="font-sans antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
