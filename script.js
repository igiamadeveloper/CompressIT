'use strict';
const TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const MAX_PIXELS = 40e6; // very large canvases fail or come out blank in some browsers
const $ = id => document.getElementById(id);
const items = [];
let busy = false;

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  return bytes < 1048576 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1048576).toFixed(2)} MB`;
}

// Some systems report an empty MIME type, so fall back to the extension.
function detectType(file) {
  if (file.type) return TYPES[file.type] ? file.type : null;
  const ext = file.name.split('.').pop().toLowerCase();
  return { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[ext] || null;
}

function element(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function addFiles(files) {
  if (busy) return;
  const rejected = [];
  for (const file of files) {
    const type = detectType(file);
    if (!type || !file.size) rejected.push(file.name);
    else items.push({ file, type, url: URL.createObjectURL(file) });
  }
  render();
  if (rejected.length) setStatus(`Skipped (unsupported or empty): ${rejected.join(', ')}`, true);
}

function discardResult(item) {
  if (item.result?.url) URL.revokeObjectURL(item.result.url);
  delete item.result;
  delete item.error;
}

function removeItem(item) {
  discardResult(item);
  URL.revokeObjectURL(item.url);
  items.splice(items.indexOf(item), 1);
  render();
}

function setStatus(message, isError = false) {
  $('status').textContent = message;
  $('status').className = isError ? 'error' : '';
}

function preview(url, caption) {
  return element('figure', {}, element('img', { src: url, alt: caption }), element('figcaption', { textContent: caption }));
}

function downloadLink(url, name, label) {
  return element('a', { className: 'btn primary', href: url, download: name, textContent: label });
}

function renderItem(item) {
  const { file, result, error } = item;
  const remove = element('button', { className: 'btn', textContent: 'Remove', disabled: busy, onclick: () => removeItem(item) });
  remove.setAttribute('aria-label', `Remove ${file.name}`);
  const row = element('li', { className: 'item' },
    element('div', { className: 'head' },
      element('div', {}, element('strong', { textContent: file.name }), element('div', { className: 'meta', textContent: formatSize(file.size) })),
      remove));
  const compare = element('div', { className: 'compare' }, preview(item.url, `Original, ${formatSize(file.size)}`));
  row.append(compare);
  if (error) row.append(element('p', { className: 'error', textContent: error }));
  if (!result) return row;

  const label = TYPES[result.type].toUpperCase().replace('JPG', 'JPEG');
  compare.append(preview(result.url, `Output, ${formatSize(result.size)}`));
  if (result.size < file.size) {
    const saved = (100 * (1 - result.size / file.size)).toFixed(1);
    const base = file.name.replace(/\.[^.]+$/, '');
    row.append(element('p', { textContent: `${saved}% saved. ${formatSize(file.size)} to ${formatSize(result.size)}, ${label}.` }),
      downloadLink(result.url, `${base}-compressed.${TYPES[result.type]}`, 'Download'));
  } else {
    row.append(element('p', { className: 'error', textContent: `Not compressed: the ${label} output (${formatSize(result.size)}) is not smaller than your original. Keep the original, or try lower quality or another format.` }),
      downloadLink(item.url, file.name, 'Download original'));
  }
  return row;
}

function render() {
  $('list').replaceChildren(...items.map(renderItem));
  for (const id of ['input', 'quality', 'format', 'background']) $(id).disabled = busy;
  $('compress').disabled = $('clear').disabled = busy || !items.length;
  if (!busy) setStatus(items.length ? `${items.length} image(s) ready.` : 'No images selected yet.');
}

async function encode(item, settings) {
  const type = settings.format === 'original' ? item.type : settings.format;
  let bitmap;
  try {
    bitmap = await createImageBitmap(item.file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('This file could not be read as an image. It may be damaged.');
  }
  const canvas = document.createElement('canvas');
  try {
    if (bitmap.width * bitmap.height > MAX_PIXELS) throw new Error('This image is over 40 megapixels, too large to process safely here.');
    canvas.width = bitmap.width; // same dimensions: no upscaling, aspect ratio kept
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Your browser could not create a canvas.');
    if (type === 'image/jpeg') { // JPEG has no alpha channel
      context.fillStyle = settings.background;
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    context.drawImage(bitmap, 0, 0);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, type, settings.quality));
    // Browsers that lack an encoder silently return PNG instead.
    if (!blob || blob.type !== type) throw new Error('Your browser could not create this format. Try JPEG.');
    return { type, size: blob.size, url: URL.createObjectURL(blob) };
  } finally {
    bitmap.close();
    canvas.width = canvas.height = 0; // free canvas memory
  }
}

async function compressAll() {
  const settings = { format: $('format').value, quality: $('quality').value / 100, background: $('background').value };
  busy = true;
  items.forEach(discardResult);
  render();
  $('progress').hidden = false;
  $('progress').max = items.length;
  for (const [index, item] of items.entries()) {
    $('progress').value = index + 1;
    setStatus(`Compressing ${index + 1} of ${items.length}: ${item.file.name}`);
    try { item.result = await encode(item, settings); }
    catch (error) { item.error = error.message; }
  }
  busy = false;
  $('progress').hidden = true;
  render();
  const failed = items.filter(item => item.error).length;
  setStatus(`Done. ${items.length - failed} processed, ${failed} failed.`, failed > 0);
}

$('input').addEventListener('change', event => { addFiles(event.target.files); event.target.value = ''; });
$('compress').addEventListener('click', compressAll);
$('clear').addEventListener('click', () => { while (items.length) removeItem(items[0]); });
// Old results no longer match once a setting changes.
for (const id of ['quality', 'format', 'background']) $(id).addEventListener('input', () => {
  $('qualityOut').textContent = `${$('quality').value}%`;
  if (items.some(item => item.result || item.error)) { items.forEach(discardResult); render(); }
});
// Handle drops page-wide so a missed drop doesn't navigate away to the file.
for (const name of ['dragover', 'drop']) window.addEventListener(name, event => {
  event.preventDefault();
  $('drop').classList.toggle('over', name === 'dragover' && $('drop').contains(event.target));
  if (name === 'drop') addFiles(event.dataTransfer.files);
});