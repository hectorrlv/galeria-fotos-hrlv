// Generate metadata for the static public routes only. Album metadata remains
// dynamic: copying the mutable public snapshot into deployed HTML could retain
// titles or covers after an album/photograph is unpublished.
import { readFileSync, writeFileSync } from 'node:fs';
import {
  SITE_ORIGIN,
  SITE_TITLE,
  SITE_DESCRIPTION,
  SITE_IMAGE,
  pageMetadata,
  type PageMetadata,
} from '../src/models/site-metadata.js';

const indexable =
  process.env.GALLERY_INDEXABLE === '1' &&
  process.env.FIREBASE_CONFIG_DISABLED !== '1' &&
  process.env.FIREBASE_EMULATORS_ENABLED !== '1';

const file = 'dist/index.html';
const template = readFileSync(file, 'utf8');
const esc = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');

const htmlFor = (metadata: PageMetadata) => {
  const robots =
    indexable && metadata.indexable ? 'index, follow' : 'noindex, nofollow';
  const tags = [
    '<meta name="gallery-indexing" content="' +
      (indexable ? 'enabled' : 'disabled') +
      '">',
    '<meta name="robots" content="' + robots + '">',
    '<meta name="description" content="' + esc(metadata.description) + '">',
    '<meta property="og:site_name" content="' + SITE_TITLE + '">',
    '<meta property="og:type" content="website">',
    '<meta property="og:locale" content="es_MX">',
    '<meta property="og:title" content="' + esc(metadata.title) + '">',
    '<meta property="og:description" content="' +
      esc(metadata.description) +
      '">',
    '<meta property="og:image" content="' + esc(metadata.image) + '">',
    '<meta name="twitter:card" content="summary">',
    '<meta name="twitter:title" content="' + esc(metadata.title) + '">',
    '<meta name="twitter:description" content="' +
      esc(metadata.description) +
      '">',
    '<meta name="twitter:image" content="' + esc(metadata.image) + '">',
    ...(metadata.canonical
      ? [
          '<link rel="canonical" href="' + esc(metadata.canonical) + '">',
          '<meta property="og:url" content="' + esc(metadata.canonical) + '">',
        ]
      : []),
  ].join('');
  return template
    .replace(/<meta\s+name=["']description["'][^>]*>/i, '')
    .replace(
      /<title>[^<]*<\/title>/i,
      '<title>' + esc(metadata.title) + '</title>',
    )
    .replace('</head>', tags + '</head>');
};

// The SPA fallback is used for all album routes. Do not put a home canonical
// into it: that would tell crawlers all albums were duplicates of the homepage.
writeFileSync(
  file,
  htmlFor({
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    image: SITE_IMAGE,
    indexable: true,
  }),
);
for (const path of ['/albumes', '/acerca-de', '/admin']) {
  writeFileSync('dist' + path + '.html', htmlFor(pageMetadata(path)));
}
writeFileSync(
  'dist/robots.txt',
  indexable
    ? 'User-agent: *\nDisallow:\nSitemap: ' + SITE_ORIGIN + '/sitemap.xml\n'
    : 'User-agent: *\nDisallow:\n',
);
const urls = ['/', '/albumes', '/acerca-de'].map(
  path => '<url><loc>' + SITE_ORIGIN + path + '</loc></url>',
);
writeFileSync(
  'dist/sitemap.xml',
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    (indexable ? urls.join('') : '') +
    '</urlset>\n',
);
