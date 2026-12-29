import { createMcpHandler } from '@modelcontextprotocol/server';
import { memberFromToken, metadataUrl } from '@/lib/mcp/auth';
import { mcpServer } from '@/lib/mcp/server';

// The address people paste into Claude (Settings, Connectors, Add custom connector).
// Stateless: every request carries the person's token and gets its own server.
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const WHY = { 401: 'צריך להתחבר לאפליקציה', 403: 'החשבון הזה לא בצוות של Afgan S&L', 503: 'האפליקציה לא זמינה כרגע, נסה שוב עוד רגע' };

async function handle(request) {
  const origin = new URL(request.url).origin;
  const { me, status } = await memberFromToken(request);
  if (!me) {
    // The pointer on a 401 is what starts the sign-in in Claude.
    const headers = status === 401 ? { 'WWW-Authenticate': `Bearer resource_metadata="${metadataUrl(origin)}"` } : {};
    return Response.json({ error: WHY[status] }, { status, headers });
  }
  return createMcpHandler(() => mcpServer(me, origin), { maxRequestBodySize: 200_000 }).fetch(request);
}

export { handle as GET, handle as POST, handle as DELETE };
