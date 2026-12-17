import type { MetadataRoute } from "next";

// ホーム画面に追加したときの名前・アイコン・開き方（PWA）
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "スケジュール",
    short_name: "スケジュール",
    description: "今日のタスク・予定・定期タスク・締め切りを1画面で見るスケジュール管理アプリ",
    lang: "ja",
    start_url: "/",
    scope: "/",
    display: "standalone",
    // 方眼ノートの下地の色（globals.css の --board と同じ）
    background_color: "#f6f7f9",
    theme_color: "#f6f7f9",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
