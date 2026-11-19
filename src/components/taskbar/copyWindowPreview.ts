const properties = [
  'display', 'position', 'inset', 'z-index', 'box-sizing', 'width', 'height', 'min-width', 'min-height',
  'max-width', 'max-height', 'overflow', 'overflow-wrap', 'white-space', 'padding', 'margin', 'border',
  'border-radius', 'box-shadow', 'background-color', 'background-image', 'color', 'font', 'font-weight',
  'font-size', 'font-family', 'line-height', 'text-align', 'text-decoration', 'letter-spacing', 'opacity',
  'transform', 'transform-origin', 'flex', 'flex-direction', 'flex-wrap', 'gap', 'align-items',
  'justify-content', 'align-content', 'align-self', 'justify-items', 'justify-self', 'grid-template-columns',
  'grid-template-rows', 'grid-auto-flow', 'grid-column', 'grid-row', 'object-fit', 'object-position',
  'list-style-type', 'visibility', 'vertical-align', 'aspect-ratio',
];

const htmlTags = new Set([
  'article', 'aside', 'b', 'br', 'caption', 'dd', 'div', 'dl', 'dt', 'em', 'figcaption', 'figure', 'footer',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr', 'i', 'label', 'li', 'main', 'nav', 'ol',
  'output', 'p', 'pre', 'section', 'small', 'span', 'strong', 'table', 'tbody', 'td', 'th', 'thead', 'tr', 'ul',
]);
const svgTags = new Set(['svg', 'g', 'path', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'rect', 'text', 'tspan']);
const svgAttributes = ['viewBox', 'width', 'height', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'd',
  'points', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'fill-opacity', 'stroke-opacity',
  'fill-rule', 'clip-rule', 'transform', 'opacity', 'text-anchor'];
const omitted = new Set(['script', 'style', 'link', 'template', 'meta', 'noscript', 'source', 'track']);

function paintFrame(source: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement): HTMLCanvasElement | HTMLSpanElement {
  const width = source instanceof HTMLVideoElement ? source.videoWidth
    : source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const height = source instanceof HTMLVideoElement ? source.videoHeight
    : source instanceof HTMLImageElement ? source.naturalHeight : source.height;
  if (width && height) {
    const size = Math.min(1, 280 / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * size));
    canvas.height = Math.max(1, Math.round(height * size));
    try {
      const context = canvas.getContext('2d');
      if (context) {
        context.drawImage(source, 0, 0, canvas.width, canvas.height);
        return canvas;
      }
    } catch {
      // The media can change or become unavailable during capture.
    }
  }
  return document.createElement('span');
}

export function copyWindowPreview(source: HTMLElement) {
  let remaining = 400;
  const scrollPositions: { target: Element; top: number; left: number }[] = [];
  function copy(node: Node): Node | null {
    if (remaining-- <= 0) return null;
    if (node.nodeType === Node.TEXT_NODE) return document.createTextNode(node.textContent?.slice(0, 1600) ?? '');
    if (!(node instanceof HTMLElement || node instanceof SVGElement)) return null;
    const name = node.localName;
    if (omitted.has(name) || node.hasAttribute('hidden') || node.hasAttribute('data-preview-exclude')) return null;
    const styles = getComputedStyle(node);
    if (styles.display === 'none' || styles.visibility === 'hidden') return null;

    let result: HTMLElement | SVGElement;
    let leaves = false;
    if (node instanceof HTMLImageElement || node instanceof HTMLVideoElement || node instanceof HTMLCanvasElement) {
      result = paintFrame(node);
      leaves = true;
    } else if (node instanceof SVGElement) {
      if (!svgTags.has(name)) return null;
      result = document.createElementNS('http://www.w3.org/2000/svg', name);
      for (const attribute of svgAttributes) {
        const value = node.getAttribute(attribute);
        if (value && !value.toLowerCase().includes('url(')) result.setAttribute(attribute, value);
      }
    } else {
      const embedded = name === 'iframe' || name === 'webview' || name === 'object' || name === 'embed';
      result = document.createElement(htmlTags.has(name) ? name : 'div');
      if (node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement || node instanceof HTMLSelectElement) {
        result.textContent = node instanceof HTMLInputElement ? (node.type === 'password' ? '••••••' : node.placeholder) : '';
        leaves = true;
      } else if (embedded) {
        result.textContent = 'Embedded content';
        leaves = true;
      }
    }
    for (const property of properties) {
      const value = styles.getPropertyValue(property);
      if (!value || /url\(/i.test(value)) continue;
      if (property === 'background-image' && value !== 'none' && !/^(repeating-)?(linear|radial|conic)-gradient\(/i.test(value)) continue;
      result.style.setProperty(property, value);
    }
    if (node instanceof SVGElement) {
      for (const property of ['fill', 'stroke', 'stroke-width']) {
        const value = styles.getPropertyValue(property);
        if (value && !value.toLowerCase().includes('url(')) result.style.setProperty(property, value);
      }
    }
    if (!leaves) {
      for (const child of node.childNodes) {
        if (remaining <= 0) break;
        const element = copy(child);
        if (element) result.append(element);
      }
    }
    if (node.scrollTop || node.scrollLeft) scrollPositions.push({ target: result, top: node.scrollTop, left: node.scrollLeft });
    return result;
  }
  const snapshot = copy(source);
  if (!(snapshot instanceof HTMLElement)) return null;
  return { snapshot, scrollPositions };
}
