/** @type {import('next').NextConfig} */
const r2PublicHost = (() => {
  try {
    const raw = process.env.NEXT_PUBLIC_R2_PUBLIC_URL?.trim();
    if (raw) return new URL(raw).hostname;
  } catch {
    // ignore malformed env URL
  }
  return 'pub-f17751d8864f4e24b38afbcde69211b7.r2.dev';
})();

const r2Origins = Array.from(
  new Set([
    'https://pub-f17751d8864f4e24b38afbcde69211b7.r2.dev',
    `https://${r2PublicHost}`,
  ])
).join(' ');

const contentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  `img-src 'self' data: blob: ${r2Origins} https://d3u6p79xhaw6jk.cloudfront.net https://images.unsplash.com https://invitemaker.in https://invitebazar.in`,
  `media-src 'self' data: blob: ${r2Origins} https://d3u6p79xhaw6jk.cloudfront.net`,
  `connect-src 'self' ${r2Origins} https://d3u6p79xhaw6jk.cloudfront.net https://fonts.googleapis.com https://fonts.gstatic.com`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join('; ');

const nextConfig = {
  poweredByHeader: false,
  compress: true,
  experimental: {
    optimizePackageImports: ['lucide-react'],
  },
  images: {
    minimumCacheTTL: 86400,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'd3u6p79xhaw6jk.cloudfront.net',
      },
      {
        protocol: 'https',
        hostname: 'invitemaker.in',
      },
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
      },
      {
        protocol: 'https',
        hostname: 'pub-f17751d8864f4e24b38afbcde69211b7.r2.dev',
      },
      ...(r2PublicHost !== 'pub-f17751d8864f4e24b38afbcde69211b7.r2.dev'
        ? [{ protocol: 'https', hostname: r2PublicHost }]
        : []),
    ],
    unoptimized: true,
  },
  async headers() {
    return [
      {
        source: '/templates/(.*)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        source: '/ornaments/(.*)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        source: '/(.*)',
        headers: [
          { key: 'Content-Security-Policy', value: contentSecurityPolicy },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-DNS-Prefetch-Control', value: 'on' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(), payment=(self)',
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=31536000; includeSubDomains',
          },
        ],
      },
    ];
  },
};

export default nextConfig;
