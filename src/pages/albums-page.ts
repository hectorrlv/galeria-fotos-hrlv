import { LitElement, css, html } from 'lit';
import '../components/album-card.js';
import { GalleryRepository } from '../firebase/gallery-repository.js';
import {
  albumCollection,
  isMexico,
  MEXICO_COLLECTIONS,
} from '../models/album-editorial.js';
import {
  buildGallerySearchIndex,
  gallerySearch,
  searchText,
  type GallerySearchIndex,
  type GallerySearchResults,
} from '../models/gallery-search.js';
import {
  albumCover,
  type Album,
  type AlbumCollection,
} from '../models/gallery.js';
import { sortAlbums, type AlbumSortOrder } from '../models/album-order.js';
import {
  albumPath,
  albumPhotoPath,
  albumSectionPath,
  catalogPath,
} from '../navigation/routes.js';
import { photoAlt } from '../models/photo-alt.js';
import { compactPageStyles, pageStyles } from './page-styles.js';

export class AlbumsPage extends LitElement {
  private readonly repository = new GalleryRepository();
  private albums: Album[] = [];
  private loading = true;
  private query = '';
  private indexedAlbums?: Album[];
  private searchIndex: GallerySearchIndex = [];
  private resultLimit = 12;
  private restoredFocus = false;
  private year = '';
  private country = '';
  private category = '';
  private collection: AlbumCollection | '' = '';
  private sort: AlbumSortOrder = 'date-desc';
  private unsubscribe?: () => void;

  static styles = [
    pageStyles,
    compactPageStyles,
    css`
      .search-field {
        display: grid;
        gap: 0.45rem;
        margin-bottom: 1rem;
      }

      .search-input {
        width: 100%;
        box-sizing: border-box;
        min-height: 3rem;
        padding: 0.65rem 1rem;
        font-size: 1rem;
        color: var(--color-text);
        background: var(--color-surface);
        border: 1px solid var(--color-control-border, #766f60);
        border-radius: 0.35rem;
      }

      .search-input:focus-visible,
      .result-link:focus-visible {
        outline: 2px solid var(--color-accent);
        outline-offset: 3px;
      }

      .search-hint {
        font-size: 0.8rem;
      }

      .result-group {
        display: grid;
        gap: 1rem;
      }

      .result-cards {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr));
        gap: 0.75rem;
      }

      .result-photos {
        grid-template-columns: repeat(auto-fill, minmax(min(100%, 11rem), 1fr));
      }

      .result-link {
        display: grid;
        grid-template-columns: 6.5rem minmax(0, 1fr);
        align-items: center;
        gap: 0.8rem;
        min-width: 0;
        padding: 0.65rem;
        border: 1px solid var(--color-border);
        background: var(--color-surface);
        border-radius: 0.3rem;
        color: var(--color-text);
        text-decoration: none;
      }

      .result-link:hover {
        border-color: var(--color-accent);
      }

      .result-link img {
        display: block;
        width: 100%;
        aspect-ratio: 4 / 3;
        object-fit: cover;
        background: var(--color-background);
        border-radius: 0.2rem;
      }

      .result-photos .result-link {
        display: grid;
        grid-template-columns: 1fr;
        align-content: start;
      }

      .result-title {
        display: grid;
        gap: 0.25rem;
        overflow-wrap: anywhere;
      }

      .result-title strong {
        font-weight: 500;
        line-height: 1.25;
      }

      .result-title small {
        color: var(--color-text-muted);
        font-size: 0.78rem;
      }

      .result-more {
        justify-self: start;
      }

      .filters {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 1rem;
        padding: 1rem;
        border: 1px solid var(--color-border);
        border-radius: 0.4rem;
        background: var(--color-surface);
      }

      .collections {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.5rem;
        margin-top: 1rem;
      }

      .collections > span {
        color: var(--color-text-muted);
        font-size: 0.82rem;
        margin-right: 0.35rem;
      }

      .collection {
        font: inherit;
        font-size: 0.88rem;
        min-height: 2.75rem;
        padding: 0.5rem 0.9rem;
        border: 1px solid var(--color-control-border, #766f60);
        border-radius: 0.3rem;
        color: var(--color-text);
        background: var(--color-surface);
        cursor: pointer;
      }

      .collection[aria-pressed='true'] {
        border-color: var(--color-accent);
        color: var(--color-accent);
        background: var(--color-background);
      }

      .collection:focus-visible {
        outline: 2px solid var(--color-accent);
        outline-offset: 3px;
      }

      .filter-summary {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 0.75rem;
        margin-top: 0.85rem;
      }

      .reset-filters {
        min-height: 2.75rem;
        padding: 0.5rem 1rem;
        border: 1px solid var(--color-control-border, #766f60);
        border-radius: 0.25rem;
        background: var(--color-surface);
        color: var(--color-accent);
        cursor: pointer;
      }

      .reset-filters:disabled {
        opacity: 0.5;
        cursor: default;
      }

      .reset-filters:focus-visible {
        outline: 2px solid var(--color-accent);
        outline-offset: 3px;
      }

      label {
        display: grid;
        gap: 0.4rem;
        color: var(--color-text-muted);
        font-size: 0.8rem;
      }

      select:focus-visible {
        outline: 2px solid var(--color-accent);
        outline-offset: 2px;
      }

      select {
        min-width: 0;
        min-height: 2.8rem;
        padding-inline: 0.75rem;
        border: 1px solid var(--color-control-border, #766f60);
        border-radius: 0.25rem;
        color: var(--color-text);
        background: var(--color-background);
      }

      @media (max-width: 60rem) {
        .filters {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
      }

      @media (max-width: 40rem) {
        .page {
          gap: 1.15rem;
        }
        .intro {
          gap: 0.55rem;
        }
        .intro .lead {
          font-size: 0.9rem;
          line-height: 1.5;
        }
        .search-field {
          margin-bottom: 0.65rem;
        }
        .filters {
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 0.55rem 0.65rem;
          padding: 0.7rem;
        }
        select {
          width: 100%;
          padding-inline: 0.45rem;
          font-size: 0.88rem;
        }
        .filter-summary {
          margin-top: 0.6rem;
          gap: 0.5rem;
        }
        .result-cards {
          gap: 0.55rem;
        }
        .result-photos {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
      }
    `,
  ];

