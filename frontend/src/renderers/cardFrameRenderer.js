const FRAME_WIDTH = 300;
  const FRAME_HEIGHT = 438;
  const palettes = {
    monster: {
      shadow: '#181808',
      dark: '#705c10',
      bronze: '#a88918',
      gold: '#d6b83a',
      bright: '#f4e58d',
      accent: '#a88918',
      accentLight: '#d6b83a',
      railTop: '#d6b83a',
      railMiddle: '#a88918',
      railBottom: '#705c10',
      header: '#201f08'
    },
    effect: {
      shadow: '#241306',
      dark: '#744018',
      bronze: '#ad6325',
      gold: '#e5a541',
      bright: '#ffe29a',
      accent: '#c47a2a',
      accentLight: '#ffd16a',
      railTop: '#e5a541',
      railMiddle: '#bb7028',
      railBottom: '#744018',
      header: '#28170b'
    },
    fusion: {
      shadow: '#100718',
      dark: '#382052',
      bronze: '#704391',
      gold: '#bd8bda',
      bright: '#f4dfff',
      accent: '#ae74e2',
      accentLight: '#f2caff',
      railTop: '#392345',
      railMiddle: '#201329',
      railBottom: '#0d0811'
    },
    spell: {
      shadow: '#0c2712',
      dark: '#16833d',
      bronze: '#25b855',
      gold: '#56e878',
      bright: '#d4ffc4',
      accent: '#33d76a',
      accentLight: '#a8ffae',
      railTop: '#7cff83',
      railMiddle: '#35cd5b',
      railBottom: '#138239',
      header: '#12672f'
    },
    trap: {
      shadow: '#180818',
      dark: '#5a185f',
      bronze: '#8b288c',
      gold: '#c54bc5',
      bright: '#efa0ed',
      accent: '#8b288c',
      accentLight: '#c54bc5',
      railTop: '#c54bc5',
      railMiddle: '#8b288c',
      railBottom: '#5a185f',
      header: '#35103a'
    },
    token: {
      shadow: '#1e2228',
      dark: '#6c747e',
      bronze: '#9fa8b3',
      gold: '#d4dbe3',
      bright: '#f5f8fc',
      accent: '#b2bac4',
      accentLight: '#eef2f7',
      railTop: '#e0e6ed',
      railMiddle: '#a9b2bc',
      railBottom: '#707883',
      header: '#2a2f36'
    }
  };

  function roundedRect(context, x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height / 2);
    context.beginPath();
    context.moveTo(x + r, y);
    context.lineTo(x + width - r, y);
    context.quadraticCurveTo(x + width, y, x + width, y + r);
    context.lineTo(x + width, y + height - r);
    context.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
    context.lineTo(x + r, y + height);
    context.quadraticCurveTo(x, y + height, x, y + height - r);
    context.lineTo(x, y + r);
    context.quadraticCurveTo(x, y, x + r, y);
    context.closePath();
  }

  function metalGradient(context, palette, x1, y1, x2, y2) {
    const gradient = context.createLinearGradient(x1, y1, x2, y2);
    gradient.addColorStop(0, palette.shadow);
    gradient.addColorStop(0.13, palette.gold);
    gradient.addColorStop(0.27, palette.bright);
    gradient.addColorStop(0.39, palette.bronze);
    gradient.addColorStop(0.55, palette.dark);
    gradient.addColorStop(0.72, palette.gold);
    gradient.addColorStop(0.86, palette.bright);
    gradient.addColorStop(1, palette.shadow);
    return gradient;
  }

  function strokePath(context, points, color, width) {
    context.beginPath();
    context.moveTo(points[0][0], points[0][1]);
    for (let index = 1; index < points.length; index += 1) {
      context.lineTo(points[index][0], points[index][1]);
    }
    context.strokeStyle = color;
    context.lineWidth = width;
    context.lineJoin = 'miter';
    context.stroke();
  }

  function drawCorner(context, palette) {
    const plate = [
      [1, 34], [1, 9], [9, 1], [37, 1], [31, 7], [25, 12],
      [21, 20], [14, 27], [8, 34]
    ];
    context.beginPath();
    context.moveTo(plate[0][0], plate[0][1]);
    plate.slice(1).forEach(function (point) {
      context.lineTo(point[0], point[1]);
    });
    context.closePath();
    context.fillStyle = metalGradient(context, palette, 0, 0, 38, 34);
    context.fill();
    context.save();
    context.shadowColor = 'rgba(0, 0, 0, 0.95)';
    context.shadowBlur = 4;
    context.shadowOffsetX = 1.5;
    context.shadowOffsetY = 2;
    context.strokeStyle = '#080807';
    context.lineWidth = 5;
    context.stroke();
    context.restore();
    context.strokeStyle = palette.bright;
    context.lineWidth = 1.2;
    context.stroke();

    strokePath(context, [[4, 30], [4, 10], [10, 4], [32, 4]], palette.gold, 1.4);
    strokePath(context, [[8, 29], [8, 12], [12, 8], [27, 8]], palette.shadow, 1.1);
    strokePath(context, [[2, 27], [2, 9], [9, 2], [27, 2]], palette.accentLight, 0.8);
    strokePath(context, [[10, 32], [16, 26], [22, 22], [29, 14]], palette.shadow, 1.4);
    strokePath(context, [[13, 25], [18, 20], [21, 14], [27, 10]], palette.accentLight, 1);
    strokePath(context, [[3, 17], [7, 17], [7, 22]], palette.bright, 1);
    strokePath(context, [[17, 3], [17, 7], [22, 7]], palette.bright, 1);

    context.beginPath();
    context.moveTo(13, 10);
    context.lineTo(18, 13);
    context.lineTo(15, 18);
    context.lineTo(10, 15);
    context.closePath();
    context.fillStyle = palette.accent;
    context.fill();
    context.strokeStyle = palette.bright;
    context.lineWidth = 1;
    context.stroke();

    context.beginPath();
    context.arc(6, 6, 1.7, 0, Math.PI * 2);
    context.fillStyle = palette.bright;
    context.fill();
    context.beginPath();
    context.arc(8, 8, 0.8, 0, Math.PI * 2);
    context.fillStyle = palette.shadow;
    context.fill();

    context.beginPath();
    context.moveTo(23, 3);
    context.lineTo(35, 3);
    context.lineTo(30, 8);
    context.lineTo(26, 10);
    context.closePath();
    context.fillStyle = 'rgba(255, 255, 255, 0.14)';
    context.fill();
    strokePath(context, [[3, 33], [8, 33], [12, 29]], 'rgba(255, 255, 255, 0.52)', 0.9);
  }

  function drawMirroredCorners(context, palette) {
    [[0, 0, 1, 1], [FRAME_WIDTH, 0, -1, 1],
      [0, FRAME_HEIGHT, 1, -1], [FRAME_WIDTH, FRAME_HEIGHT, -1, -1]]
      .forEach(function (corner) {
        context.save();
        context.translate(corner[0], corner[1]);
        context.scale(corner[2], corner[3]);
        drawCorner(context, palette);
        context.restore();
      });
  }

  function drawSideMechanism(context, palette, y) {
    [[3, 1], [FRAME_WIDTH - 3, -1]].forEach(function (side) {
      context.save();
      context.translate(side[0], y);
      context.scale(side[1], 1);
      context.beginPath();
      context.moveTo(0, -15);
      context.lineTo(6, -11);
      context.lineTo(8, -5);
      context.lineTo(6, 0);
      context.lineTo(8, 6);
      context.lineTo(6, 12);
      context.lineTo(0, 15);
      context.closePath();
      context.fillStyle = metalGradient(context, palette, 0, -14, 12, 14);
      context.fill();
      context.save();
      context.shadowColor = 'rgba(0, 0, 0, 0.95)';
      context.shadowBlur = 3;
      context.shadowOffsetY = 1.5;
      context.strokeStyle = '#080807';
      context.lineWidth = 3;
      context.stroke();
      context.restore();
      context.strokeStyle = palette.bright;
      context.lineWidth = 0.9;
      context.stroke();
      strokePath(context, [[2, -10], [5, -6], [3, -2], [6, 2], [3, 7], [2, 10]],
        palette.accentLight, 1.1);
      strokePath(context, [[1, -4], [4, -2], [2, 1], [5, 4]], palette.shadow, 1);
      context.beginPath();
      context.arc(4, -10, 1.1, 0, Math.PI * 2);
      context.fillStyle = palette.bright;
      context.fill();
      context.restore();
    });
  }

  function drawCenterEmblems(context, palette) {
    [0, FRAME_HEIGHT].forEach(function (y, index) {
      context.save();
      context.translate(FRAME_WIDTH / 2, y);
      context.beginPath();
      context.moveTo(0, index === 0 ? 2 : -2);
      context.lineTo(10, index === 0 ? 12 : -12);
      context.lineTo(0, index === 0 ? 21 : -21);
      context.lineTo(-10, index === 0 ? 12 : -12);
      context.closePath();
      context.fillStyle = metalGradient(context, palette, -10, 0, 10, 0);
      context.fill();
      context.save();
      context.shadowColor = 'rgba(0, 0, 0, 0.9)';
      context.shadowBlur = 3;
      context.shadowOffsetY = index === 0 ? 2 : -2;
      context.strokeStyle = '#080807';
      context.lineWidth = 3;
      context.stroke();
      context.restore();
      context.strokeStyle = palette.bright;
      context.lineWidth = 0.8;
      context.stroke();
      context.restore();
    });
  }

  function drawBevelHighlights(context, palette) {
    strokePath(context, [[13, 6], [FRAME_WIDTH - 13, 6]], 'rgba(255, 255, 255, 0.62)', 0.8);
    strokePath(context, [[6, 16], [6, FRAME_HEIGHT - 16]], 'rgba(255, 255, 255, 0.48)', 0.8);
    strokePath(context, [[14, 12], [FRAME_WIDTH - 14, 12]], palette.gold, 0.7);
    strokePath(
      context,
      [[FRAME_WIDTH - 7, 18], [FRAME_WIDTH - 7, FRAME_HEIGHT - 18]],
      'rgba(0, 0, 0, 0.9)',
      1.4
    );
    strokePath(
      context,
      [[18, FRAME_HEIGHT - 7], [FRAME_WIDTH - 18, FRAME_HEIGHT - 7]],
      'rgba(0, 0, 0, 0.9)',
      1.4
    );
    strokePath(
      context,
      [[FRAME_WIDTH - 10, 20], [FRAME_WIDTH - 10, FRAME_HEIGHT - 20]],
      palette.shadow,
      0.9
    );
    strokePath(
      context,
      [[20, FRAME_HEIGHT - 10], [FRAME_WIDTH - 20, FRAME_HEIGHT - 10]],
      palette.shadow,
      0.9
    );
  }

  function drawUnifiedTopRail(context, palette, canvas, scaleX, scaleY) {
    const bounds = canvas.getBoundingClientRect();
    const header = canvas.parentElement.querySelector('.card-detail__card-header');
    const stars = canvas.parentElement.querySelector('.card-detail__card-stars');
    let x = 12;
    let y = 11;
    let width = FRAME_WIDTH - 24;
    let railX = x;
    let railWidth = width;
    let headerHeight = palette === palettes.spell || palette === palettes.trap ? 38 : 27;
    let starsHeight = stars ? FRAME_HEIGHT * 0.07 + 3 : 0;

    if (bounds.width && bounds.height && header && stars) {
      const headerBounds = header.getBoundingClientRect();
      const starsBounds = stars.getBoundingClientRect();
      if (headerBounds.width && headerBounds.height && starsBounds.height) {
        x = (headerBounds.left - bounds.left) * scaleX;
        y = (headerBounds.top - bounds.top) * scaleY;
        width = headerBounds.width * scaleX;
        const starsTop = (starsBounds.top - bounds.top) * scaleY;
        railX = (starsBounds.left - bounds.left) * scaleX;
        railWidth = starsBounds.width * scaleX;
        headerHeight = starsTop - y;
        y = (headerBounds.top - bounds.top) * scaleY;
        starsHeight = starsBounds.height * scaleY;
      }
    }

    const titleSurface = context.createLinearGradient(0, y, 0, y + headerHeight);
    titleSurface.addColorStop(0, '#080908');
    titleSurface.addColorStop(0.2, '#161713');
    titleSurface.addColorStop(0.56, '#090a08');
    titleSurface.addColorStop(1, '#020302');
    context.fillStyle = titleSurface;
    context.fillRect(x, y, width, headerHeight);

    const titleSheen = context.createLinearGradient(0, y, 0, y + Math.min(4, headerHeight * 0.16));
    titleSheen.addColorStop(0, 'rgba(255, 255, 255, 0.3)');
    titleSheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
    context.fillStyle = titleSheen;
    context.fillRect(x + 1, y + 1, Math.max(0, width - 2), Math.min(4, headerHeight * 0.16));

    const titleBottom = y + headerHeight;
    context.fillStyle = palette.gold;
    context.fillRect(x, titleBottom, width, 0.8 * scaleY);
    context.fillStyle = 'rgba(0, 0, 0, 0.7)';
    context.fillRect(x, titleBottom + 0.8 * scaleY, width, 0.8 * scaleY);

    const starsTop = titleBottom;
    const starsBottom = starsTop + starsHeight;
    const surface = context.createLinearGradient(0, starsTop, 0, starsBottom);
    surface.addColorStop(0, palette.railTop);
    surface.addColorStop(0.16, palette.dark);
    surface.addColorStop(0.52, palette.railMiddle);
    surface.addColorStop(0.86, palette.dark);
    surface.addColorStop(1, palette.railBottom);
    context.fillStyle = surface;
    context.fillRect(railX, starsTop, railWidth, starsHeight);

    const sheen = context.createLinearGradient(0, starsTop, 0, starsTop + Math.min(7, starsHeight * 0.2));
    sheen.addColorStop(0, 'rgba(255, 255, 255, 0.28)');
    sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
    context.fillStyle = sheen;
    context.fillRect(railX, starsTop, railWidth, Math.min(7, starsHeight * 0.2));

    const lowerEdge = starsBottom;
    const shadow = context.createLinearGradient(0, lowerEdge - 2, 0, lowerEdge + 2);
    shadow.addColorStop(0, 'rgba(0, 0, 0, 0)');
    shadow.addColorStop(0.55, 'rgba(0, 0, 0, 0.48)');
    shadow.addColorStop(1, 'rgba(255, 255, 255, 0.24)');
    context.fillStyle = shadow;
    context.fillRect(railX, lowerEdge - 2, railWidth, 4);
    context.strokeStyle = 'rgba(0, 0, 0, 0.8)';
    context.lineWidth = 0.8;
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x + width, y);
    context.stroke();
  }

  function drawGoldOrnamentStroke(context, drawPath, width) {
    context.save();
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.shadowColor = 'rgba(0, 0, 0, 0.95)';
    context.shadowBlur = 2.4;
    context.shadowOffsetX = 0.8;
    context.shadowOffsetY = 1.5;
    context.beginPath();
    drawPath(context);
    context.lineWidth = width + 2;
    context.strokeStyle = '#241405';
    context.stroke();
    context.shadowColor = 'transparent';
    context.beginPath();
    drawPath(context);
    context.lineWidth = width;
    const gold = context.createLinearGradient(0, 0, 0, 40);
    gold.addColorStop(0, '#fff2b2');
    gold.addColorStop(0.18, '#d5a33b');
    gold.addColorStop(0.42, '#fff0a0');
    gold.addColorStop(0.68, '#9d681c');
    gold.addColorStop(0.86, '#f3d36d');
    gold.addColorStop(1, '#754711');
    context.strokeStyle = gold;
    context.stroke();
    context.beginPath();
    drawPath(context);
    context.lineWidth = Math.max(0.55, width * 0.19);
    context.strokeStyle = 'rgba(255, 250, 207, 0.88)';
    context.stroke();
    context.restore();
  }

  function drawGoldOrnamentCorner(context) {
    context.save();
    context.beginPath();
    context.moveTo(2, 35);
    context.lineTo(2, 12);
    context.lineTo(12, 2);
    context.lineTo(39, 2);
    context.lineTo(31, 9);
    context.lineTo(25, 12);
    context.lineTo(21, 20);
    context.lineTo(14, 25);
    context.lineTo(12, 32);
    context.lineTo(6, 38);
    context.closePath();
    const plate = context.createLinearGradient(3, 2, 35, 37);
    plate.addColorStop(0, 'rgba(255, 247, 185, 0.95)');
    plate.addColorStop(0.2, 'rgba(183, 129, 38, 0.92)');
    plate.addColorStop(0.48, 'rgba(255, 225, 117, 0.94)');
    plate.addColorStop(0.72, 'rgba(113, 66, 14, 0.96)');
    plate.addColorStop(1, 'rgba(236, 190, 75, 0.92)');
    context.fillStyle = plate;
    context.shadowColor = 'rgba(0, 0, 0, 0.95)';
    context.shadowBlur = 3;
    context.shadowOffsetX = 1;
    context.shadowOffsetY = 2;
    context.fill();
    context.shadowColor = 'transparent';
    context.lineWidth = 1;
    context.strokeStyle = '#fff0a1';
    context.stroke();
    context.restore();

    drawGoldOrnamentStroke(context, function (path) {
      path.moveTo(4, 34);
      path.bezierCurveTo(5, 24, 5, 14, 14, 6);
      path.bezierCurveTo(20, 1, 29, 2, 33, 7);
      path.bezierCurveTo(37, 12, 32, 16, 27, 13);
      path.bezierCurveTo(22, 10, 24, 5, 29, 6);
    }, 2.8);
    drawGoldOrnamentStroke(context, function (path) {
      path.moveTo(7, 31);
      path.bezierCurveTo(9, 23, 11, 15, 18, 10);
      path.bezierCurveTo(23, 7, 28, 9, 28, 12);
      path.bezierCurveTo(27, 15, 23, 15, 22, 12);
    }, 1.8);
    drawGoldOrnamentStroke(context, function (path) {
      path.moveTo(5, 20);
      path.bezierCurveTo(10, 20, 13, 17, 14, 13);
      path.bezierCurveTo(15, 10, 12, 9, 10, 11);
      path.bezierCurveTo(8, 13, 10, 16, 13, 16);
      path.bezierCurveTo(17, 16, 19, 12, 21, 8);
    }, 1.5);
    drawGoldOrnamentStroke(context, function (path) {
      path.moveTo(8, 35);
      path.bezierCurveTo(12, 31, 17, 29, 21, 25);
      path.bezierCurveTo(24, 22, 24, 18, 21, 17);
      path.bezierCurveTo(18, 16, 16, 19, 18, 21);
      path.bezierCurveTo(20, 23, 23, 21, 26, 18);
      path.lineTo(31, 12);
    }, 1.9);

    const facets = [
      [[12, 3], [18, 3], [13, 8], [8, 8]],
      [[3, 13], [8, 8], [8, 14], [3, 19]],
      [[5, 27], [10, 22], [11, 26], [7, 31]],
      [[23, 3], [34, 3], [29, 8], [24, 9]]
    ];
    facets.forEach(function (points, index) {
      context.beginPath();
      context.moveTo(points[0][0], points[0][1]);
      points.slice(1).forEach(function (point) {
        context.lineTo(point[0], point[1]);
      });
      context.closePath();
      context.fillStyle = index % 2 === 0
        ? 'rgba(255, 248, 194, 0.84)'
        : 'rgba(255, 218, 111, 0.72)';
      context.fill();
      context.strokeStyle = 'rgba(92, 53, 12, 0.88)';
      context.lineWidth = 0.65;
      context.stroke();
    });

    [[12, 12], [17, 7], [7, 23], [24, 27], [30, 19]].forEach(function (point, index) {
      context.beginPath();
      context.arc(point[0], point[1], index === 0 ? 1.45 : 0.85, 0, Math.PI * 2);
      const rivet = context.createRadialGradient(
        point[0] - 0.35, point[1] - 0.4, 0.1,
        point[0], point[1], index === 0 ? 1.5 : 0.9
      );
      rivet.addColorStop(0, '#fffbd0');
      rivet.addColorStop(0.48, '#f4d574');
      rivet.addColorStop(1, '#70410f');
      context.fillStyle = rivet;
      context.fill();
      context.strokeStyle = 'rgba(60, 34, 8, 0.9)';
      context.lineWidth = 0.55;
      context.stroke();
    });
  }

  function drawGoldTypeOrnaments(context, width, height) {
    const insetX = Math.min(3, width * 0.01);
    const insetY = Math.min(2, height * 0.026);
    const cornerWidth = Math.min(43, width * 0.23, height * 0.58);
    const cornerHeight = Math.min(37, height * 0.5, cornerWidth * 0.86);
    [
      [insetX, insetY, 1, 1],
      [width - insetX, insetY, -1, 1],
      [insetX, height - insetY, 1, -1],
      [width - insetX, height - insetY, -1, -1]
    ].forEach(function (corner) {
      context.save();
      context.translate(corner[0], corner[1]);
      context.scale(corner[2], corner[3]);
      context.scale(cornerWidth / 40, cornerHeight / 40);
      drawGoldOrnamentCorner(context);
      context.restore();
    });
  }

  function measureCanvasLayoutSize(canvas) {
    const bounds = canvas.getBoundingClientRect();
    // Dùng kích thước bố cục CSS khi có sẵn để các tỉ lệ biến đổi tạm thời
    // (như hoạt ảnh rút bài từ bộ bài bằng WAAPI) không bao giờ lưu cache bitmap độ phân giải thấp.
    const width = canvas.clientWidth || bounds.width;
    const height = canvas.clientHeight || bounds.height;
    return { width, height, bounds };
  }

  function renderTypeOrnament(canvas) {
    const { width: cssWidth, height: cssHeight } = measureCanvasLayoutSize(canvas);
    if (!cssWidth || !cssHeight) return;
    const pixelRatio = Math.min(Math.max(window.devicePixelRatio || 1, cssWidth < 220 ? 3 : 2), 4);
    const width = Math.max(1, Math.round(cssWidth * pixelRatio));
    const height = Math.max(1, Math.round(cssHeight * pixelRatio));
    const renderKey = 'ornament:' + canvas.dataset.cardTypePalette + ':' + width + 'x' + height;
    if (renderedCanvasSizes.get(canvas) === renderKey) return;
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D is not available for card type ornaments.');
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    context.clearRect(0, 0, cssWidth, cssHeight);
    drawGoldTypeOrnaments(context, cssWidth, cssHeight);
    renderedCanvasSizes.set(canvas, renderKey);
  }

  function drawFrame(context, palette) {
    context.clearRect(0, 0, FRAME_WIDTH, FRAME_HEIGHT);

    const base = context.createLinearGradient(0, 0, FRAME_WIDTH, FRAME_HEIGHT);
    base.addColorStop(0, '#050505');
    base.addColorStop(0.18, palette.shadow);
    base.addColorStop(0.5, '#080908');
    base.addColorStop(0.82, palette.shadow);
    base.addColorStop(1, '#040404');
    roundedRect(context, 1, 1, FRAME_WIDTH - 2, FRAME_HEIGHT - 2, 10);
    context.fillStyle = base;
    context.fill();

    roundedRect(context, 3, 3, FRAME_WIDTH - 6, FRAME_HEIGHT - 6, 9);
    context.save();
    context.shadowColor = 'rgba(0, 0, 0, 0.95)';
    context.shadowBlur = 7;
    context.shadowOffsetY = 3;
    context.lineWidth = 5;
    context.strokeStyle = '#050505';
    context.stroke();
    context.restore();
    roundedRect(context, 7, 7, FRAME_WIDTH - 14, FRAME_HEIGHT - 14, 6);
    context.lineWidth = 1.2;
    context.strokeStyle = 'rgba(255, 255, 255, 0.4)';
    context.stroke();
    roundedRect(context, 9, 9, FRAME_WIDTH - 18, FRAME_HEIGHT - 18, 5);
    context.lineWidth = 1.4;
    context.strokeStyle = metalGradient(context, palette, 0, 0, FRAME_WIDTH, 0);
    context.stroke();
    roundedRect(context, 15, 16, FRAME_WIDTH - 30, FRAME_HEIGHT - 32, 4);
    context.lineWidth = 0.8;
    context.strokeStyle = palette.accent;
    context.globalAlpha = 0.72;
    context.stroke();
    context.globalAlpha = 1;

    drawBevelHighlights(context, palette);
    const bounds = context.canvas.getBoundingClientRect();
    drawUnifiedTopRail(
      context,
      palette,
      context.canvas,
      bounds.width ? FRAME_WIDTH / bounds.width : 1,
      bounds.height ? FRAME_HEIGHT / bounds.height : 1
    );
    drawMirroredCorners(context, palette);
    drawSideMechanism(context, palette, 103);
    drawSideMechanism(context, palette, 334);
    drawCenterEmblems(context, palette);

    for (let index = 0; index < 4; index += 1) {
      const x = index % 2 === 0 ? 18 : FRAME_WIDTH - 18;
      const y = index < 2 ? 48 : FRAME_HEIGHT - 48;
      context.beginPath();
      context.arc(x, y, 2.1, 0, Math.PI * 2);
      context.fillStyle = palette.gold;
      context.fill();
      context.beginPath();
      context.arc(x, y, 0.85, 0, Math.PI * 2);
      context.fillStyle = palette.shadow;
      context.fill();
    }
  }

  function render(canvas, palette) {
    const { width: cssWidth, height: cssHeight } = measureCanvasLayoutSize(canvas);
    if (!cssWidth || !cssHeight) return;
    const pixelRatio = Math.min(Math.max(window.devicePixelRatio || 1, cssWidth < 180 ? 2.5 : 1.5), 3);
    const width = Math.round(cssWidth * pixelRatio);
    const height = Math.round(cssHeight * pixelRatio);
    const renderKey = 'frame:' + canvas.dataset.cardFramePalette + ':' + width + 'x' + height;
    if (renderedCanvasSizes.get(canvas) === renderKey) return;
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D is not available for the card frame.');
    context.setTransform(width / FRAME_WIDTH, 0, 0, height / FRAME_HEIGHT, 0, 0);
    drawFrame(context, palette);
    renderedCanvasSizes.set(canvas, renderKey);
  }

