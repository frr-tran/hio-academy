import type { Metadata } from 'next';
import './globals.css';
import 'quill/dist/quill.snow.css';
import { AuthProvider } from '@/lib/firebase/auth-context';
import { Toaster } from "@/components/ui/toaster";
import { Inter } from 'next/font/google';
import { LanguageProvider } from '@/context/language-context';
import '@/lib/firebase/app-check.client'; // Initialize Firebase App Check

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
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
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.variable} font-body antialiased`}>
        <LanguageProvider>
          <AuthProvider>
            {children}
            <Toaster />
          </AuthProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
