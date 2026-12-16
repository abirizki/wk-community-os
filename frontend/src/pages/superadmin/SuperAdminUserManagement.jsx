import { useState, useEffect, useMemo, useCallback } from 'react';
import { api } from '../../utils/api';
import {
  ShieldCheck, Users, UserPlus, Building2, Search, RefreshCw, KeyRound,
  LogOut, Edit3, Trash2, CheckCircle2, XCircle, Copy, Check, Sparkles,
  ChevronLeft, ChevronRight, Lock, Unlock, AlertTriangle, X
} from 'lucide-react';

const ROLE_META = {
  superadmin: { label: 'SuperAdmin', cls: 'bg-slate-900 text-white' },
  walikota: { label: 'Walikota', cls: 'bg-purple-100 text-purple-800' },
  camat: { label: 'Camat', cls: 'bg-indigo-100 text-indigo-800' },
  lurah: { label: 'Lurah', cls: 'bg-blue-100 text-blue-800' },
  admin_kelurahan: { label: 'Admin Kelurahan', cls: 'bg-sky-100 text-sky-800' },
  admin: { label: 'Admin Kelurahan', cls: 'bg-sky-100 text-sky-800' },
  staf_kelurahan: { label: 'Staf Kelurahan', cls: 'bg-cyan-100 text-cyan-800' },
  ketua_rw: { label: 'Ketua RW', cls: 'bg-emerald-100 text-emerald-800' },
  admin_rw: { label: 'Admin RW', cls: 'bg-emerald-100 text-emerald-800' },
  ketua_rt: { label: 'Ketua RT', cls: 'bg-teal-100 text-teal-800' },
  kader_posyandu: { label: 'Kader Posyandu', cls: 'bg-rose-100 text-rose-800' },
  warga: { label: 'Warga', cls: 'bg-slate-100 text-slate-700' }
};

const ALL_CREATABLE_ROLES = [
  'admin_kelurahan', 'lurah', 'camat', 'walikota', 'staf_kelurahan',
  'ketua_rw', 'admin_rw', 'ketua_rt', 'kader_posyandu', 'warga'
];

const IDENTITY_HINT = (role) => {
  if (['walikota', 'camat', 'lurah', 'admin_kelurahan', 'staf_kelurahan'].includes(role)) {
    return { label: 'NIP (18 digit) / Username', placeholder: 'Contoh: 197805122005011004 atau admin.cikole', hint: 'Standar ASN/Pejabat: NIP 18 digit (tetap mendukung username legacy).' };
  }
  if (['ketua_rw', 'admin_rw', 'ketua_rt', 'kader_posyandu'].includes(role)) {
    return { label: 'No. KK (16 digit) / Username', placeholder: 'Contoh: 3272031204090001', hint: 'Standar RT/RW & Kader Posyandu: No. KK 16 digit agar unik lintas kelurahan.' };
  }
  return { label: 'NIK (16 digit) / Username', placeholder: 'Contoh: 3272031508900002', hint: 'Standar Warga: NIK 16 digit.' };
};

const CATEGORY_TABS = [
  { id: 'all', label: 'Semua' },
  { id: 'aparatur', label: 'Aparatur & Pejabat' },
  { id: 'rtrw', label: 'RT / RW' },
  { id: 'posyandu', label: 'Kader Posyandu' },
  { id: 'warga', label: 'Warga' }
];

function generateLocalPassword(seed = 'BW') {
  const clean = String(seed || 'BW').replace(/[^a-zA-Z0-9]/g, '').slice(0, 6) || 'BW';
  const num = Math.floor(1000 + Math.random() * 9000);
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz';
  const s = letters[Math.floor(Math.random() * letters.length)] + letters[Math.floor(Math.random() * letters.length)];
  return `${clean}@${num}${s}!`;
}

