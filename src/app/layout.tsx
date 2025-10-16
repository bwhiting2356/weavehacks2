import type { Metadata } from 'next';
import { Open_Sans } from 'next/font/google';
import './globals.css';
import { Toaster } from 'sonner';
import Hotjar from '@/components/Hotjar';
import QueryProvider from '@/components/providers/QueryProvider';

const openSans = Open_Sans({
  subsets: ['latin'],
  variable: '--font-open-sans',
});

export const metadata: Metadata = {
  title: 'Semi-Autonomous Versioned Evals',
  description: 'Proof of concept for a self-improving agent system'
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className={`${openSans.variable} font-sans`}>
        <QueryProvider>
          <Hotjar />
          {children}
          <Toaster position="top-center" />
        </QueryProvider>
      </body>
    </html>
  );
}
