import { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/api/',
          '/dashboard/',
          '/auth/',
          '/invite/',
          '/export/',
          '/share/',
          '/editor-00/',
        ],
      },
    ],
    sitemap: 'https://app.kloudboard.com/sitemap.xml',
  };
}
