import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import Sidebar from "@/components/Sidebar";
import { ServiceWorkerUnregister } from "@/components/ServiceWorkerUnregister";
import { Toaster } from "sonner";
import { FetchInterceptor } from "@/components/FetchInterceptor";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "AI-Native CV Generator",
  description: "Penta-Agents CV Generation System",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${inter.className} bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 min-h-screen`}>
        <ServiceWorkerUnregister />
        <FetchInterceptor />
        <Toaster position="bottom-right" theme="dark" />
        <div className="flex h-screen">
          <Sidebar />
          <main className="flex-1 overflow-y-auto">
            {children}
          </main>
        </div>
      </body>
    </html>
  );
}
