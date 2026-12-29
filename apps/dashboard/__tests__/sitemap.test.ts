import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import sitemap from '../app/sitemap';

function publicDocsPages(directory: string, path = '/docs'): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory() && !entry.name.startsWith('_')) {
      return publicDocsPages(join(directory, entry.name), `${path}/${entry.name}`);
    }

    // The docs index redirects to the introduction.
    return entry.isFile() && entry.name === 'page.tsx' && path !== '/docs' ? [path] : [];
  });
}

describe('public sitemap', () => {
  const originalSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;

  afterEach(() => {
    if (originalSiteUrl === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = originalSiteUrl;
  });

  it('lists each canonical docs page exactly once without including dashboard pages', () => {
    process.env.NEXT_PUBLIC_SITE_URL = 'https://relay.example/';
    const paths = sitemap().map((entry) => new URL(entry.url).pathname);

    expect(paths.sort()).toEqual(
      ['/', '/login', ...publicDocsPages(join(__dirname, '..', 'app', 'docs'))].sort()
    );
    expect(new Set(paths).size).toBe(paths.length);
  });

  it('normalizes trailing slashes and uses the default site when unset', () => {
    process.env.NEXT_PUBLIC_SITE_URL = 'https://relay.example///';
    expect(sitemap().every(({ url }) => !new URL(url).pathname.includes('//'))).toBe(true);

    delete process.env.NEXT_PUBLIC_SITE_URL;
    expect(sitemap()[0].url).toBe('https://relayapicloud.vercel.app');
  });

  it('omits last-modified timestamps when actual modification dates are unknown', () => {
    expect(sitemap().every((entry) => entry.lastModified === undefined)).toBe(true);
  });
});
