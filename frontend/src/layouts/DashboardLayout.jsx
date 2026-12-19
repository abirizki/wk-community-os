import { useState, useEffect } from 'react';
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { api } from '../utils/api';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Home,
  FileText,
  FileCheck,
  HeartPulse,
  MessageSquareWarning,
  LogOut,
  Menu,
  X,
  User,
  Users,
  ShieldCheck,
  Bell,
  Sparkles,
  UserCheck,
  Gift,
  Award,
  Building2,
  Landmark,
  MessageSquare,
  BookOpen,
  Wallet,
  Baby,
  Database,
  Layers,
  KeyRound,
  Store,
  BarChart3,
  TrendingUp,
  Eye,
  RotateCcw,
  Network,
} from 'lucide-react';
import OfflineIndicator from '../components/OfflineIndicator';
import PWAInstallPrompt from '../components/PWAInstallPrompt';
import ForceChangePasswordModal from '../components/ForceChangePasswordModal';
import KanayaAIAssistant from '../components/KanayaAIAssistant';
import PersonaSwitcher from '../components/PersonaSwitcher';

export default function DashboardLayout() {
  const { user, logout, selectProfile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // In-App Notification State
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifDropdownOpen, setNotifDropdownOpen] = useState(false);

  // Family Switcher Modal State
  const [familyModalOpen, setFamilyModalOpen] = useState(false);

  // Global Sticky Tenant Inspector Banner State (SuperAdmin)
  const [inspectedTenant, setInspectedTenant] = useState(null);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const normalizedRole = user?.role === 'admin' ? 'admin_kelurahan' : (user?.role || 'warga');
  const isSuperadmin = normalizedRole === 'superadmin';
  const isWalikota = normalizedRole === 'walikota';
  const isCamat = normalizedRole === 'camat';
  const isLurah = normalizedRole === 'lurah';
  const isAdminKelurahan = ['admin_kelurahan', 'admin'].includes(normalizedRole);
  const isRW = ['ketua_rw', 'admin_rw'].includes(normalizedRole);
  const isRT = normalizedRole === 'ketua_rt';
  const isPosyandu = normalizedRole === 'kader_posyandu';
  const isWarga = ['warga'].includes(normalizedRole) || (!isSuperadmin && !isWalikota && !isCamat && !isLurah && !isAdminKelurahan && !isRW && !isRT && !isPosyandu);

  // Penentuan Menu Sidebar Berdasarkan Role & Kategori Tematik
  const getNavGroups = () => {
    if (isSuperadmin) {
      return [
        {
          category: 'Panel Kontrol SuperAdmin',
          items: [
            { name: 'Control Panel & Live Ops', path: '/dashboard', icon: <BarChart3 size={19} /> },
            { name: 'Tenant & Wilayah Registry', path: '/dashboard/command-center', icon: <Landmark size={19} /> },
          ]
        },
        {
          category: 'Manajemen Platform',
          items: [
            { name: 'Platform IAM & Otoritas', path: '/dashboard/users', icon: <ShieldCheck size={19} /> },
            { name: 'Gerbang Pesan WhatsApp', path: '/dashboard/whatsapp', icon: <MessageSquare size={19} /> },
            { name: 'Integrasi IKD · SADA · SIKS-NG', path: '/dashboard/integrasi', icon: <Network size={19} /> },
          ]
        }
      ];
    }

    if (isWalikota) {
      return [
        {
          category: 'Eksekutif Kota',
          items: [
            { name: 'Dashboard Walikota', path: '/dashboard', icon: <Home size={19} /> },
            { name: 'Command Center Kota', path: '/dashboard/command-center', icon: <Landmark size={19} /> }
          ]
        },
        {
          category: 'Kesehatan & Pembangunan',
          items: [
            { name: 'Monitoring Zero Stunting', path: '/dashboard/posyandu', icon: <HeartPulse size={19} /> },
            { name: 'Neraca PBB & Daya Dukung', path: '/dashboard/daya-dukung', icon: <Building2 size={19} /> },
            { name: 'Integrasi IKD · SADA · SIKS-NG', path: '/dashboard/integrasi', icon: <Network size={19} /> }
          ]
        },
        {
          category: 'Panduan',
          items: [
            { name: 'Panduan Eksekutif Kota', path: '/dashboard/panduan', icon: <BookOpen size={19} /> }
          ]
        }
      ];
    }

    if (isCamat) {
      return [
        {
          category: 'Pemerintahan Kecamatan',
          items: [
            { name: 'Dashboard Camat', path: '/dashboard', icon: <Home size={19} /> },
            { name: 'Command Center Wilayah', path: '/dashboard/command-center', icon: <Landmark size={19} /> },
            { name: 'Monitoring Pelayanan Surat', path: '/dashboard/dokumen', icon: <FileCheck size={19} /> }
          ]
        },
        {
          category: 'Bansos & Wilayah',
          items: [
            { name: 'Rekapitulasi Bansos Wilayah', path: '/dashboard/bansos', icon: <Gift size={19} /> },
            { name: 'Peta Fasilitas & Daya Dukung', path: '/dashboard/daya-dukung', icon: <Building2 size={19} /> },
            { name: 'Kematangan Data & SLA', path: '/dashboard/data-maturity', icon: <Award size={19} /> },
            { name: 'Integrasi IKD · SADA · SIKS-NG', path: '/dashboard/integrasi', icon: <Network size={19} /> }
          ]
        },
        {
          category: 'Panduan',
          items: [
            { name: 'Panduan Pembinaan Wilayah', path: '/dashboard/panduan', icon: <BookOpen size={19} /> }
          ]
        }
      ];
    }

    if (isLurah) {
      return [
        {
          category: 'Eksekutif Kelurahan',
          items: [
            { name: 'Ringkasan Eksekutif', path: '/dashboard', icon: <Home size={19} /> },
            { name: 'Pengesahan Surat (TTE / QR)', path: '/dashboard/dokumen', icon: <FileCheck size={19} /> }
          ]
        },
        {
          category: 'Kesejahteraan Sosial',
          items: [
            { name: 'Penetapan Definitif Bansos', path: '/dashboard/bansos', icon: <Gift size={19} /> },
            { name: 'Pengesahan Desil & DTKS', path: '/dashboard/desil', icon: <Layers size={19} /> }
          ]
        },
        {
          category: 'Data Visual & Daya Dukung',
          items: [
            { name: 'Dashboard Analitik Lengkap', path: '/dashboard/analitik', icon: <BarChart3 size={19} /> },
            { name: 'Daya Dukung Pendidikan & Faskes', path: '/dashboard/daya-dukung', icon: <Building2 size={19} /> },
            { name: 'Monitoring Stunting Wilayah', path: '/dashboard/posyandu', icon: <HeartPulse size={19} /> },
            { name: 'Evaluasi Aduan Warga', path: '/dashboard/pengaduan', icon: <MessageSquareWarning size={19} /> },
            { name: 'Audit Kematangan Data', path: '/dashboard/data-maturity', icon: <Award size={19} /> },
            { name: 'Integrasi IKD · SADA · SIKS-NG', path: '/dashboard/integrasi', icon: <Network size={19} /> }
          ]
        },
        {
          category: 'Panduan',
          items: [
            { name: 'Panduan SOP Kelurahan', path: '/dashboard/panduan', icon: <BookOpen size={19} /> }
          ]
        }
      ];
    }

    if (isAdminKelurahan) {
      return [
        {
          category: 'Pelayanan Operasional',
          items: [
            { name: 'Beranda Operasional', path: '/dashboard', icon: <Home size={19} /> },
            { name: 'Verifikasi Pelayanan Surat', path: '/dashboard/dokumen', icon: <FileCheck size={19} /> }
          ]
        },
        {
          category: 'Data Visual & Analitik',
          items: [
            { name: 'Pusat Analitik & Demografi', path: '/dashboard/analitik', icon: <BarChart3 size={19} /> },
            { name: 'Daya Dukung & Fasilitas Wilayah', path: '/dashboard/daya-dukung', icon: <Building2 size={19} /> }
          ]
        },
        {
          category: 'Kesejahteraan & Pajak',
          items: [
            { name: 'Verifikasi Desil & DTKS', path: '/dashboard/desil', icon: <Layers size={19} /> },
            { name: 'Kliring Bansos & Tiket QR', path: '/dashboard/bansos', icon: <Gift size={19} /> },
            { name: 'Rekonsiliasi & Upload PBB', path: '/dashboard/pbb', icon: <FileText size={19} /> }
          ]
        },
        {
          category: 'Manajemen Wilayah',
          items: [
            { name: 'Kelola Pengguna & Wilayah', path: '/dashboard/users', icon: <ShieldCheck size={19} /> },
            { name: 'Kematangan Data & Wilayah', path: '/dashboard/data-maturity', icon: <Award size={19} /> },
            { name: 'Gerbang Pesan WhatsApp', path: '/dashboard/whatsapp', icon: <MessageSquare size={19} /> },
            { name: 'Integrasi IKD · SADA · SIKS-NG', path: '/dashboard/integrasi', icon: <Network size={19} /> }
          ]
        },
        {
          category: 'Panduan',
          items: [
            { name: 'Panduan SOP Operasional', path: '/dashboard/panduan', icon: <BookOpen size={19} /> }
          ]
        }
      ];
    }

    if (isRW) {
      return [
        {
          category: 'Pelayanan RW',
          items: [
            { name: 'Meja Kerja RW', path: '/dashboard', icon: <Home size={19} /> },
            { name: 'Pengantar Surat Mandiri', path: '/dashboard/dokumen', icon: <FileCheck size={19} /> }
          ]
        },
        {
          category: 'Bansos & Desil RW',
          items: [
            { name: 'Bantuan Sosial RW', path: '/dashboard/bansos', icon: <Gift size={19} /> },
            { name: 'Verifikasi Desil RW', path: '/dashboard/desil', icon: <Layers size={19} /> }
          ]
        },
        {
          category: 'Keuangan & Lingkungan',
          items: [
            { name: 'Kas & Keuangan RW', path: '/dashboard/keuangan', icon: <Wallet size={19} /> },
            { name: 'Rumah Sewa & Kontrakan', path: '/dashboard/kontrakan', icon: <KeyRound size={19} /> },
            { name: 'Aduan Lingkungan RW', path: '/dashboard/pengaduan', icon: <MessageSquareWarning size={19} /> },
            { name: 'Kematangan Data RW', path: '/dashboard/data-maturity', icon: <Award size={19} /> }
          ]
        },
        {
          category: 'Panduan',
          items: [
            { name: 'Panduan SOP RW', path: '/dashboard/panduan', icon: <BookOpen size={19} /> }
          ]
        }
      ];
    }

    if (isRT) {
      return [
        {
          category: 'Pelayanan RT',
          items: [
            { name: 'Meja Kerja RT', path: '/dashboard', icon: <Home size={19} /> },
            { name: 'Pengantar Surat Mandiri', path: '/dashboard/dokumen', icon: <FileCheck size={19} /> }
          ]
        },
        {
          category: 'Bansos & Desil RT',
          items: [
            { name: 'Bantuan Sosial RT', path: '/dashboard/bansos', icon: <Gift size={19} /> },
            { name: 'Ground Check Desil RT', path: '/dashboard/desil', icon: <Layers size={19} /> }
          ]
        },
        {
          category: 'Keuangan & Lingkungan',
          items: [
            { name: 'Kas & Iuran Warga', path: '/dashboard/keuangan', icon: <Wallet size={19} /> },
            { name: 'Rumah Sewa & Kontrakan', path: '/dashboard/kontrakan', icon: <KeyRound size={19} /> },
            { name: 'Aduan Lingkungan RT', path: '/dashboard/pengaduan', icon: <MessageSquareWarning size={19} /> },
            { name: 'Pemeriksa Data Warga', path: '/dashboard/data-maturity', icon: <Award size={19} /> }
          ]
        },
        {
          category: 'Panduan',
          items: [
            { name: 'Panduan SOP RT', path: '/dashboard/panduan', icon: <BookOpen size={19} /> }
          ]
        }
      ];
    }

    if (isPosyandu) {
      return [
        {
          category: 'Layanan Posyandu',
          items: [
            { name: 'Beranda Posyandu', path: '/dashboard', icon: <Home size={19} /> },
            { name: 'Buku KIA Balita', path: '/dashboard?tab=balita', icon: <Baby size={19} /> },
            { name: 'Kesehatan Lansia', path: '/dashboard?tab=lansia', icon: <HeartPulse size={19} /> },
            { name: 'Riwayat & Rekap', path: '/dashboard?tab=riwayat', icon: <FileText size={19} /> },
            { name: 'Antrean Offline', path: '/dashboard?tab=offline', icon: <Database size={19} /> }
          ]
        },
        {
          category: 'Administrasi & Direktori',
          items: [
            { name: 'Kartu Keluarga Digital', path: '/dashboard/kk', icon: <Users size={19} /> },
            { name: 'Pengajuan Surat Mandiri', path: '/dashboard/dokumen', icon: <FileCheck size={19} /> },
            { name: 'Direktori Kader & Faskes', path: '/dashboard/aparatur', icon: <UserCheck size={19} /> }
          ]
        }
      ];
    }

    // Default: Warga Masyarakat (Terstruktur Rapi Berdasarkan Kategori Tematik)
    return [
      {
        category: 'Utama',
        items: [
          { name: 'Beranda Mandiri', path: '/dashboard', icon: <Home size={19} /> },
          { name: 'Profil & Keamanan Sandi', path: '/dashboard/profil', icon: <ShieldCheck size={19} /> }
        ]
      },
      {
        category: 'Administrasi & Surat',
        items: [
          { name: 'Kartu Keluarga Digital', path: '/dashboard/kk', icon: <Users size={19} /> },
          { name: 'Pengajuan Surat Mandiri', path: '/dashboard/dokumen', icon: <FileCheck size={19} /> }
        ]
      },
      {
        category: 'Bansos & Ekonomi',
        items: [
          { name: 'Bantuan Sosial & Tiket', path: '/dashboard/bansos', icon: <Gift size={19} /> },
          { name: 'Desil Kesejahteraan DTSEN', path: '/dashboard/desil', icon: <Layers size={19} /> },
          { name: 'Daftar Usaha & UMKM', path: '/dashboard/daya-dukung?tab=ekonomi', icon: <Store size={19} /> }
        ]
      },
      {
        category: 'Kesehatan & Lingkungan',
        items: [
          { name: 'Buku KIA & Posyandu', path: '/dashboard/posyandu', icon: <HeartPulse size={19} /> },
          { name: 'Rumah Sewa & Kontrakan', path: '/dashboard/kontrakan', icon: <KeyRound size={19} /> },
          { name: 'Kas & Iuran Warga', path: '/dashboard/keuangan', icon: <Wallet size={19} /> },
          { name: 'Informasi Tagihan PBB', path: '/dashboard/pbb', icon: <FileText size={19} /> },
          { name: 'Lapor Pengaduan RT/RW', path: '/dashboard/pengaduan', icon: <MessageSquareWarning size={19} /> }
        ]
      },
      {
        category: 'Bantuan',
        items: [
          { name: 'Panduan Layanan Warga', path: '/dashboard/panduan', icon: <BookOpen size={19} /> }
        ]
      }
    ];
  };

  const navGroups = getNavGroups();
  const navItems = navGroups.flatMap(g => g.items);

  // Bottom navigation khusus mobile per role (Mobile-First)
  const getMobileBottomNav = () => {
    if (isSuperadmin) {
      return [
        { name: 'Control', path: '/dashboard', icon: <BarChart3 size={18} /> },
        { name: 'Tenant', path: '/dashboard/command-center', icon: <Landmark size={18} /> },
        { name: 'IAM', path: '/dashboard/users', icon: <ShieldCheck size={18} /> },
        { name: 'WA Hub', path: '/dashboard/whatsapp', icon: <MessageSquare size={18} /> },
      ];
    }
    if (isWarga) {
      return [
        { name: 'Beranda', path: '/dashboard', icon: <Home size={18} /> },
        { name: 'KK Digital', path: '/dashboard/kk', icon: <Users size={18} /> },
        { name: 'Surat', path: '/dashboard/dokumen', icon: <FileCheck size={18} /> },
        { name: 'Bansos', path: '/dashboard/bansos', icon: <Gift size={18} /> },
        { name: 'Profil', path: '/dashboard/profil', icon: <ShieldCheck size={18} /> },
      ];
    }
    if (isRT) {
      return [
        { name: 'Beranda', path: '/dashboard', icon: <Home size={18} /> },
        { name: 'Surat', path: '/dashboard/dokumen', icon: <FileCheck size={18} /> },
        { name: 'Bansos', path: '/dashboard/bansos', icon: <Gift size={18} /> },
        { name: 'Kas RT', path: '/dashboard/keuangan', icon: <Wallet size={18} /> },
        { name: 'SOP', path: '/dashboard/panduan', icon: <BookOpen size={18} /> },
      ];
    }
    if (isRW) {
      return [
        { name: 'Beranda', path: '/dashboard', icon: <Home size={18} /> },
        { name: 'Surat', path: '/dashboard/dokumen', icon: <FileCheck size={18} /> },
        { name: 'Bansos', path: '/dashboard/bansos', icon: <Gift size={18} /> },
        { name: 'Kas RW', path: '/dashboard/keuangan', icon: <Wallet size={18} /> },
        { name: 'SOP', path: '/dashboard/panduan', icon: <BookOpen size={18} /> },
      ];
    }
    if (isPosyandu) {
      return [
        { name: 'Beranda', path: '/dashboard', icon: <Home size={18} /> },
        { name: 'Surat', path: '/dashboard/dokumen', icon: <FileCheck size={18} /> },
        { name: 'Balita', path: '/dashboard?tab=balita', icon: <Baby size={18} /> },
        { name: 'Lansia', path: '/dashboard?tab=lansia', icon: <HeartPulse size={18} /> },
        { name: 'Riwayat', path: '/dashboard?tab=riwayat', icon: <FileText size={18} /> },
        { name: 'Profil', path: '/dashboard/profil', icon: <User size={18} /> },
      ];
    }
    // Mobile bottom bar untuk Aparatur/Eksekutif saat buka di Smartphone
    return [
      { name: 'Beranda', path: '/dashboard', icon: <Home size={18} /> },
      { name: 'Surat', path: '/dashboard/dokumen', icon: <FileCheck size={18} /> },
      { name: 'Bansos', path: '/dashboard/bansos', icon: <Gift size={18} /> },
      { name: 'SOP', path: '/dashboard/panduan', icon: <BookOpen size={18} /> },
    ];
  };

  const mobileBottomNav = getMobileBottomNav();

  const fetchNotifications = async () => {
    try {
      const [listRes, countRes] = await Promise.allSettled([
        api.get('/notifikasi/me'),
        api.get('/notifikasi/unread-count')
      ]);

      if (listRes.status === 'fulfilled' && listRes.value?.data) {
        setNotifications(listRes.value.data);
      }
      if (countRes.status === 'fulfilled' && countRes.value?.data) {
        setUnreadCount(countRes.value.data.unread || 0);
      }
    } catch (e) {
      console.warn('Gagal memuat notifikasi:', e.message);
    }
  };

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 30000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (user?.needs_profile_selection && user?.family_members?.length > 1) {
      setFamilyModalOpen(true);
    }
  }, [user?.needs_profile_selection]);

  // Sinkronisasi Global Sticky Tenant Inspector Banner untuk SuperAdmin
  useEffect(() => {
    if (!isSuperadmin) return;
    const fetchActiveTenant = async () => {
      try {
        const res = await api.get('/wilayah/active-tenant');
        if (res?.is_explicit && res?.active_tenant) {
          setInspectedTenant(res.active_tenant);
        } else {
          setInspectedTenant(null);
        }
      } catch (_e) {
        // ignore
      }
    };
    fetchActiveTenant();
    const handler = () => fetchActiveTenant();
    window.addEventListener('bw:tenant-changed', handler);
    return () => window.removeEventListener('bw:tenant-changed', handler);
  }, [isSuperadmin]);

  const handleExitTenantInspector = async () => {
    try {
      await api.post('/wilayah/switch-tenant', { kode_kelurahan: null });
      setInspectedTenant(null);
      window.dispatchEvent(new CustomEvent('bw:tenant-changed'));
    } catch (_e) {
      // ignore
    }
  };

  const markAllRead = async () => {
    try {
      await api.patch('/notifikasi/mark-all-read');
      setUnreadCount(0);
      setNotifications(prev => prev.map(n => ({ ...n, dibaca: 1 })));
    } catch (e) {
      console.error(e);
    }
  };

  const getRoleBadge = (role) => {
    switch (role) {
      case 'superadmin':
        return 'Administrator Sistem';
      case 'walikota':
        return 'Pimpinan Kota';
      case 'camat':
        return 'Pimpinan Kecamatan';
      case 'admin_kelurahan':
      case 'admin':
        return 'Admin Kelurahan';
      case 'lurah':
        return user?.kelurahan ? `Lurah ${user.kelurahan}` : 'Lurah';
      case 'ketua_rw':
      case 'admin_rw':
        return 'Ketua RW';
      case 'ketua_rt':
        return 'Ketua RT';
      case 'kader_posyandu':
        return 'Kader Posyandu';
      case 'warga':
      default:
        return 'Warga Masyarakat';
    }
  };

  const displayName = user?.active_nama || user?.nama || user?.username || 'Pengguna';
  const activeHubungan = user?.active_hubungan || getRoleBadge(user?.role);

  const isCurrentActive = (itemPath) => {
    const currentUrl = location.pathname + (location.search || '');
    if (itemPath === '/dashboard') {
      return location.pathname === '/dashboard' && (!location.search || location.search === '' || location.search === '?tab=dashboard');
    }
    if (itemPath.includes('?')) {
      const [path, query] = itemPath.split('?');
      return location.pathname === path && location.search.includes(query);
    }
    return location.pathname === itemPath;
  };

  return (
    <div className="flex h-screen bg-background font-sans overflow-hidden">
      {/* Sidebar Desktop (Dioptimalkan Lebar & Elegan untuk Executive & Admin) */}
      <aside className="hidden lg:flex flex-col w-64 bg-surface-container-lowest border-r border-outline-variant flex-shrink-0 z-30 shadow-sm">
        <div className="p-4 border-b border-outline-variant">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-600 text-white flex items-center justify-center p-1 shadow-sm flex-shrink-0">
              <img src="/icon-bumi-warga.png" alt="BW" className="w-full h-full object-contain rounded-lg" onError={(e) => { e.target.style.display = 'none'; }} />
              <span className="font-bold text-xs hidden only:block">BW</span>
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-on-surface leading-tight">Bumi Warga</h2>
              <span className="inline-block text-[10px] font-semibold text-sky-800 bg-sky-50 px-2 py-0.5 rounded-md border border-sky-200 mt-0.5">
                {getRoleBadge(user?.role)}
              </span>
            </div>
          </div>
        </div>

        {/* Menu Navigasi Berdasarkan Role & Kategori Tematik */}
        <nav className="flex-1 p-3 space-y-3.5 overflow-y-auto">
          {navGroups.map((group, gIdx) => (
            <div key={group.category || gIdx} className="space-y-1">
              {group.category && (
                <div className="text-[10px] font-extrabold text-on-surface-variant/60 uppercase tracking-wider px-3 pt-1 pb-1 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-primary/40"></span>
                  <span>{group.category}</span>
                </div>
              )}
              {group.items.map((item) => {
                const active = isCurrentActive(item.path);
                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    className={`flex items-center gap-3 px-3 py-2 rounded-lg text-xs transition-all ${
                      active
                        ? 'bg-primary text-on-primary font-bold shadow-xs'
                        : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface font-medium'
                    }`}
                  >
                    {item.icon}
                    <span className="truncate">{item.name}</span>
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>

        {/* User Card & Family Profile Switcher */}
        <div className="p-4 border-t border-outline-variant bg-surface-container-low/40">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-9 h-9 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-xs border border-primary/20">
              <User size={18} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-on-surface truncate">
                {displayName}
              </p>
              <p className="text-[10px] text-on-surface-variant truncate">
                {activeHubungan} · {user?.rt ? `RT ${user.rt}/RW ${user.rw}` : 'Bumi Warga'}
              </p>
            </div>
          </div>

          <button
            onClick={() => navigate('/dashboard/profil')}
            className="w-full mb-2 flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-surface-container hover:bg-surface-container-high text-on-surface transition-colors border border-outline-variant"
          >
            <User size={13} className="text-sky-700" />
            <span>Profil & Riwayat Layanan</span>
          </button>

          {user?.family_members && user.family_members.length > 1 && (
            <button
              onClick={() => setFamilyModalOpen(true)}
              className="w-full mb-2 flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-sky-50 text-sky-800 hover:bg-sky-100 transition-colors border border-sky-200"
            >
              <Sparkles size={13} />
              <span>Ganti Persona Anggota</span>
            </button>
          )}

          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-error hover:bg-error-container transition-colors border border-error/20"
          >
            <LogOut size={15} />
            Keluar
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 pb-16 lg:pb-0">
        {/* Top Header */}
        <header className="flex items-center justify-between px-4 lg:px-8 py-3 bg-surface-container-lowest border-b border-outline-variant shadow-sm z-20">
          <div className="flex items-center gap-3 lg:hidden">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="p-1.5 rounded-lg text-on-surface hover:bg-surface-container"
              aria-label="Buka Menu"
            >
              <Menu size={22} />
            </button>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-sky-600 text-white flex items-center justify-center p-1 shadow-sm flex-shrink-0">
                <img src="/icon-bumi-warga.png" alt="BW" className="w-full h-full object-contain rounded-md" onError={(e) => { e.target.style.display = 'none'; }} />
                <span className="font-bold text-xs hidden only:block">BW</span>
              </div>
              <div className="flex items-center">
                <span className="text-sm font-extrabold text-on-surface block leading-none">Bumi Warga</span>
              </div>
            </div>
          </div>

          <div className="hidden lg:flex items-center gap-3">
            <p className="text-xs text-on-surface-variant font-medium">
              Bumi Warga · Dikembangkan oleh <strong className="text-sky-700 font-semibold">Jabar Pintar Digital</strong>
            </p>
            {user?.active_nama && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-sky-50 text-sky-800 border border-sky-200">
                <UserCheck size={12} /> {user.active_nama} ({user.active_hubungan || 'Pengguna'})
              </span>
            )}
          </div>

          {/* Top Right Actions & Persona Switcher */}
          <div className="flex items-center gap-2">
            <PersonaSwitcher />

            <div className="relative">
              <button
                onClick={() => {
                  setNotifDropdownOpen(!notifDropdownOpen);
                  if (!notifDropdownOpen && unreadCount > 0) markAllRead();
                }}
                className="relative p-2 rounded-lg text-on-surface-variant hover:bg-surface-container transition-colors"
                aria-label="Pemberitahuan"
              >
                <Bell size={18} />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 w-4 h-4 bg-error text-white text-[10px] font-bold rounded-full flex items-center justify-center animate-pulse">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {/* Notification Dropdown */}
              <AnimatePresence>
                {notifDropdownOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 10, scale: 0.95 }}
                    className="absolute right-0 mt-2 w-80 bg-surface-container-lowest border border-outline-variant rounded-xl shadow-elevated overflow-hidden z-50"
                  >
                    <div className="p-3 border-b border-outline-variant flex items-center justify-between">
                      <h4 className="text-xs font-bold text-on-surface">Pemberitahuan Layanan</h4>
                      {unreadCount > 0 && (
                        <button onClick={markAllRead} className="text-[10px] text-primary hover:underline font-medium">
                          Tandai Dibaca
                        </button>
                      )}
                    </div>
                    <div className="max-h-64 overflow-y-auto divide-y divide-outline-variant">
                      {notifications.length === 0 ? (
                        <p className="p-4 text-center text-xs text-on-surface-variant">Tidak ada pemberitahuan baru.</p>
                      ) : (
                        notifications.map((n) => (
                          <div key={n.id} className={`p-3 text-xs ${!n.dibaca ? 'bg-primary/5 font-semibold' : ''}`}>
                            <p className="text-on-surface font-medium">{n.judul}</p>
                            <p className="text-[11px] text-on-surface-variant mt-0.5">{n.pesan}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Profile Avatar Pill Button */}
            <button
              onClick={() => navigate('/dashboard/profil')}
              className="flex items-center gap-2 p-1 pl-1.5 pr-2.5 rounded-xl bg-surface-container hover:bg-surface-container-high border border-outline-variant transition-colors"
              title="Profil & Riwayat Layanan Saya"
            >
              <div className="w-6 h-6 rounded-lg bg-sky-600 text-white flex items-center justify-center text-[10px] font-bold">
                {displayName.charAt(0).toUpperCase()}
              </div>
              <span className="hidden sm:inline text-xs font-semibold text-on-surface truncate max-w-[110px]">
                {displayName}
              </span>
            </button>
          </div>
        </header>

        {/* Mobile Slide-Out Navigation Drawer */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setMobileMenuOpen(false)}
                className="fixed inset-0 bg-slate-900/60 z-40 lg:hidden"
              />
              <motion.aside
                initial={{ x: '-100%' }}
                animate={{ x: 0 }}
                exit={{ x: '-100%' }}
                transition={{ type: 'tween', duration: 0.25 }}
                className="fixed top-0 bottom-0 left-0 w-72 bg-surface-container-lowest z-50 flex flex-col lg:hidden shadow-elevated"
              >
                <div className="p-4 border-b border-outline-variant flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-sky-600 text-white flex items-center justify-center p-0.5 shadow-sm flex-shrink-0">
                      <img src="/icon-bumi-warga.png" alt="BW" className="w-full h-full object-contain rounded-md" onError={(e) => { e.target.style.display = 'none'; }} />
                      <span className="font-bold text-xs hidden only:block">BW</span>
                    </div>
                    <div>
                      <h2 className="text-sm font-extrabold text-on-surface leading-none">Bumi Warga</h2>
                      <span className="text-[10px] text-sky-700 font-semibold">{getRoleBadge(user?.role)}</span>
                    </div>
                  </div>
                  <button onClick={() => setMobileMenuOpen(false)} className="p-1 rounded-md text-on-surface-variant hover:bg-surface-container">
                    <X size={20} />
                  </button>
                </div>

                {/* Menu Navigasi Drawer Mobile Berdasarkan Kategori Tematik */}
                <nav className="flex-1 p-3 space-y-3.5 overflow-y-auto">
                  {navGroups.map((group, gIdx) => (
                    <div key={group.category || gIdx} className="space-y-1">
                      {group.category && (
                        <div className="text-[10px] font-extrabold text-on-surface-variant/60 uppercase tracking-wider px-3 pt-1 pb-1 flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-primary/40"></span>
                          <span>{group.category}</span>
                        </div>
                      )}
                      {group.items.map((item) => {
                        const active = isCurrentActive(item.path);
                        return (
                          <NavLink
                            key={item.path}
                            to={item.path}
                            onClick={() => setMobileMenuOpen(false)}
                            className={`flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                              active
                                ? 'bg-primary text-on-primary font-bold'
                                : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                            }`}
                          >
                            {item.icon}
                            <span>{item.name}</span>
                          </NavLink>
                        );
                      })}
                    </div>
                  ))}
                </nav>

                <div className="p-4 border-t border-outline-variant space-y-2 bg-surface-container-low/50">
                  <button
                    onClick={() => { setMobileMenuOpen(false); navigate('/dashboard/profil'); }}
                    className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-surface-container text-on-surface border border-outline-variant hover:bg-surface-container-high transition-colors"
                  >
                    <User size={14} className="text-sky-700" /> Profil & Riwayat Layanan
                  </button>

                  {user?.family_members && user.family_members.length > 1 && (
                    <button
                      onClick={() => { setMobileMenuOpen(false); setFamilyModalOpen(true); }}
                      className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-sky-50 text-sky-800 border border-sky-200"
                    >
                      <Sparkles size={14} /> Ganti Persona Anggota
                    </button>
                  )}
                  <button
                    onClick={handleLogout}
                    className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-error hover:bg-error-container transition-colors border border-error/20"
                  >
                    <LogOut size={16} /> Keluar Akun
                  </button>
                </div>
              </motion.aside>
            </>
          )}
        </AnimatePresence>

        {/* Offline & Sync Indicator Banner */}
        <OfflineIndicator />

        {/* Global Sticky Tenant Inspector Banner (SuperAdmin) */}
        {isSuperadmin && inspectedTenant && (
          <div className="bg-indigo-600 text-white px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs shadow-sm z-20">
            <div className="flex items-center gap-2">
              <Eye size={14} className="shrink-0" />
              <span>
                Mode Inspeksi Tenant: <strong>Kelurahan {inspectedTenant.nama_kelurahan}</strong> (Kec. {inspectedTenant.nama_kecamatan} • {inspectedTenant.kode_kelurahan})
              </span>
            </div>
            <button
              onClick={handleExitTenantInspector}
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-white/15 hover:bg-white/25 text-white font-semibold cursor-pointer transition"
            >
              <RotateCcw size={12} /> Keluar Mode Inspeksi
            </button>
          </div>
        )}

        {/* Main Content Outlet */}
        <main className={`flex-1 ${isSuperadmin ? 'p-3 sm:p-4 lg:p-5 pb-24 lg:pb-5' : 'p-3.5 sm:p-4 lg:p-8 pb-28 lg:pb-8'} overflow-y-auto`}>
          <Outlet />
        </main>

        {/* Bottom Navigation Bar Khusus Mobile-First (Warga & RT/RW) */}
        {mobileBottomNav && (
          <nav className="lg:hidden fixed bottom-0 left-0 right-0 h-16 bg-surface-container-lowest border-t border-outline-variant flex items-center justify-around z-30 shadow-lg px-2 pb-safe">
            {mobileBottomNav.map((item) => {
              const active = isCurrentActive(item.path);
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  className={`flex flex-col items-center justify-center flex-1 min-h-[48px] min-w-[44px] py-1 text-[10px] font-semibold transition-transform active:scale-95 ${
                    active ? 'text-primary font-bold' : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <div className={`p-1.5 rounded-lg transition-colors ${active ? 'bg-primary/10 text-primary' : ''}`}>
                    {item.icon}
                  </div>
                  <span className="truncate mt-0.5">{item.name}</span>
                </NavLink>
              );
            })}
          </nav>
        )}
      </div>

      {/* Family Member Profile Switcher Modal */}
      <AnimatePresence>
        {familyModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-surface-container-lowest rounded-2xl border border-outline-variant shadow-elevated w-full max-w-md overflow-hidden"
            >
              <div className="p-5 border-b border-outline-variant flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold">
                    <Users size={18} />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-on-surface">Pilih Persona Anggota Keluarga</h3>
                    <p className="text-[11px] text-on-surface-variant">
                      Surat & pelayanan akan diproses atas nama yang Anda pilih.
                    </p>
                  </div>
                </div>
                <button 
                  onClick={() => setFamilyModalOpen(false)}
                  className="p-1 rounded-md text-on-surface-variant hover:bg-surface-container"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="p-4 space-y-2 max-h-72 overflow-y-auto">
                {user?.family_members?.map((member) => {
                  const isSelected = (user?.active_nik || user?.username) === member.nik;
                  return (
                    <div
                      key={member.nik}
                      onClick={async () => {
                        await selectProfile(member.nik);
                        setFamilyModalOpen(false);
                      }}
                      className={`p-3 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${
                        isSelected 
                          ? 'border-primary bg-primary/5 ring-1 ring-primary' 
                          : 'border-outline-variant hover:bg-surface-container'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs ${
                          isSelected ? 'bg-primary text-on-primary' : 'bg-surface-container text-on-surface'
                        }`}>
                          {member.nama.charAt(0)}
                        </div>
                        <div>
                          <p className="text-xs font-bold text-on-surface">{member.nama}</p>
                          <p className="text-[11px] text-on-surface-variant">
                            {member.status_hubungan_keluarga} · NIK: {member.nik}
                          </p>
                        </div>
                      </div>

                      {isSelected ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary text-on-primary flex items-center gap-1">
                          <UserCheck size={12} /> Aktif
                        </span>
                      ) : (
                        <span className="text-xs font-semibold text-primary">Pilih</span>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="p-4 bg-slate-50 border-t border-outline-variant text-center">
                <NavLink
                  to="/dashboard/kk"
                  onClick={() => setFamilyModalOpen(false)}
                  className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
                >
                  Buka Dokumen Lengkap Kartu Keluarga Digital &rarr;
                </NavLink>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* PWA App Install Invitation Prompt */}
      <PWAInstallPrompt />

      {/* Force Change Password on First Login (BSSN Security Policy) */}
      <ForceChangePasswordModal />

      {/* Kanaya AI Floating Assistant (Interactive Super App Presence) */}
      <KanayaAIAssistant user={user} />
    </div>
  );
}


