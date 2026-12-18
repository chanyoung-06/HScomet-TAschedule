import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "혜성 물리 조교 일정",
  description: "혜성 코멧 학원 조교 출근 일정",
  // 아이폰 홈 화면에 추가했을 때: 이름 "혜성 물리 조교 일정", 주소창 없이 앱처럼 열기
  appleWebApp: { capable: true, title: "혜성 물리 조교 일정", statusBarStyle: "default" },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ko"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
