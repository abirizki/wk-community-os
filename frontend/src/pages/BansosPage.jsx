import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { 
  Gift, 
  Search, 
  Filter, 
  Plus, 
  CheckCircle2, 
  Clock, 
  XCircle, 
  AlertCircle, 
  AlertTriangle,
  Loader2, 
  Check, 
  X, 
  User, 
  Users, 
  Building2, 
  ShieldCheck,
  ShieldAlert, 
  Coins, 
  FileText,
  FileCheck,
  Camera,
  MapPin,
  PenTool,
  Eye,
  Printer,
  TrendingUp,
  QrCode,
  Save,
  Upload,
  Download,
  ListChecks,
  FileSpreadsheet,
  Layers,
  Ticket
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import ModuleHeader from '../components/design-system/ModuleHeader';

const JENIS_BANSOS_OPTIONS = [
  'PKH',
  'BPNT',
  'BLT BBM',
  'Bantuan Lansia',
  'Bantuan Balita Stunting',
  'SKTM'
];

export default function BansosPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const isOfficer = user && ['ketua_rt', 'ketua_rw', 'admin_rw', 'admin_kelurahan', 'lurah', 'superadmin', 'admin'].includes(user.role);
  const isRW = user && ['ketua_rw', 'admin_rw'].includes(user.role);
  const isRT = user?.role === 'ketua_rt';
  const isKelurahan = user && ['admin_kelurahan', 'lurah', 'superadmin', 'admin'].includes(user.role);

  const [bansosList, setBansosList] = useState([]);
  const [auditList, setAuditList] = useState([]);
  const [stats, setStats] = useState({
    total_usulan: 0,
    total_disetujui: 0,
    pending_rw: 0,
    pending_kelurahan: 0,
    total_ditolak: 0,
    total_dana_tersalurkan: 0
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Filters & Tabs
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'pending_my_action' | 'audit_disputes'
  const [search, setSearch] = useState('');
  const [filterJenis, setFilterJenis] = useState('');
  const [filterRT, setFilterRT] = useState('');

  // Modals
  const [showProposeModal, setShowProposeModal] = useState(false);
  const [showVerifyModal, setShowVerifyModal] = useState(false);
  const [showDisburseModal, setShowDisburseModal] = useState(false);
  const [showProofModal, setShowProofModal] = useState(false);
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [showAuditReviewModal, setShowAuditReviewModal] = useState(false);
  const [selectedAudit, setSelectedAudit] = useState(null);
  const [selectedBansos, setSelectedBansos] = useState(null);
  const [verifyAction, setVerifyAction] = useState('APPROVE'); // 'APPROVE' | 'REJECT'
  const [verifyNotes, setVerifyNotes] = useState('');
  const [verifyNominal, setVerifyNominal] = useState('');
  const [submittingAction, setSubmittingAction] = useState(false);
  const [auditSubmitting, setAuditSubmitting] = useState(false);

  // Form Audit Sanggahan State
  const [auditForm, setAuditForm] = useState({
    bansos_pengajuan_id: null,
    nik_warga: '',
    nama_warga: '',
    no_kk: '',
    tipe_sanggahan: 'TIDAK_LAYAK',
    alasan_lapangan: '',
    bukti_foto_url: ''
  });
  const [auditReviewForm, setAuditReviewForm] = useState({
    status_review: 'DISETUJUI_PENCABUTAN',
    catatan_kelurahan: ''
  });

  // Tahap 3: Berita Acara & Penyelamatan Kuota State
  const [statsPenyelamatan, setStatsPenyelamatan] = useState({
    total_kuota_diselamatkan: 0,
    estimasi_dana_diselamatkan: 0,
    total_inklusi_prioritas: 0
  });
  const [showBeritaAcaraModal, setShowBeritaAcaraModal] = useState(false);
  const [beritaAcaraData, setBeritaAcaraData] = useState(null);
  const [loadingBeritaAcara, setLoadingBeritaAcara] = useState(false);

  // Penyaluran Lapangan State
  const [disbursePhoto, setDisbursePhoto] = useState('');
  const [disburseCoords, setDisburseCoords] = useState('');
  const [gettingLocation, setGettingLocation] = useState(false);
  const [isDrawing, setIsDrawing] = useState(false);

  // Propose Form State
  // Sprint 4: Penyesuaian Kuota APBD & Penjadwalan Tiket QR
  const [myTickets, setMyTickets] = useState([]);
  const [showAdjustQuotaModal, setShowAdjustQuotaModal] = useState(false);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [adjustQuotaForm, setAdjustQuotaForm] = useState({
    bansos_ids: [],
    nominal_baru: '',
    alasan_penyesuaian: '',
    nomor_ba_penyesuaian: '',
    disetujui_penyesuaian_rw: false,
    disetujui_penyesuaian_rt: false
  });
  const [scheduleForm, setScheduleForm] = useState({
    jadwal_pengambilan_tanggal: '',
    jadwal_pengambilan_waktu: '09:00 - 12:00 WIB',
    lokasi_pengambilan: 'Kantor Kelurahan Kebonjati, Jl. Kebonjati No. 12',
    persyaratan_bawaan: 'KTP Asli, KK Asli, dan Tiket Pengambilan ini',
    nomor_antrean: ''
  });

  // Bulk CSV Upload State
  const [showBulkUploadModal, setShowBulkUploadModal] = useState(false);
  const [bulkCsvRows, setBulkCsvRows] = useState([]);
  const [bulkPreviewStats, setBulkPreviewStats] = useState({ total: 0, valid: 0, invalid: 0 });
  const [bulkImportLoading, setBulkImportLoading] = useState(false);

  // Batch Scheduling & Tickets State
  const [selectedBansosIds, setSelectedBansosIds] = useState([]);
  const [showBatchScheduleModal, setShowBatchScheduleModal] = useState(false);
  const [batchScheduleForm, setBatchScheduleForm] = useState({
    jadwal_pengambilan_tanggal: '',
    jadwal_pengambilan_waktu: '08:30 - 11:30 WIB',
    lokasi_pengambilan: 'Aula Kantor Kelurahan Kebonjati, Jl. Kebonjati No. 1',
    persyaratan_bawaan: '1. KTP Asli Penerima\n2. Kartu Keluarga (KK) Asli\n3. Tunjukkan Tiket Digital Ber-QR ini',
    antrean_prefix: 'A-'
  });

  const [proposeForm, setProposeForm] = useState({
    nik_penerima: '',
    no_kk: '',
    nama_penerima: '',
    jenis_bansos: 'Bantuan Lansia',
    nominal_bantuan: '600000',
    alasan_pengajuan: '',
    rt: user?.rt || '001',
    rw: user?.rw || '001'
  });

  const fetchBansos = async () => {
    try {
      setLoading(true);
      setError('');
      const params = new URLSearchParams();
      if (search) params.append('search', search);
      if (filterJenis) params.append('jenis_bansos', filterJenis);
      if (filterRT) params.append('rt', filterRT);

      const [listRes, statsRes] = await Promise.all([
        api.get(`/bansos?${params.toString()}`),
        isOfficer ? api.get('/bansos/stats') : Promise.resolve({ data: {} })
      ]);

      setBansosList(listRes.data || []);
      if (statsRes.data) setStats(statsRes.data);
    } catch (err) {
      setError(err.message || 'Gagal memuat data bantuan sosial');
    } finally {
      setLoading(false);
    }
  };

  const fetchAuditList = async () => {
    try {
      const res = await api.get('/bansos/audit-sanggahan');
      setAuditList(res.data || []);
      const [resAudit, resStats] = await Promise.allSettled([
        api.get('/bansos/audit-sanggahan'),
        api.get('/bansos/stats-penyelamatan')
      ]);
      if (resAudit.status === 'fulfilled' && resAudit.value?.data) {
        setAuditList(resAudit.value.data || []);
      }
      if (resStats.status === 'fulfilled' && resStats.value?.data) {
        setStatsPenyelamatan(resStats.value.data || {
          total_kuota_diselamatkan: 0,
          estimasi_dana_diselamatkan: 0,
          total_inklusi_prioritas: 0
        });
      }
    } catch (err) {
      console.warn('Gagal memuat daftar audit sanggahan:', err.message);
    }
  };

  const openBeritaAcaraModal = async (auditItem) => {
    try {
      setLoadingBeritaAcara(true);
      setShowBeritaAcaraModal(true);
      const res = await api.get(`/bansos/audit-sanggahan/${auditItem.id}/berita-acara`);
      setBeritaAcaraData(res.data);
    } catch (err) {
      setError('Gagal memuat format Berita Acara: ' + err.message);
    } finally {
      setLoadingBeritaAcara(false);
    }
  };

  const fetchMyTickets = async () => {
    try {
      const res = await api.get('/bansos/my-tickets');
      if (res.data?.success && res.data.data) {
        setMyTickets(res.data.data);
      }
    } catch (err) {
      console.warn('Gagal memuat tiket bansos warga:', err.message);
    }
  };

  useEffect(() => {
    fetchBansos();
    fetchMyTickets();
    if (isOfficer) {
      fetchAuditList();
    }
  }, [search, filterJenis, filterRT]);

  // Submit Penyesuaian Nominal Kuota APBD (BA Muskel)
  const handleAdjustQuotaSubmit = async (e) => {
    e.preventDefault();
    if (!selectedBansos) return;
    try {
      setSubmittingAction(true);
      setError('');
      const res = await api.patch('/bansos/adjust-quota', {
        ...adjustQuotaForm,
        bansos_ids: [selectedBansos.id],
        nominal_baru: Number(adjustQuotaForm.nominal_baru)
      });
      setSuccessMsg(res.message || 'Nominal kuota bantuan berhasil disesuaikan berbasis BA Muskel.');
      setShowAdjustQuotaModal(false);
      fetchBansos();
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (err) {
      setError(err.message || 'Gagal menyesuaikan kuota bantuan.');
    } finally {
      setSubmittingAction(false);
    }
  };

  // Submit Penjadwalan Pengambilan Bantuan & Tiket QR
  const handleScheduleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedBansos) return;
    try {
      setSubmittingAction(true);
      setError('');
      const res = await api.patch(`/bansos/${selectedBansos.id}/schedule`, scheduleForm);
      setSuccessMsg(res.message || 'Jadwal pengambilan dan tiket QR resmi berhasil diterbitkan.');
      setShowScheduleModal(false);
      fetchBansos();
      fetchMyTickets();
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (err) {
      setError(err.message || 'Gagal menjadwalkan pengambilan bantuan.');
    } finally {
      setSubmittingAction(false);
    }
  };

  // Unduh Template CSV Usulan Bansos
  const handleDownloadTemplate = () => {
    window.open('/api/bansos/download/template', '_blank');
  };

  // Parser File CSV Usulan Bansos
  const handleCsvFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const text = evt.target.result;
        const lines = text.split(/\r\n|\n/).filter((line) => line.trim().length > 0);
        if (lines.length <= 1) {
          setError('File CSV kosong atau hanya berisi judul kolom.');
          return;
        }
        const headers = lines[0].split(',').map((h) => h.trim().toLowerCase().replace(/['"]/g, ''));
        const rows = [];
        let valid = 0;
        let invalid = 0;

        for (let i = 1; i < lines.length; i++) {
          const values = lines[i].split(',').map((v) => v.trim().replace(/^['"]|['"]$/g, ''));
          if (values.length < 3) continue;
          const rowObj = {};
          headers.forEach((h, idx) => {
            rowObj[h] = values[idx] || '';
          });
          const isValidNik = /^\d{16}$/.test(rowObj.nik_penerima || '');
          if (isValidNik) valid++;
          else invalid++;
          rows.push({
            ...rowObj,
            _isValid: isValidNik
          });
        }
        setBulkCsvRows(rows);
        setBulkPreviewStats({ total: rows.length, valid, invalid });
      } catch (err) {
        setError('Gagal memproses file CSV: ' + err.message);
      }
    };
    reader.readAsText(file);
  };

  // Submit Import Massal Usulan Bansos
  const handleExecuteBulkImport = async () => {
    if (bulkCsvRows.length === 0) return;
    setBulkImportLoading(true);
    setError('');
    try {
      const res = await api.post('/bansos/bulk-import', { rows: bulkCsvRows });
      if (res?.success) {
        setSuccessMsg(res.message || `Berhasil mengimpor ${res.success_count || bulkCsvRows.length} usulan bansos.`);
        setShowBulkUploadModal(false);
        setBulkCsvRows([]);
        fetchBansos();
        setTimeout(() => setSuccessMsg(''), 5000);
      } else {
        setError(res?.message || 'Gagal mengimpor data usulan bansos.');
      }
    } catch (err) {
      setError(err.message || 'Terjadi kesalahan saat mengunggah usulan bansos.');
    } finally {
      setBulkImportLoading(false);
    }
  };

  // Submit Penjadwalan & Tiket Massal (Admin Kelurahan)
  const handleExecuteBatchSchedule = async (e) => {
    e.preventDefault();
    if (selectedBansosIds.length === 0) {
      setError('Pilih minimal satu penerima bantuan sosial yang telah disahkan.');
      return;
    }
    setSubmittingAction(true);
    setError('');
    try {
      const res = await api.post('/bansos/batch-schedule', {
        ids: selectedBansosIds,
        ...batchScheduleForm
      });
      if (res?.success) {
        setSuccessMsg(res.message || `Berhasil menerbitkan tiket dan nomor antrean untuk ${selectedBansosIds.length} penerima.`);
        setShowBatchScheduleModal(false);
        setSelectedBansosIds([]);
        fetchBansos();
        fetchMyTickets();
        setTimeout(() => setSuccessMsg(''), 5000);
      } else {
        setError(res?.message || 'Gagal menerbitkan tiket antrean massal.');
      }
    } catch (err) {
      setError(err.message || 'Terjadi kesalahan saat memproses penjadwalan massal.');
    } finally {
      setSubmittingAction(false);
    }
  };

  const toggleSelectBansos = (id) => {
    setSelectedBansosIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAllApproved = () => {
    const approvedIds = bansosList.filter((b) => b.status === 'APPROVED').map((b) => b.id);
    if (approvedIds.length === 0) return;
    if (selectedBansosIds.length === approvedIds.length) {
      setSelectedBansosIds([]);
    } else {
      setSelectedBansosIds(approvedIds);
    }
  };

  // Submit Audit Sanggahan oleh RT/RW
  const handleAuditSubmit = async (e) => {
    e.preventDefault();
    try {
      setAuditSubmitting(true);
      setError('');
      const res = await api.post('/bansos/audit-sanggahan', auditForm);
      setSuccessMsg(res.message || 'Laporan sanggahan audit bansos berhasil diajukan ke Kelurahan!');
      setShowAuditModal(false);
      setAuditForm({
        bansos_pengajuan_id: null,
        nik_warga: '',
        nama_warga: '',
        no_kk: '',
        tipe_sanggahan: 'TIDAK_LAYAK',
        alasan_lapangan: '',
        bukti_foto_url: ''
      });
      fetchAuditList();
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (err) {
      setError(err.message || 'Gagal melaporkan sanggahan audit');
    } finally {
      setAuditSubmitting(false);
    }
  };

  // Submit Keputusan Review Sanggahan oleh Kelurahan / Lurah
  const handleAuditReviewSubmit = async (e) => {
    e.preventDefault();
    try {
      setAuditSubmitting(true);
      setError('');
      const res = await api.patch(`/bansos/audit-sanggahan/${selectedAudit.id}/review`, auditReviewForm);
      setSuccessMsg(res.message || 'Keputusan review sanggahan berhasil disahkan.');
      setShowAuditReviewModal(false);
      fetchAuditList();
      fetchBansos();
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (err) {
      setError(err.message || 'Gagal menyimpan keputusan review sanggahan');
    } finally {
      setAuditSubmitting(false);
    }
  };

  // Submit Usulan Bansos
  const handleProposeSubmit = async (e) => {
    e.preventDefault();
    try {
      setSubmittingAction(true);
      setError('');
      await api.post('/bansos', proposeForm);
      setSuccessMsg('Usulan calon penerima bansos berhasil didaftarkan!');
      setShowProposeModal(false);
      setProposeForm({
        nik_penerima: '',
        no_kk: '',
        nama_penerima: '',
        jenis_bansos: 'Bantuan Lansia',
        nominal_bantuan: '600000',
        alasan_pengajuan: '',
        rt: user?.rt || '001',
        rw: user?.rw || '001'
      });
      fetchBansos();
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (err) {
      setError(err.message || 'Gagal mendaftarkan usulan bansos');
    } finally {
      setSubmittingAction(false);
    }
  };

  // Open Verify Modal
  const openVerifyModal = (item, action) => {
    setSelectedBansos(item);
    setVerifyAction(action);
    setVerifyNotes('');
    setVerifyNominal(String(item.nominal_bantuan || ''));
    setShowVerifyModal(true);
  };

  // Submit Verify / Approve
  const handleVerifySubmit = async (e) => {
    e.preventDefault();
    try {
      setSubmittingAction(true);
      setError('');
      const res = await api.patch(`/bansos/${selectedBansos.id}/verify`, {
        action: verifyAction,
        catatan: verifyNotes,
        nominal: verifyNominal ? Number(verifyNominal) : null
      });
      setSuccessMsg(res.message || 'Verifikasi bansos berhasil disimpan!');
      setShowVerifyModal(false);
      fetchBansos();
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (err) {
      setError(err.message || 'Gagal memproses verifikasi bansos');
    } finally {
      setSubmittingAction(false);
    }
  };

  // Open Disburse Modal
  const openDisburseModal = (item) => {
    setSelectedBansos(item);
    setDisbursePhoto('');
    setDisburseCoords('');
    setShowDisburseModal(true);
  };

  const openViewProofModal = (item) => {
    setSelectedBansos(item);
    setShowProofModal(true);
  };

  const handleGetLocation = () => {
    if (!navigator.geolocation) {
      alert('Browser tidak mendukung pendeteksian lokasi GPS.');
      return;
    }
    setGettingLocation(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setDisburseCoords(`${position.coords.latitude.toFixed(6)}, ${position.coords.longitude.toFixed(6)}`);
        setGettingLocation(false);
      },
      (err) => {
        alert('Gagal mendeteksi koordinat GPS: ' + err.message);
        setGettingLocation(false);
      }
    );
  };

  const handleDisbursePhotoUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setDisbursePhoto(reader.result);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleDisburseSubmit = async (e) => {
    e.preventDefault();
    if (!disbursePhoto && !disburseCoords) {
      alert('Wajib melampirkan minimal foto penyerahan atau koordinat lokasi GPS.');
      return;
    }

    try {
      setSubmittingAction(true);
      setError('');
      const canvas = document.getElementById('signatureCanvas');
      const sigData = canvas ? canvas.toDataURL() : null;

      const res = await api.post(`/bansos/${selectedBansos.id}/disburse`, {
        foto_penyerahan_url: disbursePhoto,
        koordinat_lat_lng: disburseCoords,
        tanda_tangan_penerima_url: sigData
      });

      setSuccessMsg(res.message || 'Penyerahan bantuan sosial di lapangan berhasil dicatat!');
      setShowDisburseModal(false);
      fetchBansos();
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (err) {
      setError(err.message || 'Gagal merekam penyaluran bantuan');
    } finally {
      setSubmittingAction(false);
    }
  };

  // Filtered List based on tab
  const displayedList = bansosList.filter((item) => {
    if (activeTab === 'pending_my_action') {
      if (isRW) return item.status === 'PENDING_RW' || item.approval_step === 'RW';
      if (isKelurahan) return item.status === 'PENDING_KELURAHAN' || item.approval_step === 'KELURAHAN';
    }
    return true;
  });

  const renderStatusBadge = (item) => {
    switch (item.status) {
      case 'DISBURSED':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
            <CheckCircle2 size={13} /> Tersalurkan Lapangan
          </span>
        );
      case 'APPROVED':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 size={13} /> Disahkan Kelurahan
          </span>
        );
      case 'PENDING_KELURAHAN':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
            <Building2 size={13} /> Verifikasi Kelurahan
          </span>
        );
      case 'PENDING_RW':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
            <Clock size={13} /> Menunggu Verifikasi RW
          </span>
        );
      case 'REJECTED':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
            <XCircle size={13} /> Ditolak
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
            {item.status}
          </span>
        );
    }
  };

  const getAuditBadge = (tipe) => {
    switch (tipe) {
      case 'TIDAK_LAYAK':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-300">
            <AlertTriangle size={12} className="text-amber-600" /> Warga Mampu / Desil Tinggi
          </span>
        );
      case 'SUDAH_PINDAH':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 text-blue-800 border border-blue-300">
            <MapPin size={12} className="text-blue-600" /> Pindah Keluar Wilayah
          </span>
        );
      case 'MENINGGAL_DUNIA':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-800 border border-slate-300">
            <User size={12} className="text-slate-600" /> Meninggal Dunia
          </span>
        );
      case 'LAYAK_BELUM_TERDAFTAR':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-300">
            <Plus size={12} className="text-emerald-600" /> Usulan Inklusi Sangat Miskin
          </span>
        );
      default:
        return <span className="text-xs font-semibold">{tipe}</span>;
    }
  };

  const getAuditStatusBadge = (status) => {
    switch (status) {
      case 'PENDING_KELURAHAN':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
            Menunggu Review Kelurahan
          </span>
        );
      case 'DISETUJUI_PENCABUTAN':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
            Disetujui: Pencabutan Kuota
          </span>
        );
      case 'DISETUJUI_INKLUSI':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
            Disetujui: Inklusi Bansos Baru
          </span>
        );
      case 'DITOLAK':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
            Sanggahan Ditolak (Pertahankan)
          </span>
        );
      default:
        return <span className="text-xs">{status}</span>;
    }
  };

  return (
    <div className="max-w-max-width mx-auto space-y-6 pb-12">
      {/* HEADER */}
      <ModuleHeader
        title="Penyaluran Bantuan Sosial (Bansos)"
        titleIcon={Gift}
        badge="Tata Kelola Bantuan Berbasis Evidensi"
        badgeIcon={ShieldCheck}
        scopeLabel={
          isOfficer
            ? (isRT ? `Wilayah RT ${user?.rt || '001'} / RW ${user?.rw || '001'}` : isRW ? `Wilayah RW ${user?.rw || '001'}` : `Wilayah Kelurahan`)
            : 'Status Program Bantuan Saya'
        }
        scopeIcon={MapPin}
        description="Mekanisme usulan dan verifikasi berjenjang penerima manfaat (RT → RW → Kelurahan) berbasis DTKS/P3KE."
      >
        {!isOfficer && (
          <button
            onClick={() => navigate('/dashboard/profil')}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-sky-50 active:translate-y-0.5 text-sky-700 font-bold text-xs rounded-xl border border-sky-300 shadow-xs transition-all cursor-pointer min-h-[44px]"
          >
            <FileCheck size={16} className="text-sky-600" />
            <span>Input Bukti Bantuan & BPJS</span>
          </button>
        )}

        {isOfficer && (
          <>
            <button
              onClick={() => {
                setAuditForm({
                  bansos_pengajuan_id: null,
                  nik_warga: '',
                  nama_warga: '',
                  no_kk: '',
                  tipe_sanggahan: 'TIDAK_LAYAK',
                  alasan_lapangan: '',
                  bukti_foto_url: ''
                });
                setShowAuditModal(true);
              }}
              className="flex items-center gap-2 px-3.5 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 rounded-xl font-bold shadow-xs transition-colors text-xs min-h-[44px]"
              title="Lapor Anomali / Sanggahan Bansos Lapangan"
            >
              <AlertTriangle size={15} className="text-rose-600 shrink-0" />
              <span>Lapor Sanggahan Bansos</span>
            </button>

            <button
              onClick={() => {
                setBulkCsvRows([]);
                setBulkPreviewStats({ total: 0, valid: 0, invalid: 0 });
                setShowBulkUploadModal(true);
              }}
              className="flex items-center gap-1.5 px-3.5 py-2.5 bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 rounded-xl font-bold shadow-xs transition-colors text-xs min-h-[44px]"
              title="Unggah Massal Calon Penerima Bansos (CSV)"
            >
              <FileSpreadsheet size={15} className="text-sky-600 shrink-0" />
              <span>Unggah Massal (CSV)</span>
            </button>

            {isKelurahan && (
              <button
                onClick={() => {
                  if (selectedBansosIds.length === 0) {
                    const approvedIds = bansosList.filter((b) => b.status === 'APPROVED').map((b) => b.id);
                    if (approvedIds.length === 0) {
                      setError('Belum ada usulan bansos berstatus APPROVED untuk diterbitkan tiket.');
                      return;
                    }
                    setSelectedBansosIds(approvedIds);
                  }
                  setShowBatchScheduleModal(true);
                }}
                className="flex items-center gap-1.5 px-3.5 py-2.5 bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 rounded-xl font-bold shadow-xs transition-colors text-xs min-h-[44px]"
              >
                <Ticket size={15} className="text-sky-600 shrink-0" />
                <span>Jadwalkan & Tiket Masal {selectedBansosIds.length > 0 ? `(${selectedBansosIds.length})` : ''}</span>
              </button>
            )}

            <button
              onClick={() => setShowProposeModal(true)}
              className="flex items-center gap-2 px-4 py-2.5 bg-sky-600 hover:bg-sky-700 text-white rounded-xl font-bold shadow-xs transition-colors text-xs min-h-[44px]"
            >
              <Plus size={16} className="text-white shrink-0" />
              <span>Usulkan Penerima Bansos</span>
            </button>
          </>
        )}
      </ModuleHeader>

      {/* ALERTS */}
      <AnimatePresence>
        {successMsg && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="p-4 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-xl flex items-center gap-3 text-sm font-medium"
          >
            <CheckCircle2 size={18} className="text-emerald-600 flex-shrink-0" />
            {successMsg}
          </motion.div>
        )}
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="p-4 bg-rose-50 text-rose-800 border border-rose-200 rounded-xl flex items-center gap-3 text-sm font-medium"
          >
            <AlertCircle size={18} className="text-rose-600 flex-shrink-0" />
            {error}
          </motion.div>
        )}
      </AnimatePresence>

      {/* STATS CARDS (OFFICER) */}
      {isOfficer && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-surface-container-lowest p-4 rounded-xl border border-outline-variant shadow-sm">
            <p className="text-xs text-on-surface-variant font-medium">Total Usulan</p>
            <h3 className="text-2xl font-bold text-on-surface mt-1">{stats.total_usulan || 0}</h3>
            <p className="text-[11px] text-on-surface-variant mt-1">Seluruh Program Bantuan</p>
          </div>
          <div className="bg-surface-container-lowest p-4 rounded-xl border border-outline-variant shadow-sm">
            <p className="text-xs text-on-surface-variant font-medium">Penerima Disahkan</p>
            <h3 className="text-2xl font-bold text-emerald-600 mt-1">{stats.total_disetujui || 0}</h3>
            <p className="text-[11px] text-emerald-700 mt-1 font-medium">Tervalidasi Kelurahan</p>
          </div>
          <div className="bg-surface-container-lowest p-4 rounded-xl border border-outline-variant shadow-sm">
            <p className="text-xs text-on-surface-variant font-medium">Proses Verifikasi</p>
            <h3 className="text-2xl font-bold text-amber-600 mt-1">
              {(Number(stats.pending_rw) || 0) + (Number(stats.pending_kelurahan) || 0)}
            </h3>
            <p className="text-[11px] text-amber-700 mt-1 font-medium">Tahap RW & Kelurahan</p>
          </div>
          <div className="bg-surface-container-lowest p-4 rounded-xl border border-outline-variant shadow-sm">
            <p className="text-xs text-on-surface-variant font-medium">Total Bantuan Tersalur</p>
            <h3 className="text-xl font-bold text-primary mt-1">
              Rp {Number(stats.total_dana_tersalurkan || 0).toLocaleString('id-ID')}
            </h3>
            <p className="text-[11px] text-on-surface-variant mt-1">Dana Bantuan Terverifikasi</p>
          </div>
        </div>
      )}

      {/* TABS (FOR OFFICERS: RT, RW, KELURAHAN) - STANDARDIZED BENTO TABS */}
      {isOfficer && (
        <div className="flex bg-surface-container-lowest rounded-2xl border border-outline-variant p-1.5 gap-1.5 flex-wrap sm:flex-nowrap shadow-xs">
          <button
            onClick={() => setActiveTab('all')}
            className={`flex-1 py-2.5 px-3.5 min-h-[44px] rounded-xl font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'all'
                ? 'bg-primary text-on-primary shadow-sm'
                : 'text-on-surface-variant hover:bg-surface-container-low'
            }`}
          >
            <Users size={16} />
            <span>Semua Usulan Bansos ({bansosList.length})</span>
          </button>

          {(isRW || isKelurahan) && (
            <button
              onClick={() => setActiveTab('pending_my_action')}
              className={`flex-1 py-2.5 px-3.5 min-h-[44px] rounded-xl font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'pending_my_action'
                  ? 'bg-amber-500 text-white shadow-sm'
                  : 'text-on-surface-variant hover:bg-surface-container-low'
              }`}
            >
              <Clock size={16} />
              <span>
                Menunggu Verifikasi ({isRW ? (stats.pending_rw || 0) : (stats.pending_kelurahan || 0)})
              </span>
            </button>
          )}

          <button
            onClick={() => setActiveTab('tickets')}
            className={`flex-1 py-2.5 px-3.5 min-h-[44px] rounded-xl font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'tickets'
                ? 'bg-emerald-600 text-white shadow-sm font-bold'
                : 'text-emerald-700 bg-emerald-50/70 hover:bg-emerald-100/70 border border-emerald-200'
            }`}
          >
            <QrCode size={16} />
            <span>Tiket Pengambilan ({myTickets.length})</span>
          </button>
        </div>
      )}

      {/* TABS (FOR NON-OFFICER / WARGA) - STANDARDIZED BENTO TABS */}
      {!isOfficer && (
        <div className="flex bg-surface-container-lowest rounded-2xl border border-outline-variant p-1.5 gap-1.5 flex-wrap sm:flex-nowrap shadow-xs mb-3">
          <button
            onClick={() => setActiveTab('all')}
            className={`flex-1 py-2.5 px-3.5 min-h-[44px] rounded-xl font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer ${
              activeTab === 'all'
                ? 'bg-primary text-on-primary shadow-sm'
                : 'text-on-surface-variant hover:bg-surface-container-low'
            }`}
          >
            <Gift size={16} />
            <span>Daftar Bantuan Sosial</span>
          </button>
          <button
            onClick={() => setActiveTab('tickets')}
            className={`flex-1 py-2.5 px-3.5 min-h-[44px] rounded-xl font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer ${
              activeTab === 'tickets'
                ? 'bg-emerald-600 text-white shadow-sm font-bold'
                : 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200'
            }`}
          >
            <QrCode size={16} />
            <span>Tiket Undangan Pengambilan ({myTickets.length})</span>
          </button>
        </div>
      )}

      {/* FILTER & SEARCH BAR (REGULAR BANSOS) */}
      {activeTab !== 'audit_disputes' && activeTab !== 'tickets' && (
        <>
          <div className="flex flex-col sm:flex-row gap-3 bg-surface-container-lowest p-3 rounded-xl border border-outline-variant">
            <div className="relative flex-1">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari penerima, NIK, atau No KK..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-surface-container-low border border-outline-variant rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>
        <div className="flex items-center gap-2">
          <Filter size={16} className="text-on-surface-variant" />
          <select
            value={filterJenis}
            onChange={(e) => setFilterJenis(e.target.value)}
            className="px-3 py-2 text-sm bg-surface-container-low border border-outline-variant rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
          >
            <option value="">Semua Jenis Bansos</option>
            {JENIS_BANSOS_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>{opt}</option>
            ))}
          </select>

          {isOfficer && user?.role !== 'ketua_rt' && (
            <select
              value={filterRT}
              onChange={(e) => setFilterRT(e.target.value)}
              className="px-3 py-2 text-sm bg-surface-container-low border border-outline-variant rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
            >
              <option value="">Semua RT</option>
              <option value="001">RT 001</option>
              <option value="002">RT 002</option>
              <option value="003">RT 003</option>
            </select>
          )}
        </div>
      </div>

      {/* TABLE */}
      <div className="bg-surface-container-lowest rounded-xl border border-outline-variant shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface-container-low border-b border-outline-variant text-on-surface font-semibold">
              <tr>
                {isKelurahan && (
                  <th className="p-4 w-10 text-center">
                    <input
                      type="checkbox"
                      onChange={toggleSelectAllApproved}
                      checked={
                        bansosList.filter((b) => b.status === 'APPROVED').length > 0 &&
                        selectedBansosIds.length === bansosList.filter((b) => b.status === 'APPROVED').length
                      }
                      title="Pilih Semua yang Disahkan (APPROVED)"
                      className="rounded border-slate-300 text-purple-600 focus:ring-purple-500 cursor-pointer"
                    />
                  </th>
                )}
                <th className="p-4">No. Pengajuan / Tgl</th>
                <th className="p-4">Penerima Manfaat</th>
                <th className="p-4">Jenis Program</th>
                <th className="p-4 text-right">Estimasi Bantuan</th>
                <th className="p-4 text-center">Status Verifikasi</th>
                <th className="p-4">Alasan & Catatan</th>
                {isOfficer && <th className="p-4 text-center">Aksi Petugas</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {loading ? (
                <tr>
                  <td colSpan={isKelurahan ? 8 : (isOfficer ? 7 : 6)} className="p-8 text-center text-on-surface-variant">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-primary" />
                    Memuat data bantuan sosial...
                  </td>
                </tr>
              ) : displayedList.length === 0 ? (
                <tr>
                  <td colSpan={isKelurahan ? 8 : (isOfficer ? 7 : 6)} className="p-8 text-center text-on-surface-variant">
                    Tidak ada data penerima bantuan sosial.
                  </td>
                </tr>
              ) : (
                displayedList.map((item) => {
                  const canAct = (isRW && (item.status === 'PENDING_RW' || item.approval_step === 'RW')) ||
                                 (isKelurahan && (item.status === 'PENDING_KELURAHAN' || item.approval_step === 'KELURAHAN'));

                  return (
                    <tr key={item.id} className="hover:bg-surface-container-low/50 transition-colors">
                      {isKelurahan && (
                        <td className="p-4 text-center">
                          <input
                            type="checkbox"
                            checked={selectedBansosIds.includes(item.id)}
                            onChange={() => toggleSelectBansos(item.id)}
                            disabled={item.status !== 'APPROVED'}
                            className="rounded border-slate-300 text-purple-600 focus:ring-purple-500 cursor-pointer disabled:opacity-30"
                          />
                        </td>
                      )}
                      <td className="p-4 text-xs font-mono whitespace-nowrap text-on-surface">
                        <div className="font-semibold">{item.nomor_pengajuan}</div>
                        <div className="text-on-surface-variant text-[11px]">
                          {item.created_at ? new Date(item.created_at).toLocaleDateString('id-ID') : '-'}
                        </div>
                      </td>
                      <td className="p-4">
                        <div className="font-semibold text-on-surface">{item.nama_penerima}</div>
                        <div className="text-xs text-on-surface-variant font-mono">NIK: {item.nik_penerima}</div>
                        <div className="text-[11px] text-on-surface-variant font-medium">RT {item.rt} / RW {item.rw}</div>
                        <div className="flex flex-wrap gap-1 mt-1">
                          {item.nomor_antrean && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-900 border border-purple-200">
                              <Ticket size={10} className="text-purple-700" /> #{item.nomor_antrean}
                            </span>
                          )}
                          {item.desil_saat_ini ? (
                            <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                              Desil {item.desil_saat_ini} (Resmi)
                            </span>
                          ) : item.desil_usulan ? (
                            <span className="inline-block px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-600 border border-slate-200">
                              Draft Desil {item.desil_usulan}
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="p-4">
                        <span className="inline-block px-2.5 py-1 rounded-md text-xs font-semibold bg-primary/10 text-primary border border-primary/20">
                          {item.jenis_bansos}
                        </span>
                        {item.kategori_bansos && item.kategori_bansos !== 'REGULER' && (
                          <span className="inline-block ml-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                            {item.kategori_bansos}
                          </span>
                        )}
                        <div>
                          {item.sumber_dana === 'APBN_PUSAT' ? (
                            <span className="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-300">
                              <ShieldCheck size={11} className="text-slate-600" /> APBN Pusat (Terkunci)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                              <Coins size={11} className="text-blue-600" /> APBD Kelurahan (Fleksibel Muskel)
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="p-4 text-right font-semibold whitespace-nowrap">
                        {item.nominal_awal && Number(item.nominal_awal) !== Number(item.nominal_bantuan) ? (
                          <div>
                            <span className="line-through text-slate-400 text-xs mr-1.5">
                              Rp {Number(item.nominal_awal).toLocaleString('id-ID')}
                            </span>
                            <span className="text-emerald-700 font-bold">
                              Rp {Number(item.nominal_bantuan || 0).toLocaleString('id-ID')}
                            </span>
                            <div className="text-[10px] text-amber-700 font-medium">Penyesuaian Muskel</div>
                          </div>
                        ) : (
                          <span>Rp {Number(item.nominal_bantuan || 0).toLocaleString('id-ID')}</span>
                        )}
                      </td>
                      <td className="p-4 text-center whitespace-nowrap">
                        {renderStatusBadge(item)}
                        {item.jadwal_pengambilan_tanggal && (
                          <div className="text-[10px] text-purple-800 font-semibold mt-1">
                            {new Date(item.jadwal_pengambilan_tanggal).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}
                          </div>
                        )}
                      </td>
                      <td className="p-4 max-w-xs text-xs text-on-surface-variant">
                        <div className="truncate font-medium text-on-surface" title={item.alasan_pengajuan}>
                          {item.alasan_pengajuan}
                        </div>
                        {item.catatan_verifikasi && (
                          <div className="italic text-[11px] text-amber-700 truncate" title={item.catatan_verifikasi}>
                            Catatan: {item.catatan_verifikasi}
                          </div>
                        )}
                      </td>
                      {isOfficer && (
                        <td className="p-4 text-center whitespace-nowrap">
                          {canAct ? (
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                onClick={() => openVerifyModal(item, 'APPROVE')}
                                className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition-colors flex items-center gap-1"
                              >
                                <Check size={14} /> {isKelurahan ? 'Sahkan' : 'Verifikasi'}
                              </button>
                              <button
                                onClick={() => openVerifyModal(item, 'REJECT')}
                                className="px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg text-xs font-semibold transition-colors"
                              >
                                <X size={14} />
                              </button>
                            </div>
                          ) : (
                            <div className="flex flex-col items-center gap-1.5">
                              {item.status === 'APPROVED' && (
                                <button
                                  onClick={() => openDisburseModal(item)}
                                  className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-1 shadow-sm transition-all"
                                >
                                  <Camera size={13} /> Salurkan
                                </button>
                              )}
                              {item.status === 'DISBURSED' && (
                                <button
                                  onClick={() => openViewProofModal(item)}
                                  className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-all border border-slate-200"
                                >
                                  <Eye size={13} /> Bukti Serah
                                </button>
                              )}
                              {/* Tombol Penyesuaian Kuota APBD untuk Kelurahan */}
                              {isKelurahan && item.sumber_dana !== 'APBN_PUSAT' && (
                                <button
                                  onClick={() => {
                                    setSelectedBansos(item);
                                    setAdjustQuotaForm({
                                      bansos_ids: [item.id],
                                      nominal_baru: String(item.nominal_bantuan || ''),
                                      alasan_penyesuaian: item.alasan_penyesuaian || '',
                                      nomor_ba_penyesuaian: item.nomor_ba_penyesuaian || '',
                                      disetujui_penyesuaian_rw: !!item.disetujui_penyesuaian_rw,
                                      disetujui_penyesuaian_rt: !!item.disetujui_penyesuaian_rt
                                    });
                                    setShowAdjustQuotaModal(true);
                                  }}
                                  className="px-2 py-0.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded text-[11px] font-semibold transition-colors flex items-center gap-1"
                                >
                                  <Coins size={11} /> Ubah Kuota APBD
                                </button>
                              )}
                              {/* Tombol Penjadwalan & Tiket QR */}
                              {(isKelurahan || isRW) && ['APPROVED', 'APPROVED_KELURAHAN', 'DISBURSED'].includes(item.status) && (
                                <button
                                  onClick={() => {
                                    setSelectedBansos(item);
                                    setScheduleForm({
                                      jadwal_pengambilan_tanggal: item.jadwal_pengambilan_tanggal ? item.jadwal_pengambilan_tanggal.slice(0, 10) : '',
                                      jadwal_pengambilan_waktu: item.jadwal_pengambilan_waktu || '09:00 - 12:00 WIB',
                                      lokasi_pengambilan: item.lokasi_pengambilan || 'Kantor Kelurahan Kebonjati, Jl. Kebonjati No. 12',
                                      persyaratan_bawaan: item.persyaratan_bawaan || 'KTP Asli, KK Asli, dan Tiket Pengambilan ini'
                                    });
                                    setShowScheduleModal(true);
                                  }}
                                  className="px-2 py-0.5 bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-300 rounded text-[11px] font-semibold transition-colors flex items-center gap-1"
                                >
                                  <QrCode size={11} /> {item.jadwal_pengambilan_tanggal ? 'Edit Jadwal/QR' : 'Jadwal & QR'}
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
          </div>
        </div>
      </>
      )}

      {/* ===================================================================== */}
      {/* TIKET RESMI PENGAMBILAN BANTUAN BER-QR CODE (WARGA & PETUGAS)         */}
      {/* ===================================================================== */}
      {activeTab === 'tickets' && (
        <div className="space-y-4">
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-xs text-emerald-900 leading-relaxed flex items-start gap-3 shadow-sm">
            <QrCode size={24} className="text-emerald-700 flex-shrink-0 mt-0.5" />
            <div>
              <h4 className="font-bold text-sm text-emerald-950 mb-0.5">Tiket Undangan Pengambilan Bantuan Resmi (Digital)</h4>
              <p>
                Bawa tiket ber-QR ini beserta KTP dan Kartu Keluarga (KK) asli saat datang ke meja pelayanan Kelurahan sesuai jadwal dan tempat pengambilan yang tertera di bawah ini.
              </p>
            </div>
          </div>

          {myTickets.length === 0 ? (
            <div className="bg-surface-container-lowest rounded-xl border border-outline-variant p-10 text-center text-slate-500 text-sm">
              <QrCode size={36} className="mx-auto mb-2 text-slate-300" />
              <p className="font-semibold text-slate-700">Belum ada tiket pengambilan bantuan aktif.</p>
              <p className="text-xs text-slate-400 mt-1">Tiket QR akan otomatis terbit setelah usulan bantuan disahkan dan dijadwalkan oleh pihak Kelurahan.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {myTickets.map((t) => (
                <div key={t.id} className="bg-white rounded-2xl border-2 border-emerald-400 shadow-md overflow-hidden relative">
                  <div className="bg-gradient-to-r from-emerald-800 to-teal-800 text-white p-4">
                    <div className="flex justify-between items-center">
                      <span className="text-xs font-semibold tracking-wider uppercase opacity-90">Bumi Warga - Jabar Pintar Digital</span>
                      <span className="text-[11px] font-mono bg-white/20 px-2 py-0.5 rounded-full font-bold">
                        {t.qr_ticket_code || `BW-TKT-${t.id}`}
                      </span>
                    </div>
                    <div className="flex justify-between items-end mt-1.5">
                      <div>
                        <h3 className="text-lg font-bold">{t.jenis_bansos}</h3>
                        <p className="text-xs text-emerald-100">
                          Penerima: <strong>{t.nama_penerima}</strong> (NIK: {t.nik_penerima})
                        </p>
                      </div>
                      <div className="text-right bg-emerald-950/40 px-3 py-1.5 rounded-xl border border-emerald-400/30">
                        <span className="block text-[10px] text-emerald-200 font-semibold uppercase tracking-wider">No. Antrean</span>
                        <span className="text-xl font-black tracking-wide text-white font-mono">
                          #{t.nomor_antrean || `A-${String(t.id).padStart(3, '0')}`}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="p-4 space-y-3 text-xs">
                    <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-200">
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5 text-slate-700">
                          <Clock size={14} className="text-emerald-600" />
                          <span className="font-bold text-slate-900">
                            {t.jadwal_pengambilan_tanggal ? new Date(t.jadwal_pengambilan_tanggal).toLocaleDateString('id-ID', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) : 'Menunggu Penjadwalan'}
                          </span>
                        </div>
                        <div className="text-slate-600 pl-5 font-medium">{t.jadwal_pengambilan_waktu || '09:00 - 12:00 WIB'}</div>
                      </div>
                      <div className="p-2 bg-white rounded-lg border border-slate-300 flex flex-col items-center justify-center shadow-inner">
                        <QrCode size={52} className="text-slate-900" />
                        <span className="text-[9px] font-mono mt-1 text-slate-600 font-bold">
                          {t.qr_ticket_code ? t.qr_ticket_code.slice(0, 10) : 'VERIFIED'}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2 text-slate-700 pt-1">
                      <div className="flex items-start gap-2">
                        <MapPin size={15} className="text-red-500 flex-shrink-0 mt-0.5" />
                        <div>
                          <strong className="block text-[11px] text-slate-900">Lokasi / Tempat Pengambilan:</strong>
                          <span>{t.lokasi_pengambilan || 'Kantor Kelurahan Kebonjati, Jl. Kebonjati No. 12'}</span>
                        </div>
                      </div>

                      <div className="flex items-start gap-2">
                        <FileCheck size={15} className="text-blue-600 flex-shrink-0 mt-0.5" />
                        <div>
                          <strong className="block text-[11px] text-slate-900">Persyaratan Wajib Bawa:</strong>
                          <span>{t.persyaratan_bawaan || 'KTP Asli, KK Asli, dan Tiket Pengambilan ini'}</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                        <span className="text-slate-500">Nominal Hak Bantuan:</span>
                        <span className="text-emerald-700 font-bold text-base">
                          Rp {Number(t.nominal_bantuan || 0).toLocaleString('id-ID')}
                        </span>
                      </div>
                    </div>

                    <div className="pt-2 flex justify-between items-center border-t border-slate-100">
                      <span className="text-[11px] text-slate-400 font-mono">Status: {t.status === 'DISBURSED' ? 'SUDAH DISALURKAN' : 'SIAP DIAMBIL'}</span>
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1.5 shadow-sm text-xs transition-all"
                      >
                        <Printer size={13} /> Cetak Undangan
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* AUDIT SANGGAHAN PANEL (RT/RW & KELURAHAN)                             */}
      {/* ===================================================================== */}
      {activeTab === 'audit_disputes' && (
        <div className="space-y-4">
          {/* STATS PENYELAMATAN KUOTA BANTUAN SOSIAL */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-emerald-50/90 border border-emerald-200 rounded-xl p-3.5 flex items-center gap-3 shadow-sm">
              <div className="p-2.5 bg-emerald-600 text-white rounded-xl shadow-sm flex-shrink-0">
                <ShieldCheck size={22} />
              </div>
              <div>
                <p className="text-[11px] font-semibold text-emerald-800">Kuota Bantuan Diselamatkan</p>
                <h4 className="text-xl font-bold text-emerald-950 mt-0.5">
                  {statsPenyelamatan.total_kuota_diselamatkan || 0} Keluarga
                </h4>
                <p className="text-[10px] text-emerald-700">Dicabut dari anomali/warga mampu</p>
              </div>
            </div>

            <div className="bg-sky-50/90 border border-sky-200 rounded-xl p-3.5 flex items-center gap-3 shadow-sm">
              <div className="p-2.5 bg-sky-600 text-white rounded-xl shadow-sm flex-shrink-0">
                <TrendingUp size={22} />
              </div>
              <div>
                <p className="text-[11px] font-semibold text-sky-800">Estimasi Efisiensi Anggaran</p>
                <h4 className="text-xl font-bold text-sky-950 mt-0.5">
                  Rp {Number(statsPenyelamatan.estimasi_dana_diselamatkan || 0).toLocaleString('id-ID')}
                </h4>
                <p className="text-[10px] text-sky-700">Pencegahan salah sasaran bantuan</p>
              </div>
            </div>

            <div className="bg-indigo-50/90 border border-indigo-200 rounded-xl p-3.5 flex items-center gap-3 shadow-sm">
              <div className="p-2.5 bg-indigo-600 text-white rounded-xl shadow-sm flex-shrink-0">
                <Users size={22} />
              </div>
              <div>
                <p className="text-[11px] font-semibold text-indigo-800">Inklusi Prioritas Terverifikasi</p>
                <h4 className="text-xl font-bold text-indigo-950 mt-0.5">
                  {statsPenyelamatan.total_inklusi_prioritas || 0} Keluarga
                </h4>
                <p className="text-[10px] text-indigo-700">Warga sangat rentan masuk Desil 1</p>
              </div>
            </div>
          </div>

          <div className="p-4 bg-rose-50/80 border border-rose-200 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
            <div>
              <h4 className="font-bold text-rose-900 flex items-center gap-1.5 text-sm">
                <AlertTriangle size={16} className="text-rose-600" />
                Meja Review Audit & Sanggahan Bansos RT/RW
              </h4>
              <p className="text-rose-800/80 mt-0.5">
                Kanal resmi aparat lingkungan untuk melaporkan ketidaksesuaian data faktual (warga mampu, pindah keluar, wafat, atau warga rentan terlewat).
              </p>
            </div>
            <button
              onClick={() => {
                setAuditForm({
                  bansos_pengajuan_id: null,
                  nik_warga: '',
                  nama_warga: '',
                  no_kk: '',
                  tipe_sanggahan: 'TIDAK_LAYAK',
                  alasan_lapangan: '',
                  bukti_foto_url: ''
                });
                setShowAuditModal(true);
              }}
              className="px-3.5 py-2 bg-rose-600 text-white font-bold rounded-lg hover:bg-rose-700 transition-colors flex items-center gap-1.5 shadow-sm whitespace-nowrap"
            >
              <Plus size={15} /> Buat Laporan Sanggahan Baru
            </button>
          </div>

          <div className="bg-surface-container-lowest rounded-xl border border-outline-variant shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-container-low border-b border-outline-variant text-on-surface font-semibold">
                  <tr>
                    <th className="p-3">Warga Terlapor</th>
                    <th className="p-3">Wilayah</th>
                    <th className="p-3">Kategori Temuan Lapangan</th>
                    <th className="p-3">Uraian Alasan Fakta</th>
                    <th className="p-3">Pelapor (RT/RW)</th>
                    <th className="p-3 text-center">Status Review</th>
                    <th className="p-3 text-center">Aksi Putusan & Cetak</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {auditList.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-on-surface-variant">
                        Belum ada laporan sanggahan audit bansos yang diajukan.
                      </td>
                    </tr>
                  ) : (
                    auditList.map((item) => (
                      <tr key={item.id} className="hover:bg-surface-container-low/50 transition-colors">
                        <td className="p-3 font-medium text-on-surface">
                          <div className="font-bold text-sm">{item.nama_warga}</div>
                          <div className="font-mono text-on-surface-variant">NIK: {item.nik_warga}</div>
                          {item.no_kk && <div className="font-mono text-[10px] text-on-surface-variant">KK: {item.no_kk}</div>}
                        </td>
                        <td className="p-3 whitespace-nowrap">
                          <span className="font-semibold text-sky-800 bg-sky-50 px-2 py-0.5 rounded border border-sky-200">
                            RT {item.rt} / RW {item.rw}
                          </span>
                        </td>
                        <td className="p-3">
                          {getAuditBadge(item.tipe_sanggahan)}
                          {item.bukti_foto_url && (
                            <a
                              href={item.bukti_foto_url}
                              target="_blank"
                              rel="noreferrer"
                              className="mt-1 inline-flex items-center gap-1 text-[11px] text-primary hover:underline block"
                            >
                              <Eye size={12} /> Lihat Bukti Foto
                            </a>
                          )}
                        </td>
                        <td className="p-3 text-on-surface-variant max-w-xs">
                          <p className="line-clamp-2">{item.alasan_lapangan}</p>
                          {item.catatan_kelurahan && (
                            <p className="text-[10px] text-emerald-700 mt-1 italic font-medium">
                              Catatan Kelurahan: {item.catatan_kelurahan}
                            </p>
                          )}
                        </td>
                        <td className="p-3 whitespace-nowrap">
                          <div className="font-semibold">{item.nama_pelapor || 'Pengurus Wilayah'}</div>
                          <div className="text-[10px] text-on-surface-variant">
                            {item.role_pelapor ? item.role_pelapor.replace('_', ' ') : 'RT/RW'} &bull; {new Date(item.created_at).toLocaleDateString('id-ID')}
                          </div>
                        </td>
                        <td className="p-3 text-center whitespace-nowrap">
                          {getAuditStatusBadge(item.status_review)}
                        </td>
                        <td className="p-3 text-center whitespace-nowrap">
                          <div className="flex items-center justify-center gap-1.5 flex-wrap">
                            {isKelurahan && item.status_review === 'PENDING_KELURAHAN' && (
                              <button
                                onClick={() => {
                                  setSelectedAudit(item);
                                  setAuditReviewForm({
                                    status_review: item.tipe_sanggahan === 'LAYAK_BELUM_TERDAFTAR' ? 'DISETUJUI_INKLUSI' : 'DISETUJUI_PENCABUTAN',
                                    catatan_kelurahan: ''
                                  });
                                  setShowAuditReviewModal(true);
                                }}
                                className="px-2.5 py-1 bg-primary text-on-primary font-bold rounded-lg hover:bg-primary/90 transition-colors shadow-sm text-[11px]"
                              >
                                Putuskan Review
                              </button>
                            )}
                            <button
                              onClick={() => openBeritaAcaraModal(item)}
                              className="px-2.5 py-1 bg-sky-50 text-sky-700 border border-sky-200 hover:bg-sky-100 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition-colors shadow-sm"
                              title="Cetak Dokumen Berita Acara Resmi"
                            >
                              <Printer size={12} /> Cetak BA
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL USULKAN BANSOS                                                  */}
      {/* ===================================================================== */}
      {showProposeModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 backdrop-blur-sm overflow-y-auto">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-surface-container-lowest rounded-2xl max-w-lg w-full p-6 border border-outline-variant shadow-xl my-8"
          >
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-bold text-on-surface flex items-center gap-2">
                <Gift className="text-primary" size={20} />
                Usulkan Calon Penerima Bansos
              </h2>
              <button
                onClick={() => setShowProposeModal(false)}
                className="text-on-surface-variant hover:text-on-surface"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleProposeSubmit} className="space-y-3.5 text-sm">
              <div>
                <label className="block font-semibold mb-1">NIK Calon Penerima Manfaat</label>
                <input
                  type="text"
                  maxLength={16}
                  value={proposeForm.nik_penerima}
                  onChange={(e) => setProposeForm({ ...proposeForm, nik_penerima: e.target.value })}
                  required
                  placeholder="16 Digit NIK"
                  className="w-full px-3 py-2 border border-outline-variant rounded-lg focus:ring-2 focus:ring-primary focus:outline-none font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Nama Lengkap (Opsional, otomatis dari NIK)</label>
                <input
                  type="text"
                  value={proposeForm.nama_penerima}
                  onChange={(e) => setProposeForm({ ...proposeForm, nama_penerima: e.target.value })}
                  placeholder="Nama warga..."
                  className="w-full px-3 py-2 border border-outline-variant rounded-lg focus:ring-2 focus:ring-primary focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Program Bansos</label>
                  <select
                    value={proposeForm.jenis_bansos}
                    onChange={(e) => setProposeForm({ ...proposeForm, jenis_bansos: e.target.value })}
                    className="w-full px-3 py-2 border border-outline-variant rounded-lg focus:ring-2 focus:ring-primary focus:outline-none font-medium"
                  >
                    {JENIS_BANSOS_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Estimasi Nominal (Rp)</label>
                  <input
                    type="number"
                    value={proposeForm.nominal_bantuan}
                    onChange={(e) => setProposeForm({ ...proposeForm, nominal_bantuan: e.target.value })}
                    className="w-full px-3 py-2 border border-outline-variant rounded-lg focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">RT</label>
                  <input
                    type="text"
                    disabled={user?.role === 'ketua_rt'}
                    value={proposeForm.rt}
                    onChange={(e) => setProposeForm({ ...proposeForm, rt: e.target.value })}
                    className="w-full px-3 py-2 border border-outline-variant rounded-lg focus:ring-2 focus:ring-primary focus:outline-none disabled:bg-surface-container-high"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">RW</label>
                  <input
                    type="text"
                    disabled={user?.role === 'ketua_rt' || user?.role === 'ketua_rw'}
                    value={proposeForm.rw}
                    onChange={(e) => setProposeForm({ ...proposeForm, rw: e.target.value })}
                    className="w-full px-3 py-2 border border-outline-variant rounded-lg focus:ring-2 focus:ring-primary focus:outline-none disabled:bg-surface-container-high"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Alasan Evidensi Kebutuhan Bantuan</label>
                <textarea
                  rows="3"
                  value={proposeForm.alasan_pengajuan}
                  onChange={(e) => setProposeForm({ ...proposeForm, alasan_pengajuan: e.target.value })}
                  required
                  placeholder="Sebutkan kondisi nyata warga (misal: lansia sebatang kara, balita berat badan di bawah garis merah, buruh harian lepas)..."
                  className="w-full px-3 py-2 border border-outline-variant rounded-lg focus:ring-2 focus:ring-primary focus:outline-none"
                ></textarea>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-outline-variant">
                <button
                  type="button"
                  onClick={() => setShowProposeModal(false)}
                  className="px-4 py-2 border border-outline-variant rounded-lg font-semibold hover:bg-surface-container-high transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submittingAction}
                  className="px-5 py-2 bg-primary text-on-primary rounded-lg font-semibold hover:bg-primary/90 transition-colors flex items-center gap-2"
                >
                  {submittingAction ? <Loader2 size={16} className="animate-spin" /> : 'Kirim Usulan'}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL VERIFIKASI / PENGESAHAN BANSOS                                  */}
      {/* ===================================================================== */}
      {showVerifyModal && selectedBansos && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 backdrop-blur-sm overflow-y-auto">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-surface-container-lowest rounded-2xl max-w-md w-full p-6 border border-outline-variant shadow-xl my-8"
          >
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-bold text-on-surface flex items-center gap-2">
                {verifyAction === 'APPROVE' ? (
                  <CheckCircle2 className="text-emerald-600" size={20} />
                ) : (
                  <XCircle className="text-rose-600" size={20} />
                )}
                {verifyAction === 'APPROVE' ? (isKelurahan ? 'Pengesahan Bansos' : 'Verifikasi Usulan Bansos') : 'Tolak Usulan Bansos'}
              </h2>
              <button
                onClick={() => setShowVerifyModal(false)}
                className="text-on-surface-variant hover:text-on-surface"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-3 bg-surface-container-low rounded-xl border border-outline-variant text-xs space-y-1 mb-4">
              <div className="font-semibold text-on-surface">{selectedBansos.nama_penerima}</div>
              <div className="text-on-surface-variant">NIK: {selectedBansos.nik_penerima} &bull; RT {selectedBansos.rt}/RW {selectedBansos.rw}</div>
              <div className="font-medium text-primary">Program: {selectedBansos.jenis_bansos}</div>
            </div>

            <form onSubmit={handleVerifySubmit} className="space-y-3.5 text-sm">
              {verifyAction === 'APPROVE' && isKelurahan && (
                <div>
                  <label className="block font-semibold mb-1">Nominal Bantuan Final (Rp)</label>
                  <input
                    type="number"
                    value={verifyNominal}
                    onChange={(e) => setVerifyNominal(e.target.value)}
                    required
                    className="w-full px-3 py-2 border border-outline-variant rounded-lg focus:ring-2 focus:ring-primary focus:outline-none font-bold text-primary"
                  />
                </div>
              )}

              <div>
                <label className="block font-semibold mb-1">
                  {verifyAction === 'APPROVE' ? 'Catatan Verifikasi / Keterangan' : 'Alasan Penolakan'}
                </label>
                <textarea
                  rows="3"
                  value={verifyNotes}
                  onChange={(e) => setVerifyNotes(e.target.value)}
                  placeholder={verifyAction === 'APPROVE' ? 'Memenuhi syarat berdasarkan survei lapangan...' : 'Belum memenuhi kriteria prioritas...'}
                  className="w-full px-3 py-2 border border-outline-variant rounded-lg focus:ring-2 focus:ring-primary focus:outline-none"
                ></textarea>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-outline-variant">
                <button
                  type="button"
                  onClick={() => setShowVerifyModal(false)}
                  className="px-4 py-2 border border-outline-variant rounded-lg font-semibold hover:bg-surface-container-high transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submittingAction}
                  className={`px-5 py-2 text-white rounded-lg font-semibold transition-colors flex items-center gap-2 ${
                    verifyAction === 'APPROVE' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  {submittingAction ? <Loader2 size={16} className="animate-spin" /> : (verifyAction === 'APPROVE' ? 'Konfirmasi Setujui' : 'Konfirmasi Tolak')}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {/* MODAL PENYALURAN LAPANGAN (POINT OF DISBURSEMENT) */}
      {showDisburseModal && selectedBansos && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="bg-surface-container-lowest max-w-xl w-full p-6 rounded-2xl border border-outline-variant shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex justify-between items-center pb-3 border-b border-outline-variant">
              <div>
                <h3 className="text-base font-bold text-on-surface flex items-center gap-2">
                  <Camera className="text-primary" size={20} /> Penyaluran Bantuan Sosial Lapangan
                </h3>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  Rekam serah terima bantuan secara real-time dengan bukti foto, GPS, dan tanda tangan digital.
                </p>
              </div>
              <button onClick={() => setShowDisburseModal(false)} className="text-on-surface-variant hover:text-on-surface">
                <X size={20} />
              </button>
            </div>

            <div className="p-3 bg-surface-container-low rounded-xl border border-outline-variant text-xs space-y-1">
              <div className="font-bold text-on-surface">{selectedBansos.nama_penerima}</div>
              <div className="text-on-surface-variant">NIK: {selectedBansos.nik_penerima} &bull; No. KK: {selectedBansos.no_kk}</div>
              <div className="font-semibold text-primary">
                Program: {selectedBansos.jenis_bansos} &bull; Nominal: Rp {Number(selectedBansos.nominal_bantuan || 0).toLocaleString('id-ID')}
              </div>
            </div>

            <form onSubmit={handleDisburseSubmit} className="space-y-4 text-xs">
              {/* Foto Penyerahan */}
              <div>
                <label className="block font-bold text-on-surface mb-1 flex items-center gap-1.5">
                  <Camera size={14} className="text-primary" /> Foto Serah Terima Penerima Manfaat *
                </label>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleDisbursePhotoUpload}
                  className="w-full text-xs rounded-lg border border-outline-variant p-2 bg-surface-container-low outline-none"
                />
                <p className="text-[11px] text-on-surface-variant mt-0.5">Warga memegang bantuan sembako / amplop tunai.</p>
                {disbursePhoto && (
                  <div className="mt-2 p-2 bg-surface-container-low rounded-lg border border-outline-variant">
                    <img src={disbursePhoto} alt="Bukti Penyerahan" className="max-h-48 rounded mx-auto object-contain" />
                  </div>
                )}
              </div>

              {/* Koordinat Geotag GPS */}
              <div>
                <label className="block font-bold text-on-surface mb-1 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <MapPin size={14} className="text-red-500" /> Koordinat Lokasi Penyerahan (GPS)
                  </span>
                  <button
                    type="button"
                    onClick={handleGetLocation}
                    disabled={gettingLocation}
                    className="text-primary font-semibold hover:underline flex items-center gap-1"
                  >
                    {gettingLocation ? <Loader2 size={12} className="animate-spin" /> : 'Deteksi Lokasi GPS Otomatis'}
                  </button>
                </label>
                <input
                  type="text"
                  placeholder="Contoh: -6.917464, 107.619123"
                  value={disburseCoords}
                  onChange={(e) => setDisburseCoords(e.target.value)}
                  className="w-full px-3 py-2 border border-outline-variant rounded-lg bg-surface-container-low focus:ring-2 focus:ring-primary focus:outline-none font-mono"
                />
              </div>

              {/* Tanda Tangan Digital Kanvas */}
              <div>
                <label className="block font-bold text-on-surface mb-1 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <PenTool size={14} className="text-primary" /> Tanda Tangan Penerima Manfaat (Layar Sentuh) *
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const canvas = document.getElementById('signatureCanvas');
                      if (canvas) {
                        const ctx = canvas.getContext('2d');
                        ctx.clearRect(0, 0, canvas.width, canvas.height);
                      }
                    }}
                    className="text-rose-600 hover:underline text-[11px] font-semibold"
                  >
                    Hapus / Ulang Tanda Tangan
                  </button>
                </label>
                <div className="border border-outline-variant rounded-xl overflow-hidden bg-white">
                  <canvas
                    id="signatureCanvas"
                    width={450}
                    height={140}
                    className="w-full touch-none cursor-crosshair"
                    onMouseDown={(e) => {
                      setIsDrawing(true);
                      const canvas = e.target;
                      const rect = canvas.getBoundingClientRect();
                      const ctx = canvas.getContext('2d');
                      ctx.beginPath();
                      ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
                    }}
                    onMouseMove={(e) => {
                      if (!isDrawing) return;
                      const canvas = e.target;
                      const rect = canvas.getBoundingClientRect();
                      const ctx = canvas.getContext('2d');
                      ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
                      ctx.strokeStyle = '#1e3a8a';
                      ctx.lineWidth = 2.5;
                      ctx.stroke();
                    }}
                    onMouseUp={() => setIsDrawing(false)}
                    onTouchStart={(e) => {
                      setIsDrawing(true);
                      const canvas = e.target;
                      const rect = canvas.getBoundingClientRect();
                      const touch = e.touches[0];
                      const ctx = canvas.getContext('2d');
                      ctx.beginPath();
                      ctx.moveTo(touch.clientX - rect.left, touch.clientY - rect.top);
                    }}
                    onTouchMove={(e) => {
                      if (!isDrawing) return;
                      const canvas = e.target;
                      const rect = canvas.getBoundingClientRect();
                      const touch = e.touches[0];
                      const ctx = canvas.getContext('2d');
                      ctx.lineTo(touch.clientX - rect.left, touch.clientY - rect.top);
                      ctx.strokeStyle = '#1e3a8a';
                      ctx.lineWidth = 2.5;
                      ctx.stroke();
                    }}
                    onTouchEnd={() => setIsDrawing(false)}
                  />
                </div>
                <p className="text-[11px] text-on-surface-variant mt-1">Gunakan jari atau stylus untuk tanda tangan pada kotak di atas.</p>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-outline-variant">
                <button
                  type="button"
                  onClick={() => setShowDisburseModal(false)}
                  className="px-4 py-2 border border-outline-variant rounded-lg font-semibold hover:bg-surface-container-high transition-colors text-xs"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submittingAction}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold transition-colors flex items-center gap-2 text-xs shadow-md"
                >
                  {submittingAction ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                  Konfirmasi Serah Terima Bantuan
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {/* MODAL VIEW PROOF (BUKTI SERAH TERIMA) */}
      {showProofModal && selectedBansos && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="bg-surface-container-lowest max-w-lg w-full p-6 rounded-2xl border border-outline-variant shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto text-xs"
          >
            <div className="flex justify-between items-center pb-3 border-b border-outline-variant">
              <h3 className="text-base font-bold text-on-surface flex items-center gap-2">
                <CheckCircle2 className="text-emerald-600" size={20} /> Bukti Serah Terima Bansos
              </h3>
              <button onClick={() => setShowProofModal(false)} className="text-on-surface-variant hover:text-on-surface">
                <X size={20} />
              </button>
            </div>

            <div className="space-y-3">
              <div className="p-3 bg-surface-container-low rounded-xl border border-outline-variant space-y-1">
                <p className="font-bold text-sm text-on-surface">{selectedBansos.nama_penerima}</p>
                <p className="text-on-surface-variant">NIK: {selectedBansos.nik_penerima} &bull; No. KK: {selectedBansos.no_kk}</p>
                <p className="font-semibold text-primary">{selectedBansos.jenis_bansos} &bull; Rp {Number(selectedBansos.nominal_bantuan || 0).toLocaleString('id-ID')}</p>
                <p className="text-[11px] text-emerald-700 font-semibold">
                  Diserahkan pada: {selectedBansos.tanggal_penyerahan ? new Date(selectedBansos.tanggal_penyerahan).toLocaleString('id-ID') : 'Tervalidasi Lapangan'}
                </p>
                {selectedBansos.nama_penyalur_lapangan && (
                  <p className="text-[11px] text-on-surface-variant">Petugas Penyalur: {selectedBansos.nama_penyalur_lapangan}</p>
                )}
              </div>

              {selectedBansos.koordinat_lat_lng && (
                <div>
                  <span className="font-bold text-on-surface">Koordinat Geotag GPS:</span>
                  <p className="font-mono text-primary flex items-center gap-1 mt-0.5">
                    <MapPin size={13} className="text-red-500" />
                    <a
                      href={`https://maps.google.com/?q=${selectedBansos.koordinat_lat_lng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="hover:underline"
                    >
                      {selectedBansos.koordinat_lat_lng} (Buka Google Maps)
                    </a>
                  </p>
                </div>
              )}

              {selectedBansos.foto_penyerahan_url && (
                <div>
                  <span className="font-bold text-on-surface block mb-1">Foto Dokumentasi Serah Terima:</span>
                  <img src={selectedBansos.foto_penyerahan_url} alt="Foto Serah Terima" className="max-h-56 rounded-lg border border-outline-variant mx-auto object-contain" />
                </div>
              )}

              {selectedBansos.tanda_tangan_penerima_url && (
                <div>
                  <span className="font-bold text-on-surface block mb-1">Tanda Tangan Digital Penerima:</span>
                  <div className="p-2 bg-white rounded-lg border border-outline-variant max-w-xs mx-auto">
                    <img src={selectedBansos.tanda_tangan_penerima_url} alt="Tanda Tangan" className="max-h-24 mx-auto object-contain" />
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end pt-3 border-t border-outline-variant">
              <button
                type="button"
                onClick={() => setShowProofModal(false)}
                className="px-4 py-2 bg-primary text-on-primary rounded-lg font-semibold hover:bg-primary/90 transition-colors"
              >
                Tutup
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL LAPOR SANGGAHAN ANOMALI BANSOS (RT/RW)                          */}
      {/* ===================================================================== */}
      {showAuditModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 backdrop-blur-sm overflow-y-auto">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-surface-container-lowest rounded-2xl max-w-lg w-full p-6 border border-outline-variant shadow-xl my-8 text-xs"
          >
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-base font-bold text-on-surface flex items-center gap-2">
                <AlertTriangle className="text-rose-600" size={20} />
                Laporan Anomali / Sanggahan Bansos Lapangan
              </h2>
              <button onClick={() => setShowAuditModal(false)} className="text-on-surface-variant hover:text-on-surface">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleAuditSubmit} className="space-y-3">
              <div>
                <label className="block font-bold text-on-surface mb-1">Kategori Temuan Lapangan:</label>
                <select
                  value={auditForm.tipe_sanggahan}
                  onChange={(e) => setAuditForm({ ...auditForm, tipe_sanggahan: e.target.value })}
                  className="w-full p-2.5 bg-surface-container-low border border-outline-variant rounded-xl focus:ring-2 focus:ring-primary focus:outline-none"
                >
                  <option value="TIDAK_LAYAK">Warga Sudah Mampu / Rumah Mewah (Graduasi/Pencabutan)</option>
                  <option value="SUDAH_PINDAH">Warga Sudah Pindah Keluar Wilayah RT/RW</option>
                  <option value="MENINGGAL_DUNIA">Warga Penerima Telah Wafat (Nihil Tanggungan)</option>
                  <option value="LAYAK_BELUM_TERDAFTAR">Warga Sangat Miskin Terlewat (Usulan Inklusi Baru)</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-on-surface mb-1">NIK Warga (16 Digit):</label>
                <input
                  type="text"
                  maxLength={16}
                  value={auditForm.nik_warga}
                  onChange={(e) => setAuditForm({ ...auditForm, nik_warga: e.target.value })}
                  required
                  placeholder="3273xxxxxxxxxxxx"
                  className="w-full p-2.5 bg-surface-container-low border border-outline-variant rounded-xl focus:ring-2 focus:ring-primary focus:outline-none font-mono"
                />
              </div>

              <div>
                <label className="block font-bold text-on-surface mb-1">Nama Lengkap Warga:</label>
                <input
                  type="text"
                  value={auditForm.nama_warga}
                  onChange={(e) => setAuditForm({ ...auditForm, nama_warga: e.target.value })}
                  placeholder="Nama warga terlapor"
                  className="w-full p-2.5 bg-surface-container-low border border-outline-variant rounded-xl focus:ring-2 focus:ring-primary focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-on-surface mb-1">Uraian Fakta Lapangan:</label>
                <textarea
                  rows={3}
                  value={auditForm.alasan_lapangan}
                  onChange={(e) => setAuditForm({ ...auditForm, alasan_lapangan: e.target.value })}
                  required
                  placeholder="Jelaskan kondisi faktual di RT/RW (misal: telah memiliki kendaraan roda 4, rumah tingkat, atau pindah sejak bulan lalu)..."
                  className="w-full p-2.5 bg-surface-container-low border border-outline-variant rounded-xl focus:ring-2 focus:ring-primary focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-on-surface mb-1">URL Bukti Foto / Dokumen Pendukung (Opsional):</label>
                <input
                  type="url"
                  value={auditForm.bukti_foto_url}
                  onChange={(e) => setAuditForm({ ...auditForm, bukti_foto_url: e.target.value })}
                  placeholder="https://... (Foto rumah/aset/surat keterangan)"
                  className="w-full p-2.5 bg-surface-container-low border border-outline-variant rounded-xl focus:ring-2 focus:ring-primary focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-outline-variant">
                <button
                  type="button"
                  onClick={() => setShowAuditModal(false)}
                  className="px-4 py-2 border border-outline-variant text-on-surface rounded-xl hover:bg-surface-container"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={auditSubmitting}
                  className="px-5 py-2 bg-rose-600 text-white font-bold rounded-xl hover:bg-rose-700 transition-colors flex items-center gap-2 shadow-sm"
                >
                  {auditSubmitting ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                  Kirim Laporan ke Kelurahan
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL KEPUTUSAN REVIEW SANGGAHAN (KELURAHAN / LURAH)                  */}
      {/* ===================================================================== */}
      {showAuditReviewModal && selectedAudit && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 backdrop-blur-sm overflow-y-auto">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-surface-container-lowest rounded-2xl max-w-lg w-full p-6 border border-outline-variant shadow-xl my-8 text-xs space-y-4"
          >
            <div className="flex justify-between items-center pb-3 border-b border-outline-variant">
              <h2 className="text-base font-bold text-on-surface flex items-center gap-2">
                <ShieldCheck className="text-sky-600" size={20} />
                Meja Keputusan Audit Kelurahan
              </h2>
              <button onClick={() => setShowAuditReviewModal(false)} className="text-on-surface-variant hover:text-on-surface">
                <X size={20} />
              </button>
            </div>

            <div className="p-3 bg-surface-container-low rounded-xl border border-outline-variant space-y-1">
              <p className="font-bold text-sm text-on-surface">{selectedAudit.nama_warga}</p>
              <p className="text-on-surface-variant">NIK: {selectedAudit.nik_warga} &bull; RT {selectedAudit.rt} / RW {selectedAudit.rw}</p>
              <p className="text-rose-800 font-semibold mt-1">Temuan: {selectedAudit.tipe_sanggahan.replace('_', ' ')}</p>
              <p className="text-on-surface-variant italic">&ldquo;{selectedAudit.alasan_lapangan}&rdquo;</p>
              <p className="text-[11px] text-sky-800 mt-1">Dilaporkan oleh: {selectedAudit.nama_pelapor || 'Ketua RT/RW'}</p>
            </div>

            <form onSubmit={handleAuditReviewSubmit} className="space-y-3">
              <div>
                <label className="block font-bold text-on-surface mb-1">Keputusan Pejabat Kelurahan:</label>
                <select
                  value={auditReviewForm.status_review}
                  onChange={(e) => setAuditReviewForm({ ...auditReviewForm, status_review: e.target.value })}
                  className="w-full p-2.5 bg-surface-container-low border border-outline-variant rounded-xl focus:ring-2 focus:ring-primary focus:outline-none"
                >
                  <option value="DISETUJUI_PENCABUTAN">Setujui Pencabutan Kuota (Hapus dari Daftar Penerima)</option>
                  <option value="DISETUJUI_INKLUSI">Setujui Inklusi Baru (Terbitkan Bantuan Prioritas)</option>
                  <option value="DITOLAK">Tolak Sanggahan (Pertahankan Status Penerima Manfaat)</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-on-surface mb-1">Catatan Resmi Dinas Kelurahan:</label>
                <textarea
                  rows={3}
                  value={auditReviewForm.catatan_kelurahan}
                  onChange={(e) => setAuditReviewForm({ ...auditReviewForm, catatan_kelurahan: e.target.value })}
                  required
                  placeholder="Masukkan pertimbangan kedinasan berdasarkan pencocokan data DTKS atau berita acara musyawarah kelurahan..."
                  className="w-full p-2.5 bg-surface-container-low border border-outline-variant rounded-xl focus:ring-2 focus:ring-primary focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-outline-variant">
                <button
                  type="button"
                  onClick={() => setShowAuditReviewModal(false)}
                  className="px-4 py-2 border border-outline-variant text-on-surface rounded-xl hover:bg-surface-container"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={auditSubmitting}
                  className="px-5 py-2 bg-primary text-on-primary font-bold rounded-xl hover:bg-primary/90 transition-colors flex items-center gap-2 shadow-sm"
                >
                  {auditSubmitting ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
                  Sahkan Keputusan Review
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL CETAK BERITA ACARA RESMI DINAS                                  */}
      {/* ===================================================================== */}
      {showBeritaAcaraModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 backdrop-blur-sm overflow-y-auto print:p-0 print:bg-white print:static">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white text-slate-900 rounded-2xl max-w-3xl w-full p-8 shadow-2xl my-8 border border-slate-300 print:shadow-none print:border-none print:m-0 print:p-4"
          >
            {loadingBeritaAcara ? (
              <div className="flex flex-col items-center justify-center py-12 gap-3">
                <Loader2 size={36} className="animate-spin text-primary" />
                <p className="text-xs text-slate-600 font-medium">Menyusun Berita Acara Dinas...</p>
              </div>
            ) : beritaAcaraData ? (
              <div>
                {/* KOP SURAT RESMI */}
                <div className="text-center border-b-2 border-double border-slate-900 pb-4 mb-5">
                  <h3 className="text-xs font-bold uppercase tracking-widest text-slate-700">
                    {beritaAcaraData.kop?.instansi || 'PEMERINTAH KOTA SUKABUMI'}
                  </h3>
                  <h2 className="text-lg font-black uppercase tracking-wide">
                    {beritaAcaraData.kop?.kecamatan || `KECAMATAN ${(user?.kecamatan || 'CIKOLE').toUpperCase()}`} &bull; {beritaAcaraData.kop?.kelurahan || `KELURAHAN ${(user?.kelurahan || 'KEBONJATI').toUpperCase()}`}
                  </h2>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    {beritaAcaraData.kop?.alamat || `Kantor Kelurahan ${user?.kelurahan || 'Kebonjati'}, Kec. ${user?.kecamatan || 'Cikole'}, Kota Sukabumi, Jawa Barat`} &bull; Telp: {beritaAcaraData.kop?.telepon || '(0266) 221-123'}
                  </p>
                  <p className="text-[10px] text-sky-800 font-semibold mt-0.5">
                    Sistem Tata Kelola & Verifikasi Bantuan: {beritaAcaraData.kop?.portal || 'bumiwarga.online'}
                  </p>
                </div>

                {/* JUDUL BERITA ACARA */}
                <div className="text-center mb-5">
                  <h4 className="text-base font-extrabold underline uppercase tracking-wider text-slate-900">
                    BERITA ACARA AUDIT DAN VERIFIKASI SANGGAHAN BANSOS
                  </h4>
                  <p className="text-xs font-mono font-semibold text-slate-700 mt-1">
                    Nomor: {beritaAcaraData.nomor_berita_acara}
                  </p>
                </div>

                {/* PEMBUKA */}
                <p className="text-xs text-slate-700 leading-relaxed mb-4">
                  Pada hari ini, tanggal <strong>{beritaAcaraData.tanggal_resmi}</strong>, bertempat di Kantor Kelurahan {beritaAcaraData.kop?.kelurahan?.replace(/^KELURAHAN\s+/i, '') || user?.kelurahan || 'Kebonjati'}, telah dilaksanakan sidang penelaahan audit dan verifikasi sanggahan lapangan mengenai ketepatan sasaran penerima Bantuan Sosial sebagai tindak lanjut atas aduan/temuan aparat lingkungan (RT/RW) dengan rincian sebagai berikut:
                </p>

                {/* TABEL DATA SUBJEK AUDIT */}
                <div className="border border-slate-300 rounded-lg p-3.5 mb-4 bg-slate-50/70 text-xs space-y-1.5">
                  <div className="grid grid-cols-3">
                    <span className="text-slate-600 font-medium">Nama Warga Terlapor</span>
                    <span className="col-span-2 font-bold text-slate-900">: {beritaAcaraData.sanggahan?.nama_warga}</span>
                  </div>
                  <div className="grid grid-cols-3">
                    <span className="text-slate-600 font-medium">Nomor Induk Kependudukan (NIK)</span>
                    <span className="col-span-2 font-mono font-bold text-slate-900">: {beritaAcaraData.sanggahan?.nik_warga}</span>
                  </div>
                  <div className="grid grid-cols-3">
                    <span className="text-slate-600 font-medium">Nomor Kartu Keluarga (KK)</span>
                    <span className="col-span-2 font-mono text-slate-800">: {beritaAcaraData.sanggahan?.no_kk || '-'}</span>
                  </div>
                  <div className="grid grid-cols-3">
                    <span className="text-slate-600 font-medium">Wilayah Domisili</span>
                    <span className="col-span-2 text-slate-800">
                      : RT {beritaAcaraData.sanggahan?.rt} / RW {beritaAcaraData.sanggahan?.rw}, Kelurahan {beritaAcaraData.sanggahan?.kelurahan || user?.kelurahan || 'Kebonjati'}
                    </span>
                  </div>
                  <div className="grid grid-cols-3">
                    <span className="text-slate-600 font-medium">Kategori Anomali Temuan</span>
                    <span className="col-span-2 font-bold text-rose-700">
                      : {beritaAcaraData.sanggahan?.tipe_sanggahan?.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div className="grid grid-cols-3">
                    <span className="text-slate-600 font-medium">Uraian Fakta Lapangan</span>
                    <span className="col-span-2 text-slate-800 italic">
                      : &ldquo;{beritaAcaraData.sanggahan?.alasan_lapangan}&rdquo;
                    </span>
                  </div>
                  <div className="grid grid-cols-3">
                    <span className="text-slate-600 font-medium">Pelapor / Pengusul</span>
                    <span className="col-span-2 text-slate-800">
                      : {beritaAcaraData.sanggahan?.nama_pelapor || 'Ketua RT'} ({beritaAcaraData.sanggahan?.role_pelapor?.replace(/_/g, ' ') || 'Aparat Lingkungan'})
                    </span>
                  </div>
                </div>

                {/* KEPUTUSAN KELURAHAN */}
                <div className="border border-sky-200 bg-sky-50/60 rounded-lg p-3.5 mb-5 text-xs space-y-1.5">
                  <div className="grid grid-cols-3">
                    <span className="text-sky-900 font-bold">Hasil Putusan Review</span>
                    <span className="col-span-2 font-bold text-sky-950">
                      : {beritaAcaraData.sanggahan?.status_review?.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div className="grid grid-cols-3">
                    <span className="text-sky-900 font-medium">Pertimbangan Dinas</span>
                    <span className="col-span-2 text-sky-900">
                      : {beritaAcaraData.sanggahan?.catatan_kelurahan || 'Sesuai hasil peninjauan dan pemutakhiran data verifikasi lapangan.'}
                    </span>
                  </div>
                  <div className="grid grid-cols-3">
                    <span className="text-sky-900 font-medium">Tindakan Sistemik</span>
                    <span className="col-span-2 text-sky-900 font-medium">
                      : {beritaAcaraData.sanggahan?.status_review === 'DISETUJUI_PENCABUTAN'
                          ? 'Kuota bansos dicabut untuk dialihkan ke prioritas miskin ekstrem (Desil 1), dan Desil Keluarga diperbarui ke Graduasi Mandiri (Desil 7).'
                          : beritaAcaraData.sanggahan?.status_review === 'DISETUJUI_INKLUSI'
                          ? 'Warga diterbitkan kuota darurat prioritas dan data dimasukkan ke Desil 1.'
                          : 'Status penerima dipertahankan sesuai validasi DTKS aktif.'}
                    </span>
                  </div>
                </div>

                {/* TANDA TANGAN 3 PIHAK */}
                <div className="grid grid-cols-3 gap-4 pt-4 border-t border-slate-200 text-center text-xs">
                  <div>
                    <p className="text-slate-600 font-medium">Pelapor Lingkungan</p>
                    <p className="text-[11px] text-slate-500">Ketua RT {beritaAcaraData.sanggahan?.rt} / RW {beritaAcaraData.sanggahan?.rw}</p>
                    <div className="h-16 flex items-center justify-center">
                      <span className="text-[10px] text-slate-400 italic">( Tanda Tangan )</span>
                    </div>
                    <p className="font-bold text-slate-900 underline">{beritaAcaraData.sanggahan?.nama_pelapor || 'Pengurus RT/RW'}</p>
                  </div>

                  <div>
                    <p className="text-slate-600 font-medium">Petugas Verifikator</p>
                    <p className="text-[11px] text-slate-500">Seksi Kesos Kelurahan</p>
                    <div className="h-16 flex items-center justify-center">
                      <span className="text-[10px] text-slate-400 italic">( Tanda Tangan )</span>
                    </div>
                    <p className="font-bold text-slate-900 underline">{beritaAcaraData.sanggahan?.nama_reviewer || 'Petugas Kelurahan'}</p>
                  </div>

                  <div>
                    <p className="text-slate-600 font-medium">Mengesahkan,</p>
                    <p className="text-[11px] text-slate-500">{beritaAcaraData.pejabat_lurah?.jabatan || `Lurah ${user?.kelurahan || 'Kebonjati'}`}</p>
                    <div className="h-16 flex items-center justify-center">
                      <div className="p-1 border border-slate-300 rounded bg-slate-50">
                        <QrCode size={36} className="text-slate-800" />
                      </div>
                    </div>
                    <p className="font-bold text-slate-900 underline">{beritaAcaraData.pejabat_lurah?.nama || 'H. Rahmat Hidayat, S.IP, M.Si'}</p>
                    <p className="text-[10px] font-mono text-slate-600">NIP. {beritaAcaraData.pejabat_lurah?.nip || '19760815 200212 1 003'}</p>
                  </div>
                </div>

                {/* FOOTER VERIFIKASI */}
                <div className="mt-6 pt-3 border-t border-slate-200 flex justify-between items-center text-[10px] text-slate-500 font-mono">
                  <span>Dokumen Sah SPBE Bumi Warga - Jabar Pintar Digital</span>
                  <span>Kode Verifikasi: {beritaAcaraData.spbe_verification_code || `SPBE-BW-${beritaAcaraData.sanggahan?.id}-${Date.now().toString(36).toUpperCase()}`}</span>
                </div>
              </div>
            ) : null}

            {/* BUTTONS (HIDDEN IN PRINT) */}
            <div className="flex justify-end gap-2 pt-6 mt-6 border-t border-slate-200 print:hidden">
              <button
                type="button"
                onClick={() => setShowBeritaAcaraModal(false)}
                className="px-4 py-2 border border-slate-300 text-slate-700 rounded-xl font-semibold hover:bg-slate-100 transition-colors text-xs"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-5 py-2 bg-primary text-white rounded-xl font-bold hover:bg-primary/90 transition-colors text-xs flex items-center gap-2 shadow-sm"
              >
                <Printer size={15} /> Cetak Berita Acara / PDF
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL PENYESUAIAN KUOTA NOMINAL APBD (BA MUSKEL)                      */}
      {/* ===================================================================== */}
      {showAdjustQuotaModal && selectedBansos && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto text-slate-900"
          >
            <div className="flex justify-between items-center pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Coins className="text-amber-600" size={20} /> Penyesuaian Nilai Kuota Bansos APBD (BA Muskel)
              </h3>
              <button onClick={() => setShowAdjustQuotaModal(false)} className="text-slate-400 hover:text-slate-600">
                <X size={20} />
              </button>
            </div>

            <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-900 leading-relaxed space-y-1">
              <div className="font-bold flex items-center gap-1.5 text-amber-950">
                <ShieldAlert size={15} className="text-amber-600" /> Regulasi Penyesuaian Kuota:
              </div>
              <p>
                Bantuan <strong>APBN Pusat</strong> terkunci paten oleh regulasi kementerian. Penyesuaian nilai kuota hanya diperbolehkan untuk bantuan bersumber <strong>APBD Kelurahan / CSR Lokal</strong> guna pemerataan jumlah penerima manfaat yang disepakati melalui Berita Acara Musyawarah Kelurahan (Muskel) bersama RT dan RW.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200">
              <div>
                <span className="text-slate-500">Penerima:</span>
                <p className="font-bold text-slate-800">{selectedBansos.nama_penerima}</p>
              </div>
              <div>
                <span className="text-slate-500">Program:</span>
                <p className="font-bold text-slate-800">{selectedBansos.jenis_bansos}</p>
              </div>
              <div>
                <span className="text-slate-500">Nominal Semula:</span>
                <p className="font-bold text-slate-800">Rp {Number(selectedBansos.nominal_awal || selectedBansos.nominal_bantuan || 0).toLocaleString('id-ID')}</p>
              </div>
              <div>
                <span className="text-slate-500">Sumber Anggaran:</span>
                <p className="font-bold text-blue-700">{selectedBansos.sumber_dana || 'APBD_KELURAHAN'}</p>
              </div>
            </div>

            <form onSubmit={handleAdjustQuotaSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nominal Disesuaikan Baru (Rp) *
                </label>
                <input
                  type="number"
                  required
                  value={adjustQuotaForm.nominal_baru}
                  onChange={(e) => setAdjustQuotaForm({ ...adjustQuotaForm, nominal_baru: e.target.value })}
                  placeholder="Contoh: 300000"
                  className="w-full text-xs rounded-lg border border-slate-300 p-2.5 outline-none focus:ring-2 focus:ring-amber-500 font-bold text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nomor Berita Acara (BA) Muskel / SK Lurah *
                </label>
                <input
                  type="text"
                  required
                  value={adjustQuotaForm.nomor_ba_penyesuaian}
                  onChange={(e) => setAdjustQuotaForm({ ...adjustQuotaForm, nomor_ba_penyesuaian: e.target.value })}
                  placeholder="Contoh: BA-MUSKEL/04/KBJ/2026"
                  className="w-full text-xs rounded-lg border border-slate-300 p-2.5 outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Alasan Penyesuaian Nilai Kuota *
                </label>
                <textarea
                  rows={2}
                  required
                  value={adjustQuotaForm.alasan_penyesuaian}
                  onChange={(e) => setAdjustQuotaForm({ ...adjustQuotaForm, alasan_penyesuaian: e.target.value })}
                  placeholder="Contoh: Penyesuaian proporsional kuota dana kelurahan agar dapat dibagikan secara merata ke seluruh warga terdampak."
                  className="w-full text-xs rounded-lg border border-slate-300 p-2.5 outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              {/* Konfirmasi Persetujuan RT & RW */}
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                <span className="text-[11px] font-bold text-slate-700 block">Persetujuan Musyawarah Kewilayahan:</span>
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={adjustQuotaForm.disetujui_penyesuaian_rw}
                    onChange={(e) => setAdjustQuotaForm({ ...adjustQuotaForm, disetujui_penyesuaian_rw: e.target.checked })}
                    className="w-4 h-4 rounded text-amber-600 focus:ring-amber-500"
                  />
                  <span>Telah disetujui oleh Pengurus RW setempat</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={adjustQuotaForm.disetujui_penyesuaian_rt}
                    onChange={(e) => setAdjustQuotaForm({ ...adjustQuotaForm, disetujui_penyesuaian_rt: e.target.checked })}
                    className="w-4 h-4 rounded text-amber-600 focus:ring-amber-500"
                  />
                  <span>Telah disetujui oleh Pengurus RT setempat</span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowAdjustQuotaModal(false)}
                  className="px-4 py-2 rounded-lg text-xs font-bold border border-slate-300 text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submittingAction}
                  className="px-5 py-2 rounded-lg text-xs font-bold bg-amber-600 text-white hover:bg-amber-700 shadow-md transition-all flex items-center gap-1.5 disabled:opacity-50"
                >
                  {submittingAction ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                  Simpan Penyesuaian Kuota
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL PENJADWALAN PENGAMBILAN & TIKET QR                              */}
      {/* ===================================================================== */}
      {showScheduleModal && selectedBansos && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto text-slate-900"
          >
            <div className="flex justify-between items-center pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <QrCode className="text-purple-600" size={20} /> Penjadwalan & Penerbitan Tiket QR
              </h3>
              <button onClick={() => setShowScheduleModal(false)} className="text-slate-400 hover:text-slate-600">
                <X size={20} />
              </button>
            </div>

            <div className="p-3 bg-purple-50 rounded-xl border border-purple-200 text-xs text-purple-900 leading-relaxed">
              Penerima: <strong>{selectedBansos.nama_penerima}</strong> (NIK: {selectedBansos.nik_penerima}) &bull; Program: <strong>{selectedBansos.jenis_bansos}</strong>.
              Tiket undangan ber-QR code akan langsung tampil di akun dashboard warga.
            </div>

            <form onSubmit={handleScheduleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Tanggal Pengambilan Bantuan *
                </label>
                <input
                  type="date"
                  required
                  value={scheduleForm.jadwal_pengambilan_tanggal}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, jadwal_pengambilan_tanggal: e.target.value })}
                  className="w-full text-xs rounded-lg border border-slate-300 p-2.5 outline-none focus:ring-2 focus:ring-purple-500 font-semibold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Waktu / Sesi Pengambilan *
                </label>
                <input
                  type="text"
                  required
                  value={scheduleForm.jadwal_pengambilan_waktu}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, jadwal_pengambilan_waktu: e.target.value })}
                  placeholder="Contoh: Sesi Pagi 09:00 - 11:30 WIB"
                  className="w-full text-xs rounded-lg border border-slate-300 p-2.5 outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Tempat / Meja Pengambilan *
                </label>
                <input
                  type="text"
                  required
                  value={scheduleForm.lokasi_pengambilan}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, lokasi_pengambilan: e.target.value })}
                  placeholder="Contoh: Aula Kantor Kelurahan Kebonjati, Jl. Kebonjati No. 12"
                  className="w-full text-xs rounded-lg border border-slate-300 p-2.5 outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nomor Antrean Pengambilan (Opsional)
                </label>
                <input
                  type="text"
                  value={scheduleForm.nomor_antrean}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, nomor_antrean: e.target.value })}
                  placeholder={`Contoh: A-${String(selectedBansos.id).padStart(3, '0')}`}
                  className="w-full text-xs rounded-lg border border-slate-300 p-2.5 outline-none focus:ring-2 focus:ring-purple-500 font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Dokumen Persyaratan yang Wajib Dibawa Warga
                </label>
                <input
                  type="text"
                  value={scheduleForm.persyaratan_bawaan}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, persyaratan_bawaan: e.target.value })}
                  placeholder="Contoh: KTP Asli, KK Asli, dan Tiket Pengambilan ini"
                  className="w-full text-xs rounded-lg border border-slate-300 p-2.5 outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowScheduleModal(false)}
                  className="px-4 py-2 rounded-lg text-xs font-bold border border-slate-300 text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submittingAction}
                  className="px-5 py-2 rounded-lg text-xs font-bold bg-purple-600 text-white hover:bg-purple-700 shadow-md transition-all flex items-center gap-1.5 disabled:opacity-50"
                >
                  {submittingAction ? <Loader2 size={14} className="animate-spin" /> : <QrCode size={14} />}
                  Terbitkan Jadwal & Tiket QR
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL UPLOAD MASSAL USULAN BANSOS (CSV)                              */}
      {/* ===================================================================== */}
      {showBulkUploadModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto text-slate-900"
          >
            <div className="flex justify-between items-center pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <FileSpreadsheet className="text-emerald-600" size={20} /> Unggah Massal Calon Penerima Bansos (CSV)
              </h3>
              <button onClick={() => setShowBulkUploadModal(false)} className="text-slate-400 hover:text-slate-600">
                <X size={20} />
              </button>
            </div>

            <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-xs text-emerald-900 leading-relaxed flex items-start justify-between gap-3">
              <div>
                Gunakan template resmi untuk mengimpor daftar calon penerima manfaat bantuan sosial sekaligus.
                NIK dan KK akan diverifikasi otomatis terhadap data induk kependudukan.
              </div>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold flex items-center gap-1.5 whitespace-nowrap shadow-sm text-xs transition-colors flex-shrink-0"
              >
                <Download size={13} /> Unduh Format CSV
              </button>
            </div>

            <div className="space-y-3">
              <div className="border-2 border-dashed border-slate-300 hover:border-emerald-500 rounded-xl p-6 text-center cursor-pointer transition-colors bg-slate-50/50">
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleCsvFileUpload}
                  className="hidden"
                  id="bansos-csv-input"
                />
                <label htmlFor="bansos-csv-input" className="cursor-pointer block space-y-2">
                  <Upload className="mx-auto text-slate-400" size={32} />
                  <div className="text-xs font-bold text-slate-700">Pilih file CSV usulan bansos dari perangkat</div>
                  <div className="text-[11px] text-slate-400">Format .csv dengan pemisah koma (comma-separated)</div>
                </label>
              </div>

              {bulkCsvRows.length > 0 && (
                <div className="space-y-2 pt-2">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className="text-slate-700">Pratinjau Data Impor ({bulkPreviewStats.total} baris):</span>
                    <div className="flex gap-2">
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px]">
                        Valid: {bulkPreviewStats.valid}
                      </span>
                      {bulkPreviewStats.invalid > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[11px]">
                          Anomali: {bulkPreviewStats.invalid}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="max-h-52 overflow-y-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-left text-[11px]">
                      <thead className="bg-slate-100 text-slate-700 font-bold sticky top-0">
                        <tr>
                          <th className="p-2">No</th>
                          <th className="p-2">NIK</th>
                          <th className="p-2">Nama</th>
                          <th className="p-2">Wilayah</th>
                          <th className="p-2">Program</th>
                          <th className="p-2 text-right">Nominal</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {bulkCsvRows.slice(0, 10).map((row, idx) => (
                          <tr key={idx} className={row._isValid ? 'hover:bg-slate-50' : 'bg-rose-50/60'}>
                            <td className="p-2 text-slate-500">{idx + 1}</td>
                            <td className="p-2 font-mono">{row.nik_penerima}</td>
                            <td className="p-2 font-semibold">{row.nama_penerima || '-'}</td>
                            <td className="p-2">RT {row.rt || '001'}/RW {row.rw || '001'}</td>
                            <td className="p-2 font-medium text-emerald-700">{row.jenis_bansos || 'BANSOS'}</td>
                            <td className="p-2 text-right font-mono">
                              Rp {Number(row.nominal_bantuan || 0).toLocaleString('id-ID')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {bulkCsvRows.length > 10 && (
                    <p className="text-[10px] text-slate-400 italic text-right">
                      Menampilkan 10 dari {bulkCsvRows.length} baris data usulan.
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setShowBulkUploadModal(false);
                  setBulkCsvRows([]);
                }}
                className="px-4 py-2 rounded-lg text-xs font-bold border border-slate-300 text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleExecuteBulkImport}
                disabled={bulkImportLoading || bulkCsvRows.length === 0}
                className="px-5 py-2 rounded-lg text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 shadow-md transition-all flex items-center gap-1.5 disabled:opacity-50"
              >
                {bulkImportLoading ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                Impor {bulkPreviewStats.valid > 0 ? `${bulkPreviewStats.valid} Data` : 'Sekarang'}
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL PENJADWALAN & TIKET MASSAL (ADMIN KELURAHAN)                   */}
      {/* ===================================================================== */}
      {showBatchScheduleModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto text-slate-900"
          >
            <div className="flex justify-between items-center pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Ticket className="text-purple-600" size={20} /> Terbitkan Tiket & Nomor Antrean Massal
              </h3>
              <button onClick={() => setShowBatchScheduleModal(false)} className="text-slate-400 hover:text-slate-600">
                <X size={20} />
              </button>
            </div>

            <div className="p-3 bg-purple-50 rounded-xl border border-purple-200 text-xs text-purple-900 leading-relaxed">
              Anda akan menerbitkan tiket undangan resmi dan nomor antrean berurutan secara otomatis untuk{' '}
              <strong>{selectedBansosIds.length} penerima manfaat</strong> yang telah disahkan.
              Warga dan RT/RW akan menerima notifikasi tiket digital di dashboard masing-masing.
            </div>

            <form onSubmit={handleExecuteBatchSchedule} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Tanggal Pengambilan *
                  </label>
                  <input
                    type="date"
                    required
                    value={batchScheduleForm.jadwal_pengambilan_tanggal}
                    onChange={(e) => setBatchScheduleForm({ ...batchScheduleForm, jadwal_pengambilan_tanggal: e.target.value })}
                    className="w-full text-xs rounded-lg border border-slate-300 p-2.5 outline-none focus:ring-2 focus:ring-purple-500 font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Prefix Nomor Antrean
                  </label>
                  <input
                    type="text"
                    value={batchScheduleForm.antrean_prefix}
                    onChange={(e) => setBatchScheduleForm({ ...batchScheduleForm, antrean_prefix: e.target.value })}
                    placeholder="Contoh: A-, B-, atau ANTRI-"
                    className="w-full text-xs rounded-lg border border-slate-300 p-2.5 outline-none focus:ring-2 focus:ring-purple-500 font-mono font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Waktu / Sesi Pengambilan *
                </label>
                <input
                  type="text"
                  required
                  value={batchScheduleForm.jadwal_pengambilan_waktu}
                  onChange={(e) => setBatchScheduleForm({ ...batchScheduleForm, jadwal_pengambilan_waktu: e.target.value })}
                  placeholder="Contoh: Sesi Pagi 08:30 - 11:30 WIB"
                  className="w-full text-xs rounded-lg border border-slate-300 p-2.5 outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Tempat / Lokasi Pengambilan *
                </label>
                <input
                  type="text"
                  required
                  value={batchScheduleForm.lokasi_pengambilan}
                  onChange={(e) => setBatchScheduleForm({ ...batchScheduleForm, lokasi_pengambilan: e.target.value })}
                  placeholder="Contoh: Aula Kantor Kelurahan Kebonjati, Jl. Kebonjati No. 1"
                  className="w-full text-xs rounded-lg border border-slate-300 p-2.5 outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Dokumen Persyaratan Bawaan Warga
                </label>
                <textarea
                  rows={2}
                  value={batchScheduleForm.persyaratan_bawaan}
                  onChange={(e) => setBatchScheduleForm({ ...batchScheduleForm, persyaratan_bawaan: e.target.value })}
                  className="w-full text-xs rounded-lg border border-slate-300 p-2.5 outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowBatchScheduleModal(false)}
                  className="px-4 py-2 rounded-lg text-xs font-bold border border-slate-300 text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submittingAction || selectedBansosIds.length === 0}
                  className="px-5 py-2 rounded-lg text-xs font-bold bg-purple-600 text-white hover:bg-purple-700 shadow-md transition-all flex items-center gap-1.5 disabled:opacity-50"
                >
                  {submittingAction ? <Loader2 size={14} className="animate-spin" /> : <Ticket size={14} />}
                  Terbitkan {selectedBansosIds.length} Tiket Ber-QR
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </div>
  );
}


