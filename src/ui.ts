import html from '../public/index.html';
import css from '../public/styles.css';
import javascript from 'ui-app-source';

// Bundle the small frontend as Text modules instead of using the Static Assets
// router, which does not forward the runtime's ctx.access to the user Worker.
export const uiAssets = {
  '/': { content: html, contentType: 'text/html; charset=utf-8' },
  '/styles.css': { content: css, contentType: 'text/css; charset=utf-8' },
  '/app.js': { content: javascript, contentType: 'text/javascript; charset=utf-8' },
};
