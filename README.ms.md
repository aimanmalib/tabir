<p align="center"><img src="brand/logo-512.png" width="112" height="112" alt="Tabir"></p>

<h1 align="center">Tabir</h1>

<p align="center"><img src="https://img.shields.io/badge/lesen-MIT-181818" alt="Lesen MIT"> <img src="https://img.shields.io/badge/berjalan%20di-Terminal%203%20TEE-ff2f00" alt="Berjalan di Terminal 3 TEE"> <img src="https://img.shields.io/badge/node-%E2%89%A5%2022.18-181818" alt="Node 22.18 atau lebih baharu"></p>

<p align="center"><b>Cloudflare untuk ejen AI, dengan token dimeterai dalam kontrak Terminal 3.</b> · <i>Cloudflare for AI agents, with the token sealed in a Terminal 3 contract.</i><br>
<a href="https://youtu.be/koF5rEQDe6s"><b>▶︎ Video demo, 71 s</b></a> · <a href="https://tabir.sasateguh.com/ms/check/">Semak satu domain</a> · <a href="#pantau-satu-domain">Pantau satu domain</a> · <a href="https://tabir.sasateguh.com/">Papan langsung</a> · <a href="#juri-dalam-2-minit">Juri dalam 2 minit</a> · <a href="#cuba-tanpa-talian">Demo tanpa talian</a> · <a href="#batasan">Batasan</a> · <a href="README.md">English</a><br>
Dibina di Malaysia oleh <a href="https://aimanmalib.com">Aiman Malib</a> · <a href="https://github.com/sasateguh">Sasa Teguh</a></p>

Pada 23 Disember 2026 jam 15:07 UTC, papan langsung memaparkan 15,986 panggilan kontrak testnet daripada 4 DID ejen, 89 zon Cloudflare dibaca daripada 3 akaun yang dimeterai, dan 652,000 kredit dipindah kepada ejen pengawal.

<p align="center"><img src="docs/images/screenshot-desktop.png" width="640" alt="Papan langsung Tabir di desktop, 23 Disember 2026"> <img src="docs/images/screenshot-mobile.png" width="180" alt="Papan langsung Tabir di iPhone, 23 Disember 2026"></p>

<p align="center"><i>Papan langsung pada 23 Disember 2026. Ia memaparkan bilangan sahaja, tidak pernah nama zon.</i></p>

