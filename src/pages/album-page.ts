import { LitElement, css, html } from 'lit';
import '../components/album-card.js';
import '../components/photo-viewer.js';
import '../components/photo-like.js';
import {
  measurementEnabledEvent,
  trackAlbumOpen,
} from '../components/gallery-measurement.js';
import { photoLikes } from '../firebase/photo-likes-service.js';
import { GalleryRepository } from '../firebase/gallery-repository.js';
import {
  albumPhotoRuns,
  albumCollection,
  MEXICO_COLLECTIONS,
} from '../models/album-editorial.js';
import {
  albumCover,
  orderedPhotos,
  type Album,
  type GalleryPhoto,
} from '../models/gallery.js';
import { photoAlt } from '../models/photo-alt.js';
import { formatAlbumDates } from '../models/date-range.js';
import { relatedAlbums } from '../models/gallery-search.js';
import {
  albumPath,
  galleryRouteKey,
  viewerEntryKey,
} from '../navigation/routes.js';
import type { PhotoViewer } from '../components/photo-viewer.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { applyPageMetadata, pageMetadata } from '../models/site-metadata.js';
import { photoSources } from '../models/photo-sources.js';
import { compactPageStyles, pageStyles } from './page-styles.js';

export class AlbumPage extends LitElement {
  static properties = {
    slug: { type: String },
  };

  declare slug: string;
  private readonly repository = new GalleryRepository();
  private readonly likesService = photoLikes;
  private albums: Album[] = [];
  private loading = true;
  private viewerIndex = 0;
  private activePhotoId = '';
  private photoMessage = '';
  private closingHistory = false;
  private initialPlaceHandled = false;
  private unsubscribe?: () => void;
  private measuredAlbumSlug: string | undefined;
  private readonly onMeasurementEnabled = () => this.requestUpdate();

