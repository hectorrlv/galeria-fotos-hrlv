/** Admin and public pages must not share a document: Google may instrument
 * history changes on its own, before any SPA route callbacks. */
export const isAdminPath = (pathname: string): boolean =>
  /^\/admin(?:\/|$)/i.test(pathname);

export function installAdminNavigationBoundary() {
  window.addEventListener(
    'click',
    event => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey
      ) {
        return;
      }

      const link = event
        .composedPath()
        .find(node => node instanceof HTMLAnchorElement);
      if (
        !link?.hasAttribute('href') ||
        link.hasAttribute('download') ||
        (link.target && link.target.toLowerCase() !== '_self')
      ) {
        return;
      }

      if (
        link.origin !== location.origin ||
        isAdminPath(link.pathname) === isAdminPath(location.pathname)
      ) {
        return;
      }

      // The capture listener runs before Lit Router's bubble listener and the
      // browser performs a normal document navigation without pushState.
      event.stopImmediatePropagation();
    },
    { capture: true },
  );
}
