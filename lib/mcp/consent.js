// Shared by the middleware, the sign-in route and the consent screen (no server-only imports here).
export const AUTHORIZATION_ID = /^[A-Za-z0-9_-]{8,128}$/;

// Any program on the internet can register itself with the sign-in service (that is how Claude does it),
// so the consent screen approves only requests that send the answer back to Claude itself.
export function isClaude(redirect) {
  try {
    const u = new URL(redirect);
    return u.protocol === 'https:' && ['claude.ai', 'claude.com'].includes(u.hostname) && !u.port && !u.username && u.pathname === '/api/mcp/auth_callback';
  } catch { return false; }
}
