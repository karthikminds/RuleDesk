import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/admin', '/auth/', '/attempts', '/dashboard', '/mistakes', '/revision', '/progress', '/forgot-password', '/reset-password'],
    },
    sitemap: 'https://ruledesk.in/sitemap.xml',
  };
}
