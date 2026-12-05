import assert from 'node:assert/strict';
import test from 'node:test';
import {
  drawCardAttributeOrb,
  drawCardSubtypeIcon,
  redrawCardFaceCanvases
} from './cardFrameRenderer.js';

function createGradientStub() {
  return { addColorStop() {} };
}

function createCanvasStub(size = 24) {
  const drawnTexts = [];
  let pathCommands = 0;
  const context = {
    clearRect() {},
    save() {},
    restore() {},
    beginPath() {
      pathCommands += 1;
    },
    closePath() {
      pathCommands += 1;
    },
    arc() {
      pathCommands += 1;
    },
    ellipse() {
      pathCommands += 1;
    },
    moveTo() {
      pathCommands += 1;
    },
    lineTo() {
      pathCommands += 1;
    },
    quadraticCurveTo() {
      pathCommands += 1;
    },
    bezierCurveTo() {
      pathCommands += 1;
    },
    clip() {},
    fillRect() {},
    fill() {},
    stroke() {},
    translate() {},
    rotate() {},
    scale() {},
    setTransform() {},
    createLinearGradient: createGradientStub,
    createRadialGradient: createGradientStub,
    strokeText(text) {
      drawnTexts.push(text);
    },
    fillText(text) {
      drawnTexts.push(text);
    }
  };
  return {
    drawnTexts,
    getPathCommands: () => pathCommands,
    canvas: {
      dataset: {},
      clientWidth: size,
      clientHeight: size,
      width: 0,
      height: 0,
      getBoundingClientRect: () => ({ width: size, height: size }),
      getContext: (kind) => (kind === '2d' ? context : null)
    }
  };
}

test('drawCardAttributeOrb renders all 9 official orbs using Kanji-only labels', () => {
  const previousWindow = globalThis.window;
  globalThis.window = { devicePixelRatio: 2 };
  try {
    const expected = {
      WIND: '風',
      FIRE: '炎',
      DARK: '闇',
      EARTH: '地',
      WATER: '水',
      LIGHT: '光',
      DIVINE: '神',
      SPELL: '魔',
      TRAP: '罠'
    };

    for (const [key, kanji] of Object.entries(expected)) {
      const { canvas, drawnTexts } = createCanvasStub(24);
      drawCardAttributeOrb(canvas, key);
      assert.equal(canvas.dataset.cardOrb, key);
      assert.equal(canvas.width, 96);
      assert.equal(canvas.height, 96);
      assert.ok(drawnTexts.includes(kanji));
      assert.equal(drawnTexts.every((text) => text === kanji), true);
    }

    assert.throws(() => drawCardAttributeOrb(createCanvasStub().canvas, 'UNKNOWN'));
  } finally {
    globalThis.window = previousWindow;
  }
});

test('drawCardSubtypeIcon renders all 6 Spell/Trap subtype emblems onto canvas', () => {
  const previousWindow = globalThis.window;
  globalThis.window = { devicePixelRatio: 2 };
  try {
    for (const subtype of ['equip', 'field', 'quickplay', 'ritual', 'continuous', 'counter']) {
      const { canvas, getPathCommands } = createCanvasStub(20);
      drawCardSubtypeIcon(canvas, subtype);
      assert.equal(canvas.dataset.cardSubtypeIcon, subtype);
      assert.equal(canvas.width, 80);
      assert.equal(canvas.height, 80);
      assert.ok(getPathCommands() > 5);
    }

    assert.throws(() => drawCardSubtypeIcon(createCanvasStub().canvas, 'normal'));
  } finally {
    globalThis.window = previousWindow;
  }
});

test('redrawCardFaceCanvases re-renders data-card-orb and data-card-subtype-icon canvases', () => {
  const previousWindow = globalThis.window;
  globalThis.window = { devicePixelRatio: 1 };
  try {
    const { canvas: orbCanvas, drawnTexts } = createCanvasStub(32);
    orbCanvas.dataset.cardOrb = 'SPELL';
    const { canvas: subtypeCanvas, getPathCommands } = createCanvasStub(22);
    subtypeCanvas.dataset.cardSubtypeIcon = 'ritual';
    const root = {
      querySelectorAll(selector) {
        if (selector === '[data-card-orb]') return [orbCanvas];
        if (selector === '[data-card-subtype-icon]') return [subtypeCanvas];
        return [];
      }
    };
    redrawCardFaceCanvases(root);
    assert.equal(orbCanvas.width, 128);
    assert.ok(drawnTexts.includes('魔'));
    assert.equal(subtypeCanvas.width, 88);
    assert.ok(getPathCommands() > 5);
  } finally {
    globalThis.window = previousWindow;
  }
});
