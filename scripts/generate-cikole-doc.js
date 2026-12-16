const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const { UserService } = require('../packages/System/src/User/UserService');
const { RoleService } = require('../packages/System/src/Role/RoleService');
const { PermissionService } = require('../packages/System/src/Permission/PermissionService');
const { ProfileService } = require('../packages/System/src/Profile/ProfileService');
const { OrganizationService } = require('../packages/System/src/Organization/OrganizationService');
const { KelurahanService } = require('../packages/System/src/Kelurahan/KelurahanService');
const { RWService } = require('../packages/System/src/RW/RWService');
const { RTService } = require('../packages/System/src/RT/RTService');
const { OperatorService } = require('../packages/System/src/Operator/OperatorService');
const { CikoleDemoSeeder } = require('../packages/System/src/Seeder/CikoleDemoSeeder');
const { CitizenEntity } = require('../packages/Citizen/src/Citizen/CitizenEntity');
global.CitizenEntity = CitizenEntity;
const { CitizenService } = require('../packages/Citizen/src/Citizen/CitizenService');

function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function paragraph(text, options = {}) {
  const {
    style = null,
    bold = false,
    italic = false,
    color = null,
    size = null,
    spaceBefore = null,
    spaceAfter = 80,
    align = null,
    shading = null,
  } = options;

  const pPrParts = [];
  if (style) pPrParts.push(`<w:pStyle w:val="${style}"/>`);
  if (spaceBefore !== null || spaceAfter !== null) {
    const sb = spaceBefore !== null ? ` w:before="${spaceBefore}"` : '';
    const sa = spaceAfter !== null ? ` w:after="${spaceAfter}"` : '';
    pPrParts.push(`<w:spacing${sb}${sa}/>`);
  }
  if (align) pPrParts.push(`<w:jc w:val="${align}"/>`);
  if (shading) pPrParts.push(`<w:shd w:val="clear" w:color="auto" w:fill="${shading}"/>`);

  const rPrParts = [];
  if (bold) rPrParts.push('<w:b/>');
  if (italic) rPrParts.push('<w:i/>');
  if (color) rPrParts.push(`<w:color w:val="${color}"/>`);
  if (size) rPrParts.push(`<w:sz w:val="${size * 2}"/><w:szCs w:val="${size * 2}"/>`);

  const pPr = pPrParts.length ? `<w:pPr>${pPrParts.join('')}</w:pPr>` : '';
  const rPr = rPrParts.length ? `<w:rPr>${rPrParts.join('')}</w:rPr>` : '';

  return `<w:p>${pPr}<w:r>${rPr}<w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`;
}

function bullet(label, text) {
  return `<w:p><w:pPr><w:spacing w:before="20" w:after="60"/><w:ind w:left="360" w:hanging="180"/></w:pPr>` +
    `<w:r><w:t xml:space="preserve">• </w:t></w:r>` +
    `<w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">${escapeXml(label)}</w:t></w:r>` +
    `<w:r><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`;
}

function pageBreak() {
  return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
}