const renderedCanvasSizes = new WeakMap();

const CARD_ORB_DEFS = {
  WIND: {
    label: '風',
    highlight: '#82faa5',
    bright: '#1aa84c',
    mid: '#0b7a30',
    deep: '#043c17',
    shadow: '#011909',
    rim: '#12260d',
    textShadow: 'rgba(1, 32, 10, 0.9)'
  },
  FIRE: {
    label: '炎',
    highlight: '#ff7d66',
    bright: '#eb1b0f',
    mid: '#c90e08',
    deep: '#6a0504',
    shadow: '#270101',
    rim: '#260705',
    textShadow: 'rgba(65, 3, 2, 0.92)'
  },
  DARK: {
    label: '闇',
    highlight: '#ea62d2',
    bright: '#a61c96',
    mid: '#760e74',
    deep: '#2f033d',
    shadow: '#12011a',
    rim: '#1f0524',
    topTint: 'rgba(218, 42, 108, 0.34)',
    textShadow: 'rgba(22, 2, 34, 0.92)'
  },
  EARTH: {
    label: '地',
    highlight: '#594c3d',
    bright: '#231e18',
    mid: '#120f0c',
    deep: '#050505',
    shadow: '#000000',
    rim: '#24140a',
    textShadow: 'rgba(0, 0, 0, 0.95)'
  },
  WATER: {
    label: '水',
    highlight: '#7ee1ff',
    bright: '#1c96e8',
    mid: '#0a6ec2',
    deep: '#043370',
    shadow: '#021536',
    rim: '#071b30',
    textShadow: 'rgba(3, 24, 62, 0.9)'
  },
  LIGHT: {
    label: '光',
    highlight: '#fff4c7',
    bright: '#e3bb6d',
    mid: '#bf8e42',
    deep: '#664317',
    shadow: '#281705',
    rim: '#2a1b08',
    textShadow: 'rgba(68, 40, 8, 0.92)'
  },
  DIVINE: {
    label: '神',
    highlight: '#ffeaa8',
    bright: '#d49d4a',
    mid: '#ab742c',
    deep: '#53300b',
    shadow: '#221103',
    rim: '#261606',
    textShadow: 'rgba(56, 28, 4, 0.92)'
  },
  SPELL: {
    label: '魔',
    highlight: '#9af4ff',
    bright: '#14a6de',
    mid: '#0673b0',
    deep: '#032f57',
    shadow: '#011224',
    rim: '#041c2c',
    spellSwirls: true,
    textShadow: 'rgba(2, 26, 52, 0.92)'
  },
  TRAP: {
    label: '罠',
    highlight: '#ff668c',
    bright: '#e01d52',
    mid: '#a1124b',
    deep: '#380959',
    shadow: '#150328',
    rim: '#210524',
    trapGradient: true,
    textShadow: 'rgba(36, 4, 38, 0.92)'
  }
};

