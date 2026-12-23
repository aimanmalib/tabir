// The hero's pixel world, drawn on a canvas and inlined into the page by jana.ts. Plain browser JS, no imports, no
// regex lookbehind (Safari < 16.4). Agents with calls in the window walk to the curtain and hand a request to the
// sealed contract, which reads Cloudflare for them; how often each one goes follows its real share of calls, and a
// refused call bounces back at the rate the log shows. Agents with no calls stay at their desks. Colours come from
// the page's custom properties, so the scene follows the light and dark themes.
/* global window, document, getComputedStyle, matchMedia, requestAnimationFrame, MutationObserver, IntersectionObserver */
(function () {
  var kanvas = document.getElementById("dunia");
  if (!kanvas || !kanvas.getContext) return;
  var ctx = kanvas.getContext("2d");
  var W = 192, H = 104;
  var data;
  try { data = JSON.parse(kanvas.getAttribute("data-dunia") || "{}"); } catch { return; }
  var ejen = (data.ejen || []).slice(0, 6);
  var zon = Math.max(0, Math.min(96, data.zon || 0));
  var jumlahSemua = ejen.reduce(function (a, e) { return a + e.n; }, 0);
  var peluangNafi = jumlahSemua > 0 ? Math.min(0.5, (data.nafi || 0) / jumlahSemua) : 0;
  var diam = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  var ORANG = ["..hhhh..", ".hhhhhh.", ".hsesesh", "..ssss..", "..bbbb..", ".bbbbbb.", "sbbbbbbs", ".bbbbbb.", "..dddd.."];
  var KAKI = [["..d..d..", "..d..d..", ".dd..dd."], ["..d..d..", ".d...d..", "dd...dd."], ["..d..d..", "..d...d.", ".dd...dd"]];
  // Two desks a row; a third row, closer together, once there are more than four agents.
  var MEJA = ejen.length > 4 ? [[8, 32], [44, 32], [8, 56], [44, 56], [8, 80], [44, 80]] : [[8, 34], [44, 34], [8, 70], [44, 70]];
  // These read public DNS, not an account: their requests go to the cloud and light no zone.
  var DNS_AWAM = { awam: true, pantau: true };
  var PINTU = 74, SLOT_Y = 52;

  var w = {};
  function baca() {
    var g = getComputedStyle(kanvas);
    ["kertas", "lapik", "dakwat", "kelabu", "garis", "nila", "nila-2", "nila-3", "hijau", "kesumba", "meterai", "kulit-1", "kulit-2", "rambut",
      "ej-pengawal", "ej-siasat", "ej-interaktif", "ej-deploy", "ej-awam", "ej-pantau"].forEach(function (k) { w[k] = g.getPropertyValue("--" + k).trim() || "#888"; });
  }
  function kotak(x, y, l, t, c) { ctx.fillStyle = c; ctx.fillRect(x | 0, y | 0, l, t); }
  function sprit(baris, x, y, peta, balik) {
    for (var r = 0; r < baris.length; r++) for (var c = 0; c < baris[r].length; c++) {
      var k = baris[r][balik ? baris[r].length - 1 - c : c];
      if (k !== "." && peta[k]) kotak(x + c, y + r, 1, 1, peta[k]);
    }
  }

  var orang = ejen.map(function (e, i) {
    var m = MEJA[i];
    return { peranan: e.p, n: e.n, lampu: Math.min(14, e.b || 0), mx: m[0] + 3, my: m[1] - 1, x: m[0] + 3, y: m[1] - 1, keadaan: "duduk", masa: 0, nafi: false, langkah: 0 };
  });
  var bungkus = null, zonNyala = {}, meteraiNyala = 0, meteraiWarna = "", rehat = 1.2;

  function warnaEjen(o) { return w["ej-" + o.peranan] || w.nila; }
  function pilih() {
    var calon = orang.filter(function (o) { return o.n > 0; });
    var jumlah = calon.reduce(function (a, o) { return a + o.n; }, 0);
    if (!jumlah) return null;
    var r = Math.random() * jumlah;
    for (var i = 0; i < calon.length; i++) { r -= calon[i].n; if (r <= 0) return calon[i]; }
    return calon[calon.length - 1];
  }
  function gerak(o, tx, ty, dt) {
    var dx = tx - o.x, dy = ty - o.y, d = Math.sqrt(dx * dx + dy * dy), v = 22 * dt;
    if (d <= v) { o.x = tx; o.y = ty; return true; }
    o.x += dx / d * v; o.y += dy / d * v; o.langkah += dt; return false;
  }

  function kemas(dt) {
    meteraiNyala = Math.max(0, meteraiNyala - dt);
    Object.keys(zonNyala).forEach(function (k) { zonNyala[k] -= dt; if (zonNyala[k] <= 0) delete zonNyala[k]; });
    var sibuk = orang.some(function (o) { return o.keadaan !== "duduk"; });
    if (!sibuk && (rehat -= dt) <= 0) {
      var o = pilih();
      if (o) { o.keadaan = "pergi"; o.nafi = Math.random() < peluangNafi; o.ty = SLOT_Y - 12 + (orang.indexOf(o) % 2) * 4; }
      rehat = 0.9 + Math.random() * 1.4;
    }
    orang.forEach(function (o) {
      if (o.keadaan === "pergi" && gerak(o, PINTU, o.ty, dt)) {
        o.keadaan = "tunggu";
        bungkus = { x: PINTU + 8, y: SLOT_Y, fasa: "masuk", o: o, warna: warnaEjen(o) };
      } else if (o.keadaan === "balik" && gerak(o, o.mx, o.my, dt)) { o.keadaan = "duduk"; o.langkah = 0; }
    });
    if (!bungkus) return;
    var b = bungkus, laju = 60 * dt;
    if (b.fasa === "masuk") {
      b.x += laju * 0.4;
      if (b.x >= 90) {
        meteraiNyala = 0.6;
        if (b.o.nafi) { meteraiWarna = w.kesumba; b.fasa = "tolak"; b.warna = w.kesumba; }
        else { meteraiWarna = w.meterai; b.fasa = "awan"; b.x = 108; b.sx = 108; b.sy = SLOT_Y; b.t = 0; b.zon = zon && !DNS_AWAM[b.o.peranan] ? (Math.random() * zon) | 0 : -1; }
      }
    } else if (b.fasa === "tolak") {
      b.x -= laju * 0.6; b.y += Math.sin(b.x / 2) * 0.3;
      if (b.x <= PINTU + 6) { bungkus = null; b.o.keadaan = "balik"; }
    } else if (b.fasa === "awan" || b.fasa === "pulang") {
      b.t += dt / 0.9;
      var hx = b.fasa === "awan" ? (b.zon >= 0 ? 123 + (b.zon % 12) * 5 : 154) : 108;
      var hy = b.fasa === "awan" ? (b.zon >= 0 ? 45 + ((b.zon / 12) | 0) * 5 : 26) : SLOT_Y;
      var t = Math.min(1, b.t);
      b.x = b.sx + (hx - b.sx) * t; b.y = b.sy + (hy - b.sy) * t - Math.sin(t * Math.PI) * 14;
      if (t >= 1) {
        if (b.fasa === "awan") { if (b.zon >= 0) zonNyala[b.zon] = 1.4; b.fasa = "pulang"; b.sx = b.x; b.sy = b.y; b.t = 0; b.warna = w.hijau; }
        else { meteraiNyala = 0.4; meteraiWarna = w.hijau; bungkus = null; b.o.keadaan = "balik"; }
      }
    }
  }

  function lukisLatar(masa) {
    ctx.clearRect(0, 0, W, H);
    kotak(0, 24, 80, 80, w.lapik);
    for (var gx = 0; gx < 80; gx += 8) kotak(gx, 24, 1, 80, w.garis);
    for (var gy = 24; gy < H; gy += 8) kotak(0, gy, 80, 1, w.garis);
    kotak(0, 23, 80, 1, w.kelabu);
    // The curtain: pleats that sway a pixel either way, row by row.
    var lipat = [w["nila-3"], w["nila-2"], w.nila, w["nila-2"]];
    for (var y = 6; y < 100; y++) {
      var anjak = diam ? 0 : Math.round(Math.sin(y / 9 + masa * 1.6) * 1.2);
      for (var x = 84; x < 110; x++) {
        if (y > 96 && (x + Math.floor(y)) % 3 === 0) continue;
        kotak(x, y, 1, 1, lipat[(((x + anjak) >> 1) % 4 + 4) % 4]);
      }
    }
    kotak(81, 4, 32, 2, w.dakwat);
    // The contract: a sealed box in front of the curtain.
    kotak(87, 40, 20, 24, w.dakwat); kotak(88, 41, 18, 22, w.lapik);
    kotak(86, SLOT_Y - 1, 2, 3, w.dakwat); kotak(106, SLOT_Y - 1, 2, 3, w.dakwat);
    var m = meteraiNyala > 0 ? meteraiWarna : w.meterai;
    for (var a = 0; a < 16; a++) {
      var sx = Math.round(97 + Math.cos(a / 16 * Math.PI * 2) * 5), sy = Math.round(50 + Math.sin(a / 16 * Math.PI * 2) * 5);
      kotak(sx, sy, 1, 1, m);
    }
    kotak(96, 47, 2, 2, m); kotak(96.5, 49, 1, 3, m);
    if (meteraiNyala > 0) { kotak(91, 58, 12, 2, m); }
    // Cloudflare: a cloud and one square per zone (counts only).
    var awan = [[136, 22, 9], [148, 16, 11], [162, 21, 9], [172, 25, 6]];
    for (var cy = 4; cy < 34; cy++) for (var cx = 124; cx < 182; cx++) {
      var dalam = false, tepi = false;
      awan.forEach(function (c) { var d = Math.sqrt((cx - c[0]) * (cx - c[0]) + (cy - c[1]) * (cy - c[1])); if (d < c[2]) dalam = true; else if (d < c[2] + 1) tepi = true; });
      if (cy > 30) { if (cy === 31 && cx > 128 && cx < 178) tepi = true; dalam = false; }
      if (dalam) kotak(cx, cy, 1, 1, w.lapik); else if (tepi) kotak(cx, cy, 1, 1, w.kelabu);
    }
    for (var z = 0; z < zon; z++) {
      var zx = 122 + (z % 12) * 5, zy = 44 + ((z / 12) | 0) * 5;
      kotak(zx, zy, 4, 4, zonNyala[z] ? w.hijau : w.garis);
    }
  }

  function lukisOrang(o, i) {
    var peta = { h: w.rambut, s: w[i % 2 ? "kulit-2" : "kulit-1"], e: w.rambut, b: warnaEjen(o), d: w.kelabu };
    var m = MEJA[i], aktif = o.n > 0;
    if (o.keadaan === "duduk") {
      sprit(ORANG, o.mx, o.my, peta, false);
      if (aktif && !diam && (Date.now() / 260 | 0) % 2) kotak(o.mx + 1, o.my + 6, 1, 1, peta.b);
    }
    // Desk and monitor; the screen lights in the agent's colour when it has calls in the window.
    kotak(m[0], m[1] + 8, 24, 2, w.dakwat); kotak(m[0] + 1, m[1] + 10, 1, 6, w.dakwat); kotak(m[0] + 22, m[1] + 10, 1, 6, w.dakwat);
    kotak(m[0] + 13, m[1] - 1, 9, 7, w.dakwat); kotak(m[0] + 14, m[1], 7, 5, aktif ? warnaEjen(o) : w.garis); kotak(m[0] + 17, m[1] + 6, 1, 2, w.dakwat);
    // One lamp under the desk for each watched domain, as far as they fit; the caption has the number.
    for (var l = 0; l < o.lampu; l++) kotak(m[0] + 2 + (l % 7) * 3, m[1] + 11 + (l / 7 | 0) * 3, 2, 2, warnaEjen(o));
    if (o.keadaan !== "duduk") {
      var f = o.keadaan === "tunggu" ? 0 : 1 + ((o.langkah * 6) | 0) % 2;
      var balik = o.keadaan === "balik";
      sprit(ORANG.concat(KAKI[f]), o.x, o.y, peta, balik);
    }
  }

  function lukis(masa) {
    lukisLatar(masa);
    orang.forEach(lukisOrang);
    if (bungkus) { kotak(bungkus.x - 1, bungkus.y - 1, 4, 3, w.dakwat); kotak(bungkus.x, bungkus.y, 2, 1, bungkus.warna); }
  }

  function saiz() {
    var nisbah = window.devicePixelRatio || 1;
    var s = Math.max(1, Math.round(kanvas.clientWidth * nisbah / W));
    if (kanvas.width !== W * s) { kanvas.width = W * s; kanvas.height = H * s; }
    ctx.setTransform(s, 0, 0, s, 0, 0);
    ctx.imageSmoothingEnabled = false;
  }

  var nampak = true, lepas = 0, mula = 0;
  function bingkai(kini) {
    if (!mula) mula = kini;
    var dt = Math.min(0.1, (kini - lepas) / 1000 || 0);
    if (kini - lepas >= 80) { lepas = kini; kemas(dt); lukis((kini - mula) / 1000); }
    if (nampak && !document.hidden) requestAnimationFrame(bingkai); else jalan = false;
  }
  var jalan = false;
  function hidup() { if (!jalan && !diam && nampak && !document.hidden) { jalan = true; lepas = performance.now(); requestAnimationFrame(bingkai); } }
  function semula() { baca(); saiz(); lukis(0); }

  semula();
  window.addEventListener("resize", semula);
  if (window.MutationObserver) new MutationObserver(semula).observe(document.documentElement, { attributes: true, attributeFilter: ["data-tema"] });
  if (window.matchMedia) { var mq = matchMedia("(prefers-color-scheme: dark)"); if (mq.addEventListener) mq.addEventListener("change", semula); }
  document.addEventListener("visibilitychange", hidup);
  if (window.IntersectionObserver) new IntersectionObserver(function (e) { nampak = e[0].isIntersecting; hidup(); }).observe(kanvas);
  hidup();
})();
