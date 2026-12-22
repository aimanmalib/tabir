<p align="center"><img src="brand/logo-512.png" width="112" height="112" alt="Tabir"></p>

<h1 align="center">Tabir</h1>

<p align="center"><img src="https://img.shields.io/badge/lesen-MIT-181818" alt="Lesen MIT"> <img src="https://img.shields.io/badge/berjalan%20di-Terminal%203%20TEE-ff2f00" alt="Berjalan di Terminal 3 TEE"> <img src="https://img.shields.io/badge/node-%E2%89%A5%2022.18-181818" alt="Node 22.18 atau lebih baharu"></p>

<p align="center"><b>Cloudflare untuk ejen AI, dengan token dimeterai dalam kontrak Terminal 3.</b> · <i>Cloudflare for AI agents, with the token sealed in a Terminal 3 contract.</i><br>
<a href="https://youtu.be/gqc1GM8CotM"><b>▶︎ Video demo, 75 s</b></a> · <a href="https://tabir.sasateguh.com/">Papan langsung</a> · <a href="#juri-dalam-2-minit">Juri dalam 2 minit</a> · <a href="#cuba-tanpa-talian">Demo tanpa talian</a> · <a href="#batasan">Batasan</a> · <a href="README.md">English</a><br>
Dibina di Malaysia oleh <a href="https://aimanmalib.com">Aiman Malib</a> · <a href="https://github.com/sasateguh">Sasa Teguh</a></p>

Pada 21 Disember 2026 jam 07:42 UTC, papan langsung memaparkan 10,130 panggilan kontrak testnet daripada 3 DID ejen dan 412,000 kredit dipindah kepada ejen pengawal, merentas 85 zon Cloudflare dalam 2 akaun yang dimeterai.

<p align="center"><img src="docs/images/screenshot-desktop.png" width="640" alt="Papan langsung Tabir di desktop, 21 Disember 2026"> <img src="docs/images/screenshot-mobile.png" width="180" alt="Papan langsung Tabir di iPhone, 21 Disember 2026"></p>

<p align="center"><i>Papan langsung pada 21 Disember 2026. Ia memaparkan bilangan sahaja, tidak pernah nama zon.</i></p>

**Tabir membolehkan ejen AI membaca Cloudflare tanpa pernah memegang token Cloudflare.** Token itu dimeterai di dalam
kontrak TEE Terminal 3. Setiap ejen ada DID sendiri dan hanya boleh memanggil fungsi yang dibenarkan oleh gerannya.

## Juri dalam 2 minit

