import { afterEach } from 'vitest';

// The Worker integration runs in Node so esbuild and Miniflare keep Node's
// typed arrays. Install only the DOM globals needed by the rendered dashboard.
if (typeof window === 'undefined') {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost' });
  for (const name of [
    'window',
    'document',
    'navigator',
    'HTMLElement',
    'HTMLDialogElement',
    'Node',
    'Event',
    'MouseEvent',
    'HashChangeEvent',
    'FormData',
    'location',
    'MutationObserver',
  ] as const) {
    Object.defineProperty(globalThis, name, {
      value: dom.window[name],
      configurable: true,
      writable: true,
    });
  }
  afterEach(() => {
    dom.window.location.hash = '';
  });
}
const { cleanup } = await import('@testing-library/react');
afterEach(cleanup);
// jsdom does not implement native dialog methods.
HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};
HTMLDialogElement.prototype.close = function () {
  this.open = false;
};
