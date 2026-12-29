import type { MetadataRoute } from 'next';

// List canonical public documentation pages explicitly. The /docs index redirects
// to /docs/introduction; dashboard routes are intentionally not included.
const docsPaths = [
  '/docs/introduction',
  '/docs/quickstart',
  '/docs/authentication',
  '/docs/environments',
  '/docs/api-keys/create',
  '/docs/api-keys/list',
  '/docs/api-keys/revoke',
  '/docs/apis/create',
  '/docs/apis/list',
  '/docs/guides',
  '/docs/guides/custom-auth',
  '/docs/guides/express',
  '/docs/guides/fastapi',
  '/docs/guides/global-rate-limiting',
  '/docs/guides/nextjs',
  '/docs/guides/securing-backend',
  '/docs/guides/zero-downtime',
  '/docs/webhooks/overview',
  '/docs/webhooks/event-types',
  '/docs/webhooks/signatures',
  '/docs/reference/errors',
  '/docs/reference/rate-limits',
  '/docs/reference/sdks',
  '/docs/changelog',
];

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://relayapicloud.vercel.app').replace(
    /\/+$/,
    ''
  );

  return [
    {
      url: baseUrl,
      changeFrequency: 'weekly',
      priority: 1,
    },
    ...docsPaths.map((path): MetadataRoute.Sitemap[number] => ({
      url: `${baseUrl}${path}`,
      changeFrequency: 'weekly',
      priority: 0.8,
    })),
    {
      url: `${baseUrl}/login`,
      changeFrequency: 'monthly',
      priority: 0.5,
    },
  ];
}
