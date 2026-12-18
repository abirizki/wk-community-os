import { useState, useEffect, useMemo, useCallback } from 'react';
import { api } from '../../utils/api';
import {
  Landmark, Search, RefreshCw, Sparkles, Wrench, Eye, Edit3, CheckCircle2,
  AlertTriangle, X, Copy, Check, ChevronLeft, ChevronRight, Users, FileText,
  Radio, RotateCcw, Building2, FlaskConical, Trash2, DatabaseZap
} from 'lucide-react';

const STATUS_BADGE = {
  LIVE: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  ONBOARDING: 'bg-sky-100 text-sky-800 border-sky-200',
  BELUM_AKTIF: 'bg-slate-100 text-slate-600 border-slate-200'
};

export default function SuperAdminTenantRegistry() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState(null);

  // Filters & Pagination
  const [selectedKec, setSelectedKec] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  // Modals
  const [editTenant, setEditTenant] = useState(null);
  const [editForm, setEditForm] = useState({ nama_lurah: '', jumlah_rw: '', jumlah_rt: '', kontak_kelurahan: '' });
  const [bootstrapTenant, setBootstrapTenant] = useState(null);
  const [bootstrapForm, setBootstrapForm] = useState({ nama: '', username: '', password: '', jabatan: '' });
  const [credentialReveal, setCredentialReveal] = useState(null);
  const [copiedField, setCopiedField] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [demoModalTenant, setDemoModalTenant] = useState(null);
  const [demoStatus, setDemoStatus] = useState(null);
  const [demoLoading, setDemoLoading] = useState(false);
  const [demoActionResult, setDemoActionResult] = useState(null); // { type: 'inject' | 'purge' | 'error', title, detail }

  const openDemoSandbox = async (t, preserveBanner = false) => {
    setDemoModalTenant(t);
    if (!preserveBanner) {
      setDemoStatus(null);
      setDemoActionResult(null);
    }
    setDemoLoading(true);
    try {
      const res = await api.get(`/superadmin/tenants/${encodeURIComponent(t.kode_kelurahan)}/demo-seed`);
      setDemoStatus(res.data || res);
    } catch (err) {
      showToast('error', err.response?.data?.message || 'Gagal membaca status Demo Sandbox.');
    } finally {
      setDemoLoading(false);
    }
  };

  const handleInjectDemo = async () => {
    if (!demoModalTenant) return;
    setDemoLoading(true);
    setDemoActionResult(null);
    try {
      const res = await api.post(`/superadmin/tenants/${encodeURIComponent(demoModalTenant.kode_kelurahan)}/demo-seed`);
      const payload = res.data || res;
      setDemoStatus(payload);
      const ins = payload?.inserted || {};
      const msg = `Percobaan Injeksi Data Demo Selesai untuk Kel. ${demoModalTenant.nama_kelurahan}!`;
      setDemoActionResult({
        type: 'inject',
        title: msg,
        detail: `Ditambahkan: ${ins.kk || 0} KK, ${ins.warga || 0} Warga, ${ins.dokumen || 0} Surat, ${ins.posyandu || 0} Posyandu, ${ins.pengaduan || 0} Aduan, ${ins.bansos || 0} Bansos (Total ${payload?.totalRecords || 0} record demo aktif).`
      });
      showToast('success', msg);
      loadRegistry();
    } catch (err) {
      const errMsg = err.response?.data?.message || 'Gagal menginjeksi data demo.';
      setDemoActionResult({ type: 'error', title: 'Injeksi Demo Gagal', detail: errMsg });
      showToast('error', errMsg);
    } finally {
      setDemoLoading(false);
    }
  };

  const handlePurgeDemo = async () => {
    if (!demoModalTenant) return;
    setDemoLoading(true);
    setDemoActionResult(null);
    try {
      const res = await api.delete(`/superadmin/tenants/${encodeURIComponent(demoModalTenant.kode_kelurahan)}/demo-seed`);
      const payload = res.data || res;
      const totalDeleted = payload?.totalDeleted ?? 0;
      const msg = `Hapus Data Demo Selesai untuk Kel. ${demoModalTenant.nama_kelurahan}!`;
      setDemoActionResult({
        type: 'purge',
        title: msg,
        detail: `Berhasil menghapus ${totalDeleted} record bertag [DEMO_SANDBOX]. Seluruh data warga riil, akun pejabat, dan profil kelurahan 100% aman & tidak tersentuh.`
      });
      showToast('success', msg);
      await openDemoSandbox(demoModalTenant, true);
      loadRegistry();
    } catch (err) {
      const errMsg = err.response?.data?.message || 'Gagal membersihkan data demo.';
      setDemoActionResult({ type: 'error', title: 'Pembersihan Demo Gagal', detail: errMsg });
      showToast('error', errMsg);
      setDemoLoading(false);
    }
  };

  const showToast = (type, text) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 5000);
  };

  const loadRegistry = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/superadmin/tenants');
      setData(res.data || res);
    } catch (err) {
      showToast('error', err.response?.data?.message || err.message || 'Gagal memuat Tenant Registry.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRegistry();
  }, [loadRegistry]);

  const tenants = data?.tenants || [];
  const kecamatanList = data?.kecamatanList || [];
  const summary = data?.summary || { totalKelurahan: 0, liveCount: 0, onboardingCount: 0, inactiveCount: 0, maintenanceCount: 0, globalMaintenance: false };
  const activeTenant = data?.activeTenant || null;

  const filteredTenants = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tenants.filter(t => {
      if (selectedKec !== 'ALL' && String(t.kode_kecamatan) !== String(selectedKec)) return false;
      if (statusFilter === 'MAINTENANCE' && !t.isMaintenance) return false;
      if (['LIVE', 'ONBOARDING', 'BELUM_AKTIF'].includes(statusFilter) && t.lifecycleStatus !== statusFilter) return false;
      if (q) {
        const hay = `${t.nama_kelurahan} ${t.nama_kecamatan} ${t.kode_kelurahan} ${t.nama_lurah || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tenants, selectedKec, statusFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filteredTenants.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedTenants = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredTenants.slice(start, start + pageSize);
  }, [filteredTenants, safePage]);

  useEffect(() => { setPage(1); }, [selectedKec, statusFilter, search]);

  const copyText = (key, val) => {
    navigator.clipboard?.writeText(val);
    setCopiedField(key);
    setTimeout(() => setCopiedField(''), 1800);
  };

  const handleInspectTenant = async (kodeKelurahan) => {
    try {
      const res = await api.post('/wilayah/switch-tenant', { kode_kelurahan: kodeKelurahan });
      window.dispatchEvent(new CustomEvent('bw:tenant-changed'));
      showToast('success', res.message || 'Perspektif tenant diperbarui.');
      loadRegistry();
    } catch (err) {
      showToast('error', err.response?.data?.message || err.message);
    }
  };

  const handleToggleMaintenance = async (tenant) => {
    try {
      await api.post('/superadmin/live-ops/maintenance', {
        scope: 'kelurahan',
        targetKelurahan: tenant.kode_kelurahan,
        enabled: !tenant.isMaintenance,
        message: `Kelurahan ${tenant.nama_kelurahan} sedang dalam pemeliharaan terjadwal.`
      });
      showToast('success', `Maintenance Kel. ${tenant.nama_kelurahan} ${!tenant.isMaintenance ? 'DIAKTIFKAN' : 'DINONAKTIFKAN'}.`);
      loadRegistry();
    } catch (err) {
      showToast('error', err.response?.data?.message || err.message);
    }
  };

  const openEditProfile = (t) => {
    setEditTenant(t);
    setEditForm({
      nama_lurah: t.nama_lurah || '',
      jumlah_rw: t.jumlah_rw ?? '',
      jumlah_rt: t.jumlah_rt ?? '',
      kontak_kelurahan: t.kontak_kelurahan || ''
    });
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await api.put(`/superadmin/tenants/${editTenant.kode_kelurahan}`, editForm);
      setEditTenant(null);
      showToast('success', res.message || 'Profil kelurahan disimpan ke database.');
      loadRegistry();
    } catch (err) {
      showToast('error', err.response?.data?.message || err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const openBootstrap = (t) => {
    const slug = String(t.nama_kelurahan || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
    setBootstrapTenant(t);
    setBootstrapForm({
      nama: `Admin Kelurahan ${t.nama_kelurahan}`,
      username: slug ? `admin.${slug}` : '',
      password: '',
      jabatan: `Administrator Kelurahan ${t.nama_kelurahan}`
    });
  };

  const handleBootstrapSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await api.post(`/superadmin/tenants/${bootstrapTenant.kode_kelurahan}/bootstrap-admin`, bootstrapForm);
      const d = res.data || res;
      setBootstrapTenant(null);
      setCredentialReveal({
        kelurahan: `${bootstrapTenant.nama_kelurahan} (${bootstrapTenant.kode_kelurahan})`,
        username: d.user?.username,
        password: d.temporaryPassword
      });
      showToast('success', `Tenant Kel. ${bootstrapTenant.nama_kelurahan} berhasil di-bootstrap.`);
      loadRegistry();
    } catch (err) {
      showToast('error', err.response?.data?.message || err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-3">
      {/* Compact Header */}
      <div className="bg-slate-900 text-white rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-300">
            <Landmark size={19} />
          </div>
          <div>
            <h1 className="text-base font-bold leading-tight">Tenant &amp; Wilayah Registry (Kelola Kelurahan)</h1>
            <p className="text-[11px] text-slate-400">Agregasi data riil lintas kelurahan • Onboarding 1-Admin • Profil DB &amp; Kontrol Maintenance</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {summary.globalMaintenance && (
            <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[11px] font-semibold">
              GLOBAL MAINTENANCE AKTIF
            </span>
          )}
          <button
            onClick={loadRegistry}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition cursor-pointer"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Refresh Live
          </button>
        </div>
      </div>

      {/* Global Tenant Inspector Sticky Banner (replaces browser alert) */}
      {activeTenant && (
        <div className="bg-indigo-600 text-white rounded-xl px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs shadow-sm">
          <div className="flex items-center gap-2">
            <Eye size={15} />
            <span>
              Mode Inspeksi Tenant Aktif: <strong>Kelurahan {activeTenant.nama_kelurahan}</strong> (Kec. {activeTenant.nama_kecamatan} • {activeTenant.kode_kelurahan})
            </span>
          </div>
          <button
            onClick={() => handleInspectTenant(null)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white font-semibold cursor-pointer"
          >
            <RotateCcw size={12} /> Kembali ke Mode Global
          </button>
        </div>
      )}

      {/* Feedback Toast */}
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

      {/* Compact 4-Card Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-medium text-slate-500">Total Master Kelurahan</p>
            <p className="text-xl font-bold text-slate-900">{summary.totalKelurahan}</p>
          </div>
          <Building2 size={18} className="text-slate-400" />
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-medium text-slate-500">Tenant LIVE (Data Riil)</p>
            <p className="text-xl font-bold text-emerald-700">{summary.liveCount}</p>
          </div>
          <Radio size={18} className="text-emerald-500" />
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-medium text-slate-500">Dalam Onboarding</p>
            <p className="text-xl font-bold text-sky-700">{summary.onboardingCount}</p>
          </div>
          <Sparkles size={18} className="text-sky-500" />
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-medium text-slate-500">Belum Aktif / Maint.</p>
            <p className="text-xl font-bold text-slate-700">
              {summary.inactiveCount} <span className="text-xs font-semibold text-amber-600">/ {summary.maintenanceCount} M</span>
            </p>
          </div>
          <Wrench size={18} className="text-amber-500" />
        </div>
      </div>

      {/* Filter & Registry Table */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3 space-y-2.5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1">
            {[
              { id: 'ALL', label: 'Semua' },
              { id: 'LIVE', label: 'LIVE' },
              { id: 'ONBOARDING', label: 'Onboarding' },
              { id: 'BELUM_AKTIF', label: 'Belum Aktif' },
              { id: 'MAINTENANCE', label: 'Maintenance' }
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setStatusFilter(tab.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  statusFilter === tab.id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedKec}
              onChange={(e) => setSelectedKec(e.target.value)}
              className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 text-slate-700"
            >
              <option value="ALL">Semua Kecamatan ({kecamatanList.length})</option>
              {kecamatanList.map(k => (
                <option key={k.kode_kecamatan} value={k.kode_kecamatan}>Kec. {k.nama_kecamatan}</option>
              ))}
            </select>
            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari kelurahan / kode / lurah..."
                className="text-xs pl-8 pr-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 w-52 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-500 uppercase text-[10px] tracking-wider border-b border-slate-200">
                <th className="py-2 px-3">Kelurahan &amp; Kode</th>
                <th className="py-2 px-3">Status</th>
                <th className="py-2 px-3">Data Riil (DB)</th>
                <th className="py-2 px-3">Admin Kelurahan</th>
                <th className="py-2 px-3 text-right">Operasional Tenant</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={5} className="py-8 text-center text-slate-400">Memuat data registry kelurahan...</td></tr>
              ) : pagedTenants.length === 0 ? (
                <tr><td colSpan={5} className="py-8 text-center text-slate-400">Tidak ada kelurahan sesuai filter.</td></tr>
              ) : pagedTenants.map(t => {
                const isInspected = activeTenant?.kode_kelurahan === t.kode_kelurahan;
                return (
                  <tr key={t.kode_kelurahan} className={`transition ${isInspected ? 'bg-indigo-50/70' : 'hover:bg-slate-50/80'}`}>
                    <td className="py-2 px-3">
                      <div className="font-bold text-slate-900 flex items-center gap-1.5">
                        {t.nama_kelurahan}
                        {t.metrics.onlineCount > 0 && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                            {t.metrics.onlineCount} online
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        Kec. {t.nama_kecamatan} • <span className="font-mono">{t.kode_kelurahan}</span> • {t.jumlah_rw} RW / {t.jumlah_rt} RT
                      </div>
                    </td>
                    <td className="py-2 px-3">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold border ${STATUS_BADGE[t.lifecycleStatus] || STATUS_BADGE.BELUM_AKTIF}`}>
                          {t.lifecycleStatus.replace('_', ' ')}
                        </span>
                        {t.isMaintenance && (
                          <span className="inline-block px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                            MAINT
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2 px-3">
                      <div className="flex items-center gap-3 text-[11px] text-slate-700">
                        <span title="Total Warga"><Users size={11} className="inline mr-1 text-slate-400" /><strong>{t.metrics.warga}</strong> warga</span>
                        <span title="Kartu Keluarga"><strong>{t.metrics.kk}</strong> KK</span>
                        <span title="Total Akun"><strong>{t.metrics.users}</strong> akun</span>
                        {t.metrics.docPending > 0 && (
                          <span className="text-amber-700 font-semibold" title="Surat Pending">
                            <FileText size={11} className="inline mr-0.5" />{t.metrics.docPending} pending
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2 px-3">
                      {t.adminAccounts.length > 0 ? (
                        <div className="space-y-0.5">
                          {t.adminAccounts.slice(0, 2).map(a => (
                            <div key={a.id} className="text-[11px] font-mono text-slate-700">
                              {a.username} <span className="text-[10px] text-slate-400 font-sans">({a.role})</span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <button
                          onClick={() => openBootstrap(t)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[11px] font-semibold cursor-pointer"
                        >
                          <Sparkles size={11} /> Onboard Admin
                        </button>
                      )}
                    </td>
                    <td className="py-2 px-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => handleInspectTenant(t.kode_kelurahan)}
                          title="Masuk Perspektif Tenant"
                          className={`p-1.5 rounded-lg cursor-pointer ${isInspected ? 'bg-indigo-600 text-white' : 'hover:bg-indigo-50 text-slate-600 hover:text-indigo-700'}`}
                        >
                          <Eye size={14} />
                        </button>
                        <button
                          onClick={() => openEditProfile(t)}
                          title="Edit Profil Kelurahan (DB)"
                          className="p-1.5 rounded-lg hover:bg-sky-50 text-slate-600 hover:text-sky-700 cursor-pointer"
                        >
                          <Edit3 size={14} />
                        </button>
                        <button
                          onClick={() => openBootstrap(t)}
                          title="Bootstrap Admin Kelurahan"
                          className="p-1.5 rounded-lg hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 cursor-pointer"
                        >
                          <Sparkles size={14} />
                        </button>
                        <button
                          onClick={() => openDemoSandbox(t)}
                          title="Demo Sandbox (Injeksi / Bersihkan Data Demo Sementara)"
                          className="p-1.5 rounded-lg hover:bg-violet-50 text-slate-600 hover:text-violet-700 cursor-pointer"
                        >
                          <FlaskConical size={14} />
                        </button>
                        <button
                          onClick={() => handleToggleMaintenance(t)}
                          title={t.isMaintenance ? 'Matikan Maintenance' : 'Aktifkan Maintenance Kelurahan'}
                          className={`p-1.5 rounded-lg cursor-pointer ${t.isMaintenance ? 'bg-amber-100 text-amber-800' : 'hover:bg-amber-50 text-slate-600 hover:text-amber-700'}`}
                        >
                          <Wrench size={14} />
                        </button>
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
          <span>Menampilkan <strong>{pagedTenants.length}</strong> dari <strong>{filteredTenants.length}</strong> kelurahan (Halaman {safePage} / {totalPages})</span>
          <div className="flex items-center gap-1">
            <button disabled={safePage <= 1} onClick={() => setPage(p => Math.max(1, p - 1))} className="px-2 py-1 rounded-lg border border-slate-200 disabled:opacity-40 hover:bg-slate-100 cursor-pointer flex items-center gap-1">
              <ChevronLeft size={13} /> Prev
            </button>
            <button disabled={safePage >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))} className="px-2 py-1 rounded-lg border border-slate-200 disabled:opacity-40 hover:bg-slate-100 cursor-pointer flex items-center gap-1">
              Next <ChevronRight size={13} />
            </button>
          </div>
        </div>
      </div>

      {/* Modal 1: Edit Kelurahan Profile (Persisted to MySQL) */}
      {editTenant && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Edit Profil DB — Kel. {editTenant.nama_kelurahan}</h2>
              <button onClick={() => setEditTenant(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer"><X size={16} /></button>
            </div>
            <p className="text-[11px] text-slate-500">Perubahan disimpan permanen ke tabel <code className="font-mono">wilayah_kelurahan</code> di database MySQL.</p>
            <form onSubmit={handleSaveProfile} className="space-y-2.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nama Lurah</label>
                <input type="text" value={editForm.nama_lurah} onChange={e => setEditForm(f => ({ ...f, nama_lurah: e.target.value }))} className="w-full border border-slate-200 rounded-lg px-2.5 py-2" />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Jumlah RW</label>
                  <input type="number" min={1} value={editForm.jumlah_rw} onChange={e => setEditForm(f => ({ ...f, jumlah_rw: e.target.value }))} className="w-full border border-slate-200 rounded-lg px-2.5 py-2" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Jumlah RT</label>
                  <input type="number" min={1} value={editForm.jumlah_rt} onChange={e => setEditForm(f => ({ ...f, jumlah_rt: e.target.value }))} className="w-full border border-slate-200 rounded-lg px-2.5 py-2" />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Kontak Kantor Kelurahan</label>
                <input type="text" value={editForm.kontak_kelurahan} onChange={e => setEditForm(f => ({ ...f, kontak_kelurahan: e.target.value }))} placeholder="(0266) ..." className="w-full border border-slate-200 rounded-lg px-2.5 py-2" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditTenant(null)} className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 cursor-pointer">Batal</button>
                <button type="submit" disabled={submitting} className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer">
                  {submitting ? 'Menyimpan...' : 'Simpan ke Database'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: 1-Click Bootstrap Admin for Tenant */}
      {bootstrapTenant && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2"><Sparkles size={15} className="text-emerald-600" /> Onboard Kel. {bootstrapTenant.nama_kelurahan}</h2>
              <button onClick={() => setBootstrapTenant(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer"><X size={16} /></button>
            </div>
            <p className="text-[11px] text-slate-500">Buat 1 akun Bootstrap Admin Kelurahan untuk <strong>{bootstrapTenant.nama_kelurahan} ({bootstrapTenant.kode_kelurahan})</strong>. Password sementara akan dibuat otomatis jika dikosongkan.</p>
            <form onSubmit={handleBootstrapSubmit} className="space-y-2.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">NIP (18 digit) / Username</label>
                <input type="text" required value={bootstrapForm.username} onChange={e => setBootstrapForm(f => ({ ...f, username: e.target.value }))} className="w-full border border-slate-200 rounded-lg px-2.5 py-2 font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nama Admin Kelurahan</label>
                <input type="text" required value={bootstrapForm.nama} onChange={e => setBootstrapForm(f => ({ ...f, nama: e.target.value }))} className="w-full border border-slate-200 rounded-lg px-2.5 py-2" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Password Sementara (Kosongkan = Auto-Generate)</label>
                <input type="text" value={bootstrapForm.password} onChange={e => setBootstrapForm(f => ({ ...f, password: e.target.value }))} placeholder="Auto-generate password kuat" className="w-full border border-slate-200 rounded-lg px-2.5 py-2 font-mono" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setBootstrapTenant(null)} className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 cursor-pointer">Batal</button>
                <button type="submit" disabled={submitting} className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer">
                  {submitting ? 'Memproses...' : 'Aktifkan & Buat Admin'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 3: One-Time Credential Reveal */}
      {credentialReveal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-3 border-2 border-emerald-500">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-emerald-800 flex items-center gap-2"><CheckCircle2 size={16} /> Kredensial Onboarding Siap</h2>
              <button onClick={() => setCredentialReveal(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer"><X size={16} /></button>
            </div>
            <div className="bg-slate-900 text-slate-100 rounded-xl p-3 space-y-2 font-mono text-xs">
              <div className="flex justify-between"><span className="text-slate-400">Kelurahan:</span><span>{credentialReveal.kelurahan}</span></div>
              <div className="flex justify-between">
                <span className="text-slate-400">Username:</span>
                <button onClick={() => copyText('u', credentialReveal.username)} className="flex items-center gap-1 text-emerald-300 cursor-pointer">
                  {credentialReveal.username} {copiedField === 'u' ? <Check size={12} /> : <Copy size={12} />}
                </button>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Password:</span>
                <button onClick={() => copyText('p', credentialReveal.password)} className="flex items-center gap-1 text-amber-300 cursor-pointer">
                  {credentialReveal.password} {copiedField === 'p' ? <Check size={12} /> : <Copy size={12} />}
                </button>
              </div>
            </div>
            <div className="flex justify-between items-center">
              <button
                onClick={() => copyText('all', `BumiWarga Onboarding (${credentialReveal.kelurahan})\nUsername: ${credentialReveal.username}\nPassword: ${credentialReveal.password}`)}
                className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                {copiedField === 'all' ? <Check size={13} /> : <Copy size={13} />} Salin Semua
              </button>
              <button onClick={() => setCredentialReveal(null)} className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer">Selesai</button>
            </div>
          </div>
        </div>
      )}
      {/* Modal 4: Demo Sandbox per Kelurahan (Manual Inject & Safe Purge) */}
      {demoModalTenant && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-violet-100 text-violet-700 flex items-center justify-center">
                  <FlaskConical size={16} />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Demo Sandbox — Kel. {demoModalTenant.nama_kelurahan}
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Kec. {demoModalTenant.nama_kecamatan} · Kode {demoModalTenant.kode_kelurahan}
                  </p>
                </div>
              </div>
              <button onClick={() => setDemoModalTenant(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X size={16} />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-violet-50 border border-violet-200 text-[11px] text-violet-900 leading-relaxed">
              <strong>Aman untuk Produksi:</strong> Seluruh data demo yang diinjeksi diberi penanda khusus (<code className="font-mono">NIK/KK 9900...</code> &amp; tag <code className="font-mono">[DEMO_SANDBOX]</code>). Saat dibersihkan, <strong>hanya data demo bertag tersebut yang dihapus</strong> — data warga riil, akun pejabat, dan profil kelurahan 100% aman.
            </div>

            {/* Banner Konfirmasi Selesai (Injeksi Demo / Hapus Data Demo) */}
            {demoActionResult && (
              <div className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${
                demoActionResult.type === 'inject'
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  : demoActionResult.type === 'purge'
                  ? 'bg-sky-50 border-sky-300 text-sky-900'
                  : 'bg-rose-50 border-rose-300 text-rose-900'
              }`}>
                <div className="flex items-center gap-2 font-bold">
                  {demoActionResult.type === 'error' ? <AlertTriangle size={15} className="text-rose-600 shrink-0" /> : <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />}
                  <span>{demoActionResult.title}</span>
                </div>
                <p className="text-[11px] leading-relaxed opacity-90">{demoActionResult.detail}</p>
                {demoActionResult.type === 'inject' && (
                  <button
                    type="button"
                    onClick={() => {
                      handleInspectTenant(demoModalTenant.kode_kelurahan);
                      setDemoModalTenant(null);
                    }}
                    className="mt-1 inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                  >
                    <Eye size={12} /> Lihat Dashboard Kel. {demoModalTenant.nama_kelurahan} Sekarang
                  </button>
                )}
              </div>
            )}

            {demoLoading && !demoStatus ? (
              <div className="py-6 text-center text-xs text-slate-500">Memeriksa status data demo...</div>
            ) : demoStatus ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">Status Data Demo Aktif:</span>
                  <span className={`px-2.5 py-0.5 rounded-full font-bold text-[11px] ${demoStatus.hasDemoData ? 'bg-violet-100 text-violet-800' : 'bg-slate-100 text-slate-600'}`}>
                    {demoStatus.hasDemoData ? `AKTIF (${demoStatus.totalRecords} record)` : 'BERSIH (0 record demo)'}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  {[
                    { label: 'KK Demo', val: demoStatus.counts?.kk || 0 },
                    { label: 'Warga Demo', val: demoStatus.counts?.warga || 0 },
                    { label: 'Surat Demo', val: demoStatus.counts?.dokumen || 0 },
                    { label: 'Posyandu', val: demoStatus.counts?.posyandu || 0 },
                    { label: 'Pengaduan', val: demoStatus.counts?.pengaduan || 0 },
                    { label: 'Bansos', val: demoStatus.counts?.bansos || 0 }
                  ].map(item => (
                    <div key={item.label} className="p-2 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-[10px] text-slate-500">{item.label}</div>
                      <div className="text-base font-extrabold text-slate-900">{item.val}</div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={demoLoading || !demoStatus?.hasDemoData}
                onClick={handlePurgeDemo}
                className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
              >
                <Trash2 size={14} /> Bersihkan Data Demo
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDemoModalTenant(null)}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-slate-600 text-xs font-semibold cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  disabled={demoLoading}
                  onClick={handleInjectDemo}
                  className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  <DatabaseZap size={14} /> {demoLoading ? 'Memproses...' : 'Injeksi Paket Demo'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
