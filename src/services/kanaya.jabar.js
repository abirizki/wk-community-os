/**
 * src/services/kanaya.jabar.js
 * Verified West Java (Jawa Barat) Civic Administration & Emergency Reference Catalog
 * Used as grounded context for Kanaya AI v2.5 alongside MySQL aparatur & Google Search Grounding.
 */

const JABAR_REGIONAL_LEADERS = {
  periode: '2025–2030',
  provinsi: {
    wilayah: 'Provinsi Jawa Barat',
    gubernur: 'H. Dedi Mulyadi, S.H., M.M.',
    wakil_gubernur: 'H. Erwan Setiawan, S.E.',
    portal_resmi: 'https://jabarprov.go.id'
  },
  kota_sukabumi: {
    wilayah: 'Kota Sukabumi',
    walikota: 'H. Ayep Zaki, S.E., M.M.',
    wakil_walikota: 'Bobby Maulana',
    portal_resmi: 'https://sukabumikota.go.id'
  }
};

const JABAR_EMERGENCY_NUMBERS = [
  { label: 'Layanan Darurat Terpadu (Bebas Pulsa 24 Jam)', number: '112', scope: 'Nasional / Kota & Kab. Jawa Barat' },
  { label: 'Kepolisian (Polri / Call Center)', number: '110', scope: 'Keamanan & Ketertiban' },
  { label: 'Pemadam Kebakaran (Damkar)', number: '113', scope: 'Kebakaran & Penyelamatan' },
  { label: 'Ambulans & Gawat Darurat Medis (PSC)', number: '119', scope: 'Dinas Kesehatan / Kemenkes' },
  { label: 'BASARNAS (Pencarian & Pertolongan)', number: '115', scope: 'Bencana & Evakuasi' },
  { label: 'PLN (Gangguan Kelistrikan)', number: '123', scope: 'Layanan Listrik' },
  { label: 'SAPA PPA (Perlindungan Perempuan & Anak)', number: '129', scope: 'Pengaduan Kekerasan' }
];

const JABAR_CIVIC_SERVICES = [
  {
    id: 'sapawarga',
    title: 'Sapawarga — Super App Layanan Publik Jawa Barat',
    summary: 'Aplikasi resmi Pemprov Jawa Barat untuk pajak kendaraan (Sambara), pengaduan warga Jabar, info publik, dan layanan RW digital tingkat provinsi.',
    portal: 'https://sapawarga.jabarprov.go.id'
  },
  {
    id: 'ikd_ktp',
    title: 'Identitas Kependudukan Digital (IKD) & KTP-el Disdukcapil',
    summary: 'Aktivasi IKD dilakukan melalui aplikasi resmi Identitas Kependudukan Digital (Kemendagri) dengan verifikasi QR di kantor Disdukcapil Kabupaten/Kota atau loket pelayanan kecamatan/kelurahan. Bawa KTP-el asli, HP Android/iOS, dan email aktif.',
    portal: 'https://dukcapil.kemendagri.go.id'
  },
  {
    id: 'pindah_domisili',
    title: 'Pindah Domisili (SKPWNI) Antar-Kabupaten/Kota di Jawa Barat',
    summary: 'Pemohon mengurus Surat Keterangan Pindah WNI (SKPWNI) di Disdukcapil daerah asal dengan membawa KK asli & KTP-el (tidak perlu surat pengantar RT/RW sesuai Perpres 96/2018, namun tetap lapor ke RT/RW tujuan untuk pemutakhiran data lingkungan BumiWarga).',
    portal: 'https://dukcapil.kemendagri.go.id'
  },
  {
    id: 'akta_capil',
    title: 'Akta Kelahiran & Akta Kematian (Disdukcapil)',
    summary: 'Pengurusan gratis di Disdukcapil Kabupaten/Kota. Syarat Akta Kelahiran: Surat Keterangan Lahir bidan/RS, Buku Nikah/Akta Perkawinan, KK & KTP orang tua. Syarat Akta Kematian: Surat Keterangan Kematian dari Kelurahan/RS, KK & KTP almarhum.',
    portal: 'https://dukcapil.kemendagri.go.id'
  },
  {
    id: 'jqr',
    title: 'Jabar Quick Response (JQR)',
    summary: 'Kanal bantuan kemanusiaan cepat Pemprov Jawa Barat untuk warga yang membutuhkan pertolongan darurat kesehatan, kebencanaan, atau sosial di wilayah Jawa Barat.',
    portal: 'https://jabarqr.jabarprov.go.id'
  }
];

function getJabarKnowledgeBundle() {
  return {
    region: 'Provinsi Jawa Barat',
    leaders: JABAR_REGIONAL_LEADERS,
    emergencyNumbers: JABAR_EMERGENCY_NUMBERS,
    civicServices: JABAR_CIVIC_SERVICES
  };
}

module.exports = {
  JABAR_REGIONAL_LEADERS,
  JABAR_EMERGENCY_NUMBERS,
  JABAR_CIVIC_SERVICES,
  getJabarKnowledgeBundle
};
