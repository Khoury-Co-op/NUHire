import type { Metadata } from 'next';
import { Lato } from 'next/font/google';
import './globals.css';
import { SocketProvider } from './components/socketContext';
import { AuthProvider } from './components/AuthContext';
import { NotebookProvider } from './components/NotebookContext';
import { GroupChangeNotice } from './components/GroupChangeNotice';

const lato = Lato({
  variable: '--font-lato',
  weight: ['400', '700', '900'],
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'NUHire',
  description: "Step into the employer's shoes!",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // Smooth scrolling for the landing page's in-page links, skipped for anyone
    // who asks for reduced motion. The data attribute tells Next.js to keep
    // page-to-page navigation instant instead of scrolling from the old spot.
    <html lang="en" data-scroll-behavior="smooth" className="motion-safe:scroll-smooth">
      <body className={`${lato.variable} font-sans antialiased`}>
        <AuthProvider>
          <SocketProvider>
            <NotebookProvider>{children}</NotebookProvider>
            <GroupChangeNotice />
          </SocketProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
