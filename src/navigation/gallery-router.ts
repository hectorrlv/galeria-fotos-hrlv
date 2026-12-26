import { Routes } from '@lit-labs/router';
import type { RouteConfig } from '@lit-labs/router';
import type { LitElement } from 'lit';
import { galleryRouteKey } from './routes.js';

const entryKey = 'galleryScrollEntry';

/** Keep scroll positions per history entry, not per URL (a trip may be visited twice). */
export class GalleryRouter extends Routes {
  private entryId = '';
  private activeRoute = '';
  private readonly positions = new Map<string, number>();
  private restoration?: ResizeObserver;
  private navigation = 0;
  private originalRestoration: ScrollRestoration = 'auto';

  constructor(
    private readonly host: LitElement,
    routes: RouteConfig[],
  ) {
    super(host, routes);
  }

  hostConnected() {
    super.hostConnected();
    this.originalRestoration = history.scrollRestoration;
    history.scrollRestoration = 'manual';
    this.entryId = this.ensureEntry();
    this.activeRoute = galleryRouteKey(location);
    window.addEventListener('click', this.onClick);
    window.addEventListener('popstate', this.onPopState);
    window.addEventListener('wheel', this.cancelRestore, { passive: true });
    window.addEventListener('touchstart', this.cancelRestore, {
      passive: true,
    });
    window.addEventListener('keydown', this.cancelRestore);
    void this.goto(location.pathname);
  }

  hostDisconnected() {
    ++this.navigation;
    this.cancelRestore();
    window.removeEventListener('click', this.onClick);
    window.removeEventListener('popstate', this.onPopState);
    window.removeEventListener('wheel', this.cancelRestore);
    window.removeEventListener('touchstart', this.cancelRestore);
    window.removeEventListener('keydown', this.cancelRestore);
    history.scrollRestoration = this.originalRestoration;
    super.hostDisconnected();
  }

  private ensureEntry(): string {
    const id = history.state?.[entryKey];
    if (typeof id === 'string') return id;
    const created = crypto.randomUUID();
    history.replaceState({ ...history.state, [entryKey]: created }, '');
    return created;
  }

  private remember() {
    this.positions.set(this.entryId, window.scrollY);
  }

  private readonly cancelRestore = () => {
    this.restoration?.disconnect();
    this.restoration = undefined;
  };

  private readonly onClick = (event: MouseEvent) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    const anchor = event
      .composedPath()
      .find(
        (target): target is HTMLAnchorElement =>
          target instanceof HTMLAnchorElement,
      );
    if (
      !anchor ||
      anchor.target ||
      anchor.hasAttribute('download') ||
      anchor.rel === 'external'
    )
      return;
    const url = new URL(anchor.href);
    if (url.origin !== location.origin) return;
    // Same-document place anchors are handled by the album (Shadow DOM).
    // Cross-page section links still use the router and preserve catalog history.
    if (
      url.hash &&
      url.pathname === location.pathname &&
      url.search === location.search
    )
      return;
    if (url.href === location.href) {
      event.preventDefault();
      return;
    }
    event.preventDefault();
    this.remember();
    this.entryId = crypto.randomUUID();
    history.pushState({ [entryKey]: this.entryId }, '', url.href);
    this.activeRoute = galleryRouteKey(location);
    void this.navigate(0);
  };

  private readonly onPopState = () => {
    this.remember();
    this.entryId = this.ensureEntry();
    const route = galleryRouteKey(location);
    if (route === this.activeRoute && location.pathname.startsWith('/album/')) {
      // Viewer/section state changed, but the mounted album and its scroll
      // position belong to the same underlying page.
      this.cancelRestore();
      return;
    }
    this.activeRoute = route;
    void this.navigate(this.positions.get(this.entryId) ?? 0);
  };

  private async navigate(position: number) {
    const navigation = ++this.navigation;
    this.cancelRestore();
    // Reset immediately, including when the next route reuses an album element.
    window.scrollTo(0, 0);
    await this.goto(location.pathname);
    await this.host.updateComplete;
    if (navigation !== this.navigation || !this.host.isConnected) return;
    this.host.renderRoot.querySelector('details')?.removeAttribute('open');

    if (!position) return;
    const restore = () => {
      if (navigation !== this.navigation) return;
      window.scrollTo(0, position);
      if (Math.abs(window.scrollY - position) <= 1) this.cancelRestore();
    };
    // On history navigation a loading placeholder may initially be too short.
    // Watch the actual content until the gallery data has made room for the saved position.
    const main = this.host.renderRoot.querySelector('main');
    if (main) {
      this.restoration = new ResizeObserver(restore);
      this.restoration.observe(main);
    }
    restore();
  }
}