export default function SuperAdminUserManagement() {
  const [users, setUsers] = useState([]);
  const [kecamatanList, setKecamatanList] = useState([]);
  const [kelurahanList, setKelurahanList] = useState([]);
  const [onlineUserIds, setOnlineUserIds] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState(null); // { type: 'success'|'error', text }

  // Multi-Tenant & Table Filters
  const [activeTab, setActiveTab] = useState('all');
  const [selectedKec, setSelectedKec] = useState('ALL');
  const [selectedKel, setSelectedKel] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 15;

  // Modals
  const [bootstrapModalOpen, setBootstrapModalOpen] = useState(false);
  const [bootstrapForm, setBootstrapForm] = useState({ kode_kecamatan: '', kode_kelurahan: '', nama: '', username: '', password: '', jabatan: '' });
  const [credentialReveal, setCredentialReveal] = useState(null); // { title, username, password, kelurahan }
  const [copiedField, setCopiedField] = useState('');

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    role: 'admin_kelurahan', username: '', password: '', nama: '',
    kode_kecamatan: '32.72.03', kode_kelurahan: '32.72.03.1004',
    rw: '', rt: '', nama_posyandu: '', jabatan: '', nomor_sk: ''
  });

  const [editUser, setEditUser] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const showToast = (type, text) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 5000);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [uRes, kecRes, kelRes, ovRes] = await Promise.allSettled([
        api.get('/users'),
        api.get('/wilayah/kecamatan'),
        api.get('/wilayah/kelurahan'),
        api.get('/superadmin/overview')
      ]);
      if (uRes.status === 'fulfilled') setUsers(uRes.value?.data || []);
      if (kecRes.status === 'fulfilled') setKecamatanList(kecRes.value?.data?.data || kecRes.value?.data || []);
      if (kelRes.status === 'fulfilled') setKelurahanList(kelRes.value?.data?.data || kelRes.value?.data || []);
      if (ovRes.status === 'fulfilled') {
        const onl = ovRes.value?.data?.onlineUsers?.users || ovRes.value?.data?.data?.onlineUsers?.users || [];
        setOnlineUserIds(new Set(onl.map(x => String(x.userId || x.username))));
      }
    } catch (err) {
      showToast('error', err.message || 'Gagal memuat data IAM.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const kelurahanByKode = useMemo(() => {
    const map = new Map();
    for (const k of kelurahanList) map.set(String(k.kode_kelurahan), k);
    return map;
  }, [kelurahanList]);

  const filteredKelurahanOptions = useMemo(() => {
    if (selectedKec === 'ALL') return kelurahanList;
    return kelurahanList.filter(k => String(k.kode_kecamatan) === String(selectedKec));
  }, [kelurahanList, selectedKec]);

  // Filtered users
  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter(u => {
      if (activeTab === 'aparatur' && !['superadmin', 'walikota', 'camat', 'lurah', 'admin_kelurahan', 'admin', 'staf_kelurahan'].includes(u.role)) return false;
      if (activeTab === 'rtrw' && !['ketua_rw', 'admin_rw', 'ketua_rt'].includes(u.role)) return false;
      if (activeTab === 'posyandu' && u.role !== 'kader_posyandu') return false;
      if (activeTab === 'warga' && u.role !== 'warga') return false;

      if (selectedKec !== 'ALL' && String(u.kode_kecamatan || '') !== String(selectedKec)) return false;
      if (selectedKel !== 'ALL' && String(u.kode_kelurahan || '') !== String(selectedKel)) return false;
      if (statusFilter && u.status !== statusFilter) return false;

      if (q) {
        const hay = `${u.nama || ''} ${u.username || ''} ${u.jabatan || ''} ${u.nama_kelurahan || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [users, activeTab, selectedKec, selectedKel, statusFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedUsers = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredUsers.slice(start, start + pageSize);
  }, [filteredUsers, safePage]);

  useEffect(() => { setPage(1); }, [activeTab, selectedKec, selectedKel, statusFilter, search]);

  const stats = useMemo(() => ({
    total: users.length,
    active: users.filter(u => u.status === 'active').length,
    aparatur: users.filter(u => ['superadmin', 'walikota', 'camat', 'lurah', 'admin_kelurahan', 'admin', 'staf_kelurahan'].includes(u.role)).length,
    rtrw: users.filter(u => ['ketua_rw', 'admin_rw', 'ketua_rt', 'kader_posyandu'].includes(u.role)).length,
    online: onlineUserIds.size
  }), [users, onlineUserIds]);

  const copyText = (key, value) => {
    navigator.clipboard?.writeText(value);
    setCopiedField(key);
    setTimeout(() => setCopiedField(''), 1800);
  };

  // 1-Click Bootstrap Admin Kelurahan
  const handleBootstrapSubmit = async (e) => {
    e.preventDefault();
    if (!bootstrapForm.kode_kelurahan) return showToast('error', 'Pilih kelurahan terlebih dahulu.');
    setSubmitting(true);
    try {
      const res = await api.post(`/superadmin/tenants/${bootstrapForm.kode_kelurahan}/bootstrap-admin`, {
        nama: bootstrapForm.nama,
        username: bootstrapForm.username,
        password: bootstrapForm.password,
        jabatan: bootstrapForm.jabatan
      });
      const payload = res.data || res;
      const d = payload.data || payload;
      setBootstrapModalOpen(false);
      setCredentialReveal({
        title: `Akun Bootstrap Admin — Kel. ${d.kelurahan?.nama_kelurahan || ''}`,
        username: d.user?.username,
        password: d.temporaryPassword,
        kelurahan: `${d.kelurahan?.nama_kelurahan || ''} (${d.kelurahan?.kode_kelurahan || ''})`
      });
      showToast('success', payload.message || 'Bootstrap Admin Kelurahan berhasil dibuat.');
      loadData();
    } catch (err) {
      showToast('error', err.response?.data?.message || err.message || 'Gagal membuat Bootstrap Admin.');
    } finally {
      setSubmitting(false);
    }
  };

  // Create regular user
  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await api.post('/users', createForm);
      setCreateModalOpen(false);
      setCredentialReveal({
        title: `Akun Baru — ${createForm.nama}`,
        username: createForm.username,
        password: createForm.password,
        kelurahan: kelurahanByKode.get(createForm.kode_kelurahan)?.nama_kelurahan || createForm.kode_kelurahan
      });
      showToast('success', res.message || 'Pengguna berhasil didaftarkan.');
      loadData();
    } catch (err) {
      showToast('error', err.response?.data?.message || err.message || 'Gagal membuat pengguna.');
    } finally {
      setSubmitting(false);
    }
  };

  // Edit user
  const openEdit = (u) => {
    setEditUser(u);
    setEditForm({
      nama: u.nama || '',
      username: u.username || '',
      role: u.role === 'admin' ? 'admin_kelurahan' : u.role,
      status: u.status || 'active',
      kode_kecamatan: u.kode_kecamatan || '32.72.03',
      kode_kelurahan: u.kode_kelurahan || '32.72.03.1004',
      rw: u.rw || '',
      rt: u.rt || '',
      nama_posyandu: u.nama_posyandu || '',
      jabatan: u.jabatan || '',
      nomor_sk: u.nomor_sk || ''
    });
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.put(`/users/${editUser.id}`, editForm);
      setEditUser(null);
      showToast('success', `Data '${editForm.nama}' berhasil diperbarui.`);
      loadData();
    } catch (err) {
      showToast('error', err.response?.data?.message || err.message || 'Gagal memperbarui pengguna.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (u) => {
    const nextStatus = u.status === 'active' ? 'suspended' : 'active';
    try {
      await api.patch(`/users/${u.id}/status`, { status: nextStatus });
      showToast('success', `Status '${u.username}' diubah menjadi ${nextStatus}.`);
      loadData();
    } catch (err) {
      showToast('error', err.response?.data?.message || err.message);
    }
  };

  const handleRevokeSession = async (u) => {
    try {
      const res = await api.post(`/superadmin/users/${u.id}/revoke-session`);
      showToast('success', res.message || `Sesi '${u.username}' diputus.`);
      loadData();
    } catch (err) {
      showToast('error', err.response?.data?.message || err.message);
    }
  };

  const handleInstantResetPassword = async (u) => {
    if (!window.confirm(`Reset password otomatis & putus sesi aktif untuk '${u.nama}' (${u.username})?`)) return;
    try {
      const res = await api.post(`/superadmin/users/${u.id}/generate-reset-password`, {});
      const d = res.data || res;
      setCredentialReveal({
        title: `Password Sementara Baru — ${u.nama}`,
        username: d.username || u.username,
        password: d.temporaryPassword,
        kelurahan: u.nama_kelurahan || u.kode_kelurahan || 'Global'
      });
      showToast('success', `Password '${u.username}' direset & ${d.revokedCount || 0} sesi diputus.`);
    } catch (err) {
      showToast('error', err.response?.data?.message || err.message);
    }
  };

  const handleDelete = async (u) => {
    if (!window.confirm(`Hapus permanen akun '${u.nama}' (${u.username})?`)) return;
    try {
      await api.delete(`/users/${u.id}`);
      showToast('success', `Akun '${u.username}' berhasil dihapus.`);
      loadData();
    } catch (err) {
      showToast('error', err.response?.data?.message || err.message);
    }
  };

  const idHint = IDENTITY_HINT(createForm.role);

  return (
    <div className="space-y-3">
      {/* Compact Header Bar */}
      <div className="bg-slate-900 text-white rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300">
            <ShieldCheck size={19} />
          </div>
          <div>
            <h1 className="text-base font-bold leading-tight">Platform Identity &amp; Access Management (IAM)</h1>
            <p className="text-[11px] text-slate-400">Kontrol akun lintas kelurahan • Standar NIP / No. KK / NIK • Force Logout &amp; Bootstrap Admin</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              const firstKel = kelurahanList[0];
              setBootstrapForm({
                kode_kecamatan: firstKel?.kode_kecamatan || '32.72.03',
                kode_kelurahan: firstKel?.kode_kelurahan || '32.72.03.1001',
                nama: '',
                username: '',
                password: '',
                jabatan: ''
              });
              setBootstrapModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold transition cursor-pointer"
          >
            <Sparkles size={14} /> Bootstrap Admin Kelurahan
          </button>
          <button
            onClick={() => {
              setCreateForm({
                role: 'admin_kelurahan',
                username: '',
                password: generateLocalPassword('BW'),
                nama: '',
                kode_kecamatan: selectedKec !== 'ALL' ? selectedKec : '32.72.03',
                kode_kelurahan: selectedKel !== 'ALL' ? selectedKel : '32.72.03.1004',
                rw: '', rt: '', nama_posyandu: '', jabatan: '', nomor_sk: ''
              });
              setCreateModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition cursor-pointer"
          >
            <UserPlus size={14} /> Tambah Pengguna
          </button>
          <button
            onClick={loadData}
            className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer"
            title="Refresh"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div className={`px-3.5 py-2 rounded-xl text-xs font-medium flex items-center justify-between border ${
          feedback.type === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'
        }`}>
          <span className="flex items-center gap-2">
            {feedback.type === 'success' ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
            {feedback.text}
          </span>
          <button onClick={() => setFeedback(null)} className="opacity-70 hover:opacity-100 cursor-pointer"><X size={14} /></button>
        </div>
      )}

      {/* Compact 4-Card KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-medium text-slate-500">Total Akun Platform</p>
            <p className="text-xl font-bold text-slate-900">{stats.total}</p>
          </div>
          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">{stats.active} Aktif</span>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-medium text-slate-500">Aparatur &amp; Pejabat</p>
            <p className="text-xl font-bold text-indigo-700">{stats.aparatur}</p>
          </div>
          <Building2 size={18} className="text-indigo-400" />
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-medium text-slate-500">RT / RW &amp; Kader</p>
            <p className="text-xl font-bold text-teal-700">{stats.rtrw}</p>
          </div>
          <Users size={18} className="text-teal-400" />
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-medium text-slate-500">Sesi Online Saat Ini</p>
            <p className="text-xl font-bold text-emerald-600">{stats.online}</p>
          </div>
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
        </div>
      </div>

      {/* Filter & Multi-Tenant Control Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3 space-y-2.5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1">
            {CATEGORY_TABS.map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  activeTab === tab.id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedKec}
              onChange={(e) => { setSelectedKec(e.target.value); setSelectedKel('ALL'); }}
              className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 text-slate-700 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option value="ALL">Semua Kecamatan</option>
              {kecamatanList.map(k => (
                <option key={k.kode_kecamatan} value={k.kode_kecamatan}>Kec. {k.nama_kecamatan}</option>
              ))}
            </select>
            <select
              value={selectedKel}
              onChange={(e) => setSelectedKel(e.target.value)}
              className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 text-slate-700 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option value="ALL">Semua Kelurahan ({filteredKelurahanOptions.length})</option>
              {filteredKelurahanOptions.map(k => (
                <option key={k.kode_kelurahan} value={k.kode_kelurahan}>Kel. {k.nama_kelurahan}</option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 text-slate-700"
            >
              <option value="">Semua Status</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
              <option value="inactive">Inactive</option>
            </select>
            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama / NIP / KK / username..."
                className="text-xs pl-8 pr-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 w-52 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          </div>
        </div>

        {/* Compact Paginated IAM Table */}
        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-500 uppercase text-[10px] tracking-wider border-b border-slate-200">
                <th className="py-2 px-3">Pengguna &amp; Identitas</th>
                <th className="py-2 px-3">Role</th>
                <th className="py-2 px-3">Wilayah / Tenant</th>
                <th className="py-2 px-3">Status</th>
                <th className="py-2 px-3 text-right">Kontrol Otoritas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={5} className="py-8 text-center text-slate-400">Memuat data pengguna...</td></tr>
              ) : pagedUsers.length === 0 ? (
                <tr><td colSpan={5} className="py-8 text-center text-slate-400">Tidak ada pengguna sesuai filter.</td></tr>
              ) : pagedUsers.map(u => {
                const rm = ROLE_META[u.role] || { label: u.role, cls: 'bg-slate-100 text-slate-700' };
                const kelInfo = u.nama_kelurahan || kelurahanByKode.get(String(u.kode_kelurahan || ''))?.nama_kelurahan || (u.role === 'superadmin' ? 'Platform Global' : 'Kebonjati');
                const isOnline = onlineUserIds.has(String(u.id)) || onlineUserIds.has(String(u.username));
                return (
                  <tr key={u.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-2 px-3">
                      <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                        {u.nama}
                        {isOnline && <span className="w-2 h-2 rounded-full bg-emerald-500" title="Sedang Online" />}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500">{u.username}</div>
                    </td>
                    <td className="py-2 px-3">
                      <span className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-semibold ${rm.cls}`}>
                        {rm.label}
                      </span>
                      {u.jabatan && <div className="text-[10px] text-slate-400 mt-0.5 truncate max-w-[160px]">{u.jabatan}</div>}
                    </td>
                    <td className="py-2 px-3">
                      <div className="font-medium text-slate-700">{kelInfo}</div>
                      {(u.rw || u.rt) && (
                        <div className="text-[10px] text-slate-400">
                          {u.rw ? `RW ${u.rw}` : ''}{u.rt ? ` / RT ${u.rt}` : ''}
                        </div>
                      )}
                    </td>
                    <td className="py-2 px-3">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        u.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                      }`}>
                        {u.status === 'active' ? <CheckCircle2 size={10} /> : <XCircle size={10} />}
                        {u.status}
                      </span>
                    </td>
                    <td className="py-2 px-3">
                      <div className="flex items-center justify-end gap-1">
                        <button onClick={() => openEdit(u)} title="Edit Pengguna & Wilayah" className="p-1.5 rounded-lg hover:bg-indigo-50 text-slate-600 hover:text-indigo-700 cursor-pointer"><Edit3 size={14} /></button>
                        <button onClick={() => handleInstantResetPassword(u)} title="Reset Password Otomatis" className="p-1.5 rounded-lg hover:bg-amber-50 text-slate-600 hover:text-amber-700 cursor-pointer"><KeyRound size={14} /></button>
                        <button onClick={() => handleRevokeSession(u)} title="Force Logout (Putus Sesi)" className="p-1.5 rounded-lg hover:bg-orange-50 text-slate-600 hover:text-orange-700 cursor-pointer"><LogOut size={14} /></button>
                        {u.role !== 'superadmin' && (
                          <>
                            <button onClick={() => handleToggleStatus(u)} title={u.status === 'active' ? 'Suspend Akun' : 'Aktifkan Akun'} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer">
                              {u.status === 'active' ? <Lock size={14} /> : <Unlock size={14} />}
                            </button>
                            <button onClick={() => handleDelete(u)} title="Hapus Akun" className="p-1.5 rounded-lg hover:bg-rose-50 text-slate-500 hover:text-rose-700 cursor-pointer"><Trash2 size={14} /></button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
          <span>Menampilkan <strong>{pagedUsers.length}</strong> dari <strong>{filteredUsers.length}</strong> akun (Halaman {safePage} / {totalPages})</span>
          <div className="flex items-center gap-1">
            <button
              disabled={safePage <= 1}
              onClick={() => setPage(p => Math.max(1, p - 1))}
              className="px-2 py-1 rounded-lg border border-slate-200 disabled:opacity-40 hover:bg-slate-100 cursor-pointer flex items-center gap-1"
            >
              <ChevronLeft size={13} /> Prev
            </button>
            <button
              disabled={safePage >= totalPages}
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              className="px-2 py-1 rounded-lg border border-slate-200 disabled:opacity-40 hover:bg-slate-100 cursor-pointer flex items-center gap-1"
            >
              Next <ChevronRight size={13} />
            </button>
          </div>
        </div>
      </div>

      {/* Modal 1: Bootstrap Admin Kelurahan */}
      {bootstrapModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2"><Sparkles size={16} className="text-emerald-600" /> Bootstrap 1 Admin Kelurahan Baru</h2>
              <button onClick={() => setBootstrapModalOpen(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer"><X size={16} /></button>
            </div>
            <p className="text-[11px] text-slate-500">SuperAdmin cukup membuat 1 akun Admin Kelurahan. Selanjutnya Admin Kelurahan akan melengkapi profil &amp; membuat akun staf/RT/RW secara mandiri saat onboarding.</p>
            <form onSubmit={handleBootstrapSubmit} className="space-y-2.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Pilih Kelurahan Target</label>
                <select
                  required
                  value={bootstrapForm.kode_kelurahan}
                  onChange={(e) => {
                    const k = kelurahanByKode.get(e.target.value);
                    const slug = (k?.nama_kelurahan || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
                    setBootstrapForm(f => ({
                      ...f,
                      kode_kelurahan: e.target.value,
                      kode_kecamatan: k?.kode_kecamatan || '',
                      username: slug ? `admin.${slug}` : '',
                      nama: k ? `Admin Kelurahan ${k.nama_kelurahan}` : ''
                    }));
                  }}
                  className="w-full border border-slate-200 rounded-lg px-2.5 py-2"
                >
                  <option value="">-- Pilih Kelurahan --</option>
                  {kelurahanList.map(k => (
                    <option key={k.kode_kelurahan} value={k.kode_kelurahan}>
                      Kel. {k.nama_kelurahan} (Kec. {k.nama_kecamatan}) — {k.kode_kelurahan}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">NIP (18 digit) atau Username Admin</label>
                <input type="text" required value={bootstrapForm.username} onChange={e => setBootstrapForm(f => ({ ...f, username: e.target.value }))} placeholder="Kosongkan untuk auto: admin.<kelurahan>" className="w-full border border-slate-200 rounded-lg px-2.5 py-2 font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nama Pengelola / Admin Kelurahan</label>
                <input type="text" required value={bootstrapForm.nama} onChange={e => setBootstrapForm(f => ({ ...f, nama: e.target.value }))} placeholder="Contoh: Admin Kelurahan Cikole" className="w-full border border-slate-200 rounded-lg px-2.5 py-2" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Password Sementara (Opsional — Auto-Generate jika kosong)</label>
                <input type="text" value={bootstrapForm.password} onChange={e => setBootstrapForm(f => ({ ...f, password: e.target.value }))} placeholder="Biarkan kosong untuk generate otomatis aman" className="w-full border border-slate-200 rounded-lg px-2.5 py-2 font-mono" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setBootstrapModalOpen(false)} className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 cursor-pointer">Batal</button>
                <button type="submit" disabled={submitting} className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer">
                  {submitting ? 'Membuat...' : 'Generate Admin Kelurahan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Create User (Smart Identity) */}
      {createModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-2xl space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Tambah Pengguna Multi-Kelurahan</h2>
              <button onClick={() => setCreateModalOpen(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer"><X size={16} /></button>
            </div>
            <form onSubmit={handleCreateSubmit} className="space-y-2.5 text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Role / Otoritas</label>
                  <select value={createForm.role} onChange={e => setCreateForm(f => ({ ...f, role: e.target.value }))} className="w-full border border-slate-200 rounded-lg px-2.5 py-2">
                    {ALL_CREATABLE_ROLES.map(r => <option key={r} value={r}>{ROLE_META[r]?.label || r}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Kelurahan / Tenant</label>
                  <select
                    value={createForm.kode_kelurahan}
                    onChange={e => {
                      const k = kelurahanByKode.get(e.target.value);
                      setCreateForm(f => ({ ...f, kode_kelurahan: e.target.value, kode_kecamatan: k?.kode_kecamatan || f.kode_kecamatan }));
                    }}
                    className="w-full border border-slate-200 rounded-lg px-2.5 py-2"
                  >
                    {kelurahanList.map(k => <option key={k.kode_kelurahan} value={k.kode_kelurahan}>Kel. {k.nama_kelurahan} ({k.nama_kecamatan})</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{idHint.label}</label>
                <input type="text" required value={createForm.username} onChange={e => setCreateForm(f => ({ ...f, username: e.target.value }))} placeholder={idHint.placeholder} className="w-full border border-slate-200 rounded-lg px-2.5 py-2 font-mono" />
                <p className="text-[10px] text-slate-400 mt-0.5">{idHint.hint}</p>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Nama Lengkap</label>
                  <input type="text" required value={createForm.nama} onChange={e => setCreateForm(f => ({ ...f, nama: e.target.value }))} className="w-full border border-slate-200 rounded-lg px-2.5 py-2" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Password Sementara</label>
                  <div className="flex gap-1">
                    <input type="text" required minLength={6} value={createForm.password} onChange={e => setCreateForm(f => ({ ...f, password: e.target.value }))} className="w-full border border-slate-200 rounded-lg px-2.5 py-2 font-mono" />
                    <button type="button" onClick={() => setCreateForm(f => ({ ...f, password: generateLocalPassword(f.nama || 'BW') }))} className="px-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer" title="Auto-Generate">Auto</button>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">RW (opsional)</label>
                  <input type="text" value={createForm.rw} onChange={e => setCreateForm(f => ({ ...f, rw: e.target.value }))} placeholder="001" className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">RT (opsional)</label>
                  <input type="text" value={createForm.rt} onChange={e => setCreateForm(f => ({ ...f, rt: e.target.value }))} placeholder="001" className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Jabatan</label>
                  <input type="text" value={createForm.jabatan} onChange={e => setCreateForm(f => ({ ...f, jabatan: e.target.value }))} placeholder="Jabatan" className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5" />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setCreateModalOpen(false)} className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 cursor-pointer">Batal</button>
                <button type="submit" disabled={submitting} className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer">
                  {submitting ? 'Menyimpan...' : 'Simpan Pengguna'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 3: Edit User */}
      {editUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-2xl space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Edit Pengguna: {editUser.username}</h2>
              <button onClick={() => setEditUser(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer"><X size={16} /></button>
            </div>
            <form onSubmit={handleEditSubmit} className="space-y-2.5 text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Nama Lengkap</label>
                  <input type="text" required value={editForm.nama} onChange={e => setEditForm(f => ({ ...f, nama: e.target.value }))} className="w-full border border-slate-200 rounded-lg px-2.5 py-2" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Identitas / Username</label>
                  <input type="text" required value={editForm.username} onChange={e => setEditForm(f => ({ ...f, username: e.target.value }))} className="w-full border border-slate-200 rounded-lg px-2.5 py-2 font-mono" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Role</label>
                  <select value={editForm.role} onChange={e => setEditForm(f => ({ ...f, role: e.target.value }))} className="w-full border border-slate-200 rounded-lg px-2.5 py-2">
                    <option value="superadmin">SuperAdmin</option>
                    {ALL_CREATABLE_ROLES.map(r => <option key={r} value={r}>{ROLE_META[r]?.label || r}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Kelurahan / Tenant</label>
                  <select
                    value={editForm.kode_kelurahan}
                    onChange={e => {
                      const k = kelurahanByKode.get(e.target.value);
                      setEditForm(f => ({ ...f, kode_kelurahan: e.target.value, kode_kecamatan: k?.kode_kecamatan || f.kode_kecamatan }));
                    }}
                    className="w-full border border-slate-200 rounded-lg px-2.5 py-2"
                  >
                    {kelurahanList.map(k => <option key={k.kode_kelurahan} value={k.kode_kelurahan}>Kel. {k.nama_kelurahan} ({k.nama_kecamatan})</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">RW</label>
                  <input type="text" value={editForm.rw} onChange={e => setEditForm(f => ({ ...f, rw: e.target.value }))} className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">RT</label>
                  <input type="text" value={editForm.rt} onChange={e => setEditForm(f => ({ ...f, rt: e.target.value }))} className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Status</label>
                  <select value={editForm.status} onChange={e => setEditForm(f => ({ ...f, status: e.target.value }))} className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5">
                    <option value="active">Active</option>
                    <option value="suspended">Suspended</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditUser(null)} className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 cursor-pointer">Batal</button>
                <button type="submit" disabled={submitting} className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer">
                  {submitting ? 'Menyimpan...' : 'Simpan Perubahan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 4: One-Time Credential Reveal */}
      {credentialReveal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-3 border-2 border-emerald-500">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-emerald-800 flex items-center gap-2"><CheckCircle2 size={17} /> {credentialReveal.title}</h2>
              <button onClick={() => setCredentialReveal(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer"><X size={16} /></button>
            </div>
            <p className="text-[11px] text-slate-600">Salin kredensial sementara ini sekarang dan serahkan ke pengelola kelurahan. Password tidak ditampilkan ulang setelah dialog ditutup.</p>
            <div className="bg-slate-900 text-slate-100 rounded-xl p-3 space-y-2 font-mono text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Wilayah:</span>
                <span>{credentialReveal.kelurahan}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Username:</span>
                <button onClick={() => copyText('u', credentialReveal.username)} className="flex items-center gap-1.5 text-emerald-300 hover:underline cursor-pointer">
                  {credentialReveal.username} {copiedField === 'u' ? <Check size={13} /> : <Copy size={13} />}
                </button>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Password:</span>
                <button onClick={() => copyText('p', credentialReveal.password)} className="flex items-center gap-1.5 text-amber-300 hover:underline cursor-pointer">
                  {credentialReveal.password} {copiedField === 'p' ? <Check size={13} /> : <Copy size={13} />}
                </button>
              </div>
            </div>
            <div className="flex justify-between items-center pt-1">
              <button
                onClick={() => copyText('all', `BumiWarga Kredensial (${credentialReveal.kelurahan})\nUsername: ${credentialReveal.username}\nPassword: ${credentialReveal.password}`)}
                className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                {copiedField === 'all' ? <Check size={13} /> : <Copy size={13} />} Salin Semua
              </button>
              <button onClick={() => setCredentialReveal(null)} className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer">Selesai</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
