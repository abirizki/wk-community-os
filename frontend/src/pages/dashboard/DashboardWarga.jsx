/**
 * frontend/src/pages/dashboard/DashboardWarga.jsx
 * Super App Citizen Experience Dashboard for Warga (Bumi Warga - Jabar Pintar Digital)
 * Features:
 * - Hero Section dengan Nama User, Identitas KK/NIK, Ringkasan Status & Direct Avatar Upload ðŸ“·
 * - KANAYA AI &bull; Smart Citizen Briefing & Action Card
 * - Super Apps Quick Launcher (8 Fitur Utama Ber-badge)
 * - WorkflowStepper Pelacakan Surat Aktif Berjenjang
 * - Monitoring Buku KIA Balita & Kesehatan Lansia Terpadu
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../utils/api';
import {
  DashboardShell,
  RoleHeader,
  ActionCenter,
  WorkflowStepper,
  KartuKIADigital,
  KartuLansiaDigital
} from '../../components/design-system';
import MaskedField from '../../components/MaskedField';
import {
  FileText,
  FileCheck,
  Gift,
  Wallet,
  HeartPulse,
  Clock,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Plus,
  RefreshCw,
  Eye,
  Download,
  Calendar,
  Baby,
  Users,
  Building2,
  ShieldCheck,
  HelpCircle,
  ExternalLink,
  ChevronRight,
  Camera,
  Sparkles,
  Layers,
  MessageSquareWarning,
  Coins,
  QrCode,
  MapPin,
  Check,
  UserCheck,
  Award,
  Store,
  KeyRound
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export default function DashboardWarga() {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  // Loading & State
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarToast, setAvatarToast] = useState('');

  // Citizen Data States
  const [documents, setDocuments] = useState([]);
  const [bansosData, setBansosData] = useState([]);
  const [myTickets, setMyTickets] = useState([]);
  const [familyDesil, setFamilyDesil] = useState(null);
  const [iuranStatus, setIuranStatus] = useState({ isPaid: true, label: 'Lunas', amount: 25000, month: 'Bulan Ini' });
  const [selectedDocId, setSelectedDocId] = useState(null);
  const [familyBalita, setFamilyBalita] = useState([]);
  const [familyLansia, setFamilyLansia] = useState([]);
  const [upcomingJadwal, setUpcomingJadwal] = useState([]);
  const [healthActiveTab, setHealthActiveTab] = useState('balita'); // 'balita' | 'lansia'

  // Load Citizen Dashboard Data
  const loadCitizenData = async () => {
    try {
      setRefreshing(true);

      const [docRes, bansosRes, iuranRes, posyanduRes, lansiaRes, desilRes, ticketRes, jadwalRes] = await Promise.allSettled([
        api.get('/dokumen/me'),
        api.get('/bansos'),
        api.get('/keuangan/iuran'),
        api.get('/posyandu/me'),
        api.get('/posyandu/lansia/my'),
        api.get('/desil/my-family'),
        api.get('/bansos/my-tickets'),
        api.get('/posyandu/jadwal/upcoming')
      ]);

      // Handle Documents
      if (docRes.status === 'fulfilled' && docRes.value?.success) {
        const rawDocs = docRes.value.data || [];
        setDocuments(rawDocs);
        if (rawDocs.length > 0 && !selectedDocId) {
          setSelectedDocId(rawDocs[0].id);
        }
      }

      // Handle Bansos
      if (bansosRes.status === 'fulfilled' && bansosRes.value?.success) {
        setBansosData(bansosRes.value.data || []);
      }

      // Handle Tickets QR
      if (ticketRes.status === 'fulfilled' && ticketRes.value?.data?.data) {
        setMyTickets(ticketRes.value.data.data || []);
      }

      // Handle Desil
      if (desilRes.status === 'fulfilled' && desilRes.value?.data?.data) {
        setFamilyDesil(desilRes.value.data.data);
      }

      // Handle Iuran RT
      if (iuranRes.status === 'fulfilled' && iuranRes.value?.success) {
        const list = iuranRes.value.data || [];
        const unpaid = list.find((i) => i.status === 'BELUM_BAYAR' || i.status === 'UNPAID');
        if (unpaid) {
          setIuranStatus({
            isPaid: false,
            label: 'Belum Bayar',
            amount: unpaid.nominal || 25000,
            month: unpaid.periode || 'Bulan Ini'
          });
        } else {
          setIuranStatus({
            isPaid: true,
            label: 'Lunas',
            amount: 25000,
            month: 'Bulan Ini'
          });
        }
      }

      // Handle Posyandu Balita (Buku KIA Digital Keluarga)
      if (posyanduRes.status === 'fulfilled' && posyanduRes.value?.success && posyanduRes.value.data?.length > 0) {
        setFamilyBalita(posyanduRes.value.data);
      } else {
        setFamilyBalita([]);
      }

      // Handle Posyandu Lansia Keluarga
      if (lansiaRes.status === 'fulfilled' && lansiaRes.value?.success && lansiaRes.value.data?.length > 0) {
        setFamilyLansia(lansiaRes.value.data);
      } else {
        setFamilyLansia([]);
      }

      // Handle Jadwal Pemeriksaan Posyandu Terdekat
      if (jadwalRes.status === 'fulfilled' && jadwalRes.value?.success && jadwalRes.value.data?.length > 0) {
        setUpcomingJadwal(jadwalRes.value.data);
      } else {
        setUpcomingJadwal([]);
      }
    } catch (err) {
      console.error('Error loading citizen data:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadCitizenData();
  }, [user]);

  // Handler Upload Foto Profil Warga Langsung
  const handleAvatarFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      alert('Mohon pilih berkas gambar (JPG, PNG, atau WEBP).');
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      alert('Ukuran foto maksimal 2 MB.');
      return;
    }

    try {
      setUploadingAvatar(true);
      const reader = new FileReader();
      reader.onload = async (uploadEvent) => {
        const base64Data = uploadEvent.target?.result;
        try {
          const res = await api.post('/auth/update-avatar', { foto_url: base64Data });
          if (res?.success) {
            setUser((prev) => ({
              ...prev,
              avatar_url: base64Data,
              foto_url: base64Data
            }));
            setAvatarToast('Foto profil berhasil diperbarui!');
            setTimeout(() => setAvatarToast(''), 3500);
          } else {
            alert(res?.message || 'Gagal menyimpan foto profil.');
          }
        } catch (postErr) {
          alert(postErr.message || 'Terjadi kesalahan saat mengunggah foto.');
        } finally {
          setUploadingAvatar(false);
        }
      };
      reader.readAsDataURL(file);
    } catch (err) {
      console.error(err);
      setUploadingAvatar(false);
    }
  };

  // Dokumen Aktif
  const activeDocs = useMemo(() => {
    return documents.filter((d) => d.status !== 'REJECTED' && d.status !== 'CANCELLED');
  }, [documents]);

  const selectedDoc = documents.find((d) => d.id === selectedDocId) || activeDocs[0] || documents[0] || null;

  // Build Workflow Steps untuk dokumen terpilih
  const getDocSteps = (doc) => {
    if (!doc) return [];
    const isApproved = doc.status === 'APPROVED';
    const isRejected = doc.status === 'REJECTED';
    const currentStep = doc.approval_step || 'RT';

    return [
      {
        key: 'SUBMIT',
        label: 'Pengajuan Mandiri',
        status: 'completed',
        timestamp: doc.created_at,
        actor: user?.nama || 'Pemohon'
      },
      {
        key: 'RT',
        label: 'Verifikasi RT',
        status: isApproved || currentStep === 'RW' || currentStep === 'KELURAHAN' ? 'completed' : currentStep === 'RT' && !isRejected ? 'current' : isRejected ? 'rejected' : 'pending',
        timestamp: doc.rt_approved_at || null,
        actor: `Ketua RT ${user?.rt || '001'}`
      },
      {
        key: 'RW',
        label: 'Validasi RW',
        status: isApproved || currentStep === 'KELURAHAN' ? 'completed' : currentStep === 'RW' && !isRejected ? 'current' : 'pending',
        timestamp: doc.rw_approved_at || null,
        actor: `Ketua RW ${user?.rw || '001'}`
      },
      {
        key: 'KELURAHAN',
        label: 'Pengesahan Lurah',
        status: isApproved ? 'completed' : currentStep === 'KELURAHAN' && !isRejected ? 'current' : 'pending',
        timestamp: doc.kelurahan_approved_at || null,
        actor: `Lurah ${user?.kelurahan || 'Kebonjati'} (TTE)`
      },
      {
        key: 'SELESAI',
        label: 'Dokumen Terbit',
        status: isApproved ? 'completed' : isRejected ? 'rejected' : 'pending',
        timestamp: isApproved ? (doc.kelurahan_approved_at || doc.updated_at) : null,
        actor: isApproved ? 'Siap Diunduh' : 'Menunggu Terbit'
      }
    ];
  };

  const currentAvatarSrc = user?.avatar_url || user?.foto_url;

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-16">
      {/* Toast Alert Avatar */}
      <AnimatePresence>
        {avatarToast && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed top-5 right-5 z-50 bg-emerald-600 text-white px-4 py-3 rounded-xl shadow-xl flex items-center gap-2 text-xs font-bold"
          >
            <CheckCircle2 size={16} />
            <span>{avatarToast}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* 1. HERO SECTION SUPER APP: PROFIL CITIZEN & DIRECT AVATAR UPLOADER (Clean Light Theme) */}
      {/* ========================================================================= */}
      <div className="relative rounded-3xl overflow-hidden bg-gradient-to-br from-sky-100/80 via-sky-50/50 to-white text-slate-900 shadow-sm p-6 sm:p-8 border border-sky-200/80">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          {/* Avatar & User Core Details */}
          <div className="flex flex-col sm:flex-row items-center sm:items-start md:items-center gap-5">
            {/* Avatar Upload Bubble */}
            <div className="relative group shrink-0">
              <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-white border-2 border-sky-200 overflow-hidden flex items-center justify-center shadow-xs">
                {currentAvatarSrc ? (
                  <img
                    src={currentAvatarSrc}
                    alt={user?.nama || 'Foto Warga'}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-sky-500 to-blue-600 flex items-center justify-center text-white text-2xl sm:text-3xl font-black">
                    {user?.nama?.charAt(0) || 'W'}
                  </div>
                )}
              </div>

              {/* Camera Trigger Badge */}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingAvatar}
                className="absolute -bottom-1 -right-1 p-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white shadow-xs transition-all active:scale-95 group-hover:scale-105"
                title="Unggah / Ubah Foto Profil Warga"
              >
                {uploadingAvatar ? (
                  <RefreshCw size={14} className="animate-spin" />
                ) : (
                  <Camera size={14} />
                )}
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleAvatarFileChange}
              />
            </div>

            {/* Nama & Kredensial Kependudukan */}
            <div className="space-y-1.5 text-center sm:text-left">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-white text-sky-800 border border-sky-200 shadow-xs">
                  Warga Terverifikasi Dukcapil
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-800 border border-emerald-200">
                  {familyDesil?.desil_resmi_pemerintah ? `Desil ${familyDesil.desil_resmi_pemerintah}` : 'DTSEN Aktif'}
                </span>
              </div>

              <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                {user?.nama || 'Warga Terdaftar'}
              </h1>

              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-3 gap-y-1 text-xs text-slate-600 font-mono">
                <span className="inline-flex items-center gap-1.5">
                  <span>NIK:</span> 
                  <MaskedField value={user?.username || user?.nik} type="nik" className="text-slate-900 font-bold" />
                </span>
                <span>&bull;</span>
                <span className="inline-flex items-center gap-1.5">
                  <span>No. KK:</span> 
                  <MaskedField value={user?.no_kk} type="kk" className="text-slate-900 font-bold" />
                </span>
              </div>

              <p className="text-[11px] text-slate-600 flex items-center justify-center sm:justify-start gap-1">
                <MapPin size={12} className="text-sky-700" />
                <span>RT {user?.rt || '001'} / RW {user?.rw || '001'} &bull; Kelurahan {user?.kelurahan || 'Kebonjati'}</span>
              </p>
            </div>
          </div>

          {/* Quick Actions at Hero - High Contrast Focus CTA */}
          <div className="flex flex-col sm:flex-row items-center gap-2.5 shrink-0">
            <button
              onClick={() => navigate('/dashboard/dokumen')}
              className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] bg-sky-700 hover:bg-sky-800 text-white font-bold text-xs rounded-xl border border-sky-800 shadow-[0_2px_0_0_#075985] active:translate-y-0.5 active:shadow-none transition-all flex items-center justify-center gap-2"
            >
              <Plus size={15} />
              <span>Ajukan Permohonan Surat</span>
            </button>

            <button
              onClick={loadCitizenData}
              disabled={refreshing}
              className="w-full sm:w-auto px-3.5 py-2.5 min-h-[44px] bg-white hover:bg-sky-50/60 active:translate-y-0.5 text-slate-700 font-semibold text-xs rounded-xl border border-slate-300 shadow-xs transition-all flex items-center justify-center gap-2"
            >
              <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
              <span>Segarkan Data</span>
            </button>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. AI CITIZEN SMART BRIEFING & ACTION CARD (Clean White Elevation)         */}
      {/* ========================================================================= */}
      <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm relative overflow-hidden flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs">
        <div className="space-y-1.5 max-w-2xl">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-sky-800 border border-sky-200 flex items-center gap-1">
              <Sparkles size={11} className="text-sky-700" /> KANAYA AI &bull; Smart Citizen Briefing
            </span>
            <span className="text-[10px] text-slate-500 font-mono">Pembaruan Status Terkini</span>
          </div>
          <h2 className="text-sm font-bold text-slate-900">
            {myTickets.length > 0 
              ? `Tiket Pengambilan Bantuan Sosial Anda Sudah Siap!` 
              : activeDocs.length > 0 
              ? `Surat ${activeDocs[0].jenis_dokumen || activeDocs[0].jenis_surat} sedang diverifikasi di tingkat ${activeDocs[0].approval_step || 'RT'}.` 
              : `Tidak ada berkas permohonan atau antrean bantuan aktif saat ini.`}
          </h2>
          <p className="text-[11px] text-slate-600">
            {myTickets.length > 0 
              ? `Undangan resmi bansos dapat dibawa ke Meja Penyaluran Kantor Kelurahan ${user?.kelurahan || 'Kebonjati'} beserta KTP & KK Asli.`
              : activeDocs.length > 0 
              ? `Estimasi verifikasi surat berkisar 2-4 jam kerja sesuai SOP Pelayanan Prima Kelurahan ${user?.kelurahan || 'Kebonjati'}.`
              : `Gunakan tombol aplikasi mandiri di bawah untuk mengakses seluruh layanan administrasi kependudukan Anda.`}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {myTickets.length > 0 ? (
            <Link
              to="/dashboard/bansos"
              className="px-3.5 py-2 min-h-[40px] bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white rounded-xl font-bold flex items-center justify-center gap-1.5 shadow-xs transition-all text-xs"
            >
              <QrCode size={14} />
              <span>Lihat Tiket QR Bansos</span>
            </Link>
          ) : (
            <Link
              to="/dashboard/kk"
              className="px-3.5 py-2 min-h-[40px] bg-sky-600 hover:bg-sky-700 active:scale-95 text-white rounded-xl font-bold flex items-center justify-center gap-1.5 shadow-xs transition-all text-xs"
            >
              <FileCheck size={14} />
              <span>Buka Kartu Keluarga</span>
            </Link>
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 3. WORKFLOW STEPPER PELACAKAN DOKUMEN AKTIF (ACTION-FIRST CITIZEN DESK)    */}
      {/* ========================================================================= */}
      {selectedDoc && (
        <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
            <div>
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                Pelacakan Berkas Pengajuan Surat Aktif
              </span>
              <h3 className="text-sm font-extrabold text-slate-900">
                {selectedDoc.jenis_dokumen || selectedDoc.jenis_surat || 'Surat Permohonan'} &bull; <span className="font-mono text-xs text-slate-600">{selectedDoc.nomor_surat || `ID #${selectedDoc.id}`}</span>
              </h3>
            </div>

            <div className="flex items-center gap-2">
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                selectedDoc.status === 'APPROVED' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
              }`}>
                {selectedDoc.status === 'APPROVED' ? 'Selesai / Terbit' : `Proses ${selectedDoc.approval_step || 'RT'}`}
              </span>
              <Link
                to="/dashboard/dokumen"
                className="text-xs font-bold text-blue-700 hover:text-blue-900 inline-flex items-center gap-1"
              >
                <span>Lihat Semua</span>
                <ChevronRight size={14} />
              </Link>
            </div>
          </div>

          {/* Workflow Stepper */}
          <WorkflowStepper steps={getDocSteps(selectedDoc)} />
        </div>
      )}

      {/* ========================================================================= */}
      {/* 4. LAYANAN MANDIRI BENTO GRID TERSTRUKTUR (3 KLUSTER UTAMA)               */}
      {/* ========================================================================= */}
      <div className="space-y-5">
        {/* KLUSTER A: KEPENDUDUKAN & ADMINISTRASI RESMI */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-sky-600"></span>
              <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Administrasi & Identitas Warga
              </h2>
            </div>
            <span className="text-[11px] text-slate-500 font-medium">Layanan Dukcapil & Surat Mandiri</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {/* KK Digital */}
            <Link
              to="/dashboard/kk"
              className="p-4 rounded-2xl bg-white hover:bg-sky-50/40 border border-slate-200 hover:border-sky-300 shadow-xs transition-all group flex flex-col justify-between space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 border border-sky-100 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <Users size={20} />
                </div>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
                  Resmi SIAK
                </span>
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-xs">Kartu Keluarga Digital</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">Daftar Anggota & Salin NIK</p>
              </div>
            </Link>

            {/* Pengajuan Surat */}
            <Link
              to="/dashboard/dokumen"
              className="p-4 rounded-2xl bg-white hover:bg-sky-50/40 border border-slate-200 hover:border-sky-300 shadow-xs transition-all group flex flex-col justify-between space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 border border-sky-100 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <FileText size={20} />
                </div>
                {activeDocs.length > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                    {activeDocs.length} Proses
                  </span>
                )}
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-xs">Pengajuan Surat Mandiri</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">SKTM, SKU, Domisili, Nikah</p>
              </div>
            </Link>

            {/* Profil & Skor Kelengkapan */}
            <Link
              to="/dashboard/profil"
              className="p-4 rounded-2xl bg-white hover:bg-sky-50/40 border border-slate-200 hover:border-sky-300 shadow-xs transition-all group flex flex-col justify-between space-y-3 col-span-2 sm:col-span-1"
            >
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 border border-sky-100 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <ShieldCheck size={20} />
                </div>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                  4 Pilar
                </span>
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-xs">Profil & Keamanan Akun</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">Skor Data & Ganti Sandi</p>
              </div>
            </Link>
          </div>
        </div>

        {/* KLUSTER B: PERLINDUNGAN SOSIAL & PEMBERDAYAAN EKONOMI */}
        <div className="space-y-2.5 pt-1">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-sky-600"></span>
              <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Bantuan Sosial & Ekonomi Warga
              </h2>
            </div>
            <span className="text-[11px] text-slate-500 font-medium">DTKS Kemensos & UMKM Kelurahan</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Bansos & Tiket QR */}
            <Link
              to="/dashboard/bansos"
              className="p-4 rounded-2xl bg-white hover:bg-sky-50/40 border border-slate-200 hover:border-sky-300 shadow-xs transition-all group flex flex-col justify-between space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 border border-sky-100 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <Gift size={20} />
                </div>
                {myTickets.length > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 animate-pulse">
                    Tiket QR Siap
                  </span>
                )}
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-xs">Bantuan Sosial & Tiket QR</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">Jadwal Penyaluran & Kuota</p>
              </div>
            </Link>

            {/* Desil Kesejahteraan DTSEN */}
            <Link
              to="/dashboard/desil"
              className="p-4 rounded-2xl bg-white hover:bg-sky-50/40 border border-slate-200 hover:border-sky-300 shadow-xs transition-all group flex flex-col justify-between space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 border border-sky-100 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <Layers size={20} />
                </div>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
                  DTSEN
                </span>
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-xs">Desil Kesejahteraan DTSEN</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">Status Desil 1–10 & Cek Bansos</p>
              </div>
            </Link>

            {/* Daftarkan Usaha Warga (DIRECT ACTION KE FORM) */}
            <Link
              to="/dashboard/daya-dukung?tab=ekonomi&action=daftar-usaha"
              className="p-4 rounded-2xl bg-white hover:bg-sky-50/40 border border-slate-200 hover:border-sky-300 shadow-xs transition-all group flex flex-col justify-between space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 border border-sky-100 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <Store size={20} />
                </div>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                  Daftar Langsung
                </span>
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-xs">Daftarkan Usaha Warga</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">Buka Form Registrasi UMKM/Toko</p>
              </div>
            </Link>
          </div>
        </div>

        {/* KLUSTER C: LINGKUNGAN, KEUANGAN & ASPIRASI */}
        <div className="space-y-2.5 pt-1">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-sky-600"></span>
              <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Lingkungan, Keuangan & Aspirasi RT/RW
              </h2>
            </div>
            <span className="text-[11px] text-slate-500 font-medium">Transparansi Wilayah & Pajak</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {/* Tagihan PBB */}
            <Link
              to="/dashboard/pbb"
              className="p-4 rounded-2xl bg-white hover:bg-sky-50/40 border border-slate-200 hover:border-sky-300 shadow-xs transition-all group flex flex-col justify-between space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 border border-sky-100 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <FileText size={20} />
                </div>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                  Bapenda
                </span>
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-xs">Informasi Tagihan PBB</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">Cek NOP & Status Pajak</p>
              </div>
            </Link>

            {/* Kas & Iuran RT */}
            <Link
              to="/dashboard/keuangan"
              className="p-4 rounded-2xl bg-white hover:bg-sky-50/40 border border-slate-200 hover:border-sky-300 shadow-xs transition-all group flex flex-col justify-between space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 border border-sky-100 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <Coins size={20} />
                </div>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                  iuranStatus.isPaid ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-rose-50 text-rose-800 border-rose-200'
                }`}>
                  {iuranStatus.label}
                </span>
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-xs">Kas & Iuran Warga</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">Transparansi Lingkungan</p>
              </div>
            </Link>

            {/* Rumah Sewa & Kontrakan */}
            <Link
              to="/dashboard/kontrakan"
              className="p-4 rounded-2xl bg-white hover:bg-sky-50/40 border border-slate-200 hover:border-sky-300 shadow-xs transition-all group flex flex-col justify-between space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 border border-sky-100 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <KeyRound size={20} />
                </div>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
                  Hunian
                </span>
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-xs">Rumah Sewa & Kost</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">Lapor Hunian Sementara</p>
              </div>
            </Link>

            {/* Lapor Pengaduan */}
            <Link
              to="/dashboard/pengaduan"
              className="p-4 rounded-2xl bg-white hover:bg-sky-50/40 border border-slate-200 hover:border-sky-300 shadow-xs transition-all group flex flex-col justify-between space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 border border-sky-100 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <MessageSquareWarning size={20} />
                </div>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                  Aspirasi
                </span>
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-xs">Lapor Pengaduan</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">Aspirasi & Keluhan RT</p>
              </div>
            </Link>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 5. MONITORING TERPADU BUKU KIA BALITA & POSYANDU LANSIA KELUARGA          */}
      {/* ========================================================================= */}
      <div id="section-kesehatan-keluarga" className="p-6 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-pink-100 text-pink-800 mb-1">
              <HeartPulse size={12} />
              <span>Jaring Perlindungan Kesehatan Keluarga Terpadu</span>
            </div>
            <h2 className="text-base font-extrabold text-slate-900">
              Buku KIA Balita & Pemantauan Kesehatan Lansia
            </h2>
            <p className="text-xs text-slate-500">
              Rekam medis tumbuh kembang balita (KMS) & skrining berkala lansia di Posyandu Melati RW {user?.rw || '001'}.
            </p>
          </div>

          {/* Switcher Tab */}
          <div className="flex items-center bg-slate-100 p-1 rounded-xl">
            <button
              onClick={() => setHealthActiveTab('balita')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 ${
                healthActiveTab === 'balita'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Baby size={14} />
              <span>Buku KIA Balita ({familyBalita.length})</span>
            </button>
            <button
              onClick={() => setHealthActiveTab('lansia')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 ${
                healthActiveTab === 'lansia'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <HeartPulse size={14} />
              <span>Posyandu Lansia ({familyLansia.length})</span>
            </button>
          </div>
        </div>

        {/* JADWAL PEMERIKSAAN RUTIN TERDEKAT (KADER TO WARGA NOTIFICATION) */}
        {upcomingJadwal.length > 0 && (
          <div className="p-4 rounded-2xl bg-gradient-to-r from-sky-50 via-white to-emerald-50 border border-sky-200 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="p-1.5 bg-sky-600 text-white rounded-xl shadow-xs">
                  <Calendar size={16} />
                </span>
                <div>
                  <h3 className="text-xs sm:text-sm font-extrabold text-slate-900">
                    Jadwal Pemeriksaan Rutin Posyandu Wilayah RW {user?.rw || '001'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Diterbitkan oleh Kader Posyandu untuk balita dan lansia di lingkungan Anda
                  </p>
                </div>
              </div>

              <Link
                to="/dashboard/posyandu"
                className="hidden sm:inline-flex items-center gap-1 text-xs font-bold text-sky-700 hover:text-sky-800"
              >
                <span>Lihat Selengkapnya</span>
                <ChevronRight size={14} />
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {upcomingJadwal.slice(0, 2).map((jdw) => (
                <div
                  key={jdw.id}
                  className="bg-white p-3.5 rounded-xl border border-sky-100 shadow-xs flex flex-col justify-between gap-2.5"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-sky-100 text-sky-800">
                        {jdw.kategori}
                      </span>
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                        {jdw.status}
                      </span>
                    </div>

                    <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                      {jdw.nama_posyandu} · {jdw.agenda_kegiatan || 'Pemeriksaan Rutin'}
                    </h4>

                    <div className="text-[11px] text-slate-600 space-y-0.5 pt-1">
                      <div className="flex items-center gap-1.5 font-medium">
                        <Clock size={12} className="text-sky-600 shrink-0" />
                        <span>
                          {new Date(jdw.tanggal_pelaksanaan).toLocaleDateString('id-ID', {
                            weekday: 'long',
                            day: 'numeric',
                            month: 'long',
                            year: 'numeric'
                          })} · {jdw.jam_mulai || '08:00'} - {jdw.jam_selesai || '11:30'} WIB
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <MapPin size={12} className="text-sky-600 shrink-0" />
                        <span>{jdw.lokasi || 'Balai Posyandu RW'} (RT {jdw.rt || 'Semua RT'})</span>
                      </div>
                    </div>
                  </div>

                  {jdw.catatan_khusus && (
                    <p className="text-[10px] bg-amber-50 text-amber-900 p-2 rounded-lg border border-amber-200">
                      💡 <strong>Pesan Kader:</strong> {jdw.catatan_khusus}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Content Tab KIA Balita */}
        {healthActiveTab === 'balita' && (
          <div>
            {familyBalita.length > 0 ? (
              <div className="space-y-4">
                {familyBalita.map((balita, bIdx) => (
                  <KartuKIADigital key={bIdx} data={balita} />
                ))}
              </div>
            ) : (
              <div className="p-8 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center space-y-2.5">
                <div className="w-12 h-12 rounded-full bg-pink-100 text-pink-700 mx-auto flex items-center justify-center">
                  <Baby size={24} />
                </div>
                <h4 className="text-sm font-bold text-slate-800">Belum Ada Balita Terdaftar pada KK Ini</h4>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Jika keluarga Anda memiliki balita (usia 0–5 tahun), daftarkan penimbangan berkala ke Posyandu binaan RW {user?.rw || '001'} untuk pemantauan tumbuh kembang dan penerimaan vitamin/imunisasi.
                </p>
              </div>
            )}
          </div>
        )}

        {/* Content Tab Lansia */}
        {healthActiveTab === 'lansia' && (
          <div>
            {familyLansia.length > 0 ? (
              <div className="space-y-4">
                {familyLansia.map((lansia, lIdx) => (
                  <KartuLansiaDigital key={lIdx} data={lansia} />
                ))}
              </div>
            ) : (
              <div className="p-8 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center space-y-2.5">
                <div className="w-12 h-12 rounded-full bg-indigo-100 text-indigo-700 mx-auto flex items-center justify-center">
                  <HeartPulse size={24} />
                </div>
                <h4 className="text-sm font-bold text-slate-800">Belum Ada Lansia Terdaftar pada KK Ini</h4>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Pemeriksaan tekanan darah, gula darah sewaktu, dan skor kemandirian lansia (usia 60+ tahun) diselenggarakan secara berkala oleh Kader Posyandu Terintegrasi RW {user?.rw || '001'}.
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}


