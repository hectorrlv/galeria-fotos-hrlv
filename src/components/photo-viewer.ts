import { LitElement, css, html, nothing } from 'lit';
import { albumPhotoPath } from '../navigation/routes.js';
import { photoAlt } from '../models/photo-alt.js';
import type { GalleryPhoto } from '../models/gallery.js';
import {
  photoLikes,
  type PhotoLikesClient,
} from '../firebase/photo-likes-service.js';
import './photo-like.js';

export class PhotoViewer extends LitElement {
  static properties = {
    photos: { attribute: false },
    index: { type: Number },
    open: { type: Boolean, reflect: true },
    likesService: { attribute: false },
    shareSlug: { type: String },
  };

  declare photos: GalleryPhoto[];
  declare index: number;
  declare open: boolean;
  declare likesService: PhotoLikesClient;
  declare shareSlug: string;
  private copyStatus = '';
  private copyFallback = '';
  private copyTimer?: ReturnType<typeof setTimeout>;
  private zoom = 1;
  private panX = 0;
  private panY = 0;
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private swipeStart: { x: number; y: number } | null = null;
  private dragStart: {
    x: number;
    y: number;
    panX: number;
    panY: number;
  } | null = null;
  private pinchStart: { distance: number; zoom: number } | null = null;
  private lastTapAt = 0;
  private lastTouchZoomAt = 0;
  private activeViewerUrl = '';
  private readyViewerUrl = '';
  private failedViewerUrl = '';
  private readonly preloads = new Map<string, Promise<boolean>>();

  static styles = css`
    :host {
      display: none;
    }

    :host([open]) {
      position: fixed;
      inset: 0;
      z-index: 100;
      display: block;
      color: #f8f5ed;
      background: #050505;
    }

    .viewer {
      position: relative;
      box-sizing: border-box;
      width: 100%;
      height: 100%;
      max-height: 100dvh;
      overflow: hidden;
    }

    .toolbar {
      position: absolute;
      z-index: 2;
      top: max(0.65rem, env(safe-area-inset-top));
      left: max(0.65rem, env(safe-area-inset-left));
      right: max(0.65rem, env(safe-area-inset-right));
      display: flex;
      align-items: start;
      justify-content: space-between;
      gap: 1rem;
      pointer-events: none;
    }

    .toolbar > * {
      pointer-events: auto;
    }

    figure {
      position: absolute;
      inset: 0;
      display: grid;
      place-items: center;
      overflow: hidden;
      margin: 0;
      touch-action: none;
    }

    img {
      width: 100%;
      height: 100%;
      min-width: 0;
      min-height: 0;
      display: block;
      object-fit: contain;
      transform-origin: center;
      user-select: none;
      will-change: transform;
    }

    button {
      width: 2.8rem;
      height: 2.8rem;
      border: 1px solid rgba(255, 255, 255, 0.3);
      border-radius: 50%;
      color: inherit;
      background: rgba(20, 20, 20, 0.75);
      cursor: pointer;
      font: inherit;
      font-size: 1.3rem;
      display: grid;
      place-items: center;
      padding: 0;
    }

    button:hover,
    button:focus-visible {
      border-color: #fff;
      outline: 2px solid #fff;
      outline-offset: 0.2rem;
    }

    .toolbar-actions {
      display: flex;
      gap: 0.45rem;
      align-items: center;
    }

    .share svg {
      width: 1.2rem;
      height: 1.2rem;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.8;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .share-notice {
      position: absolute;
      z-index: 3;
      top: max(4rem, calc(env(safe-area-inset-top) + 3.5rem));
      right: max(0.65rem, env(safe-area-inset-right));
      max-width: min(22rem, calc(100% - 1.3rem));
      box-sizing: border-box;
      padding: 0.65rem 0.85rem;
      background: rgba(15, 15, 15, 0.94);
      border: 1px solid rgba(255, 255, 255, 0.4);
      border-radius: 0.4rem;
      font-size: 0.88rem;
    }

    .share-notice input {
      display: block;
      box-sizing: border-box;
      width: 100%;
      margin-top: 0.4rem;
      padding: 0.45rem;
      border: 1px solid #777;
      background: #252525;
      color: #fff;
      border-radius: 0.2rem;
      font: inherit;
    }

    .share-notice p {
      margin: 0;
    }

    .step {
      position: absolute;
      z-index: 2;
      top: 50%;
      transform: translateY(-50%);
    }

    .previous {
      left: max(0.65rem, env(safe-area-inset-left));
    }

    .next {
      right: max(0.65rem, env(safe-area-inset-right));
    }

    .step svg {
      width: 1.25rem;
      height: 1.25rem;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
      fill: none;
    }

    .caption {
      position: absolute;
      z-index: 1;
      bottom: 0;
      left: 0;
      right: 0;
      box-sizing: border-box;
      min-width: 0;
      max-height: min(30dvh, 10rem);
      display: flex;
      justify-content: space-between;
      gap: 0.75rem;
      padding: 0.75rem max(0.75rem, env(safe-area-inset-right))
        max(0.75rem, env(safe-area-inset-bottom))
        max(0.75rem, env(safe-area-inset-left));
      color: #f8f5ed;
      font-size: 0.86rem;
      background: linear-gradient(transparent, rgba(5, 5, 5, 0.85));
      overflow: auto;
      text-shadow: 0 1px 3px #000;
    }

    .caption p {
      min-width: 0;
      margin: 0;
      overflow-wrap: anywhere;
    }

    .caption p:first-child {
      flex: 1;
    }
    .caption p:last-child {
      flex: none;
    }

    .image-status {
      position: absolute;
      z-index: 1;
      left: 50%;
      bottom: max(3.5rem, calc(env(safe-area-inset-bottom) + 3rem));
      transform: translateX(-50%);
      margin: 0;
      padding: 0.45rem 0.7rem;
      border-radius: 0.3rem;
      background: rgba(5, 5, 5, 0.8);
      color: #fff;
      text-align: center;
      font-size: 0.8rem;
      pointer-events: none;
    }
  `;