  connectedCallback() {
    super.connectedCallback();
    const params = new URLSearchParams(window.location.search);
    this.query = params.get('q') ?? '';
    this.resultLimit = Number.isInteger(history.state?.galleryResultLimit)
      ? Math.max(12, history.state.galleryResultLimit)
      : 12;
    this.restoredFocus = false;
    this.addEventListener('click', this.rememberResultFocus);
    this.year = params.get('year') ?? '';
    this.country = params.get('country') ?? '';
    this.category = params.get('category') ?? '';
    this.collection =
      albumCollection(this.country, params.get('collection')) ?? '';
    this.sort = params.get('sort') === 'date-asc' ? 'date-asc' : 'date-desc';
    this.unsubscribe = this.repository.subscribePublicAlbums(albums => {
      this.albums = albums;
      this.loading = false;
      this.requestUpdate();
    });
  }

  disconnectedCallback() {
    this.unsubscribe?.();
    this.removeEventListener('click', this.rememberResultFocus);
    super.disconnectedCallback();
  }

  render() {
    const years = this.options(album => album.startDate.slice(0, 4));
    const countries = this.options(album => album.country);
    const categories = this.options(album => album.category);
    const matching = sortAlbums(this.albums, this.sort).filter(
      album =>
        (!this.year || album.startDate.startsWith(this.year)) &&
        (!this.country || album.country === this.country) &&
        (!this.category || album.category === this.category),
    );
    const filtered = matching.filter(
      album =>
        !this.collection ||
        albumCollection(album.country, album.collection) === this.collection,
    );
    const query = searchText(this.query);
    if (query && this.indexedAlbums !== this.albums) {
      this.searchIndex = buildGallerySearchIndex(this.albums);
      this.indexedAlbums = this.albums;
    }
    const results = query
      ? gallerySearch(this.searchIndex, this.query, filtered)
      : undefined;
    const resultCount = results
      ? results.albums.length + results.places.length + results.photos.length
      : 0;
    const availableCollections = (
      Object.keys(MEXICO_COLLECTIONS) as AlbumCollection[]
    ).filter(
      collection =>
        this.albums.some(
          album =>
            album.country === this.country &&
            albumCollection(album.country, album.collection) === collection,
        ) || this.collection === collection,
    );
    return html`
      <div class="page">
        <section class="intro">
          <span class="eyebrow">Explorar</span>
          <h1>Álbumes</h1>
          <p class="lead">
            Historias agrupadas por viaje, lugar y momento. Usa los filtros para
            volver a una ruta concreta.
          </p>
        </section>
        <section aria-label="Filtros de álbumes">
          <label class="search-field">
            Buscar en la galería
            <input
              class="search-input"
              type="search"
              maxlength="200"
              aria-label="Buscar en la galería"
              aria-describedby="search-hint"
              autocomplete="off"
              placeholder="Ej. Toronto, Torre Eiffel, 2025"
              .value=${this.query}
              @input=${this.handleSearch}
            />
            <span class="search-hint" id="search-hint"
              >Busca álbumes, lugares y fotos.</span
            >
          </label>
          <div class="filters">
            ${this.filterSelect('Año', 'year', this.year, years)}
            ${this.filterSelect('País', 'country', this.country, countries)}
            ${this.filterSelect(
              'Tipo de paseo',
              'category',
              this.category,
              categories,
            )}
            <label>
              Orden
              <select
                name="sort"
                aria-label="Orden"
                .value=${this.sort}
                @change=${this.handleFilter}
              >
                <option
                  value="date-desc"
                  ?selected=${this.sort === 'date-desc'}
                >
                  Más recientes
                </option>
                <option value="date-asc" ?selected=${this.sort === 'date-asc'}>
                  Más antiguos
                </option>
              </select>
            </label>
          </div>
          ${
            isMexico(this.country) && availableCollections.length
              ? html`<div
                  class="collections"
                  role="group"
                  aria-label="Colecciones de México"
                >
                  <span>Colecciones</span>
                  ${this.collectionButton('', 'Todo México')}
                  ${availableCollections.map(collection =>
                    this.collectionButton(
                      collection,
                      MEXICO_COLLECTIONS[collection],
                    ),
                  )}
                </div>`
              : null
          }
          <div class="filter-summary">
            <p role="status">
              ${
                this.loading
                  ? 'Cargando álbumes…'
                  : results
                    ? `${resultCount} ${resultCount === 1 ? 'resultado' : 'resultados'}`
                    : `${filtered.length} ${filtered.length === 1 ? 'álbum' : 'álbumes'}`
              }
            </p>
            <button
              class="reset-filters"
              type="button"
              ?disabled=${!this.query && !this.year && !this.country && !this.category && !this.collection && this.sort === 'date-desc'}
              @click=${this.resetFilters}
            >
              Limpiar filtros
            </button>
          </div>
        </section>
        ${
          this.loading
            ? null
            : results
              ? resultCount
                ? this.renderResults(results)
                : html`<section class="empty">
                    <h2>No encontramos coincidencias</h2>
                    <p>Prueba otro término o limpia los filtros.</p>
                    <button
                      class="reset-filters"
                      type="button"
                      @click=${this.resetFilters}
                    >
                      Mostrar todos
                    </button>
                  </section>`
              : filtered.length
                ? html`<section class="cards">
                    ${filtered.map(
                      album => html`<album-card .album=${album}></album-card>`,
                    )}
                  </section>`
                : html`<section class="empty">
                    <h2>No hay álbumes para estos filtros</h2>
                    <p>Prueba otra combinación o vuelve a mostrar todos.</p>
                    ${
                      this.year ||
                      this.country ||
                      this.category ||
                      this.collection ||
                      this.sort !== 'date-desc'
                        ? html`<button
                            class="reset-filters"
                            type="button"
                            @click=${this.resetFilters}
                          >
                            Mostrar todos
                          </button>`
                        : ''
                    }
                  </section>`
        }
      </div>
    `;
  }

