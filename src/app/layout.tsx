import type { Metadata } from "next";
import { Noto_Sans_TC } from "next/font/google";
import "./globals.css";

const notoSansTc = Noto_Sans_TC({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "AI 數學家教",
  description: "用提問陪你一步步想清楚數學題，而不是直接給出答案。",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-TW" className={`${notoSansTc.className} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-[var(--ground)] text-[var(--ink)]">
        {children}
      </body>
    </html>
  );
}