**Tabir membolehkan ejen AI membaca Cloudflare tanpa pernah memegang token Cloudflare.** Token itu dimeterai di dalam
kontrak TEE Terminal 3. Setiap ejen ada DID sendiri dan hanya boleh memanggil fungsi yang dibenarkan oleh gerannya.
Sesiapa boleh mencuba salah satunya sekarang: [semak satu domain](https://tabir.sasateguh.com/ms/check/), tanpa akaun dan
tanpa memasang apa-apa. Tekan Pantau di bawah jawapannya dan domain itu mendapat ejennya sendiri.

## Juri dalam 2 minit

1. **[Semak satu domain](https://tabir.sasateguh.com/ms/check/).** Taip mana-mana domain. Satu ejen membaca DNS awamnya
   melalui kontrak Terminal 3 dan menjawab dalam bahasa biasa. Tekan **Pantau domain ini** di bawah jawapan dan satu
   lagi ejen membaca domain itu setiap jam ([cara ia berfungsi](#pantau-satu-domain)).
2. **Buka [papan langsung](https://tabir.sasateguh.com/).** Ia dibina semula setiap jam daripada Terminal 3:
   DID org, penyewa dan lima ejen, panggilan setiap ejen sehari, panggilan ditolak, kredit penyewa dan `seq_no` log
   aktiviti terbaharu. Kiraan panggilannya disemak dengan kiraan harian Terminal 3 sendiri, dan halaman itu menyatakan sama
   ada keduanya sepadan.
3. **Jalankan demo tanpa talian** (di bawah). Satu arahan, tiada pemasangan, tiada kunci. Ia menunjukkan percubaan purge oleh
   ejen ditolak.
4. **Baca kontrak.** [`kontrak/src/fungsi.rs`](kontrak/src/fungsi.rs) memegang senarai laluan yang dibenarkan; token tidak pernah
   keluar dari TEE.
5. **Baca peraturan yang kami pegang.** [Apa yang Tabir tidak akan buat](#apa-yang-tabir-tidak-akan-buat) dan
   [Batasan](#batasan), termasuk sebab pengawal menjeda dirinya bila kredit hampir habis.

Dibina untuk **Terminal 3 Build+Scale Agent Micro Grant** (DoraHacks, November hingga Disember 2026). Komit pertama repo ini
ialah `eea2000`. Semua selepasnya ditulis untuk acara ini.

## Semak satu domain

**[tabir.sasateguh.com/ms/check](https://tabir.sasateguh.com/ms/check/)** menjawab satu soalan untuk sesiapa: apa yang orang
ramai boleh lihat tentang domain ini? Taip satu nama dan ejen kelima Tabir, `awam`, bertanya DNS awam melalui kontraknya
sendiri, `tabir-semak`, dalam TEE Terminal 3. Jawapannya meliputi alamat web (dan sama ada ia milik Cloudflare), pelayan mel,
SPF, `DMARC`, CAA dan `DNSSEC`.

Rekod SPF, `DMARC` atau CAA yang tiada datang dengan satu langkah: apa yang perlu ditambah, dengan butang untuk menyalinnya.
Rekod ketat yang boleh menyekat e-mel hanya ditunjuk kepada domain yang tidak menerima e-mel
([ADR-0034](docs/decisions/0034-a-missing-record-comes-with-one-safe-step.md)).

- **Tanpa akaun, tiada apa perlu dipasang.** Setiap semakan ialah satu panggilan kontrak sebenar, kira-kira
  101 kredit, dan kami yang membayarnya.
- **Nama itu tidak disimpan.** Kami tidak menyimpan atau melognya, dan log Terminal 3 merekod panggilan itu tanpa namanya.
- **Semakan dari luar dan ujian kami sendiri dikira berasingan**, melalui label yang kontrak letak pada setiap panggilan. Pada
  2026-12-23 15:07 UTC, log ada 5 semakan dari luar dan 12 ujian kami. Semakan dari halaman dan semakan oleh ejen AI melalui MCP
  juga ada kiraan berasingan mulai 23 Disember 2026 ([ADR-0033](docs/decisions/0033-page-checks-and-mcp-checks-are-counted-apart.md)). Halaman semakan memaparkan angka semasa.
- **Had:** 10 semakan sejam bagi setiap pelawat dan 500 sehari kesemuanya, satu demi satu. Semasa pengawal berjalan setiap
  jam, biasanya 8 hingga 17 minit, satu semakan boleh bermula setiap minit kerana kedua-duanya berkongsi satu had kadar
  Terminal 3 ([ADR-0029](docs/decisions/0029-checks-go-on-beside-a-watcher-run.md)).
- **Ia tidak boleh mencapai token Cloudflare.** `tabir-semak` tiada import storan, dan ejennya tiada geran pada `tabir-cf`
  ([ADR-0023](docs/decisions/0023-public-domain-check-has-its-own-contract.md), [ADR-0024](docs/decisions/0024-public-check-service-keeps-counts-not-names.md)).

Ejen lain boleh membuat semakan yang sama. Ia pelayan MCP dengan satu alat, `check_domain`, pada had yang sama, dan ia
tersenarai dalam [MCP Registry](https://registry.modelcontextprotocol.io/) rasmi ([ADR-0025](docs/decisions/0025-the-public-check-is-also-an-mcp-server.md)):

```json
{"mcpServers":{"tabir":{"type":"http","url":"https://tabir.sasateguh.com/check/mcp"}}}
```

## Pantau satu domain

Di bawah setiap jawapan [semakan domain](https://tabir.sasateguh.com/ms/check/) ada butang **Pantau domain ini**. Tekan butang
itu dan domain tersebut mendapat ejennya sendiri, dengan DID dan kredit sendiri. Ejen itu membaca DNS awam domain sejam sekali
hingga 30 hari, dan satu halaman peribadi memaparkan jawapan terbaharu serta apa yang berubah.

<p align="center"><img src="docs/images/screenshot-watch.png" width="260" alt="Halaman peribadi satu domain yang dipantau di telefon: hari 1 daripada 30, tiada perubahan setakat ini"></p>

<p align="center"><i>Pantauan <code>example.com</code> pada halaman langsung, 23 Disember 2026. Ini ujian kami sendiri dan dikira sebagai ujian.</i></p>

- **Satu permintaan, satu ejen.** Tiada ejen dicipta tanpa permintaan, dan ejen semakan domain tidak dikongsi
  ([ADR-0026](docs/decisions/0026-watching-a-domain-for-someone-else-has-its-own-agent.md)).
- **Pautan itu ialah kuncinya.** Tiada akaun. Kunci berada selepas `#`, yang pelayar tidak hantar, dan kami hanya menyimpan
  cincangannya. Sesiapa yang ada pautan boleh membaca dan menghentikan pantauan, dan pautan yang hilang tidak boleh dipulihkan
  ([ADR-0027](docs/decisions/0027-a-watch-is-opened-by-a-key-in-its-link.md)).
- **Henti memadam domain dan jawapannya serta-merta.** Kunci ejen dipadam dalam kira-kira 20 minit. DID-nya kekal di
  Terminal 3 tanpa kunci. Pantauan yang tidak dihentikan tamat sendiri selepas 30 hari.
- **Had:** 40 domain pada satu masa, satu bagi setiap pelayar, tiga permintaan sehari dari satu alamat. Ejen pantauan menunggu
  semasa pengawal berjalan setiap jam; semakan tidak perlu menunggu ([ADR-0029](docs/decisions/0029-checks-go-on-beside-a-watcher-run.md)).
- **Ujian kami diasingkan.** Semuanya memakai satu ejen yang sama, jadi ujian tidak menambah DID ([ADR-0028](docs/decisions/0028-one-agent-serves-all-our-own-watch-tests.md)).
  Pada 2026-12-23 15:07 UTC ada 0 permintaan daripada orang lain dan 4 ujian kami.

## Traksi

Daripada [papan langsung](https://tabir.sasateguh.com/) pada 2026-12-23 15:07 UTC. Ia dibina semula setiap jam daripada log
aktiviti Terminal 3. Empat yang pertama membuat kerja operasi sebenar pada zon pengendali sendiri. Ejen kelima menjawab
[semakan domain](#semak-satu-domain) awam. Setiap [domain yang dipantau](#pantau-satu-domain) menambah satu lagi. Tiada apa
dijalankan untuk menaikkan kiraan.

| Ejen | DID | Panggilan, 14 hari lalu | Anggaran kredit | Kredit dipindah |
|---|---|---:|---:|---:|
| pengawal | `did:t3n:01f1be…08d4` | 15,950 | 653,950 | 652,000 dalam 82 isian |
| siasat | `did:t3n:928e82…4640` | 13 | 533 | tidak direkod |
| interaktif | `did:t3n:d520b3…779c` | 6 | 246 | tidak direkod |
| deploy | `did:t3n:23af86…e2aa` | 0 | 0 | tidak direkod |
| semakan awam | `did:t3n:d87efa…cf3c` | 17 | 1,717 | 181,000 sekali, semasa disediakan |

Anggaran kredit = panggilan × kos yang diukur: 41 bagi satu bacaan (17 Disember) dan 101 bagi satu semakan awam
(22 Disember). Kredit dipindah = isian yang direkod log larian pengawal, dan satu pindahan kepada ejen semakan awam.
Daripada 17 semakan awam, 5 dari luar dan 12 ujian kami sendiri.

- **Panggilan sehari, empat yang pertama:** 118 pada 17 Dis, 4,378 pada 18 Dis, 2,464 pada 19 Dis, 2,465 pada 20 Dis,
  2,463 pada 21 Dis, 2,463 pada 22 Dis, dan 1,618 pada 23 Dis hingga 15:07 UTC.
- **Kenapa carta bermula 17 Disember:** pengawal mula hidup pada hari itu. Hingga 18 Disember ia menjeda dirinya 29 kali
  dan tidak memanggil; sementara menunggu, penyewa memegang paling banyak 12,307 kredit.
- **Panggilan ditolak, 116 semuanya.** 54: kredit ejen habis di tengah larian, ia diisi, dan cubaan semula berjaya.
  56: 28 larian awal ditolak dua kali. Pada 18 Disember, 27 daripadanya ditolak sekali semasa ejen kosong dan sekali lagi
  bila isian 4,000 kredit habis selepas 98 bacaan. Larian pertama, pada 17 Disember, mencuba semula dalam saat yang sama
  dengan isiannya. 18 Disember lebih tinggi atas sebab yang sama: 27 larian itu dicuba semula setiap 15 minit sehingga
  isian dinaikkan ke 10,000 kredit ([ADR-0014](docs/decisions/0014-watcher-tops-up-more-than-once.md)). 6: tidak sepadan dengan isian pengawal (log aktiviti tidak menyebut sebab panggilan ditolak).
- **Kadar:** DNS sejam sekali dan tetapan zon setiap 6 jam, kira-kira 100 bacaan sejam (2,464, 2,465,
  2,463 dan 2,463 panggilan pada 19 hingga 22 Disember). Kadar itu kekal di bawah had kadar yang diukur pada 17 Disember, kira-kira 14 bacaan dalam 30 saat
  ([ADR-0010](docs/decisions/0010-watcher-tops-up-its-agent.md)).
- **Semakan kiraan:** kiraan papan sama dengan kiraan harian Terminal 3 sendiri, 14,359 dan 14,359 bagi 10 hingga 22 Disember.
  Kedua-dua kiraan termasuk 4 panggilan daripada ujian Pantau kami sendiri. Carta dan jadual tidak memasukkan 4 panggilan itu.
- **Perubahan ditangkap:** 8 merentas 89 zon dalam 3 akaun. 5 dijangka dan 3 dihantar kepada pengendali untuk disemak.

## Cuba tanpa talian

```sh
git clone https://github.com/aimanmalib/tabir && cd tabir
TABIR_BAHASA=ms bash demo/run.sh
```

Perlu Node 22.18 atau lebih baharu, itu sahaja: tiada `npm install`, tiada kunci, tiada rangkaian. Terminal 3 dan Cloudflare
diolok dengan fikstur yang disunting (zon palsu di bawah `example.test`). Dalam masa kurang seminit, demo menyenaraikan zon
sebagai ejen, menunjukkan percubaan purge oleh ejen pengawal ditolak, merekod garis asas, menangkap nama DNS-sahaja yang
bertukar menjadi proksi, memaparkan log aktiviti dan penggunaan setiap ejen, mengimbas token, dan membina papan ke dalam
`demo/keluaran/`.

## Kenapa

Ejen operasi kami (pengawal berjadual, ejen siasat dan sesi pengekodan interaktif) perlu melihat rekod DNS dan tetapan zon
merentas beberapa akaun Cloudflare. Memberi mereka token API bermakna token itu masuk ke dalam konteks model. Satu suntikan
prompt boleh membaca atau mengubah DNS setiap perniagaan yang dilayan akaun itu. Tanpa token ejen tidak boleh membaca, dan
tiada siapa menyemak peraturan postur bertulis (nama mana kekal DNS sahaja, mana yang diproksi, TLS minimum 1.2) antara
semakan manual.

Tabir menutup jurang itu tanpa memberi ejen sebarang token.

## Cara ia berfungsi

```text
 ejen (DID masing-masing)       TEE Terminal 3                       Cloudflare
 pengawal   ─┐               ┌──────────────────────────┐
 siasat     ─┼── invoke() ──▶│ kontrak tabir-cf          │── GET ──▶  api.cloudflare.com
 interaktif ─┤   + geran     │  senarai laluan dalam kod │            (token baca sahaja)
 deploy     ─┘               │  token dimeterai, kekal   │── purge ─▶ (token berasingan,
                             └──────────────────────────┘            mati sehingga dimeterai)
```

- Kontrak Rust `tabir-cf` berjalan dalam TEE Terminal 3. Ia ada dua fungsi: `cf-baca` (GET baca sahaja, senarai putih
  laluan ditulis dalam kod) dan `cf-purge-url` (purge hingga 30 URL, hanya dalam zon yang disenarai putih).
- Pemilik memeterai token Cloudflare baca sahaja ke dalam peta sulit kontrak dengan `tabir rahsia meterai`. Ejen, hos dan
  pembangun yang membinanya tidak pernah melihat token itu. Hanya cincangan setiap token disimpan di cakera, supaya
  `tabir periksa-rahsia` boleh membuktikan tiada salinan token tertinggal.
- Empat DID operasi (`pengawal`, `siasat`, `interaktif`, `deploy`) masing-masing mendapat geran paling kecil yang diperlukan.
  Pengawal tidak boleh purge. Hanya `deploy` boleh purge, dan hanya selepas token purge wujud.
  Yang kelima, `awam`, hanya boleh menjalankan semakan domain awam, dalam kontrak berasingan.
  Setiap domain yang dipantau mendapat satu lagi, dan ia hanya boleh membuat semakan yang sama.
- Pengawal postur setiap jam membandingkan setiap zon yang kelihatan dengan garis asas dan dasar bertulis. Bila ada
  perubahan, ejen `siasat` (sesi Claude bukan interaktif yang terhad kepada arahan `tabir` baca sahaja) menerangkan
  perubahan itu dan menyatakan sama ada ia dijangka.
- Papan dwibahasa (BM dan EN), dihos pada pelayan kami sendiri dan dibina semula setiap jam, memaparkan penggunaan
  agregat. Ia tidak pernah memaparkan nama zon.

## Di mana kami guna Terminal 3

| Apa | Fail |
| --- | --- |
| Kontrak: senarai laluan, semakan input, carian token dimeterai, panggilan keluar | [`kontrak/src/fungsi.rs`](kontrak/src/fungsi.rs), [`kontrak/src/sahkan.rs`](kontrak/src/sahkan.rs), [`kontrak/src/hos.rs`](kontrak/src/hos.rs) |
| Panggilan ejen melalui `invoke()`, halaman log aktiviti, kiraan panggilan harian rasmi | [`cli/src/t3n.ts`](cli/src/t3n.ts) |
| Persediaan penyewa: daftar kontrak, cipta ejen operasi, tulis geran dengan `updateMemberDelegation` | [`cli/src/t3n-sedia.ts`](cli/src/t3n-sedia.ts), [`cli/src/sedia.ts`](cli/src/sedia.ts) |
| Memeterai token ke dalam peta sulit kontrak | [`cli/src/rahsia.ts`](cli/src/rahsia.ts) |
| Semakan awam: kontraknya sendiri, dan servis di hadapannya dengan had | [`kontrak-semak/src/`](kontrak-semak/src/), [`semak/src/`](semak/src/) |
| Satu ejen bagi setiap domain yang dipantau: cipta, isi kredit, benarkan satu hos DNS, baca, henti | [`cli/src/pantau.ts`](cli/src/pantau.ts), [`cli/src/t3n-sedia.ts`](cli/src/t3n-sedia.ts) |
| Angka papan dibaca semula dari Terminal 3, disemak dengan kiraannya sendiri | [`papan/src/sumber.ts`](papan/src/sumber.ts) |
| Sebab setiap pilihan ini dibuat (Inggeris) | [`docs/DECISIONS.md`](docs/DECISIONS.md) |

## Jalankan Tabir pada Cloudflare anda

Jika laman web anda di Cloudflare dan anda mahu ejen menyemak rekod DNS dan tetapan zon tanpa memegang token API, anda
boleh menjalankan Tabir dalam penyewa Terminal 3 anda sendiri. Token anda dimeterai dalam penyewa anda, bukan penyewa
kami, dan kami tidak pernah memintanya. Kami menghantar kredit permulaan sekali kepada DID Terminal 3 sesiapa yang
memintanya secara bertulis. Untuk siapa, apa yang anda jalankan, apa yang kami rekod dan cara meminta ada di
[halaman operator](https://tabir.sasateguh.com/ms/run/).

## Jalankan pada penyewa sendiri

Anda perlu kunci penyewa Terminal 3, Rust dengan sasaran `wasm32-wasip2`, Node 22.18 atau lebih baharu, dan token
Cloudflare baca sahaja (Zone Read, DNS Read, Zone Settings Read).

```sh
npm ci
cargo build --release --target wasm32-wasip2 -p tabir-cf   # komponen kontrak
node cli/bin/tabir.mjs init                                 # folder config dan state, contoh config
# sunting ~/.config/tabir/tabir.json, tambah dasar dasar.json (lihat contoh/)
# simpan kunci penyewa di ~/.config/tabir/penyewa.key (mod 0600)
node cli/bin/tabir.mjs init --t3                            # daftar, cipta ejen, tulis geran
node cli/bin/tabir.mjs rahsia meterai <akaun>               # taip token pada input tersembunyi
node cli/bin/tabir.mjs cf zon --agen interaktif
node cli/bin/tabir.mjs log --jam 24                         # setiap panggilan, seperti dilog Terminal 3
```

`init --t3` selamat dijalankan semula: ia guna semula apa yang sudah ada dan menulis semula geran. Untuk memberi ejen anda
sendiri akses yang sama, rujuk [`kemahiran/tabir/SKILL.md`](kemahiran/tabir/SKILL.md).

## Ujian

```sh
bash scripts/gerbang-ujian.sh
```

Ini gerbang yang sama yang CI jalankan pada setiap pull request. Ia menyemak format dan clippy Rust (asli dan
`wasm32-wasip2`), menjalankan ujian kontrak, membina komponen WASM dan menyemak kepalanya, menjalankan lint, semakan jenis
dan suite Vitest `cli/`, `pengawal/`, `papan/` dan `semak/`, dan mengimbas token serta kunci yang terdedah. Ia tidak membuat panggilan rangkaian dan tidak
perlu kunci.

Apa yang ujian pastikan:

- Kontrak menolak laluan di luar senarai putih, id zon yang rosak, dan URL purge di luar zon yang disenarai putih.
- CLI menolak `cf purge` kecuali ejen dinamakan dengan sengaja, dan fail mesej Inggeris dan Melayu berkongsi kunci yang sama.
- Pengawal merekod garis asas pada larian pertama, menanda nama DNS-sahaja yang bertukar menjadi proksi, dan tidak pernah
  mencuba semula dalam gelung.
- Semakan awam menolak nama yang salah sebelum sebarang panggilan kontrak, mematuhi hadnya, dan tidak pernah menulis domain ke
  fail atau log.
- Pantauan tidak melepasi hadnya, kunci yang salah tidak membuka apa-apa, dan Henti memadam domain, jawapannya dan kunci ejen.
- Penjana papan enggan membina jika nama zon sampai ke halaman, dan ia menunjukkan sama ada kiraan panggilannya sepadan
  dengan kiraan Terminal 3 sendiri.
- Ralat yang pulang dari kontrak tidak pernah membawa token, dan token yang Cloudflare pantulkan semula disunting.
- Demo luar talian menjalankan setiap langkah tanpa rangkaian dan hanya meninggalkan papan.

Ujian hidup terhadap testnet Terminal 3 berada dalam `ujian/integrasi/` dan dilangkau kecuali `TABIR_INTEGRASI=1` ditetapkan,
kerana setiap larian membelanjakan kredit sebenar.

## Batasan

- **Testnet sahaja.** Kontrak dan ejen berjalan di testnet Terminal 3. Tiada apa di sini pernah dijalankan di mainnet.
- **Cloudflare sahaja, baca sahaja.** Tiada tulisan DNS, tetapan atau firewall. Satu-satunya tulisan, purge cache berskop,
  sudah dibina dan diuji tetapi kekal mati sehingga pemilik memeterai token Cache Purge yang berasingan.
- **Penulisan masih di luar.** Rekod DNS masih dicipta oleh alat deploy berasingan di pelayan yang sama, dengan tokennya
  sendiri. Tabir memerhati apa yang alat itu ubah. Ia belum menggantikannya.
- **Baki ejen tidak boleh dibaca.** Terminal 3 tiada panggilan untuk membaca baki DID lain, jadi baki dijejak mengikut apa
  yang telah diisi. `tabir dana --agen <nama>` mengisi satu ejen. Bila bacaan ditolak kerana kredit, pengawal mengisi ejennya
  sendiri dari penyewa, hingga tiga kali dalam satu larian, dan berhenti seketika tanpa panggilan bila penyewa tidak mampu
  (ADR-0010, ADR-0014).
- **Laporan penggunaan bertandatangan tidak dipakai.** Format badannya tidak didokumenkan, jadi papan mengira panggilan dari
  log aktiviti dan menyemaknya dengan kiraan harian rasmi.
- **Ejen siasat hanya menasihati.** `siasat` menerangkan perubahan dan mencadangkan tindakan. Ia tidak boleh bertindak;
  manusia yang memutuskan.
- **Semakan awam membaca DNS awam sahaja.** Alamat di luar julat Cloudflare memang kelihatan, tetapi itu tidak membuktikan ia
  pelayan asal. Soalan DNS yang tidak berjawab dipaparkan sebagai tidak diketahui, bukan sebagai rekod yang tiada.
- **Satu penyewa.** Satu penyewa Terminal 3 dan satu folder config. Selain semakan awam dan pantauan, tiada apa dihoskan untuk
  orang lain: penyewa boleh membaca setiap entri dalam peta rahsianya sendiri, jadi token ahli yang dimeterai di
  situ tidak peribadi. Orang lain menjalankan penyewa mereka sendiri (ADR-0016).

## Apa yang Tabir tidak akan buat

Peraturan ini sebahagian daripada reka bentuk, dan setiap angka penggunaan yang kami laporkan mematuhinya:

- Tiada trafik sintetik.
- Tiada gelung yang wujud semata-mata untuk membelanjakan kredit.
- Tiada DID ejen tanpa peranan operasi sebenar.
- Tiada panggilan tanpa tujuan operasi.
- Tiada tulisan DNS, tetapan atau firewall. Satu-satunya tulisan ialah purge cache berskop.

Kekerapan pengawal berjalan ditetapkan dalam fail config, dengan sebabnya ditulis di sebelahnya. Pecahan penggunaan penuh
(ejen × fungsi × hari) diterbitkan di papan dan dalam penyerahan.

## Susunan repo

| Folder | Isi |
| --- | --- |
| `kontrak/` | `tabir-cf`, kontrak Rust → WASM |
| `kontrak-semak/` | `tabir-semak`, kontrak semakan domain awam |
| `semak/` | servis di belakang semakan awam dan pantauan: borang web dan pelayan MCP |
| `cli/` | `tabir`, baris arahan TypeScript (Node 22) |
| `pengawal/` | pengawal postur setiap jam dan prompt siasat `siasat` |
| `papan/` | penjana papan statik |
| `kemahiran/tabir/` | fail kemahiran yang mengajar ejen menggunakan `tabir` |
| `contoh/` | contoh config tanpa nilai sebenar |
| `ujian/` | ujian dan fikstur yang disunting |
| `demo/` | `run.sh`, jalan demo luar talian |
| `docs/decisions/` | rekod keputusan (Inggeris): sebab setiap pilihan reka bentuk dibuat |

Config dan state kekal di luar repo, dalam `~/.config/tabir` dan `~/.local/state/tabir`.

## Lesen

[MIT](LICENSE)