  private renderResults(results: GallerySearchResults) {
    return html`
      ${
        results.albums.length
          ? html`<section class="result-group" aria-label="Álbumes encontrados">
              <h2>Álbumes <small>(${results.albums.length})</small></h2>
              <div class="result-cards">
                ${results.albums.map(({ album }) => {
                  const cover = albumCover(album);
                  return html`<a
                    class="result-link"
                    href=${albumPath(album.slug)}
                  >
                    <img
                      src=${cover?.urls.thumbnail || cover?.urls.grid || '/logo.png'}
                      alt=""
                      loading="lazy"
                    />
                    <span class="result-title"
                      ><strong>${album.title}</strong
                      ><small
                        >${[album.country, album.startDate?.slice(0, 4)].filter(Boolean).join(' · ')}</small
                      ></span
                    >
                  </a>`;
                })}
              </div>
            </section>`
          : null
      }
      ${
        results.places.length
          ? html`<section class="result-group" aria-label="Lugares encontrados">
              <h2>Lugares <small>(${results.places.length})</small></h2>
              <div class="result-cards">
                ${results.places.map(
                  hit =>
                    html`<a
                      class="result-link"
                      href=${albumSectionPath(hit.album.slug, hit.sectionId)}
                    >
                      <img
                        src=${hit.cover.urls.thumbnail || hit.cover.urls.grid}
                        alt=""
                        loading="lazy"
                      />
                      <span class="result-title"
                        ><strong>${hit.title}</strong
                        ><small
                          >${hit.album.title} · ${hit.count} fotos</small
                        ></span
                      >
                    </a>`,
                )}
              </div>
            </section>`
          : null
      }
      ${
        results.photos.length
          ? html`<section
              class="result-group"
              aria-label="Fotografías encontradas"
            >
              <h2>Fotografías <small>(${results.photos.length})</small></h2>
              <div class="result-cards result-photos">
                ${results.photos.slice(0, this.resultLimit).map(
                  hit =>
                    html`<a
                      class="result-link"
                      href=${albumPhotoPath(hit.album.slug, hit.photo.id)}
                    >
                      <img
                        src=${hit.photo.urls.thumbnail || hit.photo.urls.grid}
                        alt=""
                        loading="lazy"
                      />
                      <span class="result-title"
                        ><strong
                          >${hit.photo.caption || hit.photo.location || (photoAlt(hit.photo) === 'Fotografía' ? 'Fotografía ' + (hit.index + 1) : photoAlt(hit.photo))}</strong
                        >
                        <small
                          >${[hit.album.title, hit.sectionTitle, 'Foto ' + (hit.index + 1)].filter(Boolean).join(' · ')}</small
                        ></span
                      >
                    </a>`,
                )}
              </div>
              ${results.photos.length > this.resultLimit ? html`<button type="button" class="reset-filters result-more" @click=${this.moreResults}>Ver más fotografías (${results.photos.length - this.resultLimit})</button>` : null}
            </section>`
          : null
      }
      <p class="search-hint">
        Coincidencias por relevancia; el orden elegido desempata resultados de
        igual relevancia.
      </p>
    `;
  }

