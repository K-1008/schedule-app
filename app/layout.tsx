import type { Metadata, Viewport } from "next";
import { Zen_Maru_Gothic } from "next/font/google";
import { ThemeProvider } from "next-themes";
import "./globals.css";

const defaultUrl = process.env.VERCEL_URL
  ? `https://${process.env.VERCEL_URL}`
  : "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(defaultUrl),
  title: "スケジュール",
  description: "今日のタスク・予定・定期タスク・締め切りを1画面で見るスケジュール管理アプリ",
  // iPhoneでホーム画面に追加したとき、アドレスバーなしの全画面で開く
  appleWebApp: {
    title: "スケジュール",
    // default: 上の時計の帯は端末のライト/ダークに合わせた色になり、画面とは重ならない
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  // 下のホームバーの部分まで画面を広げる（余白は env(safe-area-inset-*) で取る）
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f7f9" },
    { media: "(prefers-color-scheme: dark)", color: "#0e1320" },
  ],
};

// 付箋に手書きのやわらかさを出す丸ゴシック（日本語も含めて1書体で通す）
const zenMaru = Zen_Maru_Gothic({
  variable: "--font-zen-maru",
  weight: ["400", "500", "700"],
  display: "swap",
  subsets: ["latin"],
  preload: false,
});

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ja" suppressHydrationWarning>
      <body className={`${zenMaru.variable} font-sans antialiased`}>
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
