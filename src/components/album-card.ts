import { LitElement, css, html } from 'lit';
import { albumCover, type Album } from '../models/gallery.js';
import {
  albumCollection,
  MEXICO_COLLECTIONS,
} from '../models/album-editorial.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { photoSources } from '../models/photo-sources.js';
import { albumPath } from '../navigation/routes.js';

export class AlbumCard extends LitElement {
  static properties = {
    album: { attribute: false },
  };

  declare album: Album;

  static styles = css`
    :host {
      display: block;
      min-width: 0;
    }

    article {
      display: grid;
      gap: 1rem;
    }

    a {
      color: inherit;
      text-decoration: none;
    }

    .image {
      position: relative;
      overflow: hidden;
      aspect-ratio: 4 / 3;
      border-radius: 0.3rem;
      background:
        linear-gradient(135deg, #2b2a24, #171714 60%), var(--color-surface);
    }

    img {
      width: 100%;
      height: 100%;
      display: block;
      object-fit: cover;
      transition: transform 420ms ease;
    }

    a:hover img,
    a:focus-visible img {
      transform: scale(1.025);
    }

    @media (prefers-reduced-motion: reduce) {
      img {
        transition: none;
      }
      a:hover img,
      a:focus-visible img {
        transform: none;
      }
    }

    a:focus-visible {
      border-radius: 0.3rem;
      outline: 2px solid var(--color-accent);
      outline-offset: 0.35rem;
    }

    .meta {
      display: grid;
      gap: 0.35rem;
    }

    h2 {
      margin: 0;
      font-family: Georgia, 'Times New Roman', serif;
      font-size: clamp(1.45rem, 3vw, 2rem);
      font-weight: 400;
      line-height: 1.05;
    }

    .collection-label {
      color: var(--color-accent);
      font-size: 0.76rem;
      text-transform: uppercase;
      letter-spacing: 0.08em;
    }

    p {
      margin: 0;
      color: var(--color-text-muted);
      font-size: 0.86rem;
      letter-spacing: 0.04em;
    }
  `;

  constructor() {
    super();
    this.album = {} as Album;
  }

  render() {
    const cover = albumCover(this.album);
    const collection = albumCollection(
      this.album.country,
      this.album.collection,
    );
    const year = this.album.startDate.slice(0, 4);
    const count = this.album.photoOrder.filter(
      id => this.album.photos[id]?.visible,
    ).length;
    return html`
      <article>
        <a href=${albumPath(this.album.slug)} aria-label=${this.album.title}>
          <div class="image">
            ${
              photoSources(cover).src
                ? html`<img
                    src=${photoSources(cover).src}
                    srcset=${ifDefined(photoSources(cover).srcset)}
                    sizes="(max-width: 42rem) calc(100vw - 2rem), (max-width: 72rem) 45vw, 25rem"
                    alt=""
                    loading="lazy"
                    decoding="async"
                  />`
                : ''
            }
          </div>
        </a>
        <div class="meta">
          ${collection ? html`<p class="collection-label">${MEXICO_COLLECTIONS[collection]}</p>` : ''}
          <h2><a href=${albumPath(this.album.slug)}>${this.album.title}</a></h2>
          <p>
            ${[this.album.location, this.album.country, year]
              .filter(Boolean)
              .join(' · ')}
            ${count ? html` · ${count} fotos` : ''}
          </p>
        </div>
      </article>
    `;
  }
}

customElements.define('album-card', AlbumCard);
