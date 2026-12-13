import { environment } from '../environments/environment';

/**
 * Debug-Ausgabe auf der Konsole.
 * Gibt nur etwas aus, wenn in der environment `debug: true` gesetzt ist.
 * Fehler weiterhin mit console.error / console.warn ausgeben – die sollen immer sichtbar sein.
 */
export function debugLog(...args: unknown[]): void {
  if (environment.debug) {
    console.log(...args);
  }
}
