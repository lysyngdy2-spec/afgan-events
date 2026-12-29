export default {
  // Going back to a page you just saw is instant; saves still refresh it.
  experimental: { staleTimes: { dynamic: 30 } },
  poweredByHeader: false,
  // The finance screen became the work-hours screen.
  async redirects() {
    return [{ source: '/money', destination: '/hours/team', permanent: false }];
  },
  async headers() {
    return [{
      source: '/:path*',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'X-Frame-Options', value: 'DENY' },
      ],
    }];
  },
};
