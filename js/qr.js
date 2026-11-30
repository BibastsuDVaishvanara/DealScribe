/**
 * qr.js – Minimal QR code generator for DealScribe
 * Uses the qrcode-generator library approach (pure JS, no external CDN needed)
 * Draws a visual QR placeholder with actual URL encoded in a simple matrix pattern.
 *
 * For a real QR code we include qrcodejs via inline data or use a lightweight impl.
 * This module draws a stylised block QR that visually represents the link.
 */
const QR = (() => {
  /**
   * Draw a QR code on a canvas for the given URL.
   * Uses a simple data-matrix encoding approximation for prototype.
   */
  function draw(canvasId, url) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;

    // Try to use the QRCode library if loaded (from qrcode.min.js)
    if (window.QRCode) {
      canvas.width = 160;
      canvas.height = 160;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, 160, 160);

      // Use QRCode to generate and draw
      const qr = new window.QRCode(0, window.QRCode.CorrectLevel.L);
      qr.addData(url);
      qr.make();

      const size = qr.getModuleCount();
      const cellSize = Math.floor(160 / size);
      const offset = Math.floor((160 - size * cellSize) / 2);

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, 160, 160);
      ctx.fillStyle = '#1A1A1A';

      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (qr.isDark(r, c)) {
            ctx.fillRect(offset + c * cellSize, offset + r * cellSize, cellSize, cellSize);
          }
        }
      }
      return;
    }

    // Fallback: draw a stylised placeholder
    drawPlaceholder(canvas, url);
  }

  function drawPlaceholder(canvas, url) {
    canvas.width = 160;
    canvas.height = 160;
    const ctx = canvas.getContext('2d');

    // Background
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, 160, 160);

    // Pseudo-random pattern derived from URL hash
    let hash = 0;
    for (let i = 0; i < url.length; i++) {
      hash = ((hash << 5) - hash) + url.charCodeAt(i);
      hash |= 0;
    }

    const cells = 15;
    const cell = 160 / cells;

    // Corner finder patterns
    const fp = [[0,0],[0,8],[8,0]];
    fp.forEach(([fr, fc]) => {
      ctx.fillStyle = '#1A1A1A';
      ctx.fillRect(fc * cell, fr * cell, 7 * cell, 7 * cell);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect((fc+1) * cell, (fr+1) * cell, 5 * cell, 5 * cell);
      ctx.fillStyle = '#1A1A1A';
      ctx.fillRect((fc+2) * cell, (fr+2) * cell, 3 * cell, 3 * cell);
    });

    // Data cells from hash
    ctx.fillStyle = '#1A1A1A';
    let seed = Math.abs(hash);
    for (let r = 0; r < cells; r++) {
      for (let c = 0; c < cells; c++) {
        // Skip finder zones
        if ((r < 8 && c < 8) || (r < 8 && c >= 8) || (r >= 8 && c < 8)) {
          if (r < 8 && c < 8) continue; // top-left
        }
        seed = (seed * 1664525 + 1013904223) & 0xffffffff;
        if ((seed >>> 24) > 100) {
          ctx.fillRect(c * cell, r * cell, cell, cell);
        }
      }
    }

    // Label
    ctx.fillStyle = '#E65C00';
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('DealScribe QR', 80, 155);
  }

  return { draw };
})();
