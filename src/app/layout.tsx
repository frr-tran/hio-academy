import type { Metadata } from 'next';
import './globals.css';
import 'quill/dist/quill.snow.css';
import { Lato } from 'next/font/google';
import { Providers } from '@/components/providers';

const lato = Lato({
  subsets: ['latin'],
  variable: '--font-lato',
  weight: ['400', '700'],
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
      <body className={`${lato.variable} font-body antialiased`}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