  static styles = [
    pageStyles,
    compactPageStyles,
    css`
      .cover {
        position: relative;
        min-height: min(61svh, 42rem);
        display: grid;
        align-content: end;
        overflow: hidden;
        margin-inline: calc(var(--space-page) * -1);
        padding: clamp(1.5rem, 4vw, 3rem) var(--space-page);
        isolation: isolate;
      }

      .cover-image,
      .cover::after {
        position: absolute;
        inset: 0;
        z-index: -1;
        content: '';
      }

      .cover-image {
        width: 100%;
        height: 100%;
        object-fit: cover;
        object-position: center;
        display: block;
      }

      .cover {
        background: linear-gradient(135deg, #343026, #11110f);
        box-sizing: border-box;
      }

      .cover .lead {
        color: #f3efe5;
      }

      .cover::after {
        background: linear-gradient(
          to top,
          rgba(5, 5, 5, 0.95),
          rgba(5, 5, 5, 0.72) 35%,
          rgba(5, 5, 5, 0.12) 75%,
          transparent
        );
      }

      .cover-content {
        display: grid;
        gap: 1rem;
      }

      .photo-notice {
        padding: 0.8rem 1rem;
        color: var(--color-text-muted);
        border: 1px solid var(--color-border);
        border-radius: 0.3rem;
      }

      .back-link {
        justify-self: start;
      }

      .story {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(16rem, 0.55fr);
        gap: clamp(1.5rem, 4vw, 3rem);
      }

      .facts {
        display: grid;
        align-content: start;
        gap: 0.65rem;
        margin: 0;
      }

      .facts div {
        display: flex;
        justify-content: space-between;
        gap: 1rem;
        padding-block: 0.65rem;
        border-bottom: 1px solid var(--color-border);
      }

      dt {
        color: var(--color-text-muted);
      }

      dd {
        margin: 0;
        text-align: right;
      }

      .places {
        display: grid;
        gap: 0.65rem;
        padding-block: 1rem;
        border-block: 1px solid var(--color-border);
      }

      .places ul {
        display: flex;
        flex-wrap: wrap;
        gap: 0.6rem;
        margin: 0;
        padding: 0;
        list-style: none;
      }

      .places a {
        display: inline-flex;
        align-items: center;
        min-height: 2.75rem;
        padding-inline: 0.85rem;
        border-radius: 0.25rem;
        border: 1px solid var(--color-border);
        color: var(--color-accent);
        background: var(--color-surface);
        text-decoration: none;
        font-size: 0.88rem;
      }

      .places a:hover,
      .places a:focus-visible {
        outline: 2px solid var(--color-accent);
        outline-offset: 2px;
      }

      .photo-section {
        display: grid;
        gap: 0.85rem;
      }

      .photo-section + .photo-section {
        margin-top: clamp(1.75rem, 4vw, 3rem);
      }

      .place-heading {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        flex-wrap: wrap;
        gap: 0.5rem;
        scroll-margin-top: 7rem;
      }

      .place-heading h2 {
        margin: 0;
        font-size: clamp(1.6rem, 4vw, 2.3rem);
      }

      .place-heading span {
        color: var(--color-text-muted);
        font-size: 0.85rem;
      }

      .place-note {
        color: var(--color-text-muted);
        max-width: 65ch;
        line-height: 1.55;
        white-space: pre-line;
        overflow-wrap: anywhere;
      }

      .photos {
        display: flex;
        flex-wrap: wrap;
        gap: 0.45rem;
      }

      .photo-card {
        position: relative;
        min-width: min(100%, 14rem);
        flex: var(--ratio) 1 18rem;
      }

      .photo-card photo-like {
        position: absolute;
        right: 0.65rem;
        bottom: 0.65rem;
      }

      .photo {
        width: 100%;
        height: 100%;
        display: block;
        overflow: hidden;
        padding: 0;
        border: 0;
        border-radius: 0.2rem;
        background: var(--color-surface);
        cursor: zoom-in;
      }

      .photo img {
        width: 100%;
        height: 15rem;
        display: block;
        object-fit: cover;
        transition:
          transform 350ms ease,
          opacity 350ms ease;
      }

      .photo:hover img,
      .photo:focus-visible img {
        transform: scale(1.02);
        opacity: 0.92;
      }

      .photo:focus-visible {
        outline: 3px solid var(--color-accent);
        outline-offset: 0.2rem;
      }

      @media (prefers-reduced-motion: reduce) {
        .photo img {
          transition: none;
        }
        .photo:hover img,
        .photo:focus-visible img {
          transform: none;
        }
      }

      .album-navigation {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 1rem;
      }

      .album-navigation a {
        padding: 1.25rem;
        border: 1px solid var(--color-border);
        border-radius: 0.3rem;
        color: var(--color-accent);
        font-weight: 700;
        text-decoration: none;
      }

      .album-navigation a:hover {
        color: var(--color-text);
        text-decoration: underline;
        text-decoration-thickness: 0.12em;
        text-underline-offset: 0.18em;
      }

      .album-navigation a:focus,
      .album-navigation a:focus-visible {
        outline: 3px solid var(--color-accent);
        outline-offset: 0.2rem;
        text-decoration: underline;
        text-decoration-thickness: 0.12em;
        text-underline-offset: 0.18em;
      }

      .album-navigation a:last-child {
        text-align: right;
      }

      @media (max-width: 44rem) {
        .story {
          grid-template-columns: 1fr;
        }

        .photo-card {
          min-width: 100%;
        }

        .photo img {
          height: auto;
        }
      }
    `,
  ];

  constructor() {
    super();
    this.slug = '';
  }

  connectedCallback() {
    super.connectedCallback();
    this.initialPlaceHandled = false;
    window.addEventListener(measurementEnabledEvent, this.onMeasurementEnabled);
    window.addEventListener('hashchange', this.handlePlaceHash);
    window.addEventListener('popstate', this.handleLocationChange);
    this.unsubscribe = this.repository.subscribePublicAlbums(albums => {
      this.albums = albums;
      this.loading = false;
      this.requestUpdate();
    });
  }

  disconnectedCallback() {
    window.removeEventListener(
      measurementEnabledEvent,
      this.onMeasurementEnabled,
    );
    this.measuredAlbumSlug = undefined;
    window.removeEventListener('hashchange', this.handlePlaceHash);
    window.removeEventListener('popstate', this.handleLocationChange);
    this.unsubscribe?.();
    super.disconnectedCallback();
  }

  private get currentAlbum(): Album | undefined {
    const slug = this.decodedSlug;
    return this.albums.find(item => item.slug === slug);
  }

  private get decodedSlug(): string {
    try {
      return decodeURIComponent(this.slug || 'viaje');
    } catch {
      return this.slug;
    }
  }

