/**
 * ログインや確認メールのあとの行き先を、このサイトの中のパスだけに絞る（外部サイトへ飛ばさない）。
 * 先頭の文字だけで判定すると「/<タブ>/evil.com」のような値を見逃す（ブラウザはタブを消して //evil.com と読む）ので、
 * ブラウザと同じ規則でURLとして解釈し、同じオリジンのときだけパス部分を使う。
 */
export function safeNext(value: string | null | undefined, origin: string): string {
  if (!value) return "/";
  try {
    const url = new URL(value, origin);
    // 「/.//evil.com」のようにパスが // で始まると、もう一度読んだときに外部サイトになる
    if (url.origin !== origin || url.pathname.startsWith("//")) return "/";
    const path = url.pathname + url.search + url.hash;
    // 念のため、組み立てたパスをもう一度読んでも同じサイトか確かめる
    return new URL(path, origin).origin === origin ? path : "/";
  } catch {
    return "/";
  }
}
