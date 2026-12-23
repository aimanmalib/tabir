// The public domain check in the browser (ADR-0023), inlined into the dashboard and the check page by jana.ts.
// Plain browser JS, no imports, no regex lookbehind (Safari < 16.4). The name a visitor types goes in a POST body
// only: never into the address bar, the history or a query string. From the dashboard hero it is handed to the check
// page through sessionStorage and removed as soon as it is read. Every sentence comes from the page's language file
// (the JSON block `semak-data`); answers are written with textContent, so nothing from the network is parsed as HTML.
/* global document, location */
(function (g) {
  "use strict";
  var SIMPAN = "tabir-semak-domain";
  var SVG = "http://www.w3.org/2000/svg";

  /** `{x}` placeholders filled from `nilai`; unknown ones stay as written. */
  function isi(templat, nilai) {
    return String(templat || "").replace(/\{(\w+)\}/g, function (m, n) {
      return nilai && Object.prototype.hasOwnProperty.call(nilai, n) ? String(nilai[n]) : m;
    });
  }

  /** What the visitor typed, as a bare name: scheme, login, port, path, query and the final dot dropped. */
  function bersih(teks) {
    var s = String(teks || "").trim().toLowerCase();
    s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//, "");
    s = s.split(/[/?#\s]/)[0];
    var at = s.lastIndexOf("@");
    if (at >= 0) s = s.slice(at + 1);
    s = s.replace(/:\d*$/, "").replace(/\.+$/, "");
    return s;
  }

  function ip4(s) {
    var p = String(s).split(".");
    if (p.length !== 4) return null;
    var n = [];
    for (var i = 0; i < 4; i++) {
      if (!/^\d{1,3}$/.test(p[i]) || +p[i] > 255) return null;
      n.push(+p[i]);
    }
    return n;
  }

  /** An IPv6 address as eight 16-bit groups, or null. */
  function ip6(s) {
    var t = String(s).toLowerCase();
    if (t.indexOf(":") < 0 || !/^[0-9a-f:.]+$/.test(t)) return null;
    var dua = t.split("::");
    if (dua.length > 2) return null;
    var kumpul = function (bahagian) {
      if (!bahagian) return [];
      var out = [];
      var k = bahagian.split(":");
      for (var i = 0; i < k.length; i++) {
        var v = ip4(k[i]);
        if (v && i === k.length - 1) { out.push(v[0] * 256 + v[1], v[2] * 256 + v[3]); continue; }
        if (!/^[0-9a-f]{1,4}$/.test(k[i])) return null;
        out.push(parseInt(k[i], 16));
      }
      return out;
    };
    var kiri = kumpul(dua[0]);
    var kanan = dua.length === 2 ? kumpul(dua[1]) : [];
    if (!kiri || !kanan) return null;
    var kosong = 8 - kiri.length - kanan.length;
    if ((dua.length === 2 && kosong < 1) || (dua.length === 1 && kosong !== 0)) return null;
    var semua = kiri.slice();
    for (var z = 0; z < kosong; z++) semua.push(0);
    return semua.concat(kanan);
  }

  /** Whether `alamat` lies in any of the CIDR ranges (IPv4 and IPv6 mixed). */
  function dalamJulat(alamat, julat) {
    var a4 = ip4(alamat);
    var a6 = a4 ? null : ip6(alamat);
    if (!a4 && !a6) return false;
    for (var j = 0; j < (julat || []).length; j++) {
      var bahagian = String(julat[j]).split("/");
      var bit = parseInt(bahagian[1], 10);
      var asas = a4 ? ip4(bahagian[0]) : ip6(bahagian[0]);
      if (!asas || isNaN(bit)) continue;
      var lebar = a4 ? 8 : 16;
      var a = a4 || a6;
      var sama = true;
      for (var i = 0; i < a.length && bit > 0 && sama; i++) {
        var ambil = Math.min(bit, lebar);
        var topeng = ((1 << ambil) - 1) << (lebar - ambil);
        if ((a[i] & topeng) !== (asas[i] & topeng)) sama = false;
        bit -= ambil;
      }
      if (sama) return true;
    }
    return false;
  }

  /**
   * What to add for each missing record, by row: `{ spf?, dmarc?, caa? }`, each `{ ayat, salin: [{ label, nilai }] }`.
   * Records sit between backticks in the sentences. A strict record (`-all`, p=reject) can stop a domain's own mail, so it
   * is offered only where the answer says there is none: no mail server, and no SPF record that lets a server send.
   * Mail that could not be read counts as mail (ADR-0034).
   */
  function langkah(s, teks, pembekal) {
    var hasil = {};
    if (!s || s.wujud !== true) return hasil;
    var status = function (r) { return r ? r.status : "tidak_diketahui"; };
    var mel = status(s.mel);
    var terima = mel !== "tiada" && mel !== "menolak";
    var hantarMel = status(s.spf) !== "tiada" && !(status(s.spf) === "ada" && s.spf.dasar === "fail");
    var satu = function (kunci) {
      var nilai = (teks[kunci].match(/`v=[^`]+`/g) || []).map(function (n) { return n.slice(1, -1); });
      return { ayat: teks[kunci], salin: nilai.map(function (n) { return { label: teks.salin, nilai: n }; }) };
    };
    if (status(s.spf) === "tiada") {
      hasil.spf = !terima ? satu("langkah_spf_tanpa") : {
        ayat: [teks.langkah_spf_mel].concat((pembekal || []).map(function (p) { return isi(teks.langkah_spf_pembekal, p); })).join(" "),
        salin: (pembekal || []).map(function (p) { return { label: isi(teks.salin_nama, p), nilai: p.nilai }; }),
      };
    }
    if (status(s.dmarc) === "tiada") hasil.dmarc = satu(terima || hantarMel ? "langkah_dmarc_mel" : "langkah_dmarc_tanpa");
    if (status(s.caa) === "tiada") hasil.caa = satu("langkah_caa");
    return hasil;
  }

  var MARKAH = { baik: "baik", perhati: "perhati", awas: "awas", tiada: "tiada" };

  /**
   * One answer as rows of plain sentences: `{ kunci, keadaan, ayat, butir: [{ teks, tanda?, tandaKelas? }] }`.
   * `keadaan` picks the mark and colour (baik, perhati, awas, tiada). Pure, so the sentences are tested without a DOM.
   */
  function tafsir(s, teks, julat) {
    var t = function (k, n) { return isi(teks[k] || k, n); };
    var baris = [];
    if (!s || s.wujud !== true) {
      baris.push({ kunci: "nama", keadaan: MARKAH.tiada, ayat: t("tiada_wujud"), butir: [] });
      return baris;
    }
    var al = s.alamat || {};
    var semua = (al.ipv4 || []).concat(al.ipv6 || []);
    var luar = semua.filter(function (a) { return !dalamJulat(a, julat); });
    baris.push({
      kunci: "alamat",
      keadaan: semua.length === 0 ? MARKAH.tiada : luar.length === 0 ? MARKAH.baik : MARKAH.perhati,
      ayat: semua.length === 0 ? t("alamat_tiada")
        : luar.length === 0 ? t(semua.length === 1 ? "alamat_cf_satu" : "alamat_cf", { n: semua.length })
        : t("alamat_nampak", { n: luar.length, m: semua.length }),
      butir: semua.map(function (a) {
        var cf = luar.indexOf(a) < 0;
        return { teks: a, tanda: t(cf ? "tanda_cf" : "tanda_nampak"), tandaKelas: cf ? "cf" : "nampak" };
      }),
    });

    var mel = s.mel || { status: "tidak_diketahui" };
    var pelayan = mel.pelayan || [];
    baris.push({
      kunci: "mel",
      keadaan: mel.status === "ada" ? MARKAH.baik : MARKAH.tiada,
      ayat: mel.status === "ada" ? t(pelayan.length === 1 ? "mel_ada_satu" : "mel_ada", { n: pelayan.length })
        : mel.status === "menolak" ? t("mel_menolak") : mel.status === "tiada" ? t("mel_tiada") : t("tidak_diketahui"),
      butir: mel.status === "ada" ? pelayan.map(function (p) { return { teks: p }; }) : [],
    });

    var spf = s.spf || { status: "tidak_diketahui" };
    var SPF = { fail: MARKAH.baik, softfail: MARKAH.perhati, neutral: MARKAH.perhati, redirect: MARKAH.tiada, pass: MARKAH.awas };
    baris.push({
      kunci: "spf",
      keadaan: spf.status === "ada" ? (SPF[spf.dasar] || MARKAH.tiada)
        : spf.status === "berganda" ? MARKAH.awas : spf.status === "tiada" ? MARKAH.perhati : MARKAH.tiada,
      ayat: spf.status === "ada" ? t("spf_" + (SPF[spf.dasar] ? spf.dasar : "neutral"))
        : spf.status === "berganda" ? t("spf_berganda") : spf.status === "tiada" ? t("spf_tiada") : t("tidak_diketahui"),
      butir: [],
    });

    var dm = s.dmarc || { status: "tidak_diketahui" };
    var DM = { reject: MARKAH.baik, quarantine: MARKAH.baik, none: MARKAH.perhati };
    var warisDm = dm.naik > 0 ? " " + t("waris") : "";
    baris.push({
      kunci: "dmarc",
      keadaan: dm.status === "ada" ? (DM[dm.dasar] || MARKAH.perhati)
        : dm.status === "berganda" ? MARKAH.awas : dm.status === "tiada" ? MARKAH.perhati : MARKAH.tiada,
      ayat: (dm.status === "ada" ? t("dmarc_" + (DM[dm.dasar] ? dm.dasar : "none"))
        : dm.status === "berganda" ? t("dmarc_berganda") : dm.status === "tiada" ? t("dmarc_tiada") : t("tidak_diketahui"))
        + (dm.status === "ada" || dm.status === "berganda" ? warisDm : ""),
      butir: [],
    });

    var caa = s.caa || { status: "tidak_diketahui" };
    var pengeluar = caa.pengeluar || [];
    var caaAyat = caa.status === "tiada" ? t("caa_tiada")
      : caa.status !== "ada" ? t("tidak_diketahui")
      : !caa.terhad ? t("caa_tak_terhad")
      : pengeluar.length === 0 ? t("caa_tiada_siapa")
      : t(pengeluar.length === 1 ? "caa_terhad_satu" : "caa_terhad", { n: pengeluar.length });
    baris.push({
      kunci: "caa",
      keadaan: caa.status === "ada" ? (caa.terhad ? MARKAH.baik : MARKAH.perhati) : caa.status === "tiada" ? MARKAH.perhati : MARKAH.tiada,
      ayat: caaAyat + (caa.status === "ada" && caa.naik > 0 ? " " + t("waris") : ""),
      butir: caa.status === "ada" && caa.terhad ? pengeluar.map(function (p) { return { teks: p }; }) : [],
    });

    var ds = s.dnssec || "tidak_diketahui";
    baris.push({
      kunci: "dnssec",
      keadaan: ds === "ada" ? MARKAH.baik : ds === "tiada" ? MARKAH.perhati : MARKAH.tiada,
      ayat: ds === "ada" ? t("dnssec_ada") : ds === "tiada" ? t("dnssec_tiada") : t("tidak_diketahui"),
      butir: [],
    });
    return baris;
  }

  /**
   * One POST to the check service. Resolves `{ ok: true, jawapan }` or `{ ok: false, mesej, kod }`; the service's own
   * sentence is shown when it sent one, the page's otherwise. A refusal that says when to come back also carries `cuba`,
   * in seconds. The name is in the body; the address never changes.
   */
  function hantar(api, domain, bahasa, teks, ambil, masaMs) {
    var kawal = typeof AbortController === "function" ? new AbortController() : null;
    var jam = kawal && masaMs ? setTimeout(function () { kawal.abort(); }, masaMs) : null;
    var tamat = function (h) { if (jam) clearTimeout(jam); return h; };
    return ambil(api, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ domain: domain, bahasa: bahasa }),
      cache: "no-store",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: kawal ? kawal.signal : undefined,
    }).then(function (r) {
      return r.json().then(function (j) { return { r: r, j: j }; }, function () { return { r: r, j: null }; });
    }).then(function (x) {
      if (x.r.ok && x.j && x.j.semakan) return tamat({ ok: true, jawapan: x.j });
      var mesej = x.j && typeof x.j.mesej === "string" && x.j.mesej ? x.j.mesej : teks.rangkaian;
      var kepala = x.r.headers ? x.r.headers.get("Retry-After") : null;
      var cuba = Number((x.j && x.j.cuba_semula) || kepala);
      return tamat({ ok: false, mesej: mesej, kod: x.j && x.j.kod ? String(x.j.kod) : "rangkaian", cuba: cuba > 0 ? cuba : undefined });
    }, function (e) {
      return tamat({ ok: false, mesej: e && e.name === "AbortError" ? teks.lambat : teks.rangkaian, kod: "rangkaian" });
    });
  }

  function el(doc, nama, kelas, teks) {
    var e = doc.createElement(nama);
    if (kelas) e.className = kelas;
    if (teks !== undefined) e.textContent = teks;
    return e;
  }

  var LAKAR = {
    baik: "M3.5 8.5l3 3 6-7",
    perhati: "M4 8h8",
    awas: "M8 3.5v5.5M8 12v.5",
    tiada: "M5.5 8h.01M8 8h.01M10.5 8h.01",
  };

  function markah(doc, keadaan) {
    var s = doc.createElementNS(SVG, "svg");
    s.setAttribute("class", "ikon-semak");
    s.setAttribute("viewBox", "0 0 16 16");
    s.setAttribute("aria-hidden", "true");
    var p = doc.createElementNS(SVG, "path");
    p.setAttribute("d", LAKAR[keadaan] || LAKAR.tiada);
    s.appendChild(p);
    return s;
  }

  /** Text with `code` between backticks, as nodes. */
  function berkod(doc, nama, kelas, teks) {
    var e = el(doc, nama, kelas);
    var b = String(teks).split("`");
    for (var i = 0; i < b.length; i++) if (b[i]) e.appendChild(el(doc, i % 2 ? "code" : "span", "", b[i]));
    return e;
  }

  /** A button that copies one record and says so for a few seconds. */
  function butangSalin(doc, s, teks) {
    var b = el(doc, "button", "butang butang-garis", s.label);
    b.type = "button";
    var kata = function (t) {
      b.textContent = t;
      setTimeout(function () { b.textContent = s.label; }, 4000);
    };
    b.addEventListener("click", function () {
      g.navigator.clipboard.writeText(s.nilai).then(function () { kata(teks.disalin); }, function () { kata(teks.salin_gagal); });
    });
    return b;
  }

  /** One step under a row: what to add, its copy buttons, and the way to check again (`cfg.semula`, set by the page). */
  function lukisLangkah(doc, l, cfg) {
    var teks = cfg.teks;
    var kotak = el(doc, "div", "langkah-rekod");
    kotak.appendChild(berkod(doc, "p", "", l.ayat));
    if (l.salin.length && g.navigator && g.navigator.clipboard) {
      var salin = el(doc, "div", "langkah-salin");
      for (var i = 0; i < l.salin.length; i++) salin.appendChild(butangSalin(doc, l.salin[i], teks));
      kotak.appendChild(salin);
    }
    if (typeof cfg.semula === "function") {
      var p = el(doc, "p", "langkah-semula");
      var b = el(doc, "button", "butang-pautan", teks.semula);
      b.type = "button";
      b.addEventListener("click", cfg.semula);
      var bahagian = teks.langkah_semula.split("{semula}");
      p.appendChild(el(doc, "span", "", bahagian[0]));
      p.appendChild(b);
      p.appendChild(el(doc, "span", "", bahagian[1]));
      kotak.appendChild(p);
    }
    return kotak;
  }

  /** Write one answer into the result area; with the steps only where the page has their sentences (`cfg.langkah`). */
  function lukis(doc, kotak, domain, jawapan, cfg) {
    var teks = cfg.teks;
    var s = jawapan.semakan;
    kotak.textContent = "";
    var kepala = el(doc, "div", "hasil-kepala");
    kepala.appendChild(el(doc, "p", "hasil-nama", domain));
    var masa = String(jawapan.masa || "").slice(0, 16).replace("T", " ");
    kepala.appendChild(el(doc, "p", "hasil-masa", isi(teks.masa, { masa: masa, n: s.pertanyaan || 0 })));
    kotak.appendChild(kepala);
    var dl = el(doc, "dl", "hasil-senarai");
    var baris = tafsir(s, teks, cfg.julat);
    var betul = cfg.langkah ? langkah(s, teks, cfg.pembekal) : {};
    for (var i = 0; i < baris.length; i++) {
      var b = baris[i];
      var div = el(doc, "div", "hasil-baris k-" + b.keadaan);
      div.appendChild(el(doc, "dt", "", teks["label_" + b.kunci] || b.kunci));
      var dd = el(doc, "dd");
      var ayat = el(doc, "p", "hasil-ayat");
      ayat.appendChild(markah(doc, b.keadaan));
      ayat.appendChild(el(doc, "span", "", b.ayat));
      dd.appendChild(ayat);
      if (b.butir.length) {
        var ul = el(doc, "ul", "hasil-butir" + (b.butir[0].tanda ? " bertanda" : ""));
        for (var k = 0; k < b.butir.length; k++) {
          var li = el(doc, "li");
          li.appendChild(el(doc, "code", "", b.butir[k].teks));
          if (b.butir[k].tanda) li.appendChild(el(doc, "span", "lencana lencana-" + b.butir[k].tandaKelas, b.butir[k].tanda));
          ul.appendChild(li);
        }
        dd.appendChild(ul);
      }
      if (betul[b.kunci]) dd.appendChild(lukisLangkah(doc, betul[b.kunci], cfg));
      div.appendChild(dd);
      dl.appendChild(div);
    }
    kotak.appendChild(dl);
    var gagal = s.gagal || [];
    if (gagal.length) {
      kotak.appendChild(el(doc, "p", "hasil-nota", isi(teks.gagal, {
        n: gagal.length, bahagian: gagal.map(function (g) { return teks["label_" + g] || g; }).join(", "),
      })));
    }
    kotak.appendChild(el(doc, "p", "hasil-nota", teks.simpan));
  }

  /**
   * A sentence and the Share button: the system's share sheet, or a WhatsApp link where there is none or it fails. What
   * is sent is fixed when the page is built (`cfg.teks`, `cfg.wa_url`): the check page's address, never this page's or the
   * domain.
   */
  function kongsi(doc, cfg) {
    var kotak = el(doc, "div", "kongsi");
    var ayat = el(doc, "p", "", cfg.ayat);
    var pautan = function () {
      var a = el(doc, "a", "butang butang-garis", cfg.wa);
      a.setAttribute("href", cfg.wa_url);
      a.setAttribute("target", "_blank");
      a.setAttribute("rel", "noopener noreferrer");
      return a;
    };
    kotak.appendChild(ayat);
    if (!g.navigator || typeof g.navigator.share !== "function") { kotak.appendChild(pautan()); return kotak; }
    var b = el(doc, "button", "butang butang-garis", cfg.butang);
    b.type = "button";
    b.addEventListener("click", function () {
      g.navigator.share({ text: cfg.teks }).catch(function (e) {
        if (e && e.name === "AbortError") return; // closed by the visitor
        var a = pautan();
        kotak.textContent = "";
        kotak.appendChild(ayat);
        kotak.appendChild(a);
        a.focus();
      });
    });
    kotak.appendChild(b);
    return kotak;
  }

  /**
   * Bring a new answer to the top of the screen and move focus to it. Focus alone centres a tall box, which on a phone
   * puts its first lines above the screen; the space left over it is `scroll-margin-top` in the stylesheet.
   */
  function keJawapan(kotak) {
    kotak.focus({ preventScroll: true });
    kotak.scrollIntoView({ block: "start" });
  }

  function mula(doc) {
    var dataEl = doc.getElementById("semak-data");
    if (!dataEl) return;
    var cfg;
    try { cfg = JSON.parse(dataEl.textContent || "{}"); } catch { return; }
    var borang = doc.getElementById("semak-borang");
    if (!borang) return;
    var medan = borang.querySelector("input");
    var butang = borang.querySelector("button");
    var status = doc.getElementById("semak-status");
    var kotak = doc.getElementById("semak-hasil");
    var batal = doc.getElementById("semak-batal");
    var contoh = doc.getElementById("semak-contoh");
    var sibuk = false;
    /** Timer of a check that waits for its turn, or null. */
    var giliran = null;

    var tunjuk = function (teks, kelas) {
      if (!status) return;
      status.textContent = teks;
      status.className = "semak-status" + (kelas ? " " + kelas : "");
    };

    var lepasGiliran = function () {
      if (giliran === null) return;
      clearInterval(giliran);
      giliran = null;
      batal.hidden = true;
      status.setAttribute("aria-live", "polite");
      tunjuk("", "");
    };

    /** Count down to this visitor's turn, then send the same name again. Read out once, not every second. */
    var tungguGiliran = function (domain, saat, baki) {
      var sampai = Date.now() + saat * 1000;
      var detik = function () {
        var n = Math.ceil((sampai - Date.now()) / 1000);
        if (n > 0) { tunjuk(isi(cfg.teks.giliran, { n: n }), "sedang"); return; }
        lepasGiliran();
        jalan(domain, baki);
      };
      detik();
      status.setAttribute("aria-live", "off");
      batal.hidden = false;
      giliran = setInterval(detik, 1000);
    };

    /** One check. `baki` = how many more times it may be sent again by itself. */
    var jalan = function (domain, baki) {
      if (sibuk) return;
      lepasGiliran();
      sibuk = true;
      butang.disabled = true;
      butang.textContent = cfg.teks.butang_sibuk;
      borang.setAttribute("aria-busy", "true");
      if (kotak) { kotak.textContent = ""; kotak.hidden = true; }
      tunjuk(cfg.teks.tunggu, "sedang");
      hantar(cfg.api, domain, cfg.bahasa, cfg.teks, g.fetch.bind(g), cfg.masa_ms).then(function (h) {
        sibuk = false;
        butang.disabled = false;
        butang.textContent = cfg.teks.butang;
        borang.removeAttribute("aria-busy");
        if (h.ok && kotak) {
          tunjuk("", "");
          if (contoh) contoh.hidden = true;
          // Check again: the same name, whatever the field says by now. The answer goes away, so focus moves to the status line.
          cfg.semula = function () {
            medan.value = domain;
            jalan(domain, cfg.ulang.kali);
            status.focus();
          };
          lukis(doc, kotak, domain, h.jawapan, cfg);
          kotak.hidden = false;
          // papan/src/pantau.js adds its offer to the answer, when the page has it.
          doc.dispatchEvent(new CustomEvent("tabir-hasil", { detail: { domain: domain, jawapan: h.jawapan, kotak: kotak } }));
          if (cfg.kongsi && h.jawapan.semakan.wujud === true) kotak.appendChild(kongsi(doc, cfg.kongsi));
          keJawapan(kotak);
        } else if (batal && baki > 0 && h.cuba <= cfg.ulang.maks_s && bersih(medan.value) === domain) {
          tungguGiliran(domain, h.cuba, baki - 1);
        } else {
          tunjuk(h.mesej, "ralat");
        }
      });
    };

    borang.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var domain = bersih(medan.value);
      if (!domain || domain.indexOf(".") < 0) {
        tunjuk(cfg.teks.kosong, "ralat");
        medan.focus();
        return;
      }
      medan.value = domain;
      if (cfg.ke) {
        // From the dashboard: hand the name over in this tab's storage, not in the address.
        try { sessionStorage.setItem(SIMPAN, domain); } catch { /* private mode: the check page asks again */ }
        location.assign(cfg.ke);
        return;
      }
      jalan(domain, cfg.ulang.kali);
    });

    if (!cfg.ke) {
      medan.addEventListener("input", lepasGiliran);
      batal.addEventListener("click", function () { lepasGiliran(); medan.focus(); });
      var dibawa;
      try { dibawa = sessionStorage.getItem(SIMPAN); sessionStorage.removeItem(SIMPAN); } catch { dibawa = null; }
      if (dibawa) {
        medan.value = dibawa;
        jalan(dibawa, cfg.ulang.kali);
      }
    }
  }

  g.TabirSemak = { isi: isi, bersih: bersih, dalamJulat: dalamJulat, tafsir: tafsir, langkah: langkah, LAKAR: LAKAR, hantar: hantar, lukis: lukis, kongsi: kongsi, keJawapan: keJawapan };
  if (typeof document !== "undefined") mula(document);
})(globalThis);
