import { albumCover, type Album } from './gallery.js';
import { albumPath } from '../navigation/routes.js';

export const SITE_ORIGIN = 'https://galeria.hectorrlove.com';
export const SITE_TITLE = 'Galería HRLV';
export const SITE_DESCRIPTION =
  'Galería fotográfica personal de viajes, paseos y momentos.';
export const SITE_IMAGE = SITE_ORIGIN + '/logo.png';

export interface PageMetadata {
  title: string;
  description: string;
  image: string;
  canonical?: string;
  indexable: boolean;
}

const description = (text: string) => {
  const clean = text.trim().replace(/\s+/g, ' ');
  return clean.length > 180 ? clean.slice(0, 177).trimEnd() + '…' : clean;
};

const publicImage = (url: string | undefined) => {
  try {
    const parsed = new URL(url ?? '');
    return parsed.protocol === 'https:' && !parsed.username && !parsed.password
      ? parsed.href
      : SITE_IMAGE;
  } catch {
    return SITE_IMAGE;
  }
};

/** Never derive metadata from a slug, draft, hidden photo, or viewer state. */
export const pageMetadata = (pathname: string, album?: Album): PageMetadata => {
  const common: PageMetadata = {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    image: SITE_IMAGE,
    indexable: false,
  };
  if (pathname === '/')
    return { ...common, canonical: SITE_ORIGIN + '/', indexable: true };
  if (pathname === '/albumes')
    return {
      ...common,
      title: 'Álbumes | ' + SITE_TITLE,
      description:
        'Explora los viajes, destinos, lugares y fotografías de la galería.',
      canonical: SITE_ORIGIN + '/albumes',
      indexable: true,
    };
  if (pathname === '/acerca-de')
    return {
      ...common,
      title: 'Acerca de | ' + SITE_TITLE,
      description:
        'Conoce el proyecto personal de fotografía y relatos de viaje de HRLV.',
      canonical: SITE_ORIGIN + '/acerca-de',
      indexable: true,
    };
  if (pathname === '/admin')
    return {
      ...common,
      title: 'Estudio privado | ' + SITE_TITLE,
      description: 'Acceso al estudio privado.',
    };
  if (album?.status === 'published' && pathname === albumPath(album.slug))
    return {
      ...common,
      title: album.title + ' | ' + SITE_TITLE,
      description:
        description(
          album.description ||
            [album.title, album.location, album.country]
              .filter(Boolean)
              .join(' · '),
        ) || SITE_DESCRIPTION,
      image: publicImage(albumCover(album)?.urls.grid),
      canonical: SITE_ORIGIN + albumPath(album.slug),
      indexable: true,
    };
  // An unresolved album can later replace this fallback via public data.
  return common;
};

export const applyPageMetadata = (metadata: PageMetadata) => {
  // Default-safe: only an explicitly indexable production build on the public
  // origin can allow indexing. Local/preview HTML is noindex before JS runs.
  const enabled =
    document.querySelector<HTMLMetaElement>('meta[name="gallery-indexing"]')
      ?.content === 'enabled' && location.origin === SITE_ORIGIN;
  const meta = (attribute: 'name' | 'property', key: string, value: string) => {
    let node = document.head.querySelector<HTMLMetaElement>(
      `meta[${attribute}="${key}"]`,
    );
    if (!node) {
      node = document.createElement('meta');
      node.setAttribute(attribute, key);
      document.head.append(node);
    }
    node.content = value;
  };
  document.title = metadata.title;
  meta('name', 'description', metadata.description);
  meta(
    'name',
    'robots',
    enabled && metadata.indexable ? 'index, follow' : 'noindex, nofollow',
  );
  meta('property', 'og:title', metadata.title);
  meta('property', 'og:description', metadata.description);
  meta('property', 'og:image', metadata.image);
  meta('name', 'twitter:title', metadata.title);
  meta('name', 'twitter:description', metadata.description);
  meta('name', 'twitter:image', metadata.image);
  document.head.querySelector('link[rel="canonical"]')?.remove();
  document.head.querySelector('meta[property="og:url"]')?.remove();
  if (metadata.canonical) {
    const canonical = document.createElement('link');
    canonical.rel = 'canonical';
    canonical.href = metadata.canonical;
    document.head.append(canonical);
    meta('property', 'og:url', metadata.canonical);
  }
};
