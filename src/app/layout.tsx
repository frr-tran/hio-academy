import type { Metadata } from 'next';
import './globals.css';
import 'quill/dist/quill.snow.css';
import { Inter } from 'next/font/google';
import { AppProviders } from '@/components/app-providers';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  weight: ['400', '600', '700'],
});

export const metadata: Metadata = {
  title: 'HioAcademy',
  description: 'HioAcademy: Nền tảng học tập trực tuyến',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <body className={`${inter.variable} font-body antialiased`}>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
