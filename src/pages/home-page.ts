import { LitElement, css, html } from 'lit';
import '../components/album-card.js';
import { GalleryRepository } from '../firebase/gallery-repository.js';
import {
  albumCover,
  DEFAULT_SITE_CONFIG,
  type Album,
  type SiteConfig,
} from '../models/gallery.js';
import { featuredDestinations } from '../models/gallery-search.js';
import { albumPath, catalogPath } from '../navigation/routes.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { photoSources } from '../models/photo-sources.js';
import { compactPageStyles, pageStyles } from './page-styles.js';

export class HomePage extends LitElement {
  private readonly repository = new GalleryRepository();
  private albums: Album[] = [];
  private site: SiteConfig = { ...DEFAULT_SITE_CONFIG };
  private loading = true;
  private error = '';
  private unsubscribeAlbums?: () => void;
  private unsubscribeSite?: () => void;

  static styles = [
    pageStyles,
    compactPageStyles,
    css`
      .page {
        padding-top: clamp(1rem, 3vw, 2.5rem);
      }

      .hero {
        position: relative;
        min-height: min(69svh, 44rem);
        display: grid;
        align-content: end;
        overflow: hidden;
        margin-inline: calc(var(--space-page) * -1);
        padding: clamp(1.5rem, 4vw, 3rem) var(--space-page);
        border-radius: 0 0 0.5rem 0.5rem;
        isolation: isolate;
      }

      .hero-image,
      .hero::after {
        position: absolute;
        inset: 0;
        z-index: -1;
      }

      .hero-image {
        width: 100%;
        height: 100%;
        object-fit: cover;
        object-position: center;
        display: block;
      }

      .hero {
        background: linear-gradient(135deg, #343026, #11110f);
        box-sizing: border-box;
      }

      .hero .lead {
        color: #f3efe5;
      }

      .hero::after {
        content: '';
        background: linear-gradient(
          to top,
          rgba(8, 8, 7, 0.94),
          rgba(8, 8, 7, 0.72) 35%,
          rgba(8, 8, 7, 0.12) 75%,
          rgba(8, 8, 7, 0.04)
        );
      }

      .hero-content[inert] {
        visibility: hidden;
      }

      .hero-content {
        display: grid;
        gap: 1rem;
      }

      .loading-home {
        min-height: 10rem;
      }

      .hero h1 {
        color: #fffdf5;
      }

      .hero a {
        display: inline-flex;
        align-items: center;
        min-height: 2.75rem;
        width: fit-content;
        margin-top: 0.5rem;
        color: #fff;
        text-underline-offset: 0.3rem;
      }

      .destination-grid {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 0.85rem;
      }

      .destination-card {
        display: grid;
        gap: 0.5rem;
        color: var(--color-text);
        text-decoration: none;
        min-width: 0;
      }

      .destination-card img {
        width: 100%;
        display: block;
        aspect-ratio: 4 / 3;
        object-fit: cover;
        background: var(--color-surface);
        border-radius: 0.3rem;
      }

      .destination-card strong {
        font-family: Georgia, 'Times New Roman', serif;
        font-size: clamp(1.15rem, 2.5vw, 1.6rem);
        font-weight: 400;
        overflow-wrap: anywhere;
      }

      .destination-card small {
        color: var(--color-text-muted);
      }

      .destination-card:hover strong {
        color: var(--color-accent);
      }

      .destination-card:focus-visible {
        outline: 2px solid var(--color-accent);
        outline-offset: 3px;
      }

      @media (max-width: 48rem) {
        .destination-grid {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
      }

      .filters {
        display: flex;
        flex-wrap: wrap;
        gap: 0.65rem;
      }

      .filters a {
        padding: 0.55rem 0.8rem;
        border: 1px solid var(--color-border);
        border-radius: 999px;
        color: var(--color-text-muted);
        text-decoration: none;
      }
    `,
  ];