  private readonly moreResults = () => {
    const before = this.resultLimit;
    this.resultLimit += 12;
    history.replaceState(
      { ...history.state, galleryResultLimit: this.resultLimit },
      '',
    );
    this.requestUpdate();
    void this.updateComplete.then(() => {
      this.renderRoot
        .querySelectorAll<HTMLAnchorElement>('.result-photos .result-link')
        [before]?.focus();
    });
  };

  private readonly rememberResultFocus = (event: MouseEvent) => {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    const link = event
      .composedPath()
      .find(
        (target): target is HTMLAnchorElement =>
          target instanceof HTMLAnchorElement,
      );
    if (link?.classList.contains('result-link'))
      history.replaceState(
        {
          ...history.state,
          galleryResultFocus: link.getAttribute('href'),
          galleryResultLimit: this.resultLimit,
        },
        '',
      );
  };

  protected updated() {
    if (this.restoredFocus || this.loading) return;
    const href = history.state?.galleryResultFocus;
    if (typeof href !== 'string') return;
    const link = [
      ...this.renderRoot.querySelectorAll<HTMLAnchorElement>('.result-link'),
    ].find(a => a.getAttribute('href') === href);
    if (!link) return;
    this.restoredFocus = true;
    link.focus({ preventScroll: true });
  }

  private readonly handleSearch = (event: Event) => {
    const input = event.currentTarget as HTMLInputElement;
    this.query = input.value;
    this.updateFilters();
  };

  private options(read: (album: Album) => string): string[] {
    return [...new Set(this.albums.map(read).filter(Boolean))].sort();
  }

  private filterSelect(
    label: string,
    name: 'year' | 'country' | 'category',
    value: string,
    options: readonly string[],
  ) {
    return html`<label>
      ${label}
      <select
        name=${name}
        aria-label=${label}
        .value=${value}
        @change=${this.handleFilter}
      >
        <option value="" ?selected=${!value}>Todos</option>
        ${options.map(option => html`<option value=${option} ?selected=${value === option}>${option}</option>`)}
      </select>
    </label>`;
  }

  private readonly handleFilter = (event: Event) => {
    const select = event.currentTarget as HTMLSelectElement;
    if (select.name === 'year') this.year = select.value;
    if (select.name === 'country') {
      this.country = select.value;
      this.collection = '';
    }
    if (select.name === 'category') this.category = select.value;
    if (select.name === 'sort')
      this.sort = select.value === 'date-asc' ? 'date-asc' : 'date-desc';
    this.updateFilters();
  };

  private collectionButton(collection: AlbumCollection | '', label: string) {
    return html`<button
      type="button"
      class="collection"
      aria-pressed=${this.collection === collection}
      @click=${() => {
        this.collection = collection;
        this.updateFilters();
      }}
    >
      ${label}
    </button>`;
  }

  private readonly resetFilters = () => {
    this.query = '';
    this.year = this.country = this.category = '';
    this.collection = '';
    this.sort = 'date-desc';
    this.updateFilters();
  };

  private updateFilters() {
    this.resultLimit = 12;
    this.restoredFocus = true;
    const state = { ...history.state };
    delete state.galleryResultFocus;
    delete state.galleryResultLimit;
    history.replaceState(
      state,
      '',
      catalogPath({
        q: this.query.trim(),
        year: this.year,
        country: this.country,
        category: this.category,
        collection: this.collection,
        sort: this.sort === 'date-asc' ? this.sort : undefined,
      }),
    );
    this.requestUpdate();
  }
}

customElements.define('albums-page', AlbumsPage);
