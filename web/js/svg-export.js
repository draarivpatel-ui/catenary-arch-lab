/* Offline SVG cutting/assembly template generation. */
(function attachSvgExport(root) {
  'use strict';

  function fmt(n) {
    return Number(n.toFixed(4)).toString();
  }

  function bbox(poly) {
    return {
      minX: Math.min(...poly.map((p) => p.x)),
      maxX: Math.max(...poly.map((p) => p.x)),
      minY: Math.min(...poly.map((p) => p.y)),
      maxY: Math.max(...poly.map((p) => p.y))
    };
  }

  function polygonPath(poly, dx, dy) {
    return poly.map((p, i) => (i ? 'L' : 'M') + fmt(p.x + dx) + ' ' + fmt(dy - p.y)).join(' ') + ' Z';
  }

  function buildTemplateSVG(generated) {
    const margin = 12;
    const gap = 10;
    let cursorX = margin;
    let cursorY = margin;
    let rowHeight = 0;
    const sheetWidth = Math.max(297, generated.params.span * 1.2);
    const pieces = [];

    generated.voussoirs.forEach((mesh, index) => {
      const box = bbox(mesh.polygon);
      const w = box.maxX - box.minX;
      const h = box.maxY - box.minY;
      if (cursorX + w + margin > sheetWidth) {
        cursorX = margin;
        cursorY += rowHeight + gap + 9;
        rowHeight = 0;
      }
      pieces.push({
        index,
        polygon: mesh.polygon,
        x: cursorX,
        y: cursorY,
        dx: cursorX - box.minX,
        dy: cursorY + box.maxY,
        width: w,
        height: h
      });
      cursorX += w + gap;
      rowHeight = Math.max(rowHeight, h);
    });

    const sheetHeight = cursorY + rowHeight + 92;
    const parts = [];
    parts.push('<svg xmlns="http://www.w3.org/2000/svg" width="' + fmt(sheetWidth) + 'mm" height="' + fmt(sheetHeight) + 'mm" viewBox="0 0 ' + fmt(sheetWidth) + ' ' + fmt(sheetHeight) + '">');
    parts.push('<desc>Parametric CAD cutting-template output. Not evidence of physical cutting, printing, assembly, or structural testing.</desc>');
    parts.push('<rect width="100%" height="100%" fill="white"/>');
    parts.push('<style>text{font-family:Arial,sans-serif;font-size:3px}.piece{fill:none;stroke:#111;stroke-width:.28}.label{font-weight:bold}.small{font-size:2.3px;fill:#555}.assembly{fill:none;stroke:#1f5f8b;stroke-width:.18}.key{fill:#9f3d22}</style>');
    parts.push('<text x="' + fmt(margin) + '" y="6" class="label">Catenary arch voussoir cutting templates - dimensions use the input units</text>');
    parts.push('<text x="' + fmt(margin) + '" y="10" class="small">Black outlines are individual keyed blocks. The small assembly map below preserves relative positions. Verify scale with a known dimension before fabrication.</text>');

    for (const piece of pieces) {
      parts.push('<path class="piece" d="' + polygonPath(piece.polygon, piece.dx, piece.dy) + '"/>');
      parts.push('<text x="' + fmt(piece.x + 1) + '" y="' + fmt(piece.y + 4) + '">V' + (piece.index + 1) + '</text>');
      parts.push('<text class="small" x="' + fmt(piece.x + 1) + '" y="' + fmt(piece.y + piece.height - 1) + '">' + fmt(piece.width) + ' × ' + fmt(piece.height) + '</text>');
    }

    const mapY = cursorY + rowHeight + 22;
    const mapScale = Math.min(0.42, (sheetWidth - 2 * margin) / (generated.params.span * 1.45));
    const mapCenterX = sheetWidth / 2;
    parts.push('<g transform="translate(' + fmt(mapCenterX) + ',' + fmt(mapY) + ') scale(' + fmt(mapScale) + ')">');
    parts.push('<line x1="' + fmt(-generated.params.halfSpan * 1.2) + '" y1="0" x2="' + fmt(generated.params.halfSpan * 1.2) + '" y2="0" stroke="#999" stroke-width=".5"/>');
    generated.voussoirs.forEach((mesh) => {
      const d = mesh.polygon.map((p, i) => (i ? 'L' : 'M') + fmt(p.x) + ' ' + fmt(-p.y)).join(' ') + ' Z';
      parts.push('<path class="assembly" d="' + d + '"/>');
    });
    parts.push('</g>');
    parts.push('<text x="' + fmt(margin) + '" y="' + fmt(sheetHeight - 7) + '" class="small">Assembly map (not cutting scale). Odd/even numbering starts at the left springing. Joint keys point toward increasing span position.</text>');
    parts.push('</svg>');
    return parts.join('\n');
  }

  root.CatenarySvgExport = { buildTemplateSVG };
})(typeof self !== 'undefined' ? self : globalThis);