function table(headers, rows, colWidths) {
  const grid = colWidths.map((w) => `<w:gridCol w:w="${w}"/>`).join('');
  const borders =
    '<w:tblBorders>' +
    '<w:top w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>' +
    '<w:left w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>' +
    '<w:bottom w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>' +
    '<w:right w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>' +
    '<w:insideH w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>' +
    '<w:insideV w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>' +
    '</w:tblBorders>';

  const headerCells = headers
    .map((h, i) =>
      `<w:tc><w:tcPr><w:tcW w:w="${colWidths[i]}" w:type="dxa"/>` +
      `<w:shd w:val="clear" w:color="auto" w:fill="1B4F72"/>` +
      `<w:tcMar><w:top w:w="90" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="90" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tcMar>` +
      `</w:tcPr>${paragraph(h, { bold: true, color: 'FFFFFF', size: 9, spaceAfter: 0 })}</w:tc>`
    )
    .join('');

  const headerRow = `<w:tr><w:trPr><w:tblHeader/></w:trPr>${headerCells}</w:tr>`;

  const bodyRows = rows
    .map((row, rowIdx) => {
      const fill = rowIdx % 2 === 1 ? 'F8FAFC' : 'FFFFFF';
      const cells = row
        .map((cell, i) =>
          `<w:tc><w:tcPr><w:tcW w:w="${colWidths[i]}" w:type="dxa"/>` +
          `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>` +
          `<w:tcMar><w:top w:w="70" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="70" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tcMar>` +
          `</w:tcPr>${paragraph(cell, { size: 8.5, spaceAfter: 0 })}</w:tc>`
        )
        .join('');
      return `<w:tr><w:trPr><w:cantSplit/></w:trPr>${cells}</w:tr>`;
    })
    .join('');

  return `<w:tbl><w:tblPr><w:tblW w:w="${colWidths.reduce((a, b) => a + b, 0)}" w:type="dxa"/>${borders}</w:tblPr><w:tblGrid>${grid}</w:tblGrid>${headerRow}${bodyRows}</w:tbl>`;
}

function formatRupiah(num) {
  return `Rp ${Number(num || 0).toLocaleString('id-ID')}`;
}

function formatScope(scope) {
  if (!scope) return 'Kelurahan Cikole';
  if (scope.rt && scope.rw) return `RT ${scope.rt} / RW ${scope.rw}`;
  if (scope.rw) return `RW ${scope.rw}`;
  if (scope.facility) return scope.facility;
  if (scope.school) return scope.school;
  if (scope.department) return scope.department;
  if (scope.global) return 'Global / Seluruh Sistem';
  return 'Kelurahan Cikole';
}

// Minimal pure-Node ZIP writer for valid .docx generation
function buildZip(entries) {
  const crcTable = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    crcTable[i] = c >>> 0;
  }
  const crc32 = (buf) => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  };

  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const { name, content } of entries) {
    const nameBuf = Buffer.from(name, 'utf8');
    const dataBuf = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf8');
    const compressed = zlib.deflateRawSync(dataBuf);
    const crc = crc32(dataBuf);

    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(dataBuf.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    nameBuf.copy(local, 30);

    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(dataBuf.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);

    localParts.push(local, compressed);
    centralParts.push(central);
    offset += local.length + compressed.length;
  }

  const centralSize = centralParts.reduce((s, b) => s + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, ...centralParts, eocd]);
}