  connectedCallback() {
    super.connectedCallback();
    this.unsubscribeAlbums = this.repository.subscribePublicAlbums(
      albums => {
        this.albums = albums;
        this.loading = false;
        this.requestUpdate();
      },
      error => {
        this.error = error.message;
        this.loading = false;
        this.requestUpdate();
      },
    );
    this.unsubscribeSite = this.repository.subscribeSiteConfig(false, site => {
      this.site = site;
      this.requestUpdate();
    });
  }

  disconnectedCallback() {
    this.unsubscribeAlbums?.();
    this.unsubscribeSite?.();
    super.disconnectedCallback();
  }

  render() {
    const featured =
      this.albums.find(album => album.featured) ?? this.albums[0];
    const cover = featured ? albumCover(featured) : undefined;
    const recent = this.albums
      .filter(album => album.id !== featured?.id)
      .slice(0, 6);
    const destinations = featuredDestinations(this.albums);
    const years = [
      ...new Set(this.albums.map(album => album.startDate.slice(0, 4))),
    ]
      .filter(Boolean)
      .slice(0, 6);

    return html`
      <div class="page">
        <section class="hero">
          ${
            cover && photoSources(cover, 'hero').src
              ? html`<img
                  class="hero-image"
                  src=${photoSources(cover, 'hero').src}
                  srcset=${ifDefined(photoSources(cover, 'hero').srcset)}
                  sizes="(min-width: 80rem) 80rem, 100vw"
                  alt=""
                  fetchpriority="high"
                  decoding="async"
                />`
              : ''
          }
          <div class="hero-content" ?inert=${this.loading}>
            <span class="eyebrow">Galería fotográfica</span>
            <h1>${featured?.title || 'Viajes, paseos y momentos.'}</h1>
            <p class="lead">
              ${featured?.description || this.site.introduction}
            </p>
            ${
              featured
                ? html`<a href=${albumPath(featured.slug)}
                    >Explorar este viaje</a
                  >`
                : ''
            }
          </div>
        </section>

        ${
          this.error
            ? html`<p class="error">
                No fue posible cargar la galería: ${this.error}
              </p>`
            : ''
        }
        ${
          this.loading
            ? html`<p class="loading-home" role="status">Cargando álbumes…</p>`
            : this.albums.length === 0
              ? html`<section class="empty">
                  <h2>La primera historia está por comenzar</h2>
                  <p>
                    Cuando publiques un álbum desde el estudio privado aparecerá
                    aquí como viaje destacado.
                  </p>
                </section>`
              : html`
                  <section>
                    <div class="section-heading">
                      <h2>Viajes recientes</h2>
                      <a class="text-link" href="/albumes">Ver todos</a>
                    </div>
                    <div class="cards">
                      ${recent.map(
                        album =>
                          html`<album-card .album=${album}></album-card>`,
                      )}
                    </div>
                  </section>
                  ${
                    destinations.length
                      ? html`<section aria-label="Destinos destacados">
                          <div class="section-heading">
                            <h2>Explorar por destino</h2>
                          </div>
                          <div class="destination-grid">
                            ${destinations.map(
                              destination =>
                                html`<a
                                  class="destination-card"
                                  href=${catalogPath({ country: destination.country, collection: destination.collection })}
                                >
                                  <img
                                    src=${photoSources(destination.cover).src || '/logo.png'}
                                    srcset=${ifDefined(photoSources(destination.cover).srcset)}
                                    sizes="(max-width: 48rem) 45vw, (min-width: 80rem) 19rem, 23vw"
                                    alt=""
                                    decoding="async"
                                    loading="lazy"
                                  />
                                  <strong>${destination.label}</strong>
                                  <small
                                    >${destination.count}
                                    ${destination.count === 1 ? 'álbum' : 'álbumes'}</small
                                  >
                                </a>`,
                            )}
                          </div>
                        </section>`
                      : null
                  }
                  ${
                    years.length
                      ? html`<section>
                          <div class="section-heading">
                            <h2>Explorar por año</h2>
                          </div>
                          <div class="filters">
                            ${years.map(
                              year =>
                                html`<a href=${`/albumes?year=${year}`}
                                  >${year}</a
                                >`,
                            )}
                          </div>
                        </section>`
                      : ''
                  }
                `
        }
      </div>
    `;
  }
}

customElements.define('home-page', HomePage);
