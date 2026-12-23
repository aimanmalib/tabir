// "Watch this domain" in the browser (ADR-0027), inlined after semak.js on the check page (the offer on an answer)
// and on the watch page (/check/watch/). The page key sits after the # of the link, which browsers do not send; the
// script passes it in a POST body. This browser remembers the key so that its owner can find the page again, one watch
// at a time; the domain itself is never kept with it. The answer a watch was asked from goes to the watch page through
// this tab's sessionStorage and leaves it when the agent's first answer arrives (ADR-0030). Written with textContent.
/* global document, location */
(function (g) {
  "use strict";
  var SIMPAN = "tabir-pantau";
  var BAWA = "tabir-pantau-jawapan";
  var KUNCI = /^[0-9a-f]{32}$/;
  var S = g.TabirSemak;
  var HARI = 86400000;

  function ingat(k) { try { if (k) localStorage.setItem(SIMPAN, k); else localStorage.removeItem(SIMPAN); } catch { /* private mode */ } }
  function diingat() { try { var k = localStorage.getItem(SIMPAN); return KUNCI.test(k || "") ? k : null; } catch { return null; } }

  /** Keep the check's answer for the watch page of the same tab; null = forget it. */
  function bawa(domain, jawapan) {
    try {
      if (jawapan) sessionStorage.setItem(BAWA, JSON.stringify({ domain: domain, masa: jawapan.masa, semakan: jawapan.semakan }));
      else sessionStorage.removeItem(BAWA);
    } catch { /* private mode: the page waits for the agent */ }
  }
  /** The answer brought from the check page, only for the domain it was about. */
  function dibawa(domain) {
    try {
      var j = JSON.parse(sessionStorage.getItem(BAWA) || "null");
      return j && j.domain === domain && j.semakan && j.semakan.wujud === true ? j : null;
    } catch { return null; }
  }

  /** `2026-12-22T21:05:00Z` as `2026-12-22 21:05 UTC`. */
  function waktu(iso) { return String(iso || "").slice(0, 16).replace("T", " ") + " UTC"; }

  /** One POST. Resolves `{ ok, status, isi, mesej }`; a sentence of the service wins over the page's own. */
  function tanya(cfg, badan, ambil) {
    badan.bahasa = cfg.bahasa;
    return ambil(cfg.api, {
      method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(badan),
      cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer",
    }).then(function (r) {
      return r.json().then(function (j) { return j; }, function () { return null; }).then(function (j) {
        // A 404 that is not the service's own (no such route, a proxy's page) must not read as "your watch has ended".
        var kenal = !!j && typeof j === "object" && (r.ok || typeof j.kod === "string");
        return { ok: r.ok && kenal, tiada: kenal && j.kod === "pantau_tiada", isi: j, mesej: (kenal && j.mesej) || cfg.teks.rangkaian };
      });
    }, function () { return { ok: false, tiada: false, isi: null, mesej: cfg.teks.rangkaian }; });
  }

  /**
   * The watch as folds of a curtain, one for each day: `{ lepas, ubah }`, drawn up to today, and marked where something
   * changed. Counted back from the end, so it needs no start time from the server. Pure, for the tests.
   */
  function lipatan(tamat, hari, perubahan, kini) {
    var mula = Date.parse(tamat) - hari * HARI;
    var out = [];
    for (var i = 0; i < hari; i++) out.push({ lepas: kini >= mula + i * HARI, ubah: false });
    (perubahan || []).forEach(function (p) {
      var i = Math.floor((Date.parse(p.masa) - mula) / HARI);
      if (out[i]) out[i].ubah = true;
    });
    return out;
  }

  function el(doc, nama, kelas, teks) {
    var e = doc.createElement(nama);
    if (kelas) e.className = kelas;
    if (teks !== undefined) e.textContent = teks;
    return e;
  }
  function pautan(doc, href, teks, kelas) { var a = el(doc, "a", kelas || "", teks); a.setAttribute("href", href); return a; }

  /**
   * The offer on an answer of the check page, twice: a line under the name, seen without scrolling, and the full
   * explanation at the end. One request for both: pressing either button disables the pair, and a refusal is said beside
   * the one that was pressed. A browser that already watches a domain gets the way back to it instead.
   */
  function tawar(doc, cfg, hasil) {
    var t = cfg.teks;
    var ada = diingat();
    var butang = [];

    var minta = function (status) {
      butang.forEach(function (b) { b.disabled = true; b.textContent = t.butang_sibuk; });
      status.className = "semak-status";
      status.textContent = "";
      return tanya(cfg, { tindakan: "minta", domain: hasil.domain }, g.fetch.bind(g)).then(function (h) {
        if (h.ok && KUNCI.test(h.isi.kunci)) {
          ingat(h.isi.kunci);
          bawa(hasil.domain, hasil.jawapan);
          location.assign(cfg.ke + "#" + h.isi.kunci);
          return;
        }
        butang.forEach(function (b) { b.disabled = false; b.textContent = t.butang; });
        status.className = "semak-status ralat";
        status.textContent = h.mesej;
      });
    };

    /** The button and its status line, or the link to the watch this browser has. */
    var tindakan = function (kotak) {
      if (ada) { kotak.appendChild(pautan(doc, cfg.ke, t.tawar_buka, "butang")); return; }
      var b = el(doc, "button", "butang", t.butang);
      b.type = "button";
      var status = el(doc, "p", "semak-status");
      status.setAttribute("role", "status");
      b.addEventListener("click", function () { void minta(status); });
      butang.push(b);
      kotak.appendChild(b);
      kotak.appendChild(status);
    };

    var ringkas = el(doc, "div", "tawar-ringkas");
    ringkas.appendChild(el(doc, "p", "", ada ? t.ringkas_ada : t.ringkas));
    tindakan(ringkas);

    var penuh = el(doc, "section", "tawar-pantau");
    penuh.appendChild(el(doc, "h2", "", t.tawar_tajuk));
    penuh.appendChild(el(doc, "p", "", ada ? t.tawar_ada : t.tawar_ayat));
    tindakan(penuh);
    if (!ada) penuh.appendChild(el(doc, "p", "hasil-nota", t.tawar_simpan));
    return { ringkas: ringkas, penuh: penuh };
  }

  function tirai(doc, cfg, h) {
    var lipat = lipatan(h.tamat, cfg.hari, h.perubahan, Date.now());
    var ubah = lipat.filter(function (l) { return l.ubah; }).length;
    var n = lipat.filter(function (l) { return l.lepas; }).length;
    var fig = el(doc, "figure", "tirai-hari");
    var jalur = el(doc, "div", "tirai-lipat");
    jalur.setAttribute("aria-hidden", "true");
    lipat.forEach(function (l) { jalur.appendChild(el(doc, "span", (l.lepas ? "lepas" : "") + (l.ubah ? " ubah" : ""))); });
    fig.appendChild(jalur);
    fig.appendChild(el(doc, "figcaption", "", S.isi(cfg.teks[ubah === 0 ? "tirai_tiada" : ubah === 1 ? "tirai_satu" : "tirai"], {
      n: n, hari: cfg.hari, ubah: ubah, tamat: waktu(h.tamat),
    })));
    return fig;
  }

  function berubah(doc, cfg, h) {
    var t = cfg.teks;
    var sek = el(doc, "section", "berubah");
    sek.appendChild(el(doc, "h2", "", t.ubah_tajuk));
    if (!h.perubahan.length) {
      sek.appendChild(el(doc, "p", "", t.ubah_tiada));
      return sek;
    }
    var ol = el(doc, "ol", "resit senarai-ubah");
    h.perubahan.forEach(function (p) {
      var li = el(doc, "li");
      li.appendChild(el(doc, "span", "ubah-bahagian", p.bahagian.map(function (b) {
        return cfg.semak["label_" + (b === "wujud" ? "nama" : b)] || b;
      }).join(", ")));
      var m = el(doc, "time", "", waktu(p.masa));
      m.setAttribute("datetime", p.masa);
      li.appendChild(m);
      ol.appendChild(li);
    });
    sek.appendChild(ol);
    return sek;
  }

  /** The watch page's body for one answer of the service. */
  function lukis(doc, kotak, cfg, j) {
    var t = cfg.teks;
    var h = j.hasil;
    kotak.textContent = "";
    var nota = j.dijeda ? t.dijeda : h && h.status === "habis" ? t.habis
      : h && h.status === "gagal" ? S.isi(t.gagal_baca, { masa: waktu(h.seterusnya) }) : "";
    if (nota) kotak.appendChild(el(doc, "p", "pantau-nota", nota));
    if (h && h.semakan) {
      bawa(j.domain, null);
    } else {
      var asal = dibawa(j.domain);
      if (asal) {
        kotak.appendChild(el(doc, "p", "pantau-asal", S.isi(t.asal, { masa: waktu(asal.masa) }) + (nota ? "" : " " + t.asal_ejen)));
        if (!nota) kotak.appendChild(el(doc, "p", "semak-status sedang", t.tunggu));
        var jawapan = el(doc, "div", "semak-hasil");
        S.lukis(doc, jawapan, j.domain, asal, { julat: cfg.julat, teks: Object.assign({}, cfg.semak, { simpan: t.simpan }) });
        kotak.appendChild(jawapan);
        return;
      }
      var tunggu = el(doc, "div", "semak-hasil");
      tunggu.appendChild(el(doc, "p", "hasil-nama", j.domain));
      if (!nota) tunggu.appendChild(el(doc, "p", "semak-status sedang", t.tunggu));
      tunggu.appendChild(el(doc, "p", "hasil-nota", t.simpan));
      kotak.appendChild(tunggu);
      return;
    }
    kotak.appendChild(tirai(doc, cfg, h));
    var hasil = el(doc, "div", "semak-hasil");
    S.lukis(doc, hasil, j.domain, { masa: h.masa, semakan: h.semakan }, {
      julat: cfg.julat, teks: Object.assign({}, cfg.semak, { simpan: (h.status === "ok" && !j.dijeda ? S.isi(t.seterusnya, { masa: waktu(h.seterusnya) }) + " " : "") + t.simpan }),
    });
    kotak.appendChild(hasil);
    kotak.appendChild(berubah(doc, cfg, h));
  }

  function cincang(teks) {
    return g.crypto.subtle.digest("SHA-256", new TextEncoder().encode(teks)).then(function (b) {
      return Array.from(new Uint8Array(b), function (x) { return x.toString(16).padStart(2, "0"); }).join("");
    });
  }
  /**
   * The bot's link for a watch (ADR-0032). Its code comes from the key by two hashes, so Telegram never sees anything
   * that opens the page. The server makes the same code from the id it keeps.
   */
  function pautanTelegram(cfg, kunci) {
    return cincang(kunci).then(function (id) { return cincang("telegram:" + id); }).then(function (h) {
      return "https://t.me/" + cfg.bot + "?start=" + h.slice(0, 32) + "_" + cfg.bahasa;
    });
  }

  function halaman(doc, cfg) {
    var t = cfg.teks;
    var id = function (n) { return doc.getElementById("pantau-" + n); };
    var kotak = id("hasil");
    var status = id("status");
    var alat = id("alat");
    var kongsi = id("kongsi");
    if (kongsi) kongsi.appendChild(S.kongsi(doc, cfg.kongsi));
    var telegram = g.crypto && g.crypto.subtle ? id("telegram") : null;
    var tanyaHenti = id("sahkan");
    var bHenti = id("henti");
    var kunci = null;
    var lama = "";
    var ambil = g.fetch.bind(g);

    var kata = function (teks, kelas) { status.textContent = teks; status.className = "semak-status" + (kelas ? " " + kelas : ""); };
    /** Copy, Stop and Share belong to an open watch. */
    var papar = function (buka) { alat.hidden = !buka; if (kongsi) kongsi.hidden = !buka; if (telegram && !buka) telegram.hidden = true; };
    /** Offer the bot until a chat is connected; after that, say whether its messages are on. */
    var paparTelegram = function (hasil) {
      if (!telegram) return;
      var ada = hasil && hasil.telegram;
      var k = kunci;
      id("telegram-ayat").textContent = ada === "ada" ? t.telegram_ada : ada === "tamat" ? t.telegram_tamat : t.telegram_ayat;
      id("telegram-buka").hidden = !!ada;
      if (ada) { telegram.hidden = false; return; }
      pautanTelegram(cfg, k).then(function (u) {
        if (k !== kunci) return;
        id("telegram-buka").setAttribute("href", u);
        telegram.hidden = false;
      }, function () { telegram.hidden = true; });
    };
    var tutup = function (teks) {
      kunci = null;
      bawa(null, null);
      lama = "";
      kotak.textContent = "";
      papar(false);
      tanyaHenti.hidden = true;
      id("mula").hidden = false;
      kata(teks, "");
    };

    var muat = function () {
      if (!kunci) return Promise.resolve();
      var k = kunci;
      return tanya(cfg, { tindakan: "baca", kunci: k }, ambil).then(function (h) {
        if (k !== kunci) return;
        if (h.ok) {
          kata("", "");
          papar(true);
          paparTelegram(h.isi.hasil);
          // Drawn again only when something is new: a reader's place on the page is not lost every minute.
          var baharu = JSON.stringify(h.isi);
          if (baharu !== lama) { lama = baharu; lukis(doc, kotak, cfg, h.isi); }
        } else if (h.tiada) {
          if (diingat() === k) ingat(null);
          tutup(h.mesej);
        } else {
          kata(h.mesej, "ralat");
        }
      });
    };

    var mula = function () {
      var k = location.hash.slice(1);
      if (!k && diingat()) { location.replace("#" + diingat()); return; }
      lama = "";
      kotak.textContent = "";
      tanyaHenti.hidden = true;
      papar(false);
      if (!k) { tutup(t.tiada_kunci); return; }
      id("mula").hidden = true;
      kunci = k;
      kata(t.membuka, "sedang");
      void muat();
    };

    var salin = id("salin");
    if (!g.navigator.clipboard) salin.hidden = true;
    salin.addEventListener("click", function () {
      g.navigator.clipboard.writeText(location.href).then(function () {
        salin.textContent = t.disalin;
        setTimeout(function () { salin.textContent = t.salin; }, 4000);
      }, function () { kata(t.salin_gagal, "ralat"); });
    });
    bHenti.addEventListener("click", function () { tanyaHenti.hidden = false; id("ya").focus(); });
    id("tidak").addEventListener("click", function () { tanyaHenti.hidden = true; bHenti.focus(); });
    id("ya").addEventListener("click", function () {
      var k = kunci;
      if (!k) return;
      id("ya").disabled = true;
      tanya(cfg, { tindakan: "henti", kunci: k }, ambil).then(function (h) {
        id("ya").disabled = false;
        if (!h.ok && !h.tiada) { kata(h.mesej, "ralat"); return; }
        if (diingat() === k) ingat(null);
        tutup(h.ok ? t.dihenti : h.mesej);
        // The dead link leaves the address bar; removing it must not start the page over.
        g.history.replaceState(null, "", location.pathname);
        status.focus();
      });
    });
    g.addEventListener("hashchange", mula);
    setInterval(function () { if (!doc.hidden) void muat(); }, cfg.ulang_ms);
    mula();
  }

  function sedia(doc) {
    var data = doc.getElementById("pantau-data");
    if (!data) return;
    var cfg;
    try { cfg = JSON.parse(data.textContent || "{}"); } catch { return; }
    if (doc.getElementById("pantau-hasil")) halaman(doc, cfg);
    else doc.addEventListener("tabir-hasil", function (ev) {
      if (ev.detail.jawapan.semakan.wujud !== true) return;
      var kotak = ev.detail.kotak;
      var dua = tawar(doc, cfg, ev.detail);
      kotak.insertBefore(dua.ringkas, kotak.querySelector(".hasil-senarai"));
      kotak.appendChild(dua.penuh);
    });
  }

  g.TabirPantau = { tanya: tanya, lipatan: lipatan, waktu: waktu, tawar: tawar, lukis: lukis, pautanTelegram: pautanTelegram };
  if (typeof document !== "undefined") sedia(document);
})(globalThis);
