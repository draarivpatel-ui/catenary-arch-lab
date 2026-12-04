/* Application wiring for the zero-dependency offline browser companion. */
(function attachApp(root) {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const numericIds = ['span', 'rise', 'voussoirCount', 'thickness', 'depth', 'clearance', 'keyDepth', 'keyWidth', 'selfWeight'];
  let current = null;

  function readNumber(id) {
    const value = Number($(id).value);
    if (!Number.isFinite(value)) throw new Error(id + ' must be numeric');
    return value;
  }

  function readParams() {
    const params = {};
    for (const id of numericIds) params[id] = readNumber(id);
    params.voussoirCount = Math.round(params.voussoirCount);
    params.samplesPerBlock = 14;
    return params;
  }

  function readLoads(params) {
    const rows = Array.from(document.querySelectorAll('.load-row:not(.heading)'));
    const loads = [];
    rows.forEach((row) => {
      const fraction = Number(row.querySelector('.load-x').value);
      const weight = Number(row.querySelector('.load-w').value);
      if (!Number.isFinite(fraction) || !Number.isFinite(weight) || weight <= 0) return;
      loads.push({
        x: -params.halfSpan + fraction * params.span,
        weight
      });
    });
    return loads;
  }

  function setMetric(id, value) {
    $(id).textContent = value;
  }

  function updateStatus(analysis, check) {
    const status = $('status');
    status.classList.remove('good', 'warn', 'bad');
    if (!check.valid) {
      status.textContent = 'Mesh/check failure';
      status.classList.add('bad');
    } else if (analysis.zeroLoad) {
      status.textContent = 'No gravity load applied';
      status.classList.add('warn');
    } else if (analysis.minMiddleThirdMargin >= 0) {
      status.textContent = 'Middle-third stable';
      status.classList.add('good');
    } else if (analysis.minEdgeMargin >= 0) {
      status.textContent = 'Inside ring, outside middle third';
      status.classList.add('warn');
    } else {
      status.textContent = 'Thrust line outside arch ring';
      status.classList.add('bad');
    }
  }

  function formatMargin(value, zeroLoad) {
    return zeroLoad ? 'no load' : (value * 100).toFixed(1) + '%';
  }

  function compute() {
    const error = $('error');
    error.textContent = '';
    try {
      const params = root.CatenaryMath.normalizeArchParams(readParams());
      const loads = readLoads(params);
      const generated = root.CatenaryGeometry.generateArchMeshes(params);
      const analysis = root.CatenaryThrust.analyzeThrust(params, loads, { includeSelfWeight: true, sampleCount: 181 });
      const check = root.CatenaryGeometry.geometrySelfCheck(params);
      current = { params, loads, generated, analysis, check };

      root.CatenaryRenderer.draw($('arch-canvas'), generated, analysis);
      $('legend-thrust').textContent = analysis.thrustLineDefined
        ? 'Red solid: thrust line y=M/H'
        : 'Red thrust line: indeterminate with no gravity load';
      updateStatus(analysis, check);
      setMetric('metric-a', params.a.toFixed(5));
      setMetric('metric-h', Number.isFinite(analysis.reactions.horizontalThrust) ? analysis.reactions.horizontalThrust.toFixed(4) : 'undefined');
      setMetric('metric-edge', formatMargin(analysis.minEdgeMargin, analysis.zeroLoad));
      setMetric('metric-third', formatMargin(analysis.minMiddleThirdMargin, analysis.zeroLoad));
      setMetric('metric-clearance', check.clearance.measuredMinimum.toFixed(4) + ' / max ' + check.clearance.maxAllowed.toFixed(3));
      setMetric('metric-mesh', check.valid ? 'PASS (' + check.totalTriangles + ' triangles)' : 'FAIL');
    } catch (err) {
      current = null;
      error.textContent = err.message;
      $('status').textContent = 'Invalid input';
      $('status').className = 'status bad';
    }
  }

  function download(filename, blob) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportStl() {
    if (!current) return;
    const triangles = current.generated.all.flatMap((mesh) => mesh.triangles);
    const bytes = root.CatenarySTL.encodeBinarySTL(triangles, 'browser-catenary-arch-assembly');
    download('catenary-arch-assembly.stl', new Blob([bytes], { type: 'model/stl' }));
  }

  function exportSvg() {
    if (!current) return;
    const svg = root.CatenarySvgExport.buildTemplateSVG(current.generated);
    download('catenary-arch-templates.svg', new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
  }

  function init() {
    numericIds.forEach((id) => $(id).addEventListener('input', compute));
    document.querySelectorAll('.load-row input').forEach((input) => input.addEventListener('input', compute));
    $('export-stl').addEventListener('click', exportStl);
    $('export-svg').addEventListener('click', exportSvg);
    window.addEventListener('resize', compute);
    compute();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(typeof self !== 'undefined' ? self : globalThis);
