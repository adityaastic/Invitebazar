/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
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
      {
        protocol: 'https',
        hostname: '**.r2.dev',
      },
    ],
    unoptimized: true,
  },
};

export default nextConfig;
