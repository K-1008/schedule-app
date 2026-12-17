import type { Metadata, Viewport } from "next";
import { Zen_Maru_Gothic } from "next/font/google";
import { ThemeProvider } from "next-themes";
import "./globals.css";
import { ServiceWorker } from "@/components/service-worker";

const defaultUrl = process.env.VERCEL_URL
  ? `https://${process.env.VERCEL_URL}`
  : "http://localhost:3000";

// iPhone のホーム画面から開いたときの起動画面（黒い画面の代わり）。public/splash/ に機種の画面サイズごと・ライト/ダーク別に置く
// [CSSの幅, 高さ, 倍率]。画像は app/icon.svg を方眼の下地に置いたもの
const SPLASH_SIZES: [number, number, number][] = [
  [440, 956, 3], [430, 932, 3], [420, 912, 3], [402, 874, 3], [393, 852, 3], [428, 926, 3], [390, 844, 3],
  [414, 896, 3], [414, 896, 2], [375, 812, 3], [414, 736, 3], [375, 667, 2],
];
const splashMedia = (w: number, h: number, r: number) =>
  `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${r}) and (orientation: portrait)`;
const startupImage = SPLASH_SIZES.flatMap(([w, h, r]) => [
  ...(["light", "dark"] as const).map((theme) => ({
    url: `/splash/${theme}-${w * r}x${h * r}.png`,
    media: `${splashMedia(w, h, r)} and (prefers-color-scheme: ${theme})`,
  })),
  // ライト/ダークの指定を読まない iOS 向けの予備（ライトの画像）
  { url: `/splash/light-${w * r}x${h * r}.png`, media: splashMedia(w, h, r) },
]);

export const metadata: Metadata = {
  metadataBase: new URL(defaultUrl),
  title: "スケジュール",
  description: "今日のタスク・予定・定期タスク・締め切りを1画面で見るスケジュール管理アプリ",
  // iPhoneでホーム画面に追加したとき、アドレスバーなしの全画面で開く
  appleWebApp: {
    title: "スケジュール",
    // default: 上の時計の帯は端末のライト/ダークに合わせた色になり、画面とは重ならない
    statusBarStyle: "default",
    startupImage,
  },
  // Next.js は新しい名前（mobile-web-app-capable）だけを出すが、iPhone の起動画面は
  // 古い名前（apple-mobile-web-app-capable）が無いと使われないことがあるので、両方出す
  other: { "apple-mobile-web-app-capable": "yes" },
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
        <ServiceWorker />
      </body>
    </html>
  );
}