  private measureAlbumOpen() {
    if (this.measuredAlbumSlug === this.decodedSlug) return;
    this.measuredAlbumSlug = undefined;
    const album = this.currentAlbum;
    if (album && trackAlbumOpen(album.slug))
      this.measuredAlbumSlug = album.slug;
  }

  render() {
    const decodedSlug = this.decodedSlug;
    const album = this.currentAlbum;
    if (!album) {
      return html`<div class="page">
        <section class=${this.loading ? 'intro cover' : 'intro'}>
          <span class="eyebrow">Álbum</span>
          <h1>${this.loading ? 'Galería HRLV' : decodedSlug}</h1>
          <p class="lead">
            ${
              this.loading
                ? 'Cargando este viaje…'
                : 'Este álbum todavía no está publicado.'
            }
          </p>
        </section>
      </div>`;
    }
    const photos = orderedPhotos(album).filter(photo => photo.visible);
    const cover = albumCover(album);
    const collection = albumCollection(album.country, album.collection);
    const runs = albumPhotoRuns(album);
    const places = runs.filter(run => run.section);
    const positions = new Map(photos.map((photo, index) => [photo.id, index]));
    const currentIndex = this.albums.findIndex(item => item.id === album.id);
    const previous = this.albums[currentIndex + 1];
    const next = this.albums[currentIndex - 1];
    const related = relatedAlbums(album, this.albums);

    return html`<div class="page">
      <a class="text-link back-link" href="/albumes">← Volver a álbumes</a>
      ${this.photoMessage ? html`<p class="photo-notice" role="status">${this.photoMessage}</p>` : ''}
      <section class="cover">
        ${
          cover && photoSources(cover, 'hero').src
            ? html`<img
                class="cover-image"
                src=${photoSources(cover, 'hero').src}
                srcset=${ifDefined(photoSources(cover, 'hero').srcset)}
                sizes="(min-width: 80rem) 80rem, 100vw"
                alt=""
                fetchpriority="high"
                decoding="async"
              />`
            : ''
        }
        <div class="cover-content">
          <span class="eyebrow">${album.category || 'Viaje'}</span>
          <h1>${album.title}</h1>
          <p class="lead">
            ${[
              album.location,
              album.country,
              formatAlbumDates(album.startDate, album.endDate),
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
      </section>

      <section class="story">
        <div>
          <span class="eyebrow">La historia</span>
          <h2>${album.title}</h2>
          <p class="lead">${album.description}</p>
        </div>
        <dl class="facts">
          <div>
            <dt>Lugar</dt>
            <dd>${album.location || '—'}</dd>
          </div>
          <div>
            <dt>País</dt>
            <dd>${album.country || '—'}</dd>
          </div>
          ${
            collection
              ? html`<div>
                  <dt>Colección</dt>
                  <dd>${MEXICO_COLLECTIONS[collection]}</dd>
                </div>`
              : ''
          }
          <div>
            <dt>Fecha</dt>
            <dd>${formatAlbumDates(album.startDate, album.endDate) || '—'}</dd>
          </div>
          <div>
            <dt>Fotografías</dt>
            <dd>${photos.length}</dd>
          </div>
        </dl>
      </section>

      ${
        places.length
          ? html`
              <nav class="places" aria-label="Lugares del álbum">
                <span class="eyebrow">Explorar por lugar</span>
                <ul>
                  ${places.map(
                    run =>
                      html`<li>
                        <a
                          href=${'#lugar-' + run.id}
                          @click=${(event: MouseEvent) => this.jumpToPlace(event, run.id)}
                          >${run.section!.title}</a
                        >
                      </li>`,
                  )}
                </ul>
              </nav>
            `
          : ''
      }
      <section aria-label="Fotografías del álbum">
        ${
          places.length
            ? runs.map(
                run => html`
                  <section class="photo-section">
                    ${
                      run.section
                        ? html`
                            <div
                              class="place-heading"
                              id=${'lugar-' + run.id}
                              tabindex="-1"
                            >
                              <h2>${run.section.title}</h2>
                              <span
                                >${run.photos.length}
                                ${run.photos.length === 1 ? 'fotografía' : 'fotografías'}</span
                              >
                            </div>
                            ${run.section.description ? html`<p class="place-note">${run.section.description}</p>` : ''}
                          `
                        : ''
                    }
                    <div class="photos">
                      ${run.photos.map(photo => this.renderPhoto(photo, positions.get(photo.id)!, album.id))}
                    </div>
                  </section>
                `,
              )
            : html`<div class="photos">
                ${photos.map((photo, index) => this.renderPhoto(photo, index, album.id))}
              </div>`
        }
      </section>

      ${
        previous || next
          ? html`<nav class="album-navigation" aria-label="Otros viajes">
              ${
                previous
                  ? html`<a href=${albumPath(previous.slug)}
                      >← ${previous.title}</a
                    >`
                  : html`<span></span>`
              }
              ${
                next
                  ? html`<a href=${albumPath(next.slug)}>${next.title} →</a>`
                  : ''
              }
            </nav>`
          : ''
      }
      ${
        related.length
          ? html`<section>
              <div class="section-heading"><h2>Viajes relacionados</h2></div>
              <div class="cards">
                ${related.map(
                  item => html`<album-card .album=${item}></album-card>`,
                )}
              </div>
            </section>`
          : ''
      }
      <photo-viewer
        .photos=${photos}
        .index=${this.viewerIndex}
        .likesService=${this.likesService}
        .shareSlug=${album.slug}
        @viewer-change=${this.handleViewerChange}
        @viewer-close=${this.handleViewerClose}
      ></photo-viewer>
    </div>`;
  }