  constructor() {
    super();
    this.photos = [];
    this.index = 0;
    this.open = false;
    this.likesService = photoLikes;
    this.shareSlug = '';
  }

  connectedCallback() {
    super.connectedCallback();
    window.addEventListener('keydown', this.handleKeydown);
  }

  disconnectedCallback() {
    window.removeEventListener('keydown', this.handleKeydown);
    if (this.open) document.documentElement.style.overflow = '';
    this.activeViewerUrl = '';
    clearTimeout(this.copyTimer);
    super.disconnectedCallback();
  }

  updated(changed: Map<string, unknown>) {
    if (changed.has('open')) {
      document.documentElement.style.overflow = this.open ? 'hidden' : '';
      if (this.open) {
        this.resetZoom();
        requestAnimationFrame(() =>
          this.renderRoot
            .querySelector<HTMLButtonElement>('.close')
            ?.focus({ preventScroll: true }),
        );
      } else {
        this.resetZoom();
      }
    }
    if (changed.has('index')) this.resetZoom();
    if (changed.has('index') || changed.has('open')) {
      this.clearCopyNotice();
    }
    if (changed.has('open') || changed.has('index') || changed.has('photos')) {
      if (this.open) void this.loadViewer();
      else this.activeViewerUrl = '';
    }
  }

  private preload(
    url: string,
    priority: 'high' | 'low' = 'low',
  ): Promise<boolean> {
    const existing = this.preloads.get(url);
    if (existing) return existing;
    const image = new Image();
    image.fetchPriority = priority;
    image.src = url;
    const result = image.decode().then(
      () => true,
      () => false,
    );
    this.preloads.set(url, result);
    if (this.preloads.size > 8) {
      const oldest = this.preloads.keys().next().value;
      if (oldest) this.preloads.delete(oldest);
    }
    void result.then(success => {
      if (!success && this.preloads.get(url) === result)
        this.preloads.delete(url);
    });
    return result;
  }