1. **Buka [papan langsung](https://tabir.sasateguh.com/).** Ia dibina semula setiap jam daripada Terminal 3:
   DID org, penyewa dan empat ejen, panggilan setiap ejen sehari, panggilan ditolak, kredit penyewa dan `seq_no` log
   aktiviti terbaharu. Kiraan panggilannya disemak dengan kiraan harian Terminal 3 sendiri, dan halaman itu menyatakan sama
   ada keduanya sepadan.
2. **Jalankan demo tanpa talian** (di bawah). Satu arahan, tiada pemasangan, tiada kunci. Ia menunjukkan percubaan purge oleh
   ejen ditolak.
3. **Baca kontrak.** [`kontrak/src/fungsi.rs`](kontrak/src/fungsi.rs) memegang senarai laluan yang dibenarkan; token tidak pernah
   keluar dari TEE.
4. **Baca peraturan yang kami pegang.** [Apa yang Tabir tidak akan buat](#apa-yang-tabir-tidak-akan-buat) dan
   [Batasan](#batasan), termasuk sebab pengawal menjeda dirinya bila kredit hampir habis.

Dibina untuk **Terminal 3 Build+Scale Agent Micro Grant** (DoraHacks, November hingga Disember 2026). Komit pertama repo ini
ialah `eea2000`. Semua selepasnya ditulis untuk acara ini.

## Traksi

Daripada [papan langsung](https://tabir.sasateguh.com/) pada 2026-12-21 07:42 UTC. Ia dibina semula setiap jam daripada log
aktiviti Terminal 3. Setiap panggilan ialah kerja operasi sebenar pada zon pengendali sendiri; tiada apa dijalankan untuk
menaikkan kiraan.

| Ejen | DID | Panggilan, 14 hari lalu | Anggaran kredit | Kredit dipindah |
|---|---|---:|---:|---:|
| pengawal | `did:t3n:01f1be…08d4` | 10,114 | 414,674 | 412,000 dalam 58 isian |
| siasat | `did:t3n:928e82…4640` | 12 | 492 | tidak direkod |
| interaktif | `did:t3n:d520b3…779c` | 4 | 164 | tidak direkod |
| deploy | `did:t3n:23af86…e2aa` | 0 | 0 | tidak direkod |

Anggaran kredit = panggilan × 41, kos satu bacaan yang diukur pada 17 Disember. Kredit dipindah = isian yang direkod log
larian pengawal.

- **Panggilan sehari:** 118 pada 17 Dis, 4,378 pada 18 Dis, 2,464 pada 19 Dis, 2,465 pada 20 Dis, dan 705 pada 21 Dis
  hingga 07:42 UTC.
- **Kenapa carta bermula 17 Disember:** pengawal mula hidup pada hari itu. Hingga 18 Disember ia menjeda dirinya 29 kali
  dan tidak memanggil; sementara menunggu, penyewa memegang paling banyak 12,307 kredit.
- **Panggilan ditolak, 91 semuanya.** 30: kredit ejen habis di tengah larian, ia diisi, dan cubaan semula berjaya.
  56: 28 larian awal ditolak dua kali. Pada 18 Disember, 27 daripadanya ditolak sekali semasa ejen kosong dan sekali lagi
  bila isian 4,000 kredit habis selepas 98 bacaan. Larian pertama, pada 17 Disember, mencuba semula dalam saat yang sama
  dengan isiannya. 18 Disember lebih tinggi atas sebab yang sama: 27 larian itu dicuba semula setiap 15 minit sehingga
  isian dinaikkan ke 10,000 kredit ([ADR-0014](docs/decisions/0014-watcher-tops-up-more-than-once.md)). 5: tidak sepadan dengan isian pengawal (log aktiviti tidak menyebut sebab panggilan ditolak).
- **Kadar:** DNS sejam sekali dan tetapan zon setiap 6 jam, kira-kira 100 bacaan sejam (2,464 dan 2,465 panggilan pada 19
  dan 20 Disember). Kadar itu kekal di bawah had kadar yang diukur pada 17 Disember, kira-kira 14 bacaan dalam 30 saat
  ([ADR-0010](docs/decisions/0010-watcher-tops-up-its-agent.md)).
- **Semakan kiraan:** kiraan papan sama dengan kiraan harian Terminal 3 sendiri, 9,425 dan 9,425 bagi 8 hingga 20 Disember.
- **Perubahan ditangkap:** 7 merentas 85 zon dalam 2 akaun. 4 dijangka dan 3 dihantar kepada pengendali untuk disemak.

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
prompt sudah cukup untuk membaca atau mengubah DNS setiap perniagaan yang akaun itu layani. Jadi hari ini ejen tidak diberi
token langsung, dan tiada siapa menyemak peraturan postur bertulis (nama mana kekal DNS-sahaja, mana yang diproksi, TLS
minimum 1.2) antara semakan manual.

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
- Empat DID ejen (`pengawal`, `siasat`, `interaktif`, `deploy`) masing-masing mendapat geran paling kecil yang diperlukan.
  Pengawal tidak boleh purge. Hanya `deploy` boleh purge, dan hanya selepas token purge wujud.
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
| Persediaan penyewa: daftar kontrak, cipta empat ejen, tulis geran dengan `updateMemberDelegation` | [`cli/src/t3n-sedia.ts`](cli/src/t3n-sedia.ts), [`cli/src/sedia.ts`](cli/src/sedia.ts) |
| Memeterai token ke dalam peta sulit kontrak | [`cli/src/rahsia.ts`](cli/src/rahsia.ts) |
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
dan suite Vitest `cli/`, `pengawal/` dan `papan/`, dan mengimbas token serta kunci yang terdedah. Ia tidak membuat panggilan rangkaian dan tidak
perlu kunci.

Apa yang ujian pastikan:

- Kontrak menolak laluan di luar senarai putih, id zon yang rosak, dan URL purge di luar zon yang disenarai putih.
- CLI menolak `cf purge` kecuali ejen dinamakan dengan sengaja, dan fail mesej Inggeris dan Melayu berkongsi kunci yang sama.
- Pengawal merekod garis asas pada larian pertama, menanda nama DNS-sahaja yang bertukar menjadi proksi, dan tidak pernah
  mencuba semula dalam gelung.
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
- **Baki ejen tidak boleh dibaca.** Terminal 3 tiada panggilan untuk membaca baki DID lain, jadi baki dijejak mengikut apa
  yang telah diisi. `tabir dana --agen <nama>` mengisi satu ejen. Bila bacaan ditolak kerana kredit, pengawal mengisi ejennya
  sendiri dari penyewa, hingga tiga kali dalam satu larian, dan berhenti seketika tanpa panggilan bila penyewa tidak mampu
  (ADR-0010, ADR-0014).
- **Laporan penggunaan bertandatangan tidak dipakai.** Format badannya tidak didokumenkan, jadi papan mengira panggilan dari
  log aktiviti dan menyemaknya dengan kiraan harian rasmi.
- **Ejen siasat hanya menasihati.** `siasat` menerangkan perubahan dan mencadangkan tindakan. Ia tidak boleh bertindak;
  manusia yang memutuskan.
- **Satu penyewa.** Satu penyewa Terminal 3 dan satu folder config. Tiada perkhidmatan berhos dan tiada persediaan
  berbilang pengguna: penyewa boleh membaca setiap entri dalam peta rahsianya sendiri, jadi token ahli yang dimeterai di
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
