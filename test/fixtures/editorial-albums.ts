import {
  createDraftAlbum,
  DEFAULT_CREDIT,
  type Album,
  type AlbumCollection,
  type GalleryPhoto,
} from '../../src/models/gallery.js';

const diagram = (width: number, height: number, index: number) => {
  // Synthetic test artwork (not a photograph); all network-free.
  const colors = ['#b88a63', '#7c9c98', '#a3ac88', '#a29384'];
  const color = colors[index % colors.length];
  return (
    'data:image/svg+xml,' +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 1200 800"><rect width="1200" height="800" fill="${color}"/><circle cx="850" cy="200" r="110" fill="#f4ddb2" opacity=".85"/><path d="M0 690 L0 420 L230 180 L510 560 L780 320 L1200 630 V800 H0" fill="#304b48"/><path d="M0 710 L410 490 L720 680 L1010 530 L1200 630 V800 H0" fill="#223a3b"/></svg>`,
    )
  );
};

const makeAlbum = (
  id: string,
  title: string,
  country: string,
  count: number,
  collection?: AlbumCollection,
): Album => {
  const photos: GalleryPhoto[] = Array.from({ length: count }, (_, index) => {
    const width = index % 3 === 2 ? 800 : 1200;
    const height = index % 3 === 2 ? 1200 : 800;
    return {
      id: `${id}-${index}`,
      albumId: id,
      fileName: `foto-${index + 1}.jpg`,
      width,
      height,
      caption: `Imagen de ejemplo ${index + 1}`,
      location: country,
      takenAt: '2026-06-01',
      altText: `Escena de ejemplo ${index + 1}`,
      visible: true,
      publicPaths: [],
      urls: {
        thumbnail: diagram(width / 8, height / 8, index),
        grid: diagram(width / 2, height / 2, index),
        viewer: diagram(width, height, index),
      },
      credit: { ...DEFAULT_CREDIT },
    };
  });
  return {
    ...createDraftAlbum(1),
    id,
    slug: id,
    title,
    country,
    category: collection === 'cdmx' ? 'Paseo urbano' : 'Viaje',
    location: country,
    startDate: '2026-06-01',
    endDate: '2026-06-10',
    description:
      'Álbum de demostración con imágenes sintéticas para revisar la navegación.',
    status: 'published',
    photoOrder: photos.map(photo => photo.id),
    coverPhotoId: photos[0]?.id ?? null,
    photos: Object.fromEntries(photos.map(photo => [photo.id, photo])),
    ...(collection ? { collection } : {}),
  };
};
const canada = makeAlbum('canada-demo', 'Canadá · Demostración', 'Canadá', 12);
canada.sections = {
  montreal: {
    title: 'Montréal',
    startPhotoId: 'canada-demo-0',
    description: 'Inicio del recorrido.',
  },
  toronto: {
    title: 'Toronto',
    startPhotoId: 'canada-demo-4',
    description: 'Una pausa para descubrir la ciudad.',
  },
  niagara: { title: 'Niágara', startPhotoId: 'canada-demo-8' },
};
canada.featured = true;

export const editorialAlbums = [
  canada,
  makeAlbum('cdmx-demo', 'Paseo por CDMX · Demostración', 'México', 4, 'cdmx'),
  makeAlbum(
    'puebla-demo',
    'Puebla · Demostración',
    'México',
    3,
    'mexico-viajes',
  ),
  makeAlbum(
    'mexico-otro-demo',
    'México sin clasificar · Demostración',
    'México',
    2,
  ),
  {
    ...makeAlbum('francia-demo', 'Francia · Demostración', 'Francia', 3),
    startDate: '2025-04-01',
  },
];
