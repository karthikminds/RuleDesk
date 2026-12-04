import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Cache Components is not fully supported by the Cloudflare adapter yet, and
  // nearly every page here is per-user anyway. Revisit once support lands:
  // https://github.com/opennextjs/opennextjs-cloudflare/pull/1318
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
};

export default nextConfig;
