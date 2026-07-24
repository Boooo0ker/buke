import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "芯师爷 AI 编辑部",
  description: "半导体科技媒体 AI 编辑后台 MVP"
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
