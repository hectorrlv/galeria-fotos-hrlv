import { LitElement, css, html, nothing } from 'lit';
import { firebaseConfig } from '../firebase/config.js';
import { isAdminPath } from '../navigation/admin-boundary.js';
import { albumPath } from '../navigation/routes.js';

type MeasurementChoice = 'granted' | 'denied';
type AnalyticsWindow = Window & {
  dataLayer?: unknown[];
};

const preferenceKey = 'galeria-hrlv:measurement-v1';
const measurementId = firebaseConfig.measurementId;
const supported =
  location.hostname === 'galeria.hectorrlove.com' &&
  typeof measurementId === 'string' &&
  /^G-[A-Z0-9]+$/.test(measurementId);

const readChoice = (): MeasurementChoice | null => {
  try {
    const value = localStorage.getItem(preferenceKey);
    return value === 'granted' || value === 'denied' ? value : null;
  } catch {
    return null;
  }
};

const adsDenied = {
  ad_storage: 'denied',
  ad_user_data: 'denied',
  ad_personalization: 'denied',
};

export const measurementEnabledEvent = 'gallery-measurement-enabled';
type SendMeasurement = (...args: unknown[]) => void;
let sendMeasurement: SendMeasurement | undefined;
let tagLoaded = false;

// Accept only published album slugs from the current public route.
export function trackAlbumOpen(slug: string): boolean {
  const path = albumPath(slug);
  if (
    !supported ||
    location.protocol !== 'https:' ||
    !measurementId ||
    !sendMeasurement ||
    Reflect.get(window, `ga-disable-${measurementId}`) !== false ||
    readChoice() === 'denied' ||
    location.pathname !== path
  ) {
    return false;
  }

  sendMeasurement('event', 'album_open', {
    send_to: measurementId,
    album_slug: slug,
    page_location: location.origin + path,
  });
  return true;
}

function activateMeasurement(id: string) {
  if (tagLoaded) return;
  tagLoaded = true;

  const host = window as AnalyticsWindow;
  Reflect.set(host, `ga-disable-${id}`, false);
  const queue = (host.dataLayer ??= []);

  const gtag: (...args: unknown[]) => void = function () {
    // Follow Google's command queue format.
    // eslint-disable-next-line prefer-rest-params
    queue.push(arguments);
  };

  sendMeasurement = gtag;

  const referrer = document.referrer ? new URL(document.referrer) : null;
  const isAdminReferrer =
    referrer?.origin === location.origin && isAdminPath(referrer.pathname);

  gtag('consent', 'default', { ...adsDenied, analytics_storage: 'granted' });
  gtag('js', new Date());
  gtag('config', id, {
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    cookie_domain: 'none',
    page_location: location.origin + location.pathname,
    ...(isAdminReferrer ? { page_referrer: referrer.origin + '/' } : {}),
  });

  const script = document.createElement('script');
  script.async = true;
  const url = new URL('https://www.googletagmanager.com/gtag/js');
  url.searchParams.set('id', id);
  script.src = url.href;
  script.referrerPolicy = 'no-referrer';
  document.head.append(script);
}

export class GalleryMeasurement extends LitElement {
  static styles = css`
    :host {
      display: block;
      color: var(--color-text-muted);
    }

    section {
      position: fixed;
      z-index: 30;
      inset-inline: 1rem;
      bottom: max(1rem, env(safe-area-inset-bottom));
      box-sizing: border-box;
      width: min(30rem, calc(100% - 2rem));
      margin-inline-start: auto;
      padding: 0.85rem 1rem;
      color: var(--color-text);
      background: var(--color-surface);
      border: 1px solid var(--color-border);
      border-radius: 0.4rem;
      box-shadow: 0 0.4rem 1.4rem #0006;
    }

    p {
      max-width: 34rem;
      margin: 0.5rem 0 0.75rem;
      line-height: 1.5;
    }

    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }

    button {
      padding: 0.55rem 0.8rem;
      color: inherit;
      background: transparent;
      border: 1px solid currentColor;
      border-radius: 0.25rem;
      font: inherit;
      cursor: pointer;
    }

    button:focus-visible {
      outline: 2px solid var(--color-accent);
      outline-offset: 0.18rem;
    }
  `;

  private choice = readChoice();
  private editing = false;

  private get canMeasure() {
    return supported && !isAdminPath(location.pathname);
  }

  connectedCallback() {
    super.connectedCallback();
    if (this.canMeasure && this.choice === 'granted' && measurementId) {
      activateMeasurement(measurementId);
      window.dispatchEvent(new Event(measurementEnabledEvent));
    }
  }

  private choose(choice: MeasurementChoice) {
    if (!this.canMeasure || !measurementId) return;
    this.choice = choice;
    this.editing = false;
    let persisted = false;
    try {
      localStorage.setItem(preferenceKey, choice);
      persisted = true;
    } catch {
      // This preference will last only until the page is reloaded.
    }

    if (choice === 'granted') {
      activateMeasurement(measurementId);
      Reflect.set(window, `ga-disable-${measurementId}`, false);
      window.dispatchEvent(new Event(measurementEnabledEvent));
    } else if (tagLoaded) {
      Reflect.set(window, `ga-disable-${measurementId}`, true);
      if (persisted) location.reload();
    }

    this.requestUpdate();
  }

  private openPreferences() {
    this.editing = true;
    this.requestUpdate();
  }

  render() {
    if (!this.canMeasure) return nothing;

    if (!this.editing && this.choice !== null) {
      return html`
        <button type="button" @click=${this.openPreferences}>
          Preferencias de medición
        </button>
      `;
    }

    return html`
      <section aria-label="Medición de visitas">
        <p>
          Si aceptas, usamos Google Analytics para medir visitas. Puedes cambiar
          esta decisión en cualquier momento.
        </p>
        <div class="actions">
          <button type="button" @click=${() => this.choose('denied')}>
            No permitir medición
          </button>
          <button type="button" @click=${() => this.choose('granted')}>
            Aceptar medición
          </button>
        </div>
      </section>
    `;
  }
}

customElements.define('gallery-measurement', GalleryMeasurement);