  private renderPhoto(photo: GalleryPhoto, index: number, albumId: string) {
    return html`<div
      class="photo-card"
      style=${`--ratio: ${Math.max(0.65, photo.width / photo.height)}`}
    >
      <button
        class="photo"
        data-photo-id=${photo.id}
        @click=${() => this.openViewer(index)}
        aria-label=${`Abrir fotografía ${index + 1}: ${photoAlt(photo)}`}
      >
        <img
          src=${photoSources(photo).src}
          srcset=${ifDefined(photoSources(photo).srcset)}
          sizes="(max-width: 44rem) calc(100vw - 2rem), (max-width: 70rem) 45vw, 30vw"
          alt=""
          loading="lazy"
          decoding="async"
          width=${photo.width}
          height=${photo.height}
        />
      </button>
      <photo-like
        .deferred=${true}
        .photoId=${photo.id}
        .albumId=${albumId}
        .service=${this.likesService}
      ></photo-like>
    </div>`;
  }

  protected updated() {
    this.measureAlbumOpen();
    const album = this.albums.find(
      item => albumPath(item.slug) === location.pathname,
    );
    if (this.isAlbumRoute())
      applyPageMetadata(pageMetadata(location.pathname, album));
    this.syncPhotoFromLocation();
    // A link opened in a new tab can include a place hash. Shadow DOM anchors
    // need explicit focus/scroll after Firebase has supplied the album.
    if (
      this.initialPlaceHandled ||
      this.loading ||
      this.requestedPhotoId() !== null ||
      !location.hash.startsWith('#lugar-') ||
      !this.shadowRoot?.getElementById(location.hash.slice(1))
    )
      return;
    this.initialPlaceHandled = true;
    this.handlePlaceHash();
  }

  private readonly handlePlaceHash = () => {
    if (
      this.requestedPhotoId() !== null ||
      !location.hash.startsWith('#lugar-')
    )
      return;
    // Native same-document history navigation may first run GalleryRouter's
    // popstate restoration. Wait for the current render to settle before the jump.
    void this.updateComplete.then(() =>
      requestAnimationFrame(() => {
        if (
          this.isConnected &&
          this.isAlbumRoute() &&
          this.requestedPhotoId() === null
        )
          this.scrollToPlace(location.hash.slice(1));
      }),
    );
  };

