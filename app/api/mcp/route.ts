import { createMcpHandler, withMcpAuth } from "mcp-handler";
import { verifyToken } from "@/lib/mcp/auth";
import { registerTools } from "@/lib/mcp/tools";

// Claude 用の窓口（MCPサーバー）。Supabase でログインしたユーザーのトークンがないと 401 を返す
const handler = createMcpHandler(registerTools, {
  serverInfo: { name: "schedule-app", version: "1.0.0" },
});

const authHandler = withMcpAuth(handler, verifyToken, {
  required: true,
  // 401 のときに「ここでログインして」と案内する場所（/.well-known/oauth-protected-resource/api/mcp）
  resourceMetadataPath: "/.well-known/oauth-protected-resource/api/mcp",
});

export { authHandler as GET, authHandler as POST, authHandler as DELETE };
