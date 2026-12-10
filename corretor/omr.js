/* Leitura e desenho do cartão de respostas.
   A geometria (omrLayout), o conteúdo do QR (payload) e o hash do gabarito (rowsHash)
   são os mesmos do site (index.html), para que o app leia as folhas impressas por ele. */
'use strict';
const OMR = (() => {
  const L = 'ABCDEFGH';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function hash(s) {
    let h = 1779033703 ^ s.length;
    for (let i = 0; i < s.length; i++) { h = Math.imul(h ^ s.charCodeAt(i), 3432918353); h = h << 13 | h >>> 19; }
    return () => { h = Math.imul(h ^ h >>> 16, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909); return (h ^= h >>> 16) >>> 0; };
  }
  const rowsHash = rows => { const f = hash(JSON.stringify(rows.map(r => [r.lab, r.opts, r.ans, r.pts]))); return (f() >>> 0).toString(36).slice(0, 6); };
  const payload = (pid, v, h) => 'EP1|' + pid + '|' + v + '|' + h;
  const sameShape = (a, b) => a.length === b.length && a.every((r, i) => r.opts === b[i].opts);

  /* cartão v1 (até dez/2026): folha própria, QR 230 no topo */
  function omrLayoutV1(rows) {
    const W = 1000, M = 40, y0 = 330, mo = Math.max(2, ...rows.map(r => r.opts)), colW = 96 + mo * 46,
      cols = Math.max(1, Math.min(4, Math.floor(880 / colW))), rpc = Math.max(1, Math.ceil(rows.length / cols)), cw = 880 / cols;
    const H = y0 + rpc * 42 + 90, bub = [];
    rows.forEach((r, i) => { const c = Math.floor(i / rpc), rr = i % rpc; for (let k = 0; k < r.opts; k++) bub.push({ i, k, x: 60 + c * cw + 78 + k * 46 + 18, y: y0 + rr * 42 + 21 }); });
    const mk = [[20, 20], [W - 20 - M, 20], [20, H - 20 - M], [W - 20 - M, H - 20 - M]].map(([x, y]) => ({ x, y, cx: x + M / 2, cy: y + M / 2 }));
    return { W, H, M, bub, mk, R: 15, rpc, cw, y0, qr: { x: 70, y: 70, s: 230 }, qc: [185, 185] };
  }
  /* cartão v2: compacto, QR 160 à esquerda (o mesmo do site a partir de dez/2026) */
  function omrLayoutV2(rows) {
    const W = 1000, M = 34, y0 = 60, X0 = 250, XW = 715, P = 42, RP = 40, mo = Math.max(2, ...rows.map(r => r.opts)), colW = 62 + mo * P,
      cols = Math.max(1, Math.min(4, Math.floor(XW / colW))), rpc = Math.max(1, Math.ceil(rows.length / cols)), cw = XW / cols;
    const H = Math.max(y0 + rpc * RP, y0 + 205) + 52, bub = [];
    rows.forEach((r, i) => { const c = Math.floor(i / rpc), rr = i % rpc; for (let k = 0; k < r.opts; k++) bub.push({ i, k, x: X0 + c * cw + 58 + k * P + 16, y: y0 + rr * RP + 20 }); });
    const mk = [[16, 16], [W - 16 - M, 16], [16, H - 16 - M], [W - 16 - M, H - 16 - M]].map(([x, y]) => ({ x, y, cx: x + M / 2, cy: y + M / 2 }));
    return { W, H, M, bub, mk, R: 14, rpc, cw, y0, qr: { x: 62, y: 58, s: 160 }, qc: [142, 138] };
  }
  /* cartão v3: v2 com a faixa "Nome:" dentro dos marcadores (o app guarda o recorte do nome) */
  function omrLayoutV3(rows) {
    const W = 1000, M = 34, y0 = 60, X0 = 250, XW = 715, P = 42, RP = 40, CH = 70, mo = Math.max(2, ...rows.map(r => r.opts)), colW = 62 + mo * P,
      cols = Math.max(1, Math.min(4, Math.floor(XW / colW))), rpc = Math.max(1, Math.ceil(rows.length / cols)), cw = XW / cols;
    const H = Math.max(y0 + CH + rpc * RP, y0 + 205) + 52, bub = [];
    rows.forEach((r, i) => { const c = Math.floor(i / rpc), rr = i % rpc; for (let k = 0; k < r.opts; k++) bub.push({ i, k, x: X0 + c * cw + 58 + k * P + 16, y: y0 + CH + rr * RP + 20 }); });
    const mk = [[16, 16], [W - 16 - M, 16], [16, H - 16 - M], [W - 16 - M, H - 16 - M]].map(([x, y]) => ({ x, y, cx: x + M / 2, cy: y + M / 2 }));
    return { W, H, M, bub, mk, R: 14, rpc, cw, y0, CH, nome: { x: X0, y: y0 - 8, w: 965 - X0, h: CH - 8 }, qr: { x: 62, y: 58, s: 160 }, qc: [142, 138] };
  }
  const omrLayout = (rows, layout) => layout === 'v1' ? { ...omrLayoutV1(rows), nome: { x: 320, y: 145, w: 620, h: 55 } } : layout === 'v3' ? omrLayoutV3(rows) : omrLayoutV2(rows);

  function qrSVG(text, x, y, size) {
    if (!window.qrcode) return '';
    const qr = qrcode(0, 'M'); qr.addData(text); qr.make();
    const n = qr.getModuleCount(), m = size / (n + 8); let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${(x + (c + 4) * m).toFixed(2)} ${(y + (r + 4) * m).toFixed(2)}h${m.toFixed(2)}v${m.toFixed(2)}h-${m.toFixed(2)}z`;
    return `<rect x="${x}" y="${y}" width="${size}" height="${size}" fill="#fff"/><path d="${d}" fill="#000"/>`;
  }

  /* cartão v2, idêntico ao do site; v: letra da versão ou ''; qr: texto do QR */
  function omrSVG(rows, v, qr, layout = 'v3') {
    const lay = layout === 'v2' ? omrLayoutV2(rows) : omrLayoutV3(rows);
    const txt = (x, y, s, t, w = '400', a = 'start', f = '#111') => `<text x="${x}" y="${y}" font-size="${s}" font-weight="${w}" text-anchor="${a}" fill="${f}" font-family="Arial,Helvetica,sans-serif">${esc(t)}</text>`;
    let g = lay.mk.map(m => `<rect x="${m.x}" y="${m.y}" width="${lay.M}" height="${lay.M}" fill="#000"/>`).join('');
    g += qrSVG(qr, lay.qr.x, lay.qr.y, lay.qr.s);
    g += txt(142, 252, v ? 30 : 22, v ? 'Versão ' + v : 'Prova única', '800', 'middle');
    if (lay.nome) g += txt(250, lay.y0 + 40, 17, 'Nome:', '700') + `<line x1="${250 + 62}" y1="${lay.y0 + 46}" x2="965" y2="${lay.y0 + 46}" stroke="#111" stroke-width="1.4"/>`;
    rows.forEach((r, i) => { const b = lay.bub.find(x => x.i === i && x.k === 0); g += txt(b.x - 26, b.y + 6, 17, r.lab, '800', 'end'); });
    g += lay.bub.map(b => `<circle cx="${b.x}" cy="${b.y}" r="${lay.R}" fill="none" stroke="#222" stroke-width="1.6"/>` + txt(b.x, b.y + 5, 12, rows[b.i].L[b.k], '700', 'middle', '#9a9a9a')).join('');
    return `<svg viewBox="0 0 ${lay.W} ${lay.H}" width="${lay.W}" height="${lay.H}" xmlns="http://www.w3.org/2000/svg"><rect width="${lay.W}" height="${lay.H}" fill="#fff"/>${g}</svg>`;
  }

  function homog(src, dst) {
    const A = [], bb = [];
    for (let i = 0; i < 4; i++) { const [x, y] = src[i], [u, v] = dst[i]; A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); bb.push(u); A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); bb.push(v); }
    const n = 8;
    for (let c = 0; c < n; c++) {
      let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      [A[c], A[p]] = [A[p], A[c]]; [bb[c], bb[p]] = [bb[p], bb[c]];
      for (let r = 0; r < n; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k < n; k++) A[r][k] -= f * A[c][k]; bb[r] -= f * bb[c]; }
    }
    const h = bb.map((x, i) => x / A[i][i]);
    return (x, y) => { const w = h[6] * x + h[7] * y + 1; return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w]; };
  }

  /* Só o QR: devolve {data, loc} ou null */
  function findQR(cv) {
    if (!window.jsQR) return null;
    const w = cv.width, h = cv.height, ctx = cv.getContext('2d', { willReadFrequently: true });
    let code = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'attemptBoth' });
    for (const f of [2, 3]) {
      if (code) break;
      const c2 = document.createElement('canvas'); c2.width = Math.round(w / f); c2.height = Math.round(h / f);
      const x2 = c2.getContext('2d', { willReadFrequently: true }); x2.imageSmoothingQuality = 'high'; x2.drawImage(cv, 0, 0, c2.width, c2.height);
      const c = jsQR(x2.getImageData(0, 0, c2.width, c2.height).data, c2.width, c2.height, { inversionAttempts: 'attemptBoth' });
      if (c) { for (const k in c.location) c.location[k] = { x: c.location[k].x * w / c2.width, y: c.location[k].y * h / c2.height }; code = c; }
    }
    return code ? { data: code.data, loc: code.location } : null;
  }

  const parseQR = s => { const p = String(s || '').split('|'); return p[0] === 'EP1' && p.length >= 4 ? { pid: p[1], v: p[2], h: p[3] } : null; };

  /* Lê as bolhas. rows: gabarito; qr: resultado de findQR ou null (folha sem QR, assumida em pé). */
  function readMarks(cv, rows, qr, layout) {
    const w = cv.width, h = cv.height, D = cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
    const g = new Float32Array(w * h); for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = .299 * D[j] + .587 * D[j + 1] + .114 * D[j + 2];
    const I = new Float64Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++) { let s = 0; for (let x = 0; x < w; x++) { s += g[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + s; } }
    const rad = Math.max(8, Math.round(Math.min(w, h) / 20)), dark = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      const y0 = Math.max(0, y - rad), y1 = Math.min(h, y + rad + 1);
      for (let x = 0; x < w; x++) { const x0 = Math.max(0, x - rad), x1 = Math.min(w, x + rad + 1), n = (x1 - x0) * (y1 - y0), s = I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0]; dark[y * w + x] = g[y * w + x] < s / n * .78 ? 1 : 0; }
    }
    let qb = null, jx, jy;
    if (qr) {
      const ql = qr.loc, qx = [ql.topLeftCorner.x, ql.topRightCorner.x, ql.bottomLeftCorner.x, ql.bottomRightCorner.x], qy = [ql.topLeftCorner.y, ql.topRightCorner.y, ql.bottomLeftCorner.y, ql.bottomRightCorner.y];
      const qpad = (Math.max(...qx) - Math.min(...qx)) * .2; qb = [Math.min(...qx) - qpad, Math.min(...qy) - qpad, Math.max(...qx) + qpad, Math.max(...qy) + qpad];
      jx = (qb[0] + qb[2]) / 2; jy = (qb[1] + qb[3]) / 2;
    }
    const lab = new Int32Array(w * h), cand = [], stack = []; let nl = 0;
    for (let i = 0; i < w * h; i++) {
      if (!dark[i] || lab[i]) continue; nl++;
      let a = 0, sx = 0, sy = 0, x0 = w, x1 = 0, y0 = h, y1 = 0; stack.push(i); lab[i] = nl;
      while (stack.length) {
        const p = stack.pop(), x = p % w, y = (p - x) / w; a++; sx += x; sy += y;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        if (x > 0 && dark[p - 1] && !lab[p - 1]) { lab[p - 1] = nl; stack.push(p - 1); }
        if (x < w - 1 && dark[p + 1] && !lab[p + 1]) { lab[p + 1] = nl; stack.push(p + 1); }
        if (y > 0 && dark[p - w] && !lab[p - w]) { lab[p - w] = nl; stack.push(p - w); }
        if (y < h - 1 && dark[p + w] && !lab[p + w]) { lab[p + w] = nl; stack.push(p + w); }
      }
      const bw = x1 - x0 + 1, bh = y1 - y0 + 1; if (a < 40 || bw > w / 6 || bh > h / 6) continue;
      const cx = sx / a, cy = sy / a; if (qb && cx > qb[0] && cx < qb[2] && cy > qb[1] && cy < qb[3]) continue;
      const md2 = Math.max(...[[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([px, py]) => (px - cx) ** 2 + (py - cy) ** 2)), ratio = a / md2, fill = a / (bw * bh);
      if (ratio > 1.4 && ratio < 2.6 && fill > .45 && bw / bh > .5 && bw / bh < 2) cand.push({ x: cx, y: cy, a });
    }
    const ERR = 'Não encontrei os quatro quadrados pretos dos cantos. Enquadre o cartão inteiro, com as bordas visíveis.';
    if (cand.length < 4) return { err: ERR };
    cand.sort((p, q) => q.a - p.a); const top = cand.slice(0, Math.min(cand.length, 14));
    const lay = omrLayout(rows, layout);
    const qa = P => { const c = { x: P.reduce((s, p) => s + p.x, 0) / 4, y: P.reduce((s, p) => s + p.y, 0) / 4 }, o = P.slice().sort((p, q) => Math.atan2(p.y - c.y, p.x - c.x) - Math.atan2(q.y - c.y, q.x - c.x)); let A = 0; for (let i = 0; i < 4; i++) { const p = o[i], q = o[(i + 1) % 4]; A += p.x * q.y - q.x * p.y; } return [Math.abs(A) / 2, o]; };
    const aspect = lay.H / lay.W, expSide = lay.M / (lay.mk[1].cx - lay.mk[0].cx), quads = [];
    for (let i = 0; i < top.length; i++) for (let j = i + 1; j < top.length; j++) for (let k = j + 1; k < top.length; k++) for (let l = k + 1; l < top.length; l++) {
      const P = [top[i], top[j], top[k], top[l]], as = P.map(c => c.a); if (Math.max(...as) / Math.min(...as) > 2.5) continue;
      const [A, o] = qa(P);
      if (qb) { if (!(jx > Math.min(...P.map(p => p.x)) && jx < Math.max(...P.map(p => p.x)) && jy > Math.min(...P.map(p => p.y)) && jy < Math.max(...P.map(p => p.y)))) continue; }
      else {
        /* sem QR: o tamanho dos marcadores tem de bater com a distância entre eles */
        const side = Math.sqrt(as.reduce((s, x) => s + x, 0) / 4), span = Math.sqrt(A / aspect);
        if (side / span < expSide * .6 || side / span > expSide * 1.7) continue;
      }
      quads.push([A * Math.min(...as), o]);
    }
    quads.sort((a, b) => b[0] - a[0]);
    let Hm = null;
    for (const [, best] of quads.slice(0, 400)) {
      let four;
      if (qb) {
        let ti = 0; best.forEach((p, i) => { if (Math.hypot(p.x - jx, p.y - jy) < Math.hypot(best[ti].x - jx, best[ti].y - jy)) ti = i; });
        const cw4 = [0, 1, 2, 3].map(i => best[(ti + i) % 4]); four = [cw4[0], cw4[1], cw4[3], cw4[2]];
      } else {
        const s = best.slice().sort((p, q) => p.y - q.y), t = s.slice(0, 2).sort((p, q) => p.x - q.x), b = s.slice(2).sort((p, q) => p.x - q.x);
        four = [t[0], t[1], b[0], b[1]];
      }
      const H1 = homog(lay.mk.map(m => [m.cx, m.cy]), four.map(c => [c.x, c.y]));
      if (qb) { const [qcx, qcy] = H1(lay.qc[0], lay.qc[1]); if (Math.hypot(qcx - jx, qcy - jy) > Math.max(w, h) * .04) continue; }
      Hm = H1; break;
    }
    if (!Hm) return { err: ERR };
    /* recorte do nome (ou miniatura do cartão quando o modelo não tem faixa de nome) */
    const rec = lay.nome || { x: 0, y: 0, w: lay.W, h: lay.H }, ow = Math.min(640, Math.round(rec.w * .9)), oh = Math.round(ow * rec.h / rec.w);
    const oc = document.createElement('canvas'); oc.width = ow; oc.height = oh;
    const oct = oc.getContext('2d'), od = oct.createImageData(ow, oh);
    for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) {
      const [ix, iy] = Hm(rec.x + x / ow * rec.w, rec.y + y / oh * rec.h), px = Math.round(ix), py = Math.round(iy), o = (y * ow + x) * 4;
      const gv = px >= 0 && py >= 0 && px < w && py < h ? g[py * w + px] : 255; od.data[o] = od.data[o + 1] = od.data[o + 2] = gv; od.data[o + 3] = 255;
    }
    oct.putImageData(od, 0, 0);
    const nomeImg = oc.toDataURL('image/jpeg', .6);
    const fillOf = b => {
      const [cx, cy] = Hm(b.x, b.y), [ex, ey] = Hm(b.x + lay.R, b.y), r = Math.hypot(ex - cx, ey - cy) * .62, st = Math.max(1, r / 7); let n = 0, d = 0;
      for (let dy = -r; dy <= r; dy += st) for (let dx = -r; dx <= r; dx += st) { if (dx * dx + dy * dy > r * r) continue; const x = Math.round(cx + dx), y = Math.round(cy + dy); if (x < 0 || y < 0 || x >= w || y >= h) continue; n++; d += dark[y * w + x]; }
      return { cx, cy, r: r / .62, f: n ? d / n : 0 };
    };
    const meas = lay.bub.map(b => ({ ...b, ...fillOf(b) })), fs = meas.map(m => m.f).sort((a, b) => a - b), base = fs[Math.floor(fs.length * .3)] || 0, thr = Math.max(.4, base + .28);
    /* marks[i]: índice marcado, null = em branco, -1 = mais de uma marca */
    const marks = rows.map((r, i) => { const on = meas.filter(m => m.i === i && m.f >= thr); return on.length === 1 ? on[0].k : on.length > 1 ? -1 : null; });
    return { marks, meas, nomeImg };
  }

  function drawMarks(cv, rows, marks, meas) {
    const ctx = cv.getContext('2d'); ctx.lineWidth = Math.max(2, cv.width / 400);
    for (const m of meas) {
      const r = rows[m.i], mk = marks[m.i], isAns = !r.anul && m.k === r.ans, isMk = m.k === mk || (mk === -1 && m.f >= .4);
      if (!isAns && !isMk) continue;
      ctx.strokeStyle = isMk && (isAns || r.anul) ? '#1d7a4c' : isMk ? '#c62828' : '#d99a00';
      ctx.beginPath(); ctx.arc(m.cx, m.cy, m.r * 1.15, 0, 7); ctx.stroke();
    }
  }

  return { L, esc, hash, rowsHash, payload, sameShape, omrLayout, omrSVG, findQR, parseQR, readMarks, drawMarks };
})();
