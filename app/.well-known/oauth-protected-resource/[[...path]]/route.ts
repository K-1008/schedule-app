import { metadataCorsOptionsRequestHandler, protectedResourceHandler } from "mcp-handler";
import { authServerUrl } from "@/lib/mcp/auth";

// MCPクライアント（Claude）に、どこでログインすればよいか（Supabase Auth）を知らせる
const handler = protectedResourceHandler({ authServerUrls: [authServerUrl()] });
const corsHandler = metadataCorsOptionsRequestHandler();

export { handler as GET, corsHandler as OPTIONS };
