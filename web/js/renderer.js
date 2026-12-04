/* Canvas rendering for the offline lab. */
(function attachRenderer(root) {
  'use strict';

  function boundsFor(generated) {
    const xs = [];
    const ys = [];
    for (const mesh of generated.voussoirs) {
      for (const p of mesh.polygon) {
        xs.push(p.x);
        ys.push(p.y);
      }
    }
    const width = generated.params.abutmentWidth || Math.max(generated.params.thickness * 1.6, generated.params.span * 0.09);
    const height = generated.params.abutmentHeight || Math.max(generated.params.thickness * 1.5, generated.params.rise * 0.28);
    xs.push(-generated.params.halfSpan - width, generated.params.halfSpan + width);
    ys.push(-height, generated.params.rise + generated.params.thickness);
    return {
      minX: Math.min(...xs),
      maxX: Math.max(...xs),
      minY: Math.min(...ys),
      maxY: Math.max(...ys)
    };
  }

  function makeTransform(canvas, bounds) {
    const pad = 46;
    const sx = (canvas.width - 2 * pad) / Math.max(1e-9, bounds.maxX - bounds.minX);
    const sy = (canvas.height - 2 * pad) / Math.max(1e-9, bounds.maxY - bounds.minY);
    const scale = Math.min(sx, sy);
    const xOffset = pad + (canvas.width - 2 * pad - scale * (bounds.maxX - bounds.minX)) / 2;
    const yOffset = pad + (canvas.height - 2 * pad - scale * (bounds.maxY - bounds.minY)) / 2;
    return {
      scale,
      x: (x) => xOffset + (x - bounds.minX) * scale,
      y: (y) => canvas.height - yOffset - (y - bounds.minY) * scale
    };
  }

  function pathPolygon(ctx, polygon, transform) {
    ctx.beginPath();
    polygon.forEach((p, i) => {
      if (i === 0) ctx.moveTo(transform.x(p.x), transform.y(p.y));
      else ctx.lineTo(transform.x(p.x), transform.y(p.y));
    });
    ctx.closePath();
  }

  function drawAxis(ctx, transform, bounds) {
    ctx.save();
    ctx.strokeStyle = '#c8c0ae';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(transform.x(bounds.minX), transform.y(0));
    ctx.lineTo(transform.x(bounds.maxX), transform.y(0));
    ctx.stroke();
    ctx.fillStyle = '#6c7280';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText('springing line', transform.x(bounds.minX) + 6, transform.y(0) - 6);
    ctx.restore();
  }

  function drawAbutments(ctx, generated, transform) {
    if (!generated.abutments.length) return;
    const p = generated.params;
    const width = p.abutmentWidth || Math.max(p.thickness * 1.6, p.span * 0.09);
    const height = p.abutmentHeight || Math.max(p.thickness * 1.5, p.rise * 0.28);
    const z = p.clearance / 2;
    ctx.save();
    ctx.fillStyle = '#d6d0c3';
    ctx.strokeStyle = '#585348';
    ctx.lineWidth = 1.2;
    const boxes = [
      [-p.halfSpan + z - width, -p.halfSpan + z],
      [p.halfSpan - z, p.halfSpan - z + width]
    ];
    for (const [x0, x1] of boxes) {
      const left = transform.x(x0);
      const right = transform.x(x1);
      const top = transform.y(0);
      const bottom = transform.y(-height);
      ctx.fillRect(left, top, right - left, bottom - top);
      ctx.strokeRect(left, top, right - left, bottom - top);
    }
    ctx.restore();
  }

  function drawLoads(ctx, generated, analysis, transform) {
    const p = generated.params;
    ctx.save();
    ctx.strokeStyle = '#a61e24';
    ctx.fillStyle = '#a61e24';
    ctx.lineWidth = 2;
    for (const load of analysis.userLoads || []) {
      if (!load.weight) continue;
      const baseY = root.CatenaryMath.archY(load.x, p) + p.thickness * 0.9 + Math.min(18, load.weight * 0.45);
      const endY = root.CatenaryMath.archY(load.x, p) + p.thickness * 0.35;
      const x = transform.x(load.x);
      ctx.beginPath();
      ctx.moveTo(x, transform.y(baseY));
      ctx.lineTo(x, transform.y(endY));
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x, transform.y(endY));
      ctx.lineTo(x - 5, transform.y(endY + 4));
      ctx.lineTo(x + 5, transform.y(endY + 4));
      ctx.closePath();
      ctx.fill();
      ctx.font = '12px system-ui, sans-serif';
      ctx.fillText(String(load.weight), x + 7, transform.y(baseY) + 4);
    }
    ctx.restore();
  }

  function draw(canvas, generated, analysis) {
    const rect = typeof canvas.getBoundingClientRect === 'function' ? canvas.getBoundingClientRect() : { width: canvas.width, height: canvas.height };
    const cssWidth = Math.max(280, rect.width || canvas.width);
    const cssHeight = Math.max(120, rect.height || cssWidth * 680 / 1100);
    const dpr = Math.min(2, root.devicePixelRatio || 1);
    const pixelWidth = Math.round(cssWidth * dpr);
    const pixelHeight = Math.round(cssHeight * dpr);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const logicalCanvas = { width: cssWidth, height: cssHeight };
    const bounds = boundsFor(generated);
    const transform = makeTransform(logicalCanvas, bounds);
    ctx.clearRect(0, 0, cssWidth, cssHeight);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, cssWidth, cssHeight);

    drawAxis(ctx, transform, bounds);
    drawAbutments(ctx, generated, transform);

    generated.voussoirs.forEach((mesh, i) => {
      pathPolygon(ctx, mesh.polygon, transform);
      ctx.fillStyle = i % 2 ? '#d99b64' : '#e8bd82';
      ctx.strokeStyle = '#4f3b2c';
      ctx.lineWidth = 1.25;
      ctx.fill();
      ctx.stroke();
    });

    ctx.save();
    ctx.strokeStyle = '#1f5f8b';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 5]);
    ctx.beginPath();
    analysis.samples.forEach((sample, i) => {
      const x = transform.x(sample.x);
      const y = transform.y(sample.archY);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    const thrustSamples = analysis.samples.filter((sample) => Number.isFinite(sample.thrustY));
    if (thrustSamples.length > 1) {
      ctx.strokeStyle = '#a61e24';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([]);
      ctx.beginPath();
      thrustSamples.forEach((sample, i) => {
        const x = transform.x(sample.x);
        const y = transform.y(sample.thrustY);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }
    ctx.restore();

    drawLoads(ctx, generated, analysis, transform);
  }

  root.CatenaryRenderer = { draw, boundsFor, makeTransform };
})(typeof self !== 'undefined' ? self : globalThis);
