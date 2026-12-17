import { test } from "node:test";
import assert from "node:assert/strict";
import { safeNext } from "./safe-next.ts";

const O = "https://app.example";

test("行き先: サイト内のパスはそのまま", () => {
  assert.equal(safeNext("/oauth/consent?authorization_id=abc", O), "/oauth/consent?authorization_id=abc");
  assert.equal(safeNext("/settings", O), "/settings");
  assert.equal(safeNext(null, O), "/");
});

test("行き先: 外部サイトに飛ぶ値はすべてトップに戻す", () => {
  for (const v of ["//evil.com", "/\\evil.com", "/\t/evil.com", "/\n/evil.com", "https://evil.com", "javascript:alert(1)", "/.//evil.com", "/a/..//evil.com", "\\\\evil.com", " //evil.com"]) {
    const n = safeNext(v, O);
    assert.equal(new URL(n, O).origin, O, `${JSON.stringify(v)} -> ${n}`);
  }
});