function drawAttributeOrb(context, size, def) {
  context.clearRect(0, 0, size, size);
  const cx = size / 2;
  const cy = size / 2;
  const radius = size * 0.465;

  context.save();
  context.beginPath();
  context.arc(cx, cy, radius, 0, Math.PI * 2);
  context.clip();

  if (def.trapGradient) {
    const trapBase = context.createLinearGradient(0, cy - radius, size * 0.25, cy + radius);
    trapBase.addColorStop(0, def.bright);
    trapBase.addColorStop(0.45, def.mid);
    trapBase.addColorStop(0.78, def.deep);
    trapBase.addColorStop(1, def.shadow);
    context.fillStyle = trapBase;
    context.fillRect(0, 0, size, size);

    const trapGlow = context.createRadialGradient(
      cx - radius * 0.28,
      cy - radius * 0.28,
      radius * 0.04,
      cx - radius * 0.14,
      cy - radius * 0.14,
      radius * 0.95
    );
    trapGlow.addColorStop(0, def.highlight);
    trapGlow.addColorStop(0.35, 'rgba(232, 34, 88, 0.72)');
    trapGlow.addColorStop(0.72, 'rgba(130, 14, 78, 0.15)');
    trapGlow.addColorStop(1, 'rgba(21, 3, 40, 0)');
    context.fillStyle = trapGlow;
    context.fillRect(0, 0, size, size);
  } else {
    const body = context.createRadialGradient(
      cx - radius * 0.28,
      cy - radius * 0.3,
      radius * 0.04,
      cx + radius * 0.08,
      cy + radius * 0.08,
      radius * 1.15
    );
    body.addColorStop(0, def.highlight);
    body.addColorStop(0.28, def.bright);
    body.addColorStop(0.6, def.mid);
    body.addColorStop(0.86, def.deep);
    body.addColorStop(1, def.shadow);
    context.fillStyle = body;
    context.fillRect(0, 0, size, size);
  }

  if (def.topTint) {
    const tint = context.createRadialGradient(
      cx + radius * 0.34,
      cy - radius * 0.42,
      radius * 0.04,
      cx + radius * 0.25,
      cy - radius * 0.3,
      radius * 0.72
    );
    tint.addColorStop(0, def.topTint);
    tint.addColorStop(1, 'rgba(0, 0, 0, 0)');
    context.fillStyle = tint;
    context.fillRect(0, 0, size, size);
  }

  if (def.spellSwirls) {
    context.strokeStyle = 'rgba(1, 14, 30, 0.56)';
    context.lineCap = 'round';
    for (let idx = 0; idx < 4; idx += 1) {
      context.beginPath();
      context.lineWidth = Math.max(0.8, radius * (0.16 - idx * 0.02));
      const startAngle = -0.15 + idx * 0.28;
      const endAngle = 1.15 + idx * 0.22;
      context.arc(
        cx + radius * (0.36 - idx * 0.05),
        cy + radius * (0.14 + idx * 0.14),
        radius * (0.72 - idx * 0.08),
        startAngle,
        endAngle
      );
      context.stroke();
    }
  }

  // Độ sâu bóng đổ hình cầu ở góc dưới phải
  const lowerShadow = context.createRadialGradient(
    cx - radius * 0.12,
    cy - radius * 0.12,
    radius * 0.52,
    cx,
    cy,
    radius * 1.02
  );
  lowerShadow.addColorStop(0, 'rgba(0, 0, 0, 0)');
  lowerShadow.addColorStop(0.82, 'rgba(0, 0, 0, 0.22)');
  lowerShadow.addColorStop(1, 'rgba(0, 0, 0, 0.62)');
  context.fillStyle = lowerShadow;
  context.fillRect(0, 0, size, size);

  // Ánh phản chiếu thủy tinh nhẹ ở góc trên trái
  context.save();
  context.translate(cx - radius * 0.34, cy - radius * 0.36);
  context.rotate(-0.62);
  const spec = context.createRadialGradient(0, 0, 0, 0, 0, radius * 0.42);
  spec.addColorStop(0, 'rgba(255, 255, 255, 0.62)');
  spec.addColorStop(0.55, 'rgba(255, 255, 255, 0.16)');
  spec.addColorStop(1, 'rgba(255, 255, 255, 0)');
  context.fillStyle = spec;
  context.scale(1.15, 0.58);
  context.beginPath();
  context.arc(0, 0, radius * 0.4, 0, Math.PI * 2);
  context.fill();
  context.restore();

  // Ký tự Hán tự sắc nét ở chính giữa
  const fontSize = size * 0.66;
  context.font = `900 ${fontSize}px "Yu Gothic", "Noto Sans JP", "Meiryo", sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.lineJoin = 'round';
  context.lineWidth = Math.max(0.7, size * 0.055);
  context.strokeStyle = def.textShadow;
  context.shadowColor = def.textShadow;
  context.shadowBlur = Math.max(1, size * 0.08);
  context.shadowOffsetY = Math.max(0.4, size * 0.03);
  context.strokeText(def.label, cx, cy + size * 0.035);
  context.shadowBlur = 0;
  context.shadowOffsetY = 0;
  context.fillStyle = '#ffffff';
  context.fillText(def.label, cx, cy + size * 0.035);

  context.restore();

  // Vòng ngoài tối sắc nét khớp với các viên ngọc thuộc tính Yu-Gi-Oh! thật
  context.beginPath();
  context.arc(cx, cy, radius, 0, Math.PI * 2);
  context.lineWidth = Math.max(0.9, size * 0.055);
  context.strokeStyle = def.rim;
  context.stroke();

  context.beginPath();
  context.arc(cx, cy, Math.max(1, radius - size * 0.03), 0, Math.PI * 2);
  context.lineWidth = Math.max(0.4, size * 0.02);
  context.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  context.stroke();
}

function measureOrbLayoutSize(canvas) {
  const bounds = canvas.getBoundingClientRect();
  const width = canvas.clientWidth || bounds.width;
  const height = canvas.clientHeight || bounds.height;
  return Math.min(width, height) || width || height;
}

function renderOrb(canvas) {
  const key = String(canvas.dataset.cardOrb || '').toUpperCase();
  const def = CARD_ORB_DEFS[key];
  if (!def) return;
  const cssSize = measureOrbLayoutSize(canvas);
  if (!cssSize) return;
  const pixelRatio = Math.min(Math.max(window.devicePixelRatio || 1, cssSize < 40 ? 4 : 3), 4);
  const pixelSize = Math.max(16, Math.round(cssSize * pixelRatio));
  const renderKey = `orb:${key}:${pixelSize}`;
  if (renderedCanvasSizes.get(canvas) === renderKey) return;
  if (canvas.width !== pixelSize) canvas.width = pixelSize;
  if (canvas.height !== pixelSize) canvas.height = pixelSize;
  const context = canvas.getContext('2d');
  if (!context) return;
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  drawAttributeOrb(context, cssSize, def);
  renderedCanvasSizes.set(canvas, renderKey);
}

export function drawCardAttributeOrb(canvas, orbKey) {
  const normalized = String(orbKey || '').toUpperCase();
  if (!CARD_ORB_DEFS[normalized]) {
    throw new Error('Unsupported card attribute orb: ' + orbKey);
  }
  canvas.dataset.cardOrb = normalized;
  renderOrb(canvas);
}

const VALID_SUBTYPE_ICONS = new Set([
  'equip',
  'field',
  'quickplay',
  'ritual',
  'continuous',
  'counter'
]);

let cachedDarkStoneCanvas = null;
let cachedSilverMarbleCanvas = null;

function createTextureTile(baseColor, palette) {
  if (typeof document === 'undefined') return null;
  const tile = document.createElement('canvas');
  tile.width = 48;
  tile.height = 48;
  const ctx = tile.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 48, 48);
  let seed = 1337;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let idx = 0; idx < 110; idx += 1) {
    const x = nextRand() * 48;
    const y = nextRand() * 48;
    const rx = 1.6 + nextRand() * 5.2;
    const ry = 1.2 + nextRand() * 4.4;
    const rot = nextRand() * Math.PI;
    const color = palette[idx % palette.length];
    for (const ox of [-48, 0, 48]) {
      for (const oy of [-48, 0, 48]) {
        ctx.save();
        ctx.translate(x + ox, y + oy);
        ctx.rotate(rot);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }
  return tile;
}

function getDarkStoneFill(context, size) {
  if (typeof context.createPattern === 'function' && typeof document !== 'undefined') {
    if (!cachedDarkStoneCanvas) {
      cachedDarkStoneCanvas = createTextureTile('#070504', [
        'rgba(142, 78, 36, 0.56)',
        'rgba(96, 50, 22, 0.62)',
        'rgba(178, 108, 54, 0.42)',
        'rgba(5, 4, 3, 0.82)',
        'rgba(116, 62, 28, 0.52)'
      ]);
    }
    if (cachedDarkStoneCanvas) {
      const pattern = context.createPattern(cachedDarkStoneCanvas, 'repeat');
      if (pattern) {
        if (typeof pattern.setTransform === 'function' && typeof DOMMatrix !== 'undefined') {
          const scale = Math.max(0.28, size / 46);
          pattern.setTransform(new DOMMatrix().scale(scale, scale));
        }
        return pattern;
      }
    }
  }
  return '#160d08';
}

function getSilverMarbleFill(context, size) {
  if (typeof context.createPattern === 'function' && typeof document !== 'undefined') {
    if (!cachedSilverMarbleCanvas) {
      cachedSilverMarbleCanvas = createTextureTile('#e5e8ec', [
        'rgba(255, 255, 255, 0.72)',
        'rgba(176, 182, 192, 0.52)',
        'rgba(146, 152, 162, 0.44)',
        'rgba(196, 188, 178, 0.46)',
        'rgba(246, 248, 250, 0.68)'
      ]);
    }
    if (cachedSilverMarbleCanvas) {
      const pattern = context.createPattern(cachedSilverMarbleCanvas, 'repeat');
      if (pattern) {
        if (typeof pattern.setTransform === 'function' && typeof DOMMatrix !== 'undefined') {
          const scale = Math.max(0.28, size / 46);
          pattern.setTransform(new DOMMatrix().scale(scale, scale));
        }
        return pattern;
      }
    }
  }
  const grad = context.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#f4f6f8');
  grad.addColorStop(0.5, '#dde1e6');
  grad.addColorStop(1, '#c0c6cf');
  return grad;
}

function drawBeveledSilverShape(context, size, drawPath, fillStyle, fillRule = 'nonzero') {
  const outerShadowWidth = Math.max(0.8, size * 0.042);
  context.save();
  context.lineJoin = 'round';
  context.lineCap = 'round';

  // Vẽ nét viền tối TRƯỚC để phần tô nằm gọn sắc nét lên trên mà không ăn mất độ dày hình khối
  drawPath();
  context.lineWidth = outerShadowWidth;
  context.strokeStyle = '#070605';
  context.stroke();

  drawPath();
  context.fillStyle = fillStyle;
  context.fill(fillRule);
  context.restore();
}

function drawSubtypeBadge(context, size, subtype) {
  context.clearRect(0, 0, size, size);
  const cx = size / 2;
  const cy = size / 2;
  const outerR = size * 0.485;
  const silverOuterR = size * 0.448;
  const silverInnerR = size * 0.365;
  const darkFill = getDarkStoneFill(context, size);
  const silverFill = getSilverMarbleFill(context, size);
  const cutoutStroke = Math.max(0.55, size * 0.025);

  // Lớp nền vành đá obsidian tối
  context.beginPath();
  context.arc(cx, cy, outerR, 0, Math.PI * 2);
  context.fillStyle = '#070605';
  context.fill();

  // Cắt vùng bên trong silverOuterR để tạo vòng liền mạch + các biểu tượng nối liền nhau
  context.save();
  context.beginPath();
  context.arc(cx, cy, silverOuterR, 0, Math.PI * 2);
  context.clip();

  if (subtype === 'equip') {
    context.fillStyle = silverFill;
    context.fillRect(0, 0, size, size);

    const arm = size * 0.092;
    const cutoutR = silverInnerR;
    for (let idx = 0; idx < 4; idx += 1) {
      const sx = idx === 0 || idx === 3 ? 1 : -1;
      const sy = idx === 0 || idx === 1 ? 1 : -1;
      const ix = cx + sx * arm;
      const iy = cy + sy * arm;
      const dx = Math.sqrt(Math.max(0, cutoutR * cutoutR - arm * arm));
      const ang1 = Math.atan2(sy * arm, sx * dx);
      const ang2 = Math.atan2(sy * dx, sx * arm);
      const anticlockwise = (sx * sy) < 0;

      context.beginPath();
      context.moveTo(ix, iy);
      context.lineTo(cx + sx * dx, iy);
      context.arc(cx, cy, cutoutR, ang1, ang2, anticlockwise);
      context.lineTo(ix, cy + sy * dx);
      context.closePath();
      context.fillStyle = darkFill;
      context.fill();
      context.lineWidth = cutoutStroke;
      context.strokeStyle = '#070605';
      context.stroke();
    }
  } else if (subtype === 'quickplay') {
    context.fillStyle = silverFill;
    context.fillRect(0, 0, size, size);

    const r = silverInnerR;
    const drawLeftCutout = () => {
      context.beginPath();
      context.moveTo(cx - r * 0.14, cy - r * 0.99);
      context.lineTo(cx - r * 0.56, cy + r * 0.06);
      context.lineTo(cx - r * 0.04, cy + r * 0.2);
      context.lineTo(cx - r * 0.42, cy + r * 0.91);
      context.arc(cx, cy, r, Math.PI * 0.64, Math.PI * 1.45, false);
      context.closePath();
    };
    const drawRightCutout = () => {
      context.beginPath();
      context.moveTo(cx + r * 0.4, cy - r * 0.91);
      context.lineTo(cx - r * 0.04, cy - r * 0.22);
      context.lineTo(cx + r * 0.54, cy - r * 0.04);
      context.lineTo(cx + r * 0.12, cy + r * 0.99);
      context.arc(cx, cy, r, Math.PI * 0.46, -Math.PI * 0.37, true);
      context.closePath();
    };
    [drawLeftCutout, drawRightCutout].forEach((drawCutout) => {
      drawCutout();
      context.fillStyle = darkFill;
      context.fill();
      context.lineWidth = cutoutStroke;
      context.strokeStyle = '#070605';
      context.stroke();
    });
  } else {
    // Vòng bạc + phần lõi đá tối cho Môi Trường, Nghi Thức, Vĩnh Cửu, Phản Đòn
    context.fillStyle = silverFill;
    context.fillRect(0, 0, size, size);

    context.beginPath();
    context.arc(cx, cy, silverInnerR, 0, Math.PI * 2);
    context.fillStyle = darkFill;
    context.fill();
    context.lineWidth = cutoutStroke;
    context.strokeStyle = '#070605';
    context.stroke();

    if (subtype === 'field') {
      const tip = size * 0.405;
      const shoulder = size * 0.138;
      const bar = Math.max(0.85, size * 0.036);
      const drawCompassOutline = () => {
        context.beginPath();
        context.moveTo(cx, cy - tip);
        context.lineTo(cx + shoulder, cy - shoulder);
        context.lineTo(cx + tip, cy);
        context.lineTo(cx + shoulder, cy + shoulder);
        context.lineTo(cx, cy + tip);
        context.lineTo(cx - shoulder, cy + shoulder);
        context.lineTo(cx - tip, cy);
        context.lineTo(cx - shoulder, cy - shoulder);
        context.closePath();
      };
      drawCompassOutline();
      context.fillStyle = silverFill;
      context.fill();
      context.lineWidth = cutoutStroke;
      context.strokeStyle = '#070605';
      context.stroke();

      const innerTip = tip * 0.72;
      const innerShoulder = shoulder * 0.76;
      const darkTriangles = [
        [[bar, -innerShoulder], [bar, -innerTip], [innerShoulder, -innerShoulder]],
        [[innerShoulder, -bar], [innerTip, -bar], [innerShoulder, -innerShoulder]],
        [[innerShoulder, bar], [innerTip, bar], [innerShoulder, innerShoulder]],
        [[bar, innerShoulder], [bar, innerTip], [innerShoulder, innerShoulder]],
        [[-bar, innerShoulder], [-bar, innerTip], [-innerShoulder, innerShoulder]],
        [[-innerShoulder, bar], [-innerTip, bar], [-innerShoulder, innerShoulder]],
        [[-innerShoulder, -bar], [-innerTip, -bar], [-innerShoulder, -innerShoulder]],
        [[-bar, -innerShoulder], [-bar, -innerTip], [-innerShoulder, -innerShoulder]]
      ];
      darkTriangles.forEach(([p1, p2, p3]) => {
        context.beginPath();
        context.moveTo(cx + p1[0], cy + p1[1]);
        context.lineTo(cx + p2[0], cy + p2[1]);
        context.lineTo(cx + p3[0], cy + p3[1]);
        context.closePath();
        context.fillStyle = darkFill;
        context.fill();
        context.lineWidth = Math.max(0.4, size * 0.018);
        context.strokeStyle = '#070605';
        context.stroke();
      });
    } else if (subtype === 'continuous') {
      // Dải vô cực hai vòng đậm đặc bằng cách vẽ viền tối dày trước rồi tô bạc dày lên trên
      const loopX = size * 0.142;
      const rx = size * 0.146;
      const ry = size * 0.122;
      const traceInfinityLoops = () => {
        context.beginPath();
        context.ellipse(cx - loopX, cy, rx, ry, -0.18, 0, Math.PI * 2);
        context.moveTo(cx + loopX + Math.cos(0.18) * rx, cy + Math.sin(0.18) * rx);
        context.ellipse(cx + loopX, cy, rx, ry, 0.18, 0, Math.PI * 2);
      };

      context.lineJoin = 'round';
      context.lineCap = 'round';
      traceInfinityLoops();
      context.lineWidth = size * 0.126;
      context.strokeStyle = '#070605';
      context.stroke();

      traceInfinityLoops();
      context.lineWidth = size * 0.092;
      context.strokeStyle = silverFill;
      context.stroke();
    } else if (subtype === 'ritual') {
      const r = silverInnerR * 0.9;
      const drawBowl = () => {
        context.beginPath();
        context.moveTo(cx - r * 0.8, cy + r * 0.42);
        context.quadraticCurveTo(cx, cy + r * 0.66, cx + r * 0.8, cy + r * 0.42);
        context.quadraticCurveTo(cx + r * 0.56, cy + r * 0.86, cx, cy + r * 0.88);
        context.quadraticCurveTo(cx - r * 0.56, cy + r * 0.86, cx - r * 0.8, cy + r * 0.42);
        context.closePath();
      };
      const drawFlame = () => {
        context.beginPath();
        context.moveTo(cx, cy + r * 0.48);
        context.bezierCurveTo(cx - r * 0.66, cy + r * 0.42, cx - r * 0.74, cy + r * 0.02, cx - r * 0.52, cy - r * 0.28);
        context.bezierCurveTo(cx - r * 0.36, cy - r * 0.02, cx - r * 0.28, cy + r * 0.02, cx - r * 0.26, cy - r * 0.2);
        context.bezierCurveTo(cx - r * 0.28, cy - r * 0.62, cx - r * 0.02, cy - r * 0.86, cx + r * 0.04, cy - r * 0.98);
        context.bezierCurveTo(cx + r * 0.28, cy - r * 0.66, cx + r * 0.26, cy - r * 0.32, cx + r * 0.22, cy - r * 0.08);
        context.bezierCurveTo(cx + r * 0.34, cy - r * 0.16, cx + r * 0.42, cy - r * 0.34, cx + r * 0.48, cy - r * 0.48);
        context.bezierCurveTo(cx + r * 0.72, cy - r * 0.08, cx + r * 0.62, cy + r * 0.42, cx, cy + r * 0.48);
        context.closePath();
      };
      drawBeveledSilverShape(context, size, drawBowl, silverFill);
      drawBeveledSilverShape(context, size, drawFlame, silverFill);
    } else {
      const r = silverInnerR * 0.92;
      const drawCounter = () => {
        context.beginPath();
        context.moveTo(cx + r * 0.84, cy + r * 0.52);
        context.bezierCurveTo(cx + r * 0.78, cy - r * 0.48, cx + r * 0.16, cy - r * 0.78, cx - r * 0.3, cy - r * 0.4);
        context.lineTo(cx - r * 0.48, cy - r * 0.72);
        context.lineTo(cx - r * 0.92, cy + r * 0.18);
        context.lineTo(cx - r * 0.04, cy + r * 0.58);
        context.lineTo(cx - r * 0.18, cy + r * 0.22);
        context.bezierCurveTo(cx + r * 0.24, cy + r * 0.06, cx + r * 0.5, cy + r * 0.26, cx + r * 0.54, cy + r * 0.58);
        context.closePath();
      };
      drawBeveledSilverShape(context, size, drawCounter, silverFill);
    }
  }
  context.restore();

  context.beginPath();
  context.arc(cx, cy, silverOuterR, 0, Math.PI * 2);
  context.lineWidth = Math.max(0.55, size * 0.025);
  context.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  context.stroke();

  context.beginPath();
  context.arc(cx, cy, outerR, 0, Math.PI * 2);
  context.lineWidth = Math.max(0.85, size * 0.048);
  context.strokeStyle = '#070605';
  context.stroke();
}

function renderSubtypeIcon(canvas) {
  const subtype = String(canvas.dataset.cardSubtypeIcon || '').toLowerCase();
  if (!VALID_SUBTYPE_ICONS.has(subtype)) return;
  const cssSize = measureOrbLayoutSize(canvas);
  if (!cssSize) return;
  const pixelRatio = Math.min(Math.max(window.devicePixelRatio || 1, cssSize < 40 ? 4 : 3), 4);
  const pixelSize = Math.max(16, Math.round(cssSize * pixelRatio));
  const renderKey = `subtype:${subtype}:${pixelSize}`;
  if (renderedCanvasSizes.get(canvas) === renderKey) return;
  if (canvas.width !== pixelSize) canvas.width = pixelSize;
  if (canvas.height !== pixelSize) canvas.height = pixelSize;
  const context = canvas.getContext('2d');
  if (!context) return;
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  drawSubtypeBadge(context, cssSize, subtype);
  renderedCanvasSizes.set(canvas, renderKey);
}

export function drawCardSubtypeIcon(canvas, subtype) {
  const normalized = String(subtype || '').toLowerCase();
  if (!VALID_SUBTYPE_ICONS.has(normalized)) {
    throw new Error('Unsupported card subtype icon: ' + subtype);
  }
  canvas.dataset.cardSubtypeIcon = normalized;
  renderSubtypeIcon(canvas);
}

export function drawCardFrame(canvas, category, monsterType) {
  const paletteName = monsterType === 'Token'
    ? 'token'
    : category === 'fusion'
      ? 'fusion'
      : category === 'spell' || category === 'trap'
        ? category
        : category === 'monster' && monsterType !== 'Thường'
          ? 'effect'
          : 'monster';
  const palette = palettes[paletteName];
  if (!palette) throw new Error('Unsupported card frame category: ' + category);
  canvas.dataset.cardFramePalette = paletteName;
  render(canvas, palette);
}

export function drawCardTypeOrnament(canvas, category) {
  if (category !== 'spell' && category !== 'trap') {
    throw new Error('Card type ornaments only support spell and trap cards.');
  }
  canvas.dataset.cardTypeOrnament = 'true';
  canvas.dataset.cardTypePalette = category;
  renderTypeOrnament(canvas);
}

export function redrawCardFaceCanvases(root) {
  root.querySelectorAll('.card-detail__frame-canvas').forEach((canvas) => {
    const palette = palettes[canvas.dataset.cardFramePalette];
    if (palette) render(canvas, palette);
  });
  root.querySelectorAll('.card-detail__type-ornament').forEach((canvas) => {
    if (canvas.dataset.cardTypePalette === 'spell' || canvas.dataset.cardTypePalette === 'trap') {
      renderTypeOrnament(canvas);
    }
  });
  root.querySelectorAll('[data-card-orb]').forEach((canvas) => {
    renderOrb(canvas);
  });
  root.querySelectorAll('[data-card-subtype-icon]').forEach((canvas) => {
    renderSubtypeIcon(canvas);
  });
}