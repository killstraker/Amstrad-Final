import type {Metadata} from 'next';
import './globals.css';
import { Toaster } from "@/components/ui/toaster"
import { FirebaseClientProvider } from '@/firebase/client-provider';
import { SynthProvider } from '@/components/cpc-synth/SynthProvider';

export const metadata: Metadata = {
  title: 'BO-CPC Amstrad Editor',
  description: 'Locomotive BASIC Editor Emulator',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700&family=Source+Code+Pro:wght@400;500&display=swap" rel="stylesheet" />
      </head>
      <body className="font-body antialiased">
        <FirebaseClientProvider>
          <SynthProvider>
            {children}
            <Toaster />
          </SynthProvider>
        </FirebaseClientProvider>
      </body>
    </html>
  );
}
