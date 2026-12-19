<div align="center">

# 🎓 Sistem Informasi Asesmen Progres Belajar Siswa

**Platform Evaluasi Pembelajaran & Computer-Based Test (CBT) Berbasis Web dengan Analisis Diagnostik AI & Penilaian Esai Matematis**
*(Studi Kasus: SMAN Sumatera Selatan — Tugas Akhir Teknik Informatika, Institut Teknologi Sumatera)*

[![Laravel](https://img.shields.io/badge/Laravel-13.x-FF2D20?style=for-the-badge&logo=laravel&logoColor=white)](https://laravel.com/docs)
[![PHP](https://img.shields.io/badge/PHP-8.3+-777BB4?style=for-the-badge&logo=php&logoColor=white)](https://www.php.net/)
[![React](https://img.shields.io/badge/React-19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.x-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![Vite](https://img.shields.io/badge/Vite-8.x-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vite.dev/)
[![MySQL](https://img.shields.io/badge/MySQL-8.x-005C84?style=for-the-badge&logo=mysql&logoColor=white)](https://www.mysql.com/)
[![KaTeX](https://img.shields.io/badge/KaTeX-Math-329894?style=for-the-badge)](https://katex.org/)
[![Google Gemini](https://img.shields.io/badge/Google_Gemini-AI-8E75FF?style=for-the-badge&logo=google-gemini&logoColor=white)](https://ai.google.dev/)
[![Docker](https://img.shields.io/badge/Docker-Ready-2496ED?style=for-the-badge&logo=docker&logoColor=white)](./Dockerfile)

[Tentang Proyek](#-latar-belakang--tujuan) •
[Arsitektur](#-arsitektur-sistem) •
[Fitur Utama](#-fitur-utama) •
[Tipe Soal](#-tipe-soal--penilaian) •
[Tech Stack](#️-spesifikasi-teknologi-tech-stack) •
[Instalasi](#-panduan-instalasi-lokal) •
[Pengujian](#-pengujian-otomatis) •
[Deployment](#-deployment-docker--render)

</div>

---

## 📌 Latar Belakang & Tujuan

Proses evaluasi belajar konvensional sering kali hanya menghasilkan deretan skor akhir tanpa memetakan capaian kognitif siswa secara terstruktur. **Sistem Informasi Asesmen Progres Belajar Siswa** hadir untuk mendigitalisasi seluruh siklus asesmen sekolah, mulai dari pengelolaan bank soal lintas tipe, pelaksanaan ujian CBT yang aman dan fleksibel, penilaian esai otomatis berbasis *Hybrid AI* (Rule-Based, LSA, & SymPy), hingga pembuatan laporan **Analisis Diagnostik Personal** berbasis **Taksonomi Bloom (C1–C6)** menggunakan **Google Gemini AI**.

---

## 🏗️ Arsitektur Sistem

```mermaid
flowchart LR
    U["Pengguna<br/>(Admin • Guru • Siswa)"] --> SPA["Frontend SPA<br/>React 19 + Tailwind CSS 4 + KaTeX + Recharts"]
    SPA <-->|"REST API + Sanctum Token"| API["Backend API<br/>Laravel 13 (PHP 8.3)"]
    API <--> DB[("Database<br/>MySQL / SQLite")]
    API <-->|"POST /grade-batch"| GRADER["Essay Grader Hybrid API<br/>(Rule-Based + LSA + SymPy)"]
    API --> Q["Laravel Queue Worker"]
    Q <-->|"Analisis Diagnostik Bloom C1–C6"| GEMINI["Google Gemini AI"]
```

---

## 🚀 Fitur Utama

Sistem menerapkan arsitektur **Multi-Role (RBAC)** dengan tiga ruang kerja terpisah dan responsif untuk desktop, tablet, maupun mobile:

### 👑 Panel Admin
- **Master Data Akademik**: Pengelolaan Tahun Ajaran, Kelas, Mata Pelajaran, Akun Pengguna, Penugasan Guru, dan Penempatan Siswa ([`AdminController.php`](app/Http/Controllers/Api/AdminController.php), [`AcademicMappingController.php`](app/Http/Controllers/Api/AcademicMappingController.php)).
- **Impor Massal Excel (`.xlsx`)**: Mendukung unggah massal Akun Pengguna, Penugasan Guru, Penempatan Siswa, dan Bank Soal lengkap dengan panduan terintegrasi ([`PenggunaBulkImportService.php`](app/Services/PenggunaBulkImportService.php)).
- **Bank Soal Terpusat**: Pengelolaan soal bersama lintas mata pelajaran dan tingkat ([`AdminBankSoalController.php`](app/Http/Controllers/Api/AdminBankSoalController.php), [`AdminBankSoalPage.jsx`](resources/js/pages/AdminBankSoalPage.jsx)).
- **Keamanan & Pemeliharaan**: Pencadangan database ([`BackupController.php`](app/Http/Controllers/Api/BackupController.php)) serta pencatatan **Log Aktivitas** sistem.

### 👩‍🏫 Panel Guru
- **Bank Soal Multi-Tipe & Kaya Media** ([`GuruBankSoalPage.jsx`](resources/js/pages/GuruBankSoalPage.jsx), [`BankSoalForm.jsx`](resources/js/components/ui/BankSoalForm.jsx)):
  - Pemetaan **Topik Materi**, **Level Kognitif Bloom (C1–C6)**, dan **Paket Soal** (*Paket A/B/C/Umum*).
  - Mendukung **Gambar Soal**, **Gambar pada Opsi Jawaban** (PG, PG Kompleks, & Mencocokkan), **Audio Listening** dengan batas pemutaran, serta **Keypad & Pratinjau Rumus KaTeX**.
  - **Impor Excel Massal** yang mendukung kolom opsi dinamis, gambar soal, dan gambar opsi langsung dari file `.xlsx` ([`bankSoalExcel.js`](resources/js/lib/bankSoalExcel.js)).
- **Jadwal CBT Fleksibel & Anti-Kecurangan** ([`GuruJadwalCbtPage.jsx`](resources/js/pages/GuruJadwalCbtPage.jsx), [`SesiAsesmen.php`](app/Models/SesiAsesmen.php)):
  - **Distribusi Multi-Paket Otomatis**, **Acak Urutan Nomor Soal**, dan **Acak Urutan Opsi Jawaban** secara deterministik per siswa & percobaan.
  - **Penarikan Acak Subset Soal** (*ambil N soal acak dari M soal pool*) dengan kalkulasi **Bagi Rata Bobot Otomatis** agar total nilai per siswa tetap seragam.
  - **Pengerjaan Ulang & Metode Pengambilan Nilai**: Pengaturan batas maksimal percobaan serta pilihan nilai resmi berdasarkan **Nilai Tertinggi** atau **Nilai Terbaru** ([`PercobaanCbt.php`](app/Models/PercobaanCbt.php)).
  - **Akses Susulan CBT Per-Siswa**: *Whitelist* jadwal dan kuota pengerjaan khusus bagi siswa susulan/remedial tanpa membuka kembali jadwal utama kelas ([`AksesSusulanCbt.php`](app/Models/AksesSusulanCbt.php)).
  - **Keamanan Ujian**: Token ujian, deteksi pindah tab/copy-paste (*Anti-Cheat Lockdown*), dan rekap **Log Pelanggaran CBT**.
- **Detail Sesi, Koreksi Manual, & Ekspor**:
  - Koreksi manual skor soal esai (tervalidasi batas bobot maksimal), status **Belum Divalidasi**, peringatan keluar sebelum validasi, serta tombol **Validasi Nilai** untuk sinkronisasi skor & regenerasi Analisis Diagnostik AI.
  - Ekspor **PDF Soal & Kunci Jawaban** (DomPDF) dan **Excel Analisis Butir Soal** (SheetJS).
- **Pembinaan & Analitik Kelas**:
  - **Berita Acara Pembelajaran** harian dengan dialog konfirmasi penyimpanan ([`GuruBeritaAcaraPage.jsx`](resources/js/pages/GuruBeritaAcaraPage.jsx)).
  - **Catatan Privat** & **Lencana Apresiasi Kustom (*Creatable Badges*)** dengan riwayat otomatis ([`GuruSiswaPage.jsx`](resources/js/pages/GuruSiswaPage.jsx)).
  - **Analitik Kelas**: Grafik tren performa, distribusi skor, dan pencapaian level kognitif Bloom ([`GuruAnalitikPage.jsx`](resources/js/pages/GuruAnalitikPage.jsx)).

### 🎓 Panel Siswa
- **Dashboard Progres Personal** ([`SiswaDashboard.jsx`](resources/js/pages/SiswaDashboard.jsx)):
  - Ringkasan KPI akademik, grafik **Tren Perkembangan Nilai** (Area/Bar), **Statistik Rata-rata per Mata Pelajaran** (*Semua Periode* / *Ikuti Semester*), galeri lencana apresiasi, dan timeline aktivitas belajar.
- **Ruang Ujian CBT Interaktif** ([`SiswaCbtPage.jsx`](resources/js/pages/SiswaCbtPage.jsx)):
  - *Timer* hitung mundur otomatis, *auto-save* jawaban, navigasi nomor soal, perpanjangan token sesi otomatis, **Lightbox Zoom** untuk gambar soal & gambar opsi, serta **Audio Player** dengan pelacakan batas putar.
  - **Editor Persamaan Matematis Bertahap** ([`MathEquationEditor.jsx`](resources/js/components/ui/MathEquationEditor.jsx)): Khusus soal esai, tersedia mode langkah bertahap (`Langkah 1, 2, 3...`), keypad simbol/struktur matematika (pecahan, akar, pangkat, operator, fungsi trigonometri), dan pratinjau KaTeX *real-time*.
- **Review Hasil & Riwayat CBT** ([`SiswaCbtHistoryPage.jsx`](resources/js/pages/SiswaCbtHistoryPage.jsx)):
  - Klasifikasi ringkasan adaptif **Benar / Sebagian Benar / Salah**, perbandingan seluruh percobaan, filter lintas Tahun Ajaran, pemisahan statistik ujian dikerjakan vs **Terlewat**, serta **Laporan Analisis Diagnostik AI** per ujian.

### 🤖 AI & Penilaian Otomatis
- **Hybrid Essay Grading + Normalisasi Matematika** ([`SiswaController.php`](app/Http/Controllers/Api/SiswaController.php), [`MathNormalizer.php`](app/Support/MathNormalizer.php)):
  - Penilaian esai menggabungkan bobot **Rule-Based (Kata Kunci)**, **LSA (Kemiripan Makna)**, dan **SymPy (Evaluasi Persamaan Matematis)**.
  - `MathNormalizer` menerjemahkan notasi LaTeX/Unicode siswa (`\frac{1}{4}`, `\sqrt{x^2}`, `×`, `÷`, `≤`) ke format aljabar standar sebelum dikirim ke API penilai, sambil menjaga notasi asli di database untuk ditampilkan rapi dengan KaTeX.
- **Analisis Diagnostik Gemini AI** ([`GeminiService.php`](app/Services/GeminiService.php), [`GenerateAnalisisDiagnostikJob.php`](app/Jobs/GenerateAnalisisDiagnostikJob.php)):
  - Berjalan asinkron di *background queue* setelah submit/validasi nilai untuk merangkum kekuatan, kelemahan, dan rekomendasi belajar siswa berdasarkan capaian topik & Taksonomi Bloom (C1–C6).

---

## 📝 Tipe Soal & Penilaian

| No | Tipe Soal | Skema Penilaian | Dukungan Media & Rumus |
| :-: | :--- | :--- | :--- |
| 1 | **Pilihan Ganda** | Skor penuh jika jawaban tepat | Gambar soal, Audio listening, Gambar opsi (+Zoom), KaTeX, Acak opsi |
| 2 | **Pilihan Ganda Kompleks** | Skor proporsional/ketepatan multi-pilihan | Gambar soal, Audio listening, Gambar opsi (+Zoom), KaTeX, Acak opsi |
| 3 | **Benar / Salah (Tunggal)** | 1 soal = 1 pernyataan Benar/Salah | Gambar soal, Audio listening, KaTeX |
| 4 | **Mencocokkan** | **Skor parsial/proporsional** per pasangan benar (mendukung pengecoh) | Gambar soal, Audio listening, Gambar sisi kiri/kanan (+Zoom), KaTeX |
| 5 | **Esai & Esai Matematis** | **Hybrid AI** (Rule-Based + LSA + SymPy) + Koreksi Manual Guru | Gambar soal, Audio listening, Editor Langkah Bertahap + Keypad & KaTeX |

---

## 🛠️ Spesifikasi Teknologi (Tech Stack)

| Lapisan | Teknologi & Versi | Sumber Resmi |
| :--- | :--- | :--- |
| **Backend** | PHP `^8.3`, Laravel `^13.8`, Laravel Sanctum `^4.3` | [Laravel Docs](https://laravel.com/docs) • [Sanctum](https://laravel.com/docs/sanctum) |
| **Frontend** | React `^19.2`, Vite `^8.0`, Tailwind CSS `^4.0` | [React](https://react.dev/) • [Vite](https://vite.dev/) • [Tailwind CSS](https://tailwindcss.com/) |
| **Visualisasi & UI** | Recharts `^3.8`, Lucide React `^1.23`, KaTeX `^0.19` | [Recharts](https://recharts.org/) • [Lucide](https://lucide.dev/) • [KaTeX](https://katex.org/) |
| **Ekspor & Impor** | PhpSpreadsheet `^5.7`, SheetJS (`xlsx`) `^0.18`, Laravel DomPDF `^3.1` | [PhpSpreadsheet](https://phpspreadsheet.readthedocs.io/) • [SheetJS](https://docs.sheetjs.com/) • [DomPDF](https://github.com/barryvdh/laravel-dompdf) |
| **Database & Backup** | MySQL 8 / SQLite, Spatie Laravel Backup | [MySQL](https://dev.mysql.com/doc/) • [Spatie Backup](https://spatie.be/docs/laravel-backup/) |
| **AI Services** | Google Gemini API, Hybrid Essay Grader API (SymPy/LSA) | [Google AI for Developers](https://ai.google.dev/gemini-api/docs) • [SymPy](https://www.sympy.org/) |
| **Testing** | PHPUnit `^12.5`, Vitest `^4.1`, React Testing Library `^16.3` | [PHPUnit](https://phpunit.de/) • [Vitest](https://vitest.dev/) • [Testing Library](https://testing-library.com/) |

---

## 📂 Struktur Direktori Utama

```text
Sistem-Informasi-Asesmen/
├── app/
│   ├── Http/Controllers/Api/   # Endpoint REST API (Admin, Guru, Siswa, Auth, Backup)
│   ├── Jobs/                   # Queue Job (GenerateAnalisisDiagnostikJob.php)
│   ├── Models/                 # Eloquent Models (SesiAsesmen, BankSoal, PercobaanCbt, AksesSusulanCbt, dll.)
│   ├── Services/               # GeminiService.php & PenggunaBulkImportService.php
│   └── Support/                # MathNormalizer.php (Konversi LaTeX -> SymPy/Aljabar)
├── database/
│   ├── migrations/             # Skema database lengkap
│   └── seeders/                # DatabaseSeeder.php (akun demo bawaan)
├── docker/                     # Konfigurasi Nginx, PHP-FPM, & entrypoint container
├── resources/
│   ├── css/                    # app.css (Tailwind CSS 4 + KaTeX stylesheet)
│   ├── js/
│   │   ├── components/         # Komponen UI reusable (MathEquationEditor, MathText, BankSoalForm, dll.)
│   │   ├── lib/                # Helper API, Excel parser/template, & soalHelpers
│   │   └── pages/              # Halaman SPA (Admin, Guru, Siswa) + suite test Vitest
│   └── views/                  # Blade SPA shell & template PDF soal CBT
├── routes/
│   └── api.php                 # Definisi seluruh rute REST API
├── tests/
│   ├── Feature/                # Pengujian integrasi API (PHPUnit)
│   └── Unit/                   # Pengujian unit (termasuk MathNormalizerTest)
├── Dockerfile                  # Multi-stage Docker build (Node 20 + PHP 8.3 FPM + Nginx)
├── CATATAN_FITUR.md            # Ringkasan catatan fitur sistem
└── CHANGELOG.md                # Riwayat perubahan versi
```

---

## 💻 Panduan Instalasi Lokal

### Prasyarat
- **PHP >= 8.3** dengan ekstensi `pdo_mysql`, `mbstring`, `gd`, `zip`, `bcmath`, `xml`
- **[Composer](https://getcomposer.org/)** >= 2.x
- **[Node.js](https://nodejs.org/)** >= 20.x & **npm**
- **MySQL** (disarankan melalui [Laragon](https://laragon.org/) di Windows) atau SQLite

### Langkah Instalasi

1. **Clone repository**
   ```bash
   git clone https://github.com/BlodotSakti/Sistem-Informasi-Asesmen.git
   cd Sistem-Informasi-Asesmen
   ```

2. **Install dependensi backend & frontend**
   ```bash
   composer install
   npm install
   ```

3. **Salin dan konfigurasi `.env`**
   ```bash
   cp .env.example .env
   php artisan key:generate
   ```
   Sesuaikan konfigurasi database dan layanan AI di file `.env`:
   ```env
   DB_CONNECTION=mysql
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_DATABASE=sistem_informasi_asesmen
   DB_USERNAME=root
   DB_PASSWORD=

   QUEUE_CONNECTION=database

   # Analisis Diagnostik AI (Google Gemini)
   GEMINI_API_KEY="your-gemini-api-key"
   GEMINI_MODEL="gemini-2.5-flash-lite"

   # Layanan Penilaian Esai Otomatis (Hybrid Rule-Based + LSA + SymPy)
   ESSAY_GRADER_API_URL="https://url-essay-grader-anda"
   ESSAY_GRADER_API_TOKEN=""
   ESSAY_GRADER_TIMEOUT=30
   ```

4. **Migrasi database, seeding akun demo, & tautan storage**
   ```bash
   php artisan migrate --seed
   php artisan storage:link
   ```

5. **Jalankan server pengembangan**
   Jalankan seluruh layanan sekaligus (Laravel server, Queue worker, Pail log, dan Vite dev server):
   ```bash
   composer run dev
   ```
   Atau jalankan secara terpisah pada terminal berbeda:
   ```bash
   php artisan serve
   php artisan queue:work
   npm run dev
   ```

---

## 🔑 Akun Demo Bawaan

Setelah menjalankan `php artisan db:seed` ([`DatabaseSeeder.php`](database/seeders/DatabaseSeeder.php)), tersedia 3 akun awal untuk pengujian lokal:

| Role | Username | Password | Nama Profil |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin` | `password` | Administrator Sekolah |
| **Guru** | `guru01` | `password` | Dummy Guru |
| **Siswa** | `siswa01` | `password` | Dummy Siswa |

> ⚠️ **Catatan Keamanan:** Segera ubah kata sandi seluruh akun bawaan sebelum digunakan di lingkungan produksi.

---

## 🧪 Pengujian Otomatis

Proyek dilengkapi pengujian otomatis di sisi backend (**PHPUnit**) dan frontend (**Vitest**):

```bash
# 1. Pengujian Backend (Unit & Feature API)
php artisan test

# 2. Pengujian Frontend (Komponen & Halaman React)
npx vitest run

# 3. Verifikasi Build Produksi Vite
npm run build
```

---

## 🐳 Deployment (Docker & Render)

Aplikasi sudah dilengkapi multi-stage [`Dockerfile`](Dockerfile) (*Node 20* untuk build aset Vite + *PHP 8.3-FPM & Nginx*):

```bash
docker build -t sistem-informasi-asesmen .
docker run -p 8080:8080 --env-file .env sistem-informasi-asesmen
```

Konfigurasi server dan *entrypoint* produksi tersedia di direktori [`docker/`](docker/).

---

## 📚 Dokumentasi Terkait

- 📋 [Catatan Fitur Sistem (`CATATAN_FITUR.md`)](CATATAN_FITUR.md)
- 📝 [Riwayat Perubahan (`CHANGELOG.md`)](CHANGELOG.md)
- 🔌 [Daftar Endpoint API (`routes/api.php`)](routes/api.php)
- ⚙️ [Konfigurasi Backend (`composer.json`)](composer.json) & [Frontend (`package.json`)](package.json)

---

<div align="center">
  <sub>Dikembangkan sebagai Proyek Tugas Akhir — Program Studi Teknik Informatika, Institut Teknologi Sumatera (ITERA)</sub>
</div>