function generate() {
  const seeder = new CikoleDemoSeeder({
    userService: new UserService(),
    roleService: new RoleService(),
    permissionService: new PermissionService(),
    profileService: new ProfileService(),
    organizationService: new OrganizationService(),
    kelurahanService: new KelurahanService(),
    rwService: new RWService(),
    rtService: new RTService(),
    operatorService: new OperatorService(),
    citizenService: new CitizenService(),
  });

  const seeded = seeder.seed();
  const data = seeder.loadDataset();
  const d = seeded.dashboardSummary;

  const stakeholderCategories = [
    'Pemerintahan Kelurahan',
    'Pengurus Wilayah (RW/RT)',
    'Kesehatan & Posyandu',
    'Layanan Publik, PBB & Pendidikan',
    'Administrator & Tim Implementasi',
  ];

  const body = [];

  // Title Block
  body.push(paragraph('DOKUMEN KREDENSIAL DEMO & DATA HIDUP DASHBOARD', { style: 'Title', bold: true, color: '1B4F72', size: 20, spaceBefore: 0, spaceAfter: 40 }));
  body.push(paragraph('WK Community OS — Kelurahan Cikole, Kecamatan Cikole, Kota Sukabumi', { bold: true, color: '2874A6', size: 13, spaceAfter: 120 }));
  body.push(paragraph(
    'CATATAN ALUR BERJALAN & KEAMANAN: Seluruh kredensial di bawah ini mengikuti standar password aplikasi yang sudah berjalan (referensi Kebonjati: lurah.kebonjati / BumiWarga@2026) tanpa mengubah alur program yang sudah berjalan. Akun Kelurahan Cikole perlu didaftarkan/di-seed pada database web app aktif agar dapat langsung login.',
    { bold: true, color: '922B21', size: 9.5, shading: 'FDEDEC', spaceBefore: 40, spaceAfter: 140 }
  ));

  // Metadata summary table
  body.push(table(
    ['Parameter', 'Nilai'],
    [
      ['Nama Wilayah Pilot / Demo', `${data.organization.name} (${data.organization.district}, ${data.organization.city}, ${data.organization.province})`],
      ['Alamat Kantor Kelurahan', data.organization.address],
      ['Standar Password Berjalan', `${data.metadata.defaultPassword || 'BumiWarga@2026'} (mengikuti referensi Kebonjati: ${data.metadata.referenceWorkingCredential || 'lurah.kebonjati / BumiWarga@2026'})`],
      ['Cakupan Wilayah Demo', `1 Kelurahan (kel-cikole) • ${data.territories.rw.length} RW (RW 001–003) • ${data.territories.rt.length} RT (RT 001–006)`],
      ['Total Akun Stakeholder', `${seeded.stakeholdersCount} Akun (${seeded.rolesCount} Role RBAC terdaftar)`],
      ['Total Warga & Akun Login Warga', `${seeded.citizenDemographicsCount} Warga (${seeded.familiesCount} Kartu Keluarga) • ${seeded.citizenAccountsCount} Akun Login CITIZEN Aktif`],
      ['Tanggal Pembuatan & Verifikasi', data.metadata.generatedDate],
      ['Sumber Seeder & Verifikasi', 'config/cikole-demo-data.json | packages/System/src/Seeder/CikoleDemoSeeder.js | packages/System/tests/CikoleDemoSeederTest.js'],
    ],
    [4200, 11100]
  ));

  // Bab 1
  body.push(paragraph('1. Struktur Wilayah & Organisasi Kelurahan Cikole', { style: 'Heading1', spaceBefore: 200, spaceAfter: 80 }));
  body.push(paragraph('Data wilayah berikut digunakan sebagai referensi isolasi akses RT/RW serta filter statistik pada seluruh dashboard aplikasi:', { size: 9.5 }));
  body.push(table(
    ['Level', 'ID Wilayah', 'Kode', 'Nama Wilayah', 'Induk / Keterangan'],
    [
      ['Kelurahan', data.territories.kelurahan.id, data.territories.kelurahan.code, data.territories.kelurahan.name, data.organization.name],
      ...data.territories.rw.map((rw) => ['RW', rw.id, rw.code, rw.name, 'Kelurahan Cikole (kel-cikole)']),
      ...data.territories.rt.map((rt) => ['RT', rt.id, rt.code, rt.name, `RW ${rt.rwCode} (${rt.rwId})`]),
    ],
    [1600, 2600, 1800, 2800, 6500]
  ));

  body.push(pageBreak());

  // Bab 2: Stakeholder credentials (without Nama & Jabatan columns)
  body.push(paragraph('2. Daftar Kredensial Akun Stakeholder Kelurahan Cikole (28 Akun)', { style: 'Heading1', spaceBefore: 0, spaceAfter: 80 }));
  body.push(paragraph('Semua akun stakeholder menggunakan pola username berbasis role & wilayah serta kata sandi standar berjalan (BumiWarga@2026) tanpa kolom nama dan jabatan personal.', { size: 9.5 }));

  stakeholderCategories.forEach((cat, idx) => {
    const group = data.stakeholders.filter((s) => s.category === cat);
    body.push(paragraph(`2.${idx + 1}. ${cat} (${group.length} Akun)`, { style: 'Heading2', spaceBefore: 140, spaceAfter: 60 }));
    body.push(table(
      ['User ID', 'Role Sistem', 'Wilayah / Unit', 'Username', 'Email', 'Password', 'Fokus Demo'],
      group.map((s) => [
        s.id,
        s.roles.join(', '),
        formatScope(s.scope),
        s.username,
        s.email,
        s.password,
        s.demoFocus,
      ]),
      [1800, 1750, 1950, 2000, 2600, 1700, 3500]
    ));
  });

  body.push(pageBreak());

  // Bab 3: Citizen credentials and demographic roster
  body.push(paragraph('3. Daftar Kredensial Akun Warga & Populasi Kelurahan Cikole', { style: 'Heading1', spaceBefore: 0, spaceAfter: 80 }));
  const loginCitizens = data.citizens.filter((c) => c.hasLoginAccount !== false);
  const nonLoginCitizens = data.citizens.filter((c) => c.hasLoginAccount === false);

  body.push(paragraph(`3.1. Akun Login Warga Aktif — Role CITIZEN (${loginCitizens.length} Akun)`, { style: 'Heading2', spaceBefore: 80, spaceAfter: 60 }));
  body.push(paragraph('Login warga dapat menggunakan Identitas (NIK atau Username) dengan kata sandi standar berjalan BumiWarga@2026:', { size: 9.5 }));
  body.push(table(
    ['Citizen ID', 'Nama Lengkap', 'NIK / No. KK', 'RT / RW', 'Username', 'Email', 'Password', 'Fokus Skenario Demo'],
    loginCitizens.map((c) => [
      c.citizenId,
      `${c.fullName}\n(${c.occupation})`,
      `NIK: ${c.nik}\nKK: ${c.kkNumber}`,
      `RT ${c.rt} / RW ${c.rw}`,
      c.username,
      c.email,
      c.password,
      c.demoFocus,
    ]),
    [1350, 1950, 2350, 1250, 1550, 2400, 1850, 2600]
  ));

  body.push(paragraph(`3.2. Anggota Keluarga & Data Demografi Pendukung Dashboard (${nonLoginCitizens.length} Warga Non-Login)`, { style: 'Heading2', spaceBefore: 140, spaceAfter: 60 }));
  body.push(paragraph('Data warga berikut melengkapi struktur Kartu Keluarga, kelompok usia anak/balita (Posyandu & Pendidikan), serta status mutasi (Pindah & Meninggal) agar seluruh grafik dan kartu ringkasan dashboard tampil hidup:', { size: 9.5 }));
  body.push(table(
    ['Citizen ID', 'Nama Lengkap', 'NIK / No. KK', 'RT / RW', 'Tgl Lahir / Gender', 'Pendidikan / Status', 'Peran pada Dashboard'],
    nonLoginCitizens.map((c) => [
      c.citizenId,
      c.fullName,
      `NIK: ${c.nik}\nKK: ${c.kkNumber}`,
      `RT ${c.rt} / RW ${c.rw}`,
      `${c.birthDate} (${c.gender})`,
      `${c.education} / ${c.residentStatus}`,
      c.demoFocus,
    ]),
    [1400, 2000, 2400, 1300, 1900, 2100, 4200]
  ));

  body.push(pageBreak());

  // Bab 4: Live Dashboard Metrics
  body.push(paragraph('4. Ringkasan Data Hidup pada 12 Modul Dashboard Kelurahan Cikole', { style: 'Heading1', spaceBefore: 0, spaceAfter: 80 }));
  body.push(paragraph('Seluruh angka di bawah ini dihitung langsung oleh CikoleDemoSeeder dan diverifikasi oleh CikoleDemoSeederTest.js sehingga tidak ada widget atau grafik yang bernilai nol saat demo:', { size: 9.5 }));

  body.push(table(
    ['Modul Dashboard', 'Metrik / Widget Utama yang Hidup', 'Nilai Aktual Seed Kelurahan Cikole'],
    [
      [
        'CitizenDashboard\n(Kependudukan)',
        'Total Warga Hidup, Warga Aktif, Pindah, Meninggal, Gender, Distribusi Usia (5 kelompok)',
        `Total Hidup: ${d.citizenDashboard.totalCitizens} (All: ${d.citizenDashboard.totalAllRecords}) | Aktif: ${d.citizenDashboard.activeCitizens} | Pindah: ${d.citizenDashboard.inactiveCitizens} | Meninggal: ${d.citizenDashboard.deceasedCitizens} | L/P: ${d.citizenDashboard.maleCount}/${d.citizenDashboard.femaleCount} | Usia (0-5:${d.citizenDashboard.ageDistribution['0-5']}, 6-17:${d.citizenDashboard.ageDistribution['6-17']}, 18-35:${d.citizenDashboard.ageDistribution['18-35']}, 36-55:${d.citizenDashboard.ageDistribution['36-55']}, 56+:${d.citizenDashboard.ageDistribution['56+']})`,
      ],
      [
        'FamilyDashboard\n(Kartu Keluarga)',
        'Total KK, KK Aktif, KK Tidak Aktif, Variasi Ukuran Keluarga',
        `Total KK: ${d.familyDashboard.totalFamilies} | KK Aktif: ${d.familyDashboard.activeFamilies} | KK Tidak Aktif: ${d.familyDashboard.inactiveFamilies}`,
      ],
      [
        'AdministrativeServiceDashboard\n(Layanan Administrasi)',
        'Total Permohonan, Menunggu Verifikasi, Selesai, Ditolak',
        `Total: ${d.administrativeServiceDashboard.totalRequests} | Pending: ${d.administrativeServiceDashboard.pendingRequests} | Selesai: ${d.administrativeServiceDashboard.completedRequests} | Ditolak: ${d.administrativeServiceDashboard.rejectedRequests}`,
      ],
      [
        'LetterDashboard\n(Penerbitan Surat)',
        'Total Surat, Diterbitkan, Menunggu TTD, Dicabut, Draf',
        `Total: ${d.letterDashboard.totalLetters} | Issued: ${d.letterDashboard.issuedLetters} | Pending TTD: ${d.letterDashboard.pendingSignature} | Revoked: ${d.letterDashboard.revokedLetters} | Draft: ${d.letterDashboard.draftLetters}`,
      ],
      [
        'ComplaintDashboard\n(Pengaduan Warga)',
        'Total Aduan, Aduan Terbuka, Selesai/Ditutup, Aduan Kritis Pending',
        `Total: ${d.complaintDashboard.totalComplaints} | Open: ${d.complaintDashboard.openComplaints} | Resolved/Closed: ${d.complaintDashboard.resolvedOrClosedComplaints} | Critical Pending: ${d.complaintDashboard.criticalPending}`,
      ],
      [
        'AspirationDashboard\n(Aspirasi Warga)',
        'Total Aspirasi, Diajukan, Dalam Tinjauan/Tugas, Diimplementasikan',
        `Total: ${d.aspirationDashboard.totalAspirations} | Submitted: ${d.aspirationDashboard.submittedAspirations} | In Review/Assigned: ${d.aspirationDashboard.inReviewOrAssigned} | Implemented: ${d.aspirationDashboard.implementedAspirations}`,
      ],
      [
        'PBBDashboard\n(Pajak Bumi & Bangunan)',
        'Total SPPT, Lunas, Belum Lunas, Menunggak/Overdue, Total Terkumpul & Tunggakan',
        `Total SPPT: ${d.pbbDashboard.totalSppt} | Lunas: ${d.pbbDashboard.paidSppt} | Belum Lunas: ${d.pbbDashboard.unpaidSppt} | Overdue/Menunggak: ${d.pbbDashboard.overdueOrArrearsSppt} | Terkumpul: ${formatRupiah(d.pbbDashboard.totalCollected)} | Tunggakan: ${formatRupiah(d.pbbDashboard.totalArrears)}`,
      ],
      [
        'HealthDashboard\n(Kesehatan Warga)',
        'Total Profil Kesehatan, Healthy, Observation, Treatment, Critical',
        `Total Profil: ${d.healthDashboard.totalProfiles} | Healthy: ${d.healthDashboard.healthy} | Observation: ${d.healthDashboard.observation} | Treatment: ${d.healthDashboard.treatment} | Critical: ${d.healthDashboard.critical}`,
      ],
      [
        'PosyanduDashboard\n(Posyandu Balita & Ibu)',
        'Total Kunjungan, Warga Terlayani Unik, Kunjungan Bulan Ini, Follow-up Gizi',
        `Total Kunjungan: ${d.posyanduDashboard.totalVisits} | Warga Unik: ${d.posyanduDashboard.uniqueCitizensServed} | Bulan Ini: ${d.posyanduDashboard.visitsThisMonth} | Follow-up: ${d.posyanduDashboard.followUpRequired}`,
      ],
      [
        'ANCDashboard\n(Antenatal Care)',
        'Total Kunjungan ANC, Kehamilan Dipantau, Risiko Tinggi, Perlu Follow-up',
        `Total ANC: ${d.ancDashboard.totalAncVisits} | Kehamilan: ${d.ancDashboard.pregnanciesMonitored} | High Risk: ${d.ancDashboard.highRiskRecords} | Follow-up: ${d.ancDashboard.followUpRequired}`,
      ],
      [
        'ReferralDashboard\n(Rujukan Medis)',
        'Total Rujukan, Pending, Aktif/Diterima, Selesai',
        `Total: ${d.referralDashboard.total} | Pending: ${d.referralDashboard.pending} | Active/Accepted: ${d.referralDashboard.active} | Completed: ${d.referralDashboard.completed}`,
      ],
      [
        'EducationDashboard\n(Pendidikan)',
        'Total Sekolah, Total Siswa, Beasiswa Aktif, Putus Sekolah',
        `Sekolah: ${d.educationDashboard.totalSchools} | Siswa: ${d.educationDashboard.totalStudents} | Beasiswa Aktif: ${d.educationDashboard.activeScholarships} | Putus Sekolah: ${d.educationDashboard.dropouts}`,
      ],
    ],
    [2900, 4800, 7600]
  ));

  // Bab 5: End-to-End Demo Scenarios
  body.push(paragraph('5. Skenario Demo End-to-End Menggunakan Akun Kelurahan Cikole', { style: 'Heading1', spaceBefore: 180, spaceAfter: 80 }));
  body.push(bullet('Alur 1 — Pengajuan & Penerbitan SKTM (Multi-Level Approval): ', 'Login budi.cikole (ajukan SKTM untuk Raka Pratama) -> ketua.rt001.cikole (verifikasi RT) -> ketua.rw001.cikole (approval RW) -> admin.cikole (finalisasi & terbitkan PDF + QR Code) -> budi.cikole (unduh PDF).'));
  body.push(bullet('Alur 2 — Pengaduan Infrastruktur & Penugasan Lapangan: ', 'Login andi.cikole (ajukan aduan PJU padam RT 002) -> ketua.rt002.cikole (verifikasi wilayah) -> admin.cikole (tugaskan ke petugas) -> officer.cikole (update IN_PROGRESS -> RESOLVED) -> andi.cikole (konfirmasi resolusi).'));
  body.push(bullet('Alur 3 — Layanan Kesehatan Ibu Hamil, Posyandu & Rujukan RSUD: ', 'Login posyandu.melati.cikole (lihat balita Kenzio Wijaya status UNDERWEIGHT & NEEDS_MONITORING) -> bidan.cikole (pantau ANC Siti Aminah status HIGH_RISK) -> puskesmas.cikole (pantau rujukan ke RSUD) -> rsud.bunut.cikole (terima rujukan & jadwalkan kontrol).'));
  body.push(bullet('Alur 4 — Pengelolaan PBB & Pendidikan: ', 'Login pbb.validator.cikole (pantau SPPT & tunggakan) -> pbb.verifier.cikole (verifikasi pembayaran Bagus Setiawan / Andi Wijaya) -> sdn1.cikole (cek siswa penerima beasiswa SDN Cikole 1).'));
  body.push(bullet('Alur 5 — Dashboard Pimpinan, Audit & Monitoring Sistem: ', 'Login lurah.cikole (tinjau dashboard eksekutif Kelurahan Cikole) -> pm.cikole (cek KPI pilot) -> auditor.cikole (tinjau audit trail) -> superadmin.cikole (MonitoringCenter & SecurityCenter scan).'));

  // Bab 6: Technical notes
  body.push(paragraph('6. Panduan Menjalankan Seeder & Catatan Teknis', { style: 'Heading1', spaceBefore: 160, spaceAfter: 80 }));
  body.push(bullet('Verifikasi Seeder & Dashboard: ', 'Jalankan perintah "node packages/System/tests/CikoleDemoSeederTest.js" dari root proyek untuk memastikan seluruh 40 akun, 18 data warga, 8 KK, dan 12 ringkasan dashboard terisi tanpa error.'));
  body.push(bullet('Catatan Autentikasi SystemAuthenticationService: ', 'Pada implementasi saat ini di packages/System/src/Authentication/SystemAuthenticationService.js, metode login(username, password) meneruskan parameter pertama ke userService.read(username) yang mencari berdasarkan User ID. Gunakan kolom User ID (misalnya usr-cikole-lurah-01 atau cit-cikole-01) saat memanggil login() secara langsung di modul System, atau tambahkan lookup indeks username sebelum rilis produksi.'));

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;

  const relsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>
        <w:sz w:val="20"/>
        <w:szCs w:val="20"/>
        <w:color w:val="1E293B"/>
      </w:rPr>
    </w:rPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Title">
    <w:name w:val="Title"/>
    <w:basedOn w:val="Normal"/>
    <w:rPr><w:b/><w:color w:val="1B4F72"/><w:sz w:val="40"/><w:szCs w:val="40"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading1">
    <w:name w:val="heading 1"/>
    <w:basedOn w:val="Normal"/>
    <w:pPr><w:keepNext/><w:spacing w:before="220" w:after="80"/><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="4" w:color="2874A6"/></w:pBdr></w:pPr>
    <w:rPr><w:b/><w:color w:val="1B4F72"/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading2">
    <w:name w:val="heading 2"/>
    <w:basedOn w:val="Normal"/>
    <w:pPr><w:keepNext/><w:spacing w:before="140" w:after="60"/></w:pPr>
    <w:rPr><w:b/><w:color w:val="2874A6"/><w:sz w:val="23"/><w:szCs w:val="23"/></w:rPr>
  </w:style>
</w:styles>`;

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${body.join('\n    ')}
    <w:sectPr>
      <w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/>
      <w:pgMar w:top="720" w:right="720" w:bottom="720" w:left="720" w:header="450" w:footer="450" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;

  const zipBuf = buildZip([
    { name: '[Content_Types].xml', content: contentTypesXml },
    { name: '_rels/.rels', content: relsXml },
    { name: 'word/_rels/document.xml.rels', content: docRelsXml },
    { name: 'word/styles.xml', content: stylesXml },
    { name: 'word/document.xml', content: documentXml },
  ]);

  const outPath = path.resolve(__dirname, '../DOKUMEN_KREDENSIAL_DEMO_KELURAHAN_CIKOLE_V2.docx');
  fs.writeFileSync(outPath, zipBuf);
  console.log(`Generated ${outPath} (${zipBuf.length} bytes)`);
}

generate();
