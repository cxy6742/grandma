import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "晚饭留言",
  description: "今天谁回家吃饭",
  applicationName: "晚饭留言",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "晚饭", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#f3efe6",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
