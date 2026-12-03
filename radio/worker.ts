export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const pathname = url.pathname;

    if (pathname === '/radio') {
      return Response.redirect(new URL('/radio/', url.origin), 308);
    }

    if (!pathname.startsWith('/radio/')) {
      return fetch(request);
    }

    // Keep real files (bundles, images, icons, manifest, service worker,
    // sitemap and robots file) on the static GitHub Pages origin.
    const isFile = /\.[a-z0-9]{1,12}$/i.test(pathname);
    if (isFile || request.method !== 'GET' && request.method !== 'HEAD') {
      return fetch(request);
    }

    // React Router uses the same app shell for station and policy URLs.
    // Rewrite only the origin fetch; the browser keeps its requested URL.
    url.pathname = '/radio/index.html';
    return fetch(new Request(url.toString(), request));
  },
};
