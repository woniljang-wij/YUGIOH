// Static no-undef check: lists identifiers that are referenced but never declared/imported.
const fs = require('fs');
const path = require('path');
const parser = require('@babel/parser');
const traverse = require('@babel/traverse').default;

const KNOWN_GLOBALS = new Set([
  'window', 'document', 'console', 'navigator', 'localStorage', 'sessionStorage', 'fetch', 'Promise',
  'Math', 'Number', 'String', 'Boolean', 'Array', 'Object', 'Set', 'Map', 'WeakMap', 'WeakSet', 'JSON',
  'Date', 'Error', 'URL', 'URLSearchParams', 'Image', 'Audio', 'HTMLElement', 'Element', 'Node',
  'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'requestAnimationFrame',
  'cancelAnimationFrame', 'performance', 'undefined', 'NaN', 'Infinity', 'parseInt', 'parseFloat',
  'isNaN', 'isFinite', 'Symbol', 'Infinity', 'AbortController', 'TextDecoder', 'TextEncoder',
  'Uint8Array', 'Float32Array', 'WebSocket', 'ResizeObserver', 'MutationObserver', 'IntersectionObserver',
  'getComputedStyle', 'CustomEvent', 'Event', 'KeyboardEvent', 'PointerEvent', 'MouseEvent', 'Blob',
  'FileReader', 'FormData', 'Intl', 'globalThis', 'structuredClone', 'queueMicrotask', 'alert',
  'confirm', 'prompt', 'location', 'history', 'screen', 'matchMedia', 'devicePixelRatio', 'process',
  'Reflect', 'Proxy', 'RegExp', 'BigInt', 'encodeURIComponent', 'decodeURIComponent', 'OffscreenCanvas',
  'ImageData', 'DOMRect', 'DOMParser', 'XMLSerializer', 'SVGElement', 'HTMLCanvasElement',
  'createImageBitmap', 'AudioContext', 'Path2D', 'btoa', 'atob', 'crypto', 'self', 'Worker',
  'TypeError', 'RangeError', 'DataView', 'ArrayBuffer', 'Int32Array', 'Uint32Array', 'Uint16Array',
  'Float64Array', 'Int8Array', 'Int16Array', 'Uint8ClampedArray', 'eval', 'DOMMatrix', 'DOMPoint'
]);

function expandTargets(targets) {
  const files = [];
  for (const target of targets) {
    const stat = fs.statSync(target);
    if (stat.isDirectory()) {
      for (const entry of fs.readdirSync(target)) {
        files.push(...expandTargets([path.join(target, entry)]));
      }
    } else if (/\.(jsx?|mjs)$/.test(target) && !/\.test\.js$/.test(target)) {
      files.push(target);
    }
  }
  return files;
}

let failed = false;
for (const file of expandTargets(process.argv.slice(2))) {
  const code = fs.readFileSync(file, 'utf8');
  const ast = parser.parse(code, {
    sourceType: 'module',
    plugins: ['jsx'],
    errorRecovery: false
  });
  const missing = new Map();
  traverse(ast, {
    Program(programPath) {
      const globals = programPath.scope.globals || {};
      Object.keys(globals).forEach((name) => {
        if (!KNOWN_GLOBALS.has(name)) {
          missing.set(name, globals[name].loc?.start?.line || 0);
        }
      });
    }
  });
  if (missing.size) {
    failed = true;
    console.log(`UNDEFINED in ${path.basename(file)}:`);
    [...missing.entries()].forEach(([n, line]) => console.log(`  ${n} (line ${line})`));
  } else {
    console.log(`OK ${path.basename(file)}`);
  }
}
process.exit(failed ? 1 : 0);
