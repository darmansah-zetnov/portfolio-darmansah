import { ROUTES, SITE_NAME, type RouteMetaConfig } from '../data/routes';

export interface ResolvedSeoMeta {
  title: string;
  description: string;
  canonicalUrl: string;
  ogTitle: string;
  ogDescription: string;
  ogType: 'website';
  siteName: string;
  jsonLd: Record<string, unknown>;
}

export function normalizePathname(pathname: string): string {
  if (!pathname || pathname === '/') {
    return '/';
  }
  const trimmed = pathname.replace(/\/+$/, '');
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

export function getRouteConfig(pathname: string): RouteMetaConfig {
  const normalized = normalizePathname(pathname);
  const found = ROUTES.find((route) => route.path === normalized);
  return found ?? ROUTES[0];
}

export function getRouteMeta(pathname: string, origin = ''): ResolvedSeoMeta {
  const normalized = normalizePathname(pathname);
  const route = getRouteConfig(normalized);
  const cleanOrigin = origin.replace(/\/+$/, '');
  const canonicalUrl = cleanOrigin ? `${cleanOrigin}${route.path}` : route.path;

  const isPhilosophy = route.path === '/philosophy';

  const jsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': isPhilosophy ? 'CollectionPage' : route.path === '/' ? 'ProfilePage' : 'WebPage',
    name: route.title,
    description: route.description,
    url: canonicalUrl,
    isPartOf: {
      '@type': 'WebSite',
      name: `${SITE_NAME} — Personal Portfolio`,
      ...(cleanOrigin ? { url: cleanOrigin } : {}),
    },
    author: {
      '@type': 'Person',
      name: SITE_NAME,
    },
  };

  return {
    title: route.title,
    description: route.description,
    canonicalUrl,
    ogTitle: route.title,
    ogDescription: route.description,
    ogType: 'website',
    siteName: SITE_NAME,
    jsonLd,
  };
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string): void {
  let el = document.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export function applyRouteMeta(pathname: string): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return;
  }

  const meta = getRouteMeta(pathname, window.location.origin);
  document.title = meta.title;

  upsertMeta('name', 'description', meta.description);
  upsertMeta('property', 'og:title', meta.ogTitle);
  upsertMeta('property', 'og:description', meta.ogDescription);
  upsertMeta('property', 'og:type', meta.ogType);
  upsertMeta('property', 'og:url', meta.canonicalUrl);
  upsertMeta('property', 'og:site_name', meta.siteName);
  upsertMeta('name', 'twitter:title', meta.ogTitle);
  upsertMeta('name', 'twitter:description', meta.ogDescription);

  let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement('link');
    canonical.setAttribute('rel', 'canonical');
    document.head.appendChild(canonical);
  }
  canonical.setAttribute('href', meta.canonicalUrl);

  let ldScript = document.querySelector<HTMLScriptElement>('script[data-seo="route-jsonld"]');
  if (!ldScript) {
    ldScript = document.createElement('script');
    ldScript.type = 'application/ld+json';
    ldScript.setAttribute('data-seo', 'route-jsonld');
    document.head.appendChild(ldScript);
  }
  ldScript.textContent = JSON.stringify(meta.jsonLd);
}
