# Kredensial Demo Aplikasi — WK Community OS (Pilot Kelurahan Kebonjati)

> [!WARNING]
> **KHUSUS DEMO / UAT / STAGING:** Semua kredensial di bawah ini hanya untuk keperluan demonstrasi aplikasi, pengujian UAT, dan pelatihan. Jangan gunakan kata sandi demo ini pada lingkungan produksi.

Dokumen ini merangkum seluruh akun **Stakeholder** (23 akun lintas 24 role sistem) dan **Warga / Citizen** (6 akun lintas RT/RW) untuk mendemonstrasikan seluruh modul WK Community OS.

- **Sumber Data JSON:** [config/demo-credentials.json](file:///d:/wk_prod/config/demo-credentials.json)
- **Seeder Otomatis:** [DemoCredentialSeeder.js](file:///d:/wk_prod/packages/System/src/Seeder/DemoCredentialSeeder.js)
- **Pengujian Verifikasi:** [DemoCredentialSeederTest.js](file:///d:/wk_prod/packages/System/tests/DemoCredentialSeederTest.js)

---

## 1. Struktur Wilayah Demo

- **Organisasi:** Pemerintah Kelurahan Kebonjati (`org-kebonjati`, Kecamatan Andir, Kota Bandung, Jawa Barat)
- **Kelurahan:** Kelurahan Kebonjati (`kel-kebonjati`)
- **RW:** `RW 001` (`rw-001`), `RW 002` (`rw-002`)
- **RT:** `RT 001` (`rt-001`, di bawah RW 001), `RT 002` (`rt-002`, di bawah RW 001), `RT 003` (`rt-003`, di bawah RW 002)

---

## 2. Kredensial Stakeholder

### A. Pemerintahan Kelurahan

| User ID | Nama & Jabatan | Role Sistem | Username | Email | Password Demo | Fokus Demo |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `usr-lurah-01` | H. Ahmad Hidayat, S.Sos (Lurah Kebonjati) | `LURAH`, `KELURAHAN` | `lurah.kebonjati` | `lurah@kebonjati.wk.id` | `LurahDemo#2026` | Monitoring eksekutif, statistik kelurahan, penerbitan & pencabutan surat resmi, broadcast pengumuman |
| `usr-kelurahan-01` | Ratna Sari, S.AP (Staf Admin Kelurahan) | `KELURAHAN`, `KELURAHAN_STAFF` | `admin.kelurahan` | `admin.kelurahan@kebonjati.wk.id` | `KelurahanDemo#2026` | Finalisasi SKTM/Surat Pengantar, generate PDF + QR Code, assignment aduan, broadcast notifikasi |
| `usr-kelurahan-coord-01` | Dedi Kurniawan (Koordinator Kelurahan) | `KELURAHAN_STAFF` | `koordinator.kelurahan` | `koordinator.kel@kebonjati.wk.id` | `KoorKelDemo#2026` | Koordinasi antrian layanan administrasi, tindak lanjut aspirasi, dan review UAT kelurahan |
| `usr-operator-01` | Hendra Wijaya (Operator Data & Layanan) | `OPERATOR` | `operator.sistem` | `operator@kebonjati.wk.id` | `OperatorDemo#2026` | Registrasi warga & KK, pembaruan data kependudukan, dukungan level-1 user/RT |

### B. Pengurus Wilayah (RW / RT)

| User ID | Nama & Jabatan | Role Sistem | Wilayah | Username | Email | Password Demo | Fokus Demo |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `usr-rw-001` | H. Slamet Riyadi (Ketua RW 001) | `RW_HEAD`, `RW` | RW 001 | `ketua.rw001` | `rw001@kebonjati.wk.id` | `Rw001Demo#2026` | Approval surat tingkat RW 001 setelah RT, verifikasi aduan wilayah RW 001 |
| `usr-rw-002` | Drs. Bambang Sutrisno (Ketua RW 002) | `RW_HEAD`, `RW` | RW 002 | `ketua.rw002` | `rw002@kebonjati.wk.id` | `Rw002Demo#2026` | Demo isolasi data wilayah RW 002 dan approval surat warga RW 002 |
| `usr-rt-001` | Agus Supriatna (Ketua RT 001) | `RT_HEAD`, `RT` | RT 001 / RW 001 | `ketua.rt001` | `rt001@kebonjati.wk.id` | `Rt001Demo#2026` | Verifikasi awal SKTM/Surat Pengantar & aduan warga RT 001, cek data KK/NIK |
| `usr-rt-002` | Wahyu Prasetyo (Ketua RT 002) | `RT_HEAD`, `RT` | RT 002 / RW 001 | `ketua.rt002` | `rt002@kebonjati.wk.id` | `Rt002Demo#2026` | Verifikasi surat warga RT 002 (Andi Wijaya & Rina Marlina) dan isolasi antar-RT |
| `usr-rt-003` | Suryana Putra (Ketua RT 003) | `RT_HEAD`, `RT` | RT 003 / RW 002 | `ketua.rt003` | `rt003@kebonjati.wk.id` | `Rt003Demo#2026` | Verifikasi surat dan aduan warga RT 003 / RW 002 (Dewi Lestari) |
| `usr-rt-staff-001` | Yuni Kartika (Sekretaris / Staf RT 001) | `RT_STAFF` | RT 001 / RW 001 | `staf.rt001` | `staf.rt001@kebonjati.wk.id` | `RtStaffDemo#2026` | Pengajuan surat dibantu petugas (assisted submission) di tingkat RT 001 |

### C. Kesehatan & Posyandu

| User ID | Nama & Jabatan | Role Sistem | Username | Email | Password Demo | Fokus Demo |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `usr-health-01` | Bd. Nia Rahmawati, S.Tr.Keb (Bidan Kelurahan) | `HealthOfficer` | `bidan.kesehatan` | `health.officer@kebonjati.wk.id` | `HealthDemo#2026` | Profil kesehatan warga, kunjungan medis, ANC, ibu hamil risiko tinggi, imunisasi, rekam medis |
| `usr-posyandu-01` | Tuti Hartati (Kader Posyandu Melati RW 001) | `Posyandu` | `kader.posyandu` | `posyandu.melati@kebonjati.wk.id` | `PosyanduDemo#2026` | Kunjungan Posyandu balita/ibu, status gizi, pemberian vitamin, jadwal imunisasi |
| `usr-ref-from-01` | dr. Rendra Mahendra (Faskes Perujuk - Puskesmas) | `ReferringProvider` | `puskesmas.perujuk` | `perujuk.puskesmas@kebonjati.wk.id` | `PerujukDemo#2026` | Pembuatan rujukan medis pasien ke RSUD dan pemantauan status rujukan |
| `usr-ref-to-01` | dr. Maya Kusuma, Sp.OG (Faskes Penerima - RSUD) | `ReceivingProvider` | `rsud.penerima` | `penerima.rsud@kebonjati.wk.id` | `PenerimaDemo#2026` | Penerimaan/penolakan rujukan pasien, catatan klinis sensitif, jadwal kontrol lanjutan |

### D. Layanan Publik, PBB & Pendidikan

| User ID | Nama & Jabatan | Role Sistem | Username | Email | Password Demo | Fokus Demo |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `usr-officer-01` | Arif Budiman (Petugas Lapangan Infrastruktur) | `OFFICER` | `petugas.lapangan` | `officer.infra@kebonjati.wk.id` | `OfficerDemo#2026` | Menerima assignment aduan warga, update status `IN_PROGRESS` hingga `RESOLVED` |
| `usr-pbb-verifier-01` | Eko Nugroho (Verifikator Pembayaran PBB) | `Verifier` | `verifikator.pbb` | `pbb.verifier@kebonjati.wk.id` | `PbbVerifyDemo#2026` | Verifikasi pembayaran PBB warga, pencatatan pembayaran, tindak lanjut tunggakan PBB |
| `usr-pbb-validator-01` | Sri Mulyani, S.E (Validator & Pengelola SPPT PBB) | `Validator` | `validator.pbb` | `pbb.validator@kebonjati.wk.id` | `PbbValidDemo#2026` | Pendaftaran objek pajak, penerbitan SPPT tahunan, validasi akhir pembayaran & statistik PBB |
| `usr-edu-01` | Drs. Mulyadi, M.Pd (Pengelola Pendidikan / Kepala Sekolah) | `EDUCATOR` | `admin.pendidikan` | `sdn.kebonjati1@kebonjati.wk.id` | `EduDemo#2026` | Data sekolah & siswa (SDN Kebonjati 1), absensi, putus sekolah, literasi, pengelolaan beasiswa |

### E. Administrator, Keamanan & Tim Implementasi / UAT

| User ID | Nama & Jabatan | Role Sistem | Username | Email | Password Demo | Fokus Demo |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `usr-sysadmin-01` | Rizky Ramadhan (System Administrator) | `SystemAdministrator`, `ADMINISTRATOR` | `super.admin` | `super.admin@kebonjati.wk.id` | `SysAdminDemo#2026` | Full system access, MonitoringCenter, SecurityCenter scan, backup, seeding, manajemen rilis |
| `usr-auditor-01` | Nadia Putri, S.Kom (Auditor Keamanan & Kepatuhan) | `AUDITOR` | `auditor.keamanan` | `auditor@kebonjati.wk.id` | `AuditorDemo#2026` | Audit trail log, access review berkala, compliance check, pemantauan risiko tata kelola |
| `usr-pm-01` | Fajar Nugraha (Project Manager / Fasilitator UAT) | `PROJECT_MANAGER` | `pm.pilot` | `pm.pilot@kebonjati.wk.id` | `PmDemo#2026` | Pemantauan KPI pilot, dashboard analitik eksekutif, dan fasilitasi sesi UAT/Demo |
| `usr-trainer-01` | Indriani Lestari (Trainer & Pendamping Pengguna) | `TRAINER` | `trainer.pilot` | `trainer@kebonjati.wk.id` | `TrainerDemo#2026` | Dokumentasi pelatihan, simulasi pelatihan RT/RW/Warga, dan panduan operasional |
| `usr-techlead-01` | Bagus Santika (Technical Lead & Support) | `TECHNICAL_LEAD` | `tech.lead` | `tech.lead@kebonjati.wk.id` | `TechLeadDemo#2026` | Health check sistem, SchemaRegistry, IntegrationHub, performa & troubleshooting teknis |

---

## 3. Kredensial Warga (`CITIZEN`)

Seluruh akun warga di bawah ini memiliki role `CITIZEN` dan data kependudukan lengkap (NIK 16 digit, No. KK 16 digit, alamat, RT/RW).

| Citizen ID | Nama Lengkap | Username | Email | Password Demo | NIK | No. KK | RT / RW | Skenario Demo |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `cit-budi-01` | Budi Santoso | `budi.santoso` | `budi.santoso@warga.kebonjati.wk.id` | `WargaBudi#2026` | `3273011505880001` | `3273010101150001` | RT 001 / RW 001 | Pengajuan SKTM, aduan jalan rusak, voting aspirasi, unduh PDF & QR |
| `cit-siti-02` | Siti Aminah | `siti.aminah` | `siti.aminah@warga.kebonjati.wk.id` | `WargaSiti#2026` | `3273015208920002` | `3273010101150002` | RT 001 / RW 001 | Layanan Ibu/ANC/Kehamilan, Posyandu Melati, Surat Pengantar |
| `cit-joko-03` | Joko Susilo | `joko.susilo` | `joko.susilo@warga.kebonjati.wk.id` | `WargaJoko#2026` | `3273011003850003` | `3273010101150003` | RT 001 / RW 001 | Skenario penolakan surat oleh RT & konfirmasi resolusi aduan |
| `cit-andi-04` | Andi Wijaya | `andi.wijaya` | `andi.wijaya@warga.kebonjati.wk.id` | `WargaAndi#2026` | `3273012207900004` | `3273010101150004` | RT 002 / RW 001 | Surat Pengantar pendaftaran sekolah anak & verifikasi RT 002 |
| `cit-rina-05` | Rina Marlina | `rina.marlina` | `rina.marlina@warga.kebonjati.wk.id` | `WargaRina#2026` | `3273016411950005` | `3273010101150005` | RT 002 / RW 001 | Tracking status surat `PENDING_RW_APPROVAL`, beasiswa pendidikan, aspirasi |
| `cit-dewi-06` | Dewi Lestari | `dewi.lestari` | `dewi.lestari@warga.kebonjati.wk.id` | `WargaDewi#2026` | `3273014804890006` | `3273010101150006` | RT 003 / RW 002 | Isolasi wilayah lintas RW 002, pembayaran SPPT PBB, alur rujukan medis |

---

## 4. Urutan Akun untuk Skenario Demo End-to-End

1. **Layanan Surat SKTM (End-to-End):**
   `budi.santoso` (Ajukan SKTM) -> `ketua.rt001` (Approve RT) -> `ketua.rw001` (Approve RW) -> `admin.kelurahan` (Finalisasi & Terbitkan PDF/QR) -> `budi.santoso` (Unduh PDF).
2. **Layanan Pengaduan Masyarakat:**
   `joko.susilo` (Ajukan Aduan) -> `ketua.rt001` (Verifikasi Wilayah) -> `admin.kelurahan` (Tugaskan ke Petugas) -> `petugas.lapangan` (Selesaikan Aduan) -> `joko.susilo` (Konfirmasi Resolusi).
3. **Layanan Kesehatan Ibu, Posyandu & Rujukan:**
   `kader.posyandu` (Kunjungan Posyandu) -> `bidan.kesehatan` (Pemeriksaan ANC `siti.aminah`) -> `puskesmas.perujuk` (Buat Rujukan untuk `dewi.lestari`) -> `rsud.penerima` (Terima & Jadwalkan Kontrol).
4. **Layanan PBB & Pendidikan:**
   `validator.pbb` (Terbitkan SPPT) -> `verifikator.pbb` (Verifikasi Pembayaran `dewi.lestari`) | `rina.marlina` (Daftar Beasiswa) -> `admin.pendidikan` (Kelola Siswa & Beasiswa).
5. **Pengawasan, Audit & Operasi Sistem:**
   `super.admin` (Monitoring & Security Scan) -> `auditor.keamanan` (Audit Log & Access Review) -> `lurah.kebonjati` / `pm.pilot` (Dashboard Statistik & KPI).

---

## 5. Cara Menjalankan Seeder & Verifikasi

Jalankan perintah berikut dari root workspace untuk memverifikasi seeding kredensial, kebijakan kata sandi (`PasswordPolicyManager`), dan pemetaan RBAC:

```bash
node packages/System/tests/DemoCredentialSeederTest.js
```

> [!NOTE]
> Pada implementasi ringan `SystemAuthenticationService.login(username, password)` saat ini di `packages/System/src/Authentication/SystemAuthenticationService.js`, parameter pertama diteruskan ke `userService.read(username)` (pencarian berdasarkan `id`). Gunakan `User ID` (kolom pertama pada tabel di atas) bila memanggil `SystemAuthenticationService.login()` secara langsung pada modul `System` saat ini, atau tambahkan lookup indeks `username` / verifikasi hash kata sandi sebelum rilis produksi.
