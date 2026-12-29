// Draws the application icon and the logo of the README. Run with `npm run icon`; electron-builder turns the icon
// into an .icns. The icon is the project's own mark (docs/images/icon.svg), finished like the wordmark.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { app, BrowserWindow } from 'electron';

const root = join(import.meta.dirname, '..');
const read = (path) => readFileSync(join(root, path), 'utf8');

const wordmark = read('src/renderer/assets/wordmark.svg');
const mark = /<path [^>]*\/>/.exec(read('docs/images/icon.svg'))?.[0].replace(/fill:#[0-9a-f]{6}/i, 'fill:#f0479e');

// macOS icons sit on a rounded square that leaves a margin inside the canvas. Sizes are in icon pixels.
const icon = `
<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>
    <filter id="bevel" x="-3%" y="-8%" width="106%" height="116%" color-interpolation-filters="sRGB">
      <feOffset in="SourceAlpha" dy="4" result="lowered"/>
      <feComposite in="SourceAlpha" in2="lowered" operator="out" result="topEdge"/>
      <feFlood flood-color="#fff" flood-opacity="0.4"/>
      <feComposite in2="topEdge" operator="in" result="light"/>
      <feOffset in="SourceAlpha" dy="-4" result="raised"/>
      <feComposite in="SourceAlpha" in2="raised" operator="out" result="bottomEdge"/>
      <feFlood flood-color="#6d0a3c" flood-opacity="0.3"/>
      <feComposite in2="bottomEdge" operator="in" result="shade"/>
      <feMerge>
        <feMergeNode in="SourceGraphic"/>
        <feMergeNode in="light"/>
        <feMergeNode in="shade"/>
      </feMerge>
    </filter>
  </defs>
  <rect x="100" y="100" width="824" height="824" rx="186" fill="#161617"/>
  <rect x="101.5" y="101.5" width="821" height="821" rx="184.5" fill="none" stroke="#fff" stroke-opacity="0.09" stroke-width="3"/>
  <g filter="url(#bevel)"><g transform="translate(212 212) scale(12)">${mark}</g></g>
</svg>`;

/** Drawing on a canvas gives exact pixels, whatever the screen's size and density. */
async function draw(window, svg, width, height, path) {
  const dataUrl = await window.webContents.executeJavaScript(`
    new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => {
        const canvas = document.querySelector('canvas');
        canvas.width = ${width};
        canvas.height = ${height};
        canvas.getContext('2d').drawImage(image, 0, 0, ${width}, ${height});
        resolve(canvas.toDataURL('image/png'));
      };
      image.onerror = () => reject(new Error('The image could not be drawn.'));
      image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(${JSON.stringify(svg)});
    })
  `);
  writeFileSync(join(root, path), Buffer.from(dataUrl.split(',')[1], 'base64'));
}

async function drawAll() {
  if (!mark) {
    throw new Error('No path found in docs/images/icon.svg.');
  }
  const window = new BrowserWindow({ show: false });
  await window.loadURL('data:text/html,<canvas></canvas>');
  mkdirSync(join(root, 'build'), { recursive: true });
  await draw(window, icon, 1024, 1024, 'build/icon.png');
  // Twice the size it is shown at, so that it stays sharp.
  const sized = wordmark.replace('<svg ', '<svg width="920" height="180" ');
  await draw(window, sized, 920, 180, 'docs/images/streamline.png');
}

// Not a top-level await: Electron only becomes ready after this module has loaded.
app
  .whenReady()
  .then(drawAll)
  .then(() => app.quit())
  .catch((error) => {
    console.error(error);
    app.exit(1);
  });