  private async loadViewer() {
    const url = this.photos[this.index]?.urls.viewer;
    if (!url || this.activeViewerUrl === url) return;
    this.activeViewerUrl = url;
    this.readyViewerUrl = '';
    this.failedViewerUrl = '';
    const success = await this.preload(url, 'high');
    if (!this.open || this.activeViewerUrl !== url) return;
    if (success) this.readyViewerUrl = url;
    else this.failedViewerUrl = url;
    this.requestUpdate();
    if (this.photos.length > 1) {
      for (const offset of [-1, 1]) {
        const neighbor =
          this.photos[
            (this.index + offset + this.photos.length) % this.photos.length
          ];
        const adjacentUrl = neighbor?.urls.viewer;
        if (adjacentUrl && adjacentUrl !== url) void this.preload(adjacentUrl);
      }
    }
  }

  render() {
    if (!this.open) return nothing;
    const photo = this.photos[this.index];
    if (!photo) return nothing;
    const viewerUrl = photo.urls.viewer;
    const preview = photo.urls.grid || photo.urls.thumbnail || viewerUrl;
    const displayed = this.readyViewerUrl === viewerUrl ? viewerUrl : preview;
    const failed = this.failedViewerUrl === viewerUrl;
    return html`
      <div
        class="viewer"
        role="dialog"
        aria-modal="true"
        aria-label="Visor de fotografías"
      >
        <div class="toolbar">
          <photo-like
            .photoId=${photo.id}
            .albumId=${photo.albumId}
            .service=${this.likesService}
          ></photo-like>
          <div class="toolbar-actions">
            ${
              this.shareSlug
                ? html`<button
                    class="share"
                    type="button"
                    aria-label="Copiar enlace a esta fotografía"
                    title="Copiar enlace"
                    @click=${this.copyPhotoLink}
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        d="M10 13a4 4 0 0 0 6 .4l4-4a4 4 0 1 0-5.7-5.7l-2.2 2.2"
                      />
                      <path
                        d="M14 11a4 4 0 0 0-6-.4l-4 4a4 4 0 1 0 5.7 5.7l2.2-2.2"
                      />
                    </svg>
                  </button>`
                : nothing
            }
            <button
              class="close"
              @click=${this.close}
              aria-label="Cerrar visor"
            >
              ×
            </button>
          </div>
        </div>
        ${
          this.copyStatus
            ? html`<div class="share-notice">
                <p role="status">${this.copyStatus}</p>
                ${this.copyFallback ? html`<input aria-label="Enlace a la fotografía" readonly .value=${this.copyFallback} @focus=${(event: FocusEvent) => (event.currentTarget as HTMLInputElement).select()} />` : nothing}
              </div>`
            : nothing
        }
        <figure
          @pointerdown=${this.handlePointerDown}
          @pointermove=${this.handlePointerMove}
          @pointerup=${this.handlePointerUp}
          @pointercancel=${this.handlePointerCancel}
          @dblclick=${this.handleDoubleClick}
          @wheel=${this.handleWheel}
        >
          <img
            src=${displayed}
            fetchpriority="high"
            decoding="async"
            alt=${photoAlt(photo)}
            draggable="false"
            style=${`transform: translate(${this.panX}px, ${this.panY}px) scale(${this.zoom})`}
          />
        </figure>
        ${
          this.photos.length > 1
            ? html` <button
                  class="step previous"
                  type="button"
                  aria-label="Fotografía anterior"
                  @click=${() => this.move(-1)}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="m15 6-6 6 6 6" />
                  </svg>
                </button>
                <button
                  class="step next"
                  type="button"
                  aria-label="Fotografía siguiente"
                  @click=${() => this.move(1)}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="m9 6 6 6-6 6" />
                  </svg>
                </button>`
            : nothing
        }
        ${
          failed
            ? html`<p class="image-status" role="status">
                No se pudo cargar la fotografía en alta resolución.
              </p>`
            : viewerUrl && this.readyViewerUrl !== viewerUrl
              ? html`<p class="image-status" role="status">
                  Cargando fotografía…
                </p>`
              : nothing
        }
        <div class="caption" aria-live="polite">
          <p>${this.photoDetails(photo)}</p>
          <p>${this.index + 1} / ${this.photos.length}</p>
        </div>
      </div>
    `;
  }

