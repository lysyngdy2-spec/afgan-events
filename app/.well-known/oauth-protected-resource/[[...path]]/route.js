import { AUTH_SERVER, mcpUrl } from '@/lib/mcp/auth';

// Tells Claude which sign-in service guards /api/mcp (RFC 9728). Public, holds no secrets.
export const dynamic = 'force-dynamic';

export function GET(request) {
  return Response.json({
    resource: mcpUrl(new URL(request.url).origin),
    resource_name: 'Afgan S&L',
    authorization_servers: [AUTH_SERVER],
    bearer_methods_supported: ['header'],
    scopes_supported: ['email'],
  });
}