  private jumpToPlace(event: MouseEvent, id: string) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;
    event.preventDefault();
    const hash = '#lugar-' + id;
    history.replaceState(
      history.state,
      '',
      location.pathname + location.search + hash,
    );
    this.scrollToPlace('lugar-' + id);
  }

  private scrollToPlace(id: string) {
    const heading = this.shadowRoot?.getElementById(id);
    if (!heading) return;
    heading.focus({ preventScroll: true });
    heading.scrollIntoView({ block: 'start' });
  }

  private isAlbumRoute() {
    return (
      location.pathname === albumPath(decodeURIComponent(this.slug || 'viaje'))
    );
  }

  private requestedPhotoId(): string | null {
    return new URLSearchParams(location.search).get('foto');
  }

  private viewerUrl(photoId?: string): string {
    const params = new URLSearchParams(location.search);
    if (photoId) params.set('foto', photoId);
    else params.delete('foto');
    return (
      location.pathname +
      (params.size ? '?' + params.toString() : '') +
      location.hash
    );
  }

  private removePhotoFromUrl() {
    const state = { ...history.state };
    delete state[viewerEntryKey];
    history.replaceState(state, '', this.viewerUrl());
  }

  private readonly handleLocationChange = () => {
    if (!this.isAlbumRoute()) return;
    this.closingHistory = false;
    this.syncPhotoFromLocation();
  };

  private syncPhotoFromLocation() {
    if (this.loading || !this.isAlbumRoute() || this.closingHistory) return;
    const viewer = this.renderRoot.querySelector<PhotoViewer>('photo-viewer');
    if (!viewer) return; // The album is still loading or no longer published.
    const requested = this.requestedPhotoId();
    if (requested === null) {
      if (this.activePhotoId || viewer.open) {
        viewer.open = false;
        this.restorePhotoFocus();
        this.activePhotoId = '';
      }
      return;
    }
    const index = viewer.photos.findIndex(
      photo => photo.visible && photo.id === requested,
    );
    if (index < 0) {
      viewer.open = false;
      this.activePhotoId = '';
      this.removePhotoFromUrl();
      this.photoMessage =
        'Esta fotografía ya no está disponible. Puedes seguir explorando el álbum.';
      this.requestUpdate();
      return;
    }
    this.initialPlaceHandled = true;
    this.activePhotoId = requested;
    this.viewerIndex = index;
    viewer.index = index;
    viewer.open = true;
  }

  private restorePhotoFocus() {
    const items = Array.from(
      this.renderRoot.querySelectorAll<HTMLButtonElement>('.photo'),
    );
    const target =
      items.find(item => item.dataset.photoId === this.activePhotoId) ??
      items[this.viewerIndex];
    if (!target) return;
    // Wait for the viewer's scroll lock to be lifted before scrolling to a
    // thumbnail that is outside the viewport (e.g. direct links).
    target.focus({ preventScroll: true });
    requestAnimationFrame(() => {
      if (!this.isConnected || !target.isConnected) return;
      const rect = target.getBoundingClientRect();
      if (rect.top < 75 || rect.bottom > window.innerHeight)
        target.scrollIntoView({ block: 'center' });
      target.focus({ preventScroll: true });
    });
  }

  private readonly handleViewerChange = (
    event: CustomEvent<{ index: number; photoId: string }>,
  ) => {
    const viewer = this.renderRoot.querySelector<PhotoViewer>('photo-viewer');
    const photo = viewer?.photos[event.detail.index];
    if (
      !viewer?.open ||
      !photo?.visible ||
      photo.id !== event.detail.photoId ||
      !this.isAlbumRoute()
    )
      return;
    this.activePhotoId = photo.id;
    this.viewerIndex = event.detail.index;
    history.replaceState(history.state, '', this.viewerUrl(photo.id));
  };

  private readonly handleViewerClose = () => {
    this.restorePhotoFocus();
    if (!this.isAlbumRoute()) return;
    if (history.state?.[viewerEntryKey] === galleryRouteKey(location)) {
      this.closingHistory = true;
      history.back();
    } else {
      this.removePhotoFromUrl();
      this.activePhotoId = '';
    }
  };

  private openViewer(index: number) {
    const viewer = this.renderRoot.querySelector<PhotoViewer>('photo-viewer');
    const photo = viewer?.photos[index];
    if (!viewer || !photo?.visible) return;
    this.photoMessage = '';
    this.viewerIndex = index;
    this.activePhotoId = photo.id;
    if (!viewer.open) {
      history.pushState(
        { ...history.state, [viewerEntryKey]: galleryRouteKey(location) },
        '',
        this.viewerUrl(photo.id),
      );
    } else {
      history.replaceState(history.state, '', this.viewerUrl(photo.id));
    }
    viewer.index = index;
    viewer.open = true;
    this.requestUpdate();
  }
}

customElements.define('album-page', AlbumPage);