  private readonly handleKeydown = (event: KeyboardEvent) => {
    if (!this.open || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      this.close();
    }
    const editingLink =
      this.shadowRoot?.activeElement instanceof HTMLInputElement;
    if (editingLink && event.key !== 'Tab' && event.key !== 'Escape') return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      this.move(event.key === 'ArrowLeft' ? -1 : 1);
    }
    if (event.key === 'Tab') {
      const buttons = [
        this.renderRoot
          .querySelector('photo-like')
          ?.shadowRoot?.querySelector('button'),
        ...this.renderRoot.querySelectorAll<HTMLElement>('button, input'),
      ].filter(
        (button): button is HTMLElement =>
          !!button && !(button as HTMLButtonElement).disabled,
      );
      const focus = this.shadowRoot?.activeElement;
      const active = focus?.shadowRoot?.activeElement ?? focus;
      const current = buttons.indexOf(active as HTMLElement);
      const next =
        current < 0
          ? event.shiftKey
            ? buttons.length - 1
            : 0
          : (current + (event.shiftKey ? -1 : 1) + buttons.length) %
            buttons.length;
      event.preventDefault();
      buttons[next]?.focus({ preventScroll: true });
    }
    if (event.key === '+' || event.key === '=') {
      event.preventDefault();
      this.setZoom(this.zoom + 0.5);
    }
    if (event.key === '-') {
      event.preventDefault();
      this.setZoom(this.zoom - 0.5);
    }
    if (event.key === '0') {
      event.preventDefault();
      this.resetZoom();
    }
  };

  private readonly handlePointerDown = (event: PointerEvent) => {
    const figure = event.currentTarget as HTMLElement;
    figure.setPointerCapture(event.pointerId);
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (this.pointers.size === 1) {
      this.swipeStart = { x: event.clientX, y: event.clientY };
      this.dragStart = {
        x: event.clientX,
        y: event.clientY,
        panX: this.panX,
        panY: this.panY,
      };
      return;
    }

    if (this.pointers.size === 2) {
      this.pinchStart = { distance: this.pointerDistance(), zoom: this.zoom };
      this.swipeStart = null;
    }
  };

  private readonly handlePointerMove = (event: PointerEvent) => {
    if (!this.pointers.has(event.pointerId)) return;
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (this.pointers.size >= 2 && this.pinchStart) {
      event.preventDefault();
      this.setZoom(
        this.pinchStart.zoom *
          (this.pointerDistance() / this.pinchStart.distance),
      );
      return;
    }

    if (this.zoom <= 1 || !this.dragStart) return;
    event.preventDefault();
    this.setPan(
      this.dragStart.panX + event.clientX - this.dragStart.x,
      this.dragStart.panY + event.clientY - this.dragStart.y,
    );
  };

  private readonly handlePointerUp = (event: PointerEvent) => {
    const start = this.swipeStart;
    const wasPinching = this.pointers.size > 1;
    this.pointers.delete(event.pointerId);

    if (this.pointers.size === 1) {
      const remaining = [...this.pointers.values()][0];
      if (remaining) {
        this.dragStart = {
          x: remaining.x,
          y: remaining.y,
          panX: this.panX,
          panY: this.panY,
        };
      }
    } else {
      this.dragStart = null;
      this.pinchStart = null;
    }

    if (wasPinching || !start || this.zoom > 1) return;
    const distanceX = event.clientX - start.x;
    const distanceY = event.clientY - start.y;
    if (Math.abs(distanceX) > 50 && Math.abs(distanceX) > Math.abs(distanceY)) {
      this.move(distanceX > 0 ? -1 : 1);
      return;
    }

    if (
      event.pointerType !== 'mouse' &&
      Math.hypot(distanceX, distanceY) < 12
    ) {
      const now = Date.now();
      if (now - this.lastTapAt < 300) {
        this.toggleZoom();
        this.lastTapAt = 0;
        this.lastTouchZoomAt = now;
      } else {
        this.lastTapAt = now;
      }
    }
  };

  private readonly handlePointerCancel = (event: PointerEvent) => {
    this.pointers.delete(event.pointerId);
    this.pointers.clear();
    this.swipeStart = null;
    this.dragStart = null;
    this.pinchStart = null;
    this.lastTapAt = 0;
  };

  private readonly handleWheel = (event: WheelEvent) => {
    event.preventDefault();
    this.setZoom(this.zoom * (event.deltaY < 0 ? 1.15 : 0.85));
  };

  private readonly handleDoubleClick = () => {
    if (Date.now() - this.lastTouchZoomAt < 500) return;
    this.toggleZoom();
  };

  private readonly toggleZoom = () => {
    this.setZoom(this.zoom > 1 ? 1 : 2);
  };

  private move(direction: number) {
    if (this.photos.length === 0) return;
    this.index =
      (this.index + direction + this.photos.length) % this.photos.length;
    this.resetZoom();
    this.requestUpdate();
    const photo = this.photos[this.index];
    if (photo)
      this.dispatchEvent(
        new CustomEvent('viewer-change', {
          detail: { index: this.index, photoId: photo.id },
        }),
      );
  }

  private setZoom(value: number) {
    this.zoom = Math.min(4, Math.max(1, value));
    if (this.zoom === 1) {
      this.panX = 0;
      this.panY = 0;
    } else {
      this.setPan(this.panX, this.panY, false);
    }
    this.requestUpdate();
  }

  private setPan(x: number, y: number, requestUpdate = true) {
    const figure = this.renderRoot.querySelector<HTMLElement>('figure');
    const size = this.containedPhotoSize(figure);
    const maxX = figure
      ? Math.max(0, (size.width * this.zoom - figure.clientWidth) / 2)
      : 0;
    const maxY = figure
      ? Math.max(0, (size.height * this.zoom - figure.clientHeight) / 2)
      : 0;
    this.panX = Math.min(maxX, Math.max(-maxX, x));
    this.panY = Math.min(maxY, Math.max(-maxY, y));
    if (requestUpdate) this.requestUpdate();
  }

  private resetZoom() {
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
    this.pointers.clear();
    this.swipeStart = null;
    this.dragStart = null;
    this.pinchStart = null;
    this.lastTapAt = 0;
    this.lastTouchZoomAt = 0;
    this.requestUpdate();
  }

  private pointerDistance() {
    const [first, second] = [...this.pointers.values()];
    if (!first || !second) return 1;
    return Math.hypot(first.x - second.x, first.y - second.y);
  }

  private containedPhotoSize(figure: HTMLElement | null) {
    const photo = this.photos[this.index];
    if (!figure || !photo?.width || !photo.height) {
      return {
        width: figure?.clientWidth ?? 0,
        height: figure?.clientHeight ?? 0,
      };
    }
    const scale = Math.min(
      figure.clientWidth / photo.width,
      figure.clientHeight / photo.height,
    );
    return { width: photo.width * scale, height: photo.height * scale };
  }

  private photoDetails(photo: GalleryPhoto): string {
    const takenAt = photo.takenAt
      ? new Intl.DateTimeFormat('es-MX', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          timeZone: 'UTC',
        }).format(new Date(`${photo.takenAt}T00:00:00Z`))
      : '';
    return [photo.caption, photo.location, takenAt].filter(Boolean).join(' · ');
  }

  private clearCopyNotice() {
    clearTimeout(this.copyTimer);
    if (this.copyStatus || this.copyFallback) {
      this.copyStatus = '';
      this.copyFallback = '';
      this.requestUpdate();
    }
  }

  private readonly copyPhotoLink = async () => {
    const photo = this.photos[this.index];
    if (!this.shareSlug || !photo?.visible) return;
    const url = new URL(
      albumPhotoPath(this.shareSlug, photo.id),
      location.origin,
    ).href;
    this.clearCopyNotice();
    try {
      if (!navigator.clipboard?.writeText)
        throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(url);
      if (!this.open || this.photos[this.index]?.id !== photo.id) return;
      this.copyStatus = 'Enlace copiado.';
      this.copyTimer = setTimeout(() => this.clearCopyNotice(), 2200);
      this.requestUpdate();
    } catch {
      if (!this.open || this.photos[this.index]?.id !== photo.id) return;
      this.copyStatus = 'Selecciona y copia este enlace.';
      this.copyFallback = url;
      this.requestUpdate();
      await this.updateComplete;
      this.renderRoot
        .querySelector<HTMLInputElement>('.share-notice input')
        ?.focus({ preventScroll: true });
    }
  };

  private readonly close = () => {
    this.resetZoom();
    this.open = false;
    this.dispatchEvent(new CustomEvent('viewer-close'));
  };
}

customElements.define('photo-viewer', PhotoViewer);
