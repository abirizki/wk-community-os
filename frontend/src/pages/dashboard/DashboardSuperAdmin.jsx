import { useState, useEffect, useCallback } from 'react';
import { api } from '../../utils/api';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Cpu,
  Database,
  FileCheck2,
  Filter,
  HardDrive,
  HeartPulse,
  LogOut,
  MapPin,
  RefreshCw,
  Server,
  ShieldAlert,
  Users,
  Wallet
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  Legend
} from 'recharts';

const CHART_COLORS = ['#0284c7', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#6366f1', '#14b8a6', '#8b5cf6'];

function formatRupiah(num) {
  return `Rp ${Number(num || 0).toLocaleString('id-ID')}`;
}

function formatUptime(sec) {
  const s = Number(sec || 0);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h}j ${m}m`;
}

function ProgressBar({ percent, label, sublabel }) {
  const pct = Math.min(100, Math.max(0, Number(percent || 0)));
  const barColor = pct >= 90 ? 'bg-rose-500' : pct >= 80 ? 'bg-amber-500' : 'bg-sky-500';
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-slate-700">{label}</span>
        <span className="font-semibold text-slate-900">{pct.toFixed(1)}%</span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
        <div className={`h-full rounded-full transition-all duration-500 ${barColor}`} style={{ width: `${pct}%` }} />
      </div>
      {sublabel && <p className="text-[11px] text-slate-500">{sublabel}</p>}
    </div>
  );
}

export default function DashboardSuperAdmin() {
  const [activeTab, setActiveTab] = useState('visualisasi');
  const [overview, setOverview] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [loadingAnalytics, setLoadingAnalytics] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);

  // Filter visualisasi spesifik
  const [kecamatan, setKecamatan] = useState('ALL');
  const [kelurahan, setKelurahan] = useState('ALL');
  const [rw, setRw] = useState('ALL');
  const [rt, setRt] = useState('ALL');
  const [dataFocus, setDataFocus] = useState('ALL');

  const fetchOverview = useCallback(async () => {
    try {
      setLoadingOverview(true);
      const res = await api.get('/superadmin/overview');
      if (res.success) {
        setOverview(res.data);
      }
    } catch (err) {
      setErrorMsg(err.message || 'Gagal memuat status sistem SuperAdmin.');
    } finally {
      setLoadingOverview(false);
    }
  }, []);

  const fetchAnalytics = useCallback(async () => {
    try {
      setLoadingAnalytics(true);
      const params = new URLSearchParams({
        kecamatan,
        kelurahan,
        rw,
        rt
      });
      const res = await api.get(`/superadmin/kelurahan-analytics?${params.toString()}`);
      if (res.success) {
        setAnalytics(res.data);
      }
    } catch (err) {
      setErrorMsg(err.message || 'Gagal memuat visualisasi data per kelurahan.');
    } finally {
      setLoadingAnalytics(false);
    }
  }, [kecamatan, kelurahan, rw, rt]);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  const handleKecamatanChange = (val) => {
    setKecamatan(val);
    setKelurahan('ALL');
    setRw('ALL');
    setRt('ALL');
  };

  const handleKelurahanChange = (val) => {
    setKelurahan(val);
    setRw('ALL');
    setRt('ALL');
  };

  const handleRwChange = (val) => {
    setRw(val);
    setRt('ALL');
  };

  const handleForceLogout = async (sessionId) => {
    try {
      await api.post(`/superadmin/sessions/${encodeURIComponent(sessionId)}/revoke`, {});
      fetchOverview();
    } catch (err) {
      setErrorMsg(err.message || 'Gagal memutus sesi pengguna.');
    }
  };

  const handleResolveBug = async (fingerprint, status) => {
    try {
      await api.post('/superadmin/errors/status', { fingerprint, status });
      fetchOverview();
    } catch (err) {
      setErrorMsg(err.message || 'Gagal memperbarui status bug.');
    }
  };

  const health = overview?.systemHealth;
  const kpis = analytics?.kpis;
  const charts = analytics?.charts;
  const filters = analytics?.filters;

  const statusBadgeColor =
    health?.status === 'CRITICAL'
      ? 'bg-rose-100 text-rose-700 border-rose-200'
      : health?.status === 'DEGRADED'
        ? 'bg-amber-100 text-amber-700 border-amber-200'
        : 'bg-emerald-100 text-emerald-700 border-emerald-200';

  return (
    <div className="space-y-6">
      {/* Header Control Plane */}
      <div className="flex flex-col gap-4 rounded-2xl border border-sky-100 bg-gradient-to-r from-sky-50 via-white to-blue-50 p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">
              <Server size={12} /> SuperAdmin Control Panel
            </span>
            {health && (
              <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusBadgeColor}`}>
                <Activity size={12} /> Sistem: {health.status}
              </span>
            )}
            <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
              <Database size={12} className="text-sky-600" />
              MySQL: {overview?.database?.connected === false ? 'Offline' : 'Aktif'}
            </span>
          </div>
          <h1 className="mt-2 text-xl font-bold text-slate-900">
            Dashboard Monitoring Live & Visualisasi Multi-Kelurahan
          </h1>
          <p className="mt-0.5 text-xs text-slate-600">
            Pantau kesehatan server, user online, error sistem, serta eksplorasi visualisasi data spesifik per Kecamatan, Kelurahan, RW, dan RT.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            fetchOverview();
            fetchAnalytics();
          }}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-sky-700"
        >
          <RefreshCw size={14} className={loadingOverview || loadingAnalytics ? 'animate-spin' : ''} />
          Muat Ulang Live Data
        </button>
      </div>

      {errorMsg && (
        <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="font-semibold underline">
            Tutup
          </button>
        </div>
      )}

      {/* Top Live System Summary Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>User Online</span>
            <Users size={16} className="text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{overview?.onlineUsers?.onlineCount ?? 0}</p>
          <p className="text-[11px] text-slate-500">{overview?.onlineUsers?.activeSessionsCount ?? 0} sesi aktif</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Kelurahan Terdaftar</span>
            <MapPin size={16} className="text-sky-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{overview?.globalSummary?.totalKelurahan ?? 0}</p>
          <p className="text-[11px] text-slate-500">{overview?.globalSummary?.totalActiveUsers ?? 0} akun aktif</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Memory Server</span>
            <Cpu size={16} className="text-indigo-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {health?.memory ? `${health.memory.hostUsedPercent}%` : '-'}
          </p>
          <p className="text-[11px] text-slate-500">
            Node RSS: {health?.memory?.processRssMb ?? 0} MB
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Hard Disk</span>
            <HardDrive size={16} className="text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {health?.disk ? `${health.disk.diskUsedPercent}%` : '-'}
          </p>
          <p className="text-[11px] text-slate-500">
            Bebas: {health?.disk?.diskFreeGb ?? 0} GB
          </p>
        </div>

        <div className="col-span-2 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs lg:col-span-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Error / Bug Aktif</span>
            <ShieldAlert size={16} className={overview?.errorSummary?.openBugs > 0 ? 'text-rose-600' : 'text-emerald-600'} />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{overview?.errorSummary?.openBugs ?? 0}</p>
          <p className="text-[11px] text-slate-500">
            Kritis: {overview?.errorSummary?.criticalOpen ?? 0}
          </p>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {[
          { id: 'visualisasi', label: 'Visualisasi Data per Kelurahan', icon: <BarChart3 size={15} /> },
          { id: 'server', label: 'Resource Server & Kesehatan', icon: <Server size={15} /> },
          { id: 'online', label: `User Online & Aktivitas (${overview?.onlineUsers?.onlineCount ?? 0})`, icon: <Users size={15} /> },
          { id: 'errors', label: `Error & Bug Log (${overview?.errorSummary?.openBugs ?? 0})`, icon: <AlertTriangle size={15} /> }
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              activeTab === tab.id
                ? 'bg-sky-600 text-white shadow-xs'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-sky-50 hover:text-sky-700'
            }`}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: VISUALISASI DATA PER KELURAHAN & DATA SPESIFIK */}
      {activeTab === 'visualisasi' && (
        <div className="space-y-5">
          {/* Multi-Dimensional Filter Panel */}
          <div className="rounded-2xl border border-sky-100 bg-white p-4 shadow-2xs">
            <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-slate-800">
              <Filter size={15} className="text-sky-600" />
              Filter Visualisasi Wilayah & Data Spesifik
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-500">Kecamatan</label>
                <select
                  value={kecamatan}
                  onChange={(e) => handleKecamatanChange(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 focus:border-sky-500 focus:bg-white focus:outline-none"
                >
                  <option value="ALL">Semua Kecamatan</option>
                  {(filters?.kecamatanList || []).map((k) => (
                    <option key={k.kode_kecamatan} value={k.kode_kecamatan}>
                      {k.nama_kecamatan}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-500">Kelurahan</label>
                <select
                  value={kelurahan}
                  onChange={(e) => handleKelurahanChange(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 focus:border-sky-500 focus:bg-white focus:outline-none"
                >
                  <option value="ALL">Semua Kelurahan (Agregat)</option>
                  {(filters?.kelurahanList || []).map((k) => (
                    <option key={k.kode_kelurahan} value={k.nama_kelurahan}>
                      {k.nama_kelurahan} ({k.kode_kelurahan})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-500">RW</label>
                <select
                  value={rw}
                  onChange={(e) => handleRwChange(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 focus:border-sky-500 focus:bg-white focus:outline-none"
                >
                  <option value="ALL">Semua RW</option>
                  {(filters?.rwList || []).map((r) => (
                    <option key={r} value={r}>RW {r}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-500">RT</label>
                <select
                  value={rt}
                  onChange={(e) => setRt(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 focus:border-sky-500 focus:bg-white focus:outline-none"
                >
                  <option value="ALL">Semua RT</option>
                  {(filters?.rtList || []).map((r) => (
                    <option key={r} value={r}>RT {r}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-500">Fokus Data Spesifik</label>
                <select
                  value={dataFocus}
                  onChange={(e) => setDataFocus(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 focus:border-sky-500 focus:bg-white focus:outline-none"
                >
                  <option value="ALL">Semua Modul Data</option>
                  <option value="DEMOGRAFI">Demografi & Kependudukan</option>
                  <option value="DOKUMEN">Transaksi Dokumen & Surat</option>
                  <option value="PENGADUAN_PBB">Pengaduan & PBB</option>
                  <option value="POSYANDU_USER">Posyandu & Akun Stakeholder</option>
                </select>
              </div>
            </div>
          </div>

          {/* Selected Kelurahan KPI Cards */}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <p className="text-[11px] font-medium text-slate-500">Total Warga</p>
              <p className="mt-1 text-xl font-bold text-slate-900">{kpis?.totalWarga ?? 0}</p>
              <p className="text-[11px] text-sky-600">{kpis?.totalKK ?? 0} Kartu Keluarga</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
                <span>Dokumen Terbit</span>
                <FileCheck2 size={14} className="text-emerald-600" />
              </div>
              <p className="mt-1 text-xl font-bold text-emerald-700">{kpis?.dokumenBerhasil ?? 0}</p>
              <p className="text-[11px] text-slate-500">Pending: {kpis?.dokumenPending ?? 0} | Tolak: {kpis?.dokumenDitolak ?? 0}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <p className="text-[11px] font-medium text-slate-500">Pengaduan Warga</p>
              <p className="mt-1 text-xl font-bold text-slate-900">{kpis?.totalPengaduan ?? 0}</p>
              <p className="text-[11px] text-emerald-600">Selesai: {kpis?.pengaduanSelesai ?? 0}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
                <span>PBB Terkumpul</span>
                <Wallet size={14} className="text-sky-600" />
              </div>
              <p className="mt-1 text-base font-bold text-slate-900">{formatRupiah(kpis?.pbbTerkumpul)}</p>
              <p className="text-[11px] text-amber-600">Tunggakan: {formatRupiah(kpis?.pbbTunggakan)}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
                <span>Posyandu</span>
                <HeartPulse size={14} className="text-rose-500" />
              </div>
              <p className="mt-1 text-xl font-bold text-slate-900">{kpis?.totalPosyandu ?? 0}</p>
              <p className="text-[11px] text-slate-500">{kpis?.posyanduUnikWarga ?? 0} warga terlayani</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <p className="text-[11px] font-medium text-slate-500">Akun Terdaftar</p>
              <p className="mt-1 text-xl font-bold text-slate-900">{kpis?.totalUserAktif ?? 0}</p>
              <p className="text-[11px] text-slate-500">
                {kelurahan === 'ALL' ? 'Seluruh Kelurahan' : `Kel. ${kelurahan}`}
              </p>
            </div>
          </div>

          {/* Charts Grid */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {(dataFocus === 'ALL' || dataFocus === 'DEMOGRAFI') && (
              <>
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                  <h3 className="mb-3 text-sm font-semibold text-slate-800">Distribusi Kelompok Usia Warga</h3>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={charts?.ageDistribution || []}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar dataKey="value" name="Jumlah Warga" fill="#0284c7" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                  <h3 className="mb-3 text-sm font-semibold text-slate-800">Komposisi Gender & Sebaran per RW</h3>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="h-60">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={charts?.genderDistribution || []}
                            dataKey="value"
                            nameKey="name"
                            cx="50%"
                            cy="50%"
                            outerRadius={70}
                            label
                          >
                            {(charts?.genderDistribution || []).map((_, idx) => (
                              <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip />
                          <Legend wrapperStyle={{ fontSize: '11px' }} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="h-60">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={charts?.rwDistribution || []}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                          <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                          <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                          <Tooltip />
                          <Bar dataKey="value" name="Warga" fill="#10b981" radius={[5, 5, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs lg:col-span-2">
                  <h3 className="mb-3 text-sm font-semibold text-slate-800">Top Pekerjaan Warga</h3>
                  <div className="h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={charts?.occupationDistribution || []}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar dataKey="value" name="Warga" fill="#6366f1" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </>
            )}

            {(dataFocus === 'ALL' || dataFocus === 'DOKUMEN') && (
              <>
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                  <h3 className="mb-3 text-sm font-semibold text-slate-800">Status Transaksi Dokumen (Berhasil vs Pending vs Ditolak)</h3>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={charts?.documentStatusDistribution || []}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          outerRadius={78}
                          label
                        >
                          <Cell fill="#10b981" />
                          <Cell fill="#f59e0b" />
                          <Cell fill="#ef4444" />
                        </Pie>
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: '11px' }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                  <h3 className="mb-3 text-sm font-semibold text-slate-800">Jenis Surat / Dokumen Terbanyak</h3>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={charts?.documentTypeDistribution || []}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar dataKey="value" name="Jumlah" fill="#0ea5e9" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </>
            )}

            {(dataFocus === 'ALL' || dataFocus === 'PENGADUAN_PBB') && (
              <>
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                  <h3 className="mb-3 text-sm font-semibold text-slate-800">Pengaduan Warga per Kategori</h3>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={charts?.complaintCategoryDistribution || []}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar dataKey="value" name="Aduan" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                  <h3 className="mb-3 text-sm font-semibold text-slate-800">Status Pembayaran SPPT PBB</h3>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={charts?.pbbStatusDistribution || []}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          outerRadius={78}
                          label
                        >
                          <Cell fill="#10b981" />
                          <Cell fill="#ef4444" />
                        </Pie>
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: '11px' }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </>
            )}

            {(dataFocus === 'ALL' || dataFocus === 'POSYANDU_USER') && (
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs lg:col-span-2">
                <h3 className="mb-3 text-sm font-semibold text-slate-800">Distribusi Akun Stakeholder & Warga per Role</h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={charts?.userRoleDistribution || []}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="value" name="Jumlah Akun" fill="#0284c7" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: RESOURCE SERVER & KESEHATAN */}
      {activeTab === 'server' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <h3 className="text-sm font-semibold text-slate-900">Penggunaan Memory & Hard Disk Server</h3>
            <ProgressBar
              percent={health?.memory?.hostUsedPercent}
              label="Memory Host Terpakai"
              sublabel={`${health?.memory?.hostUsedMb ?? 0} MB / ${health?.memory?.hostTotalMb ?? 0} MB • Process RSS: ${health?.memory?.processRssMb ?? 0} MB • Heap: ${health?.memory?.processHeapUsedMb ?? 0} MB`}
            />
            <ProgressBar
              percent={health?.disk?.diskUsedPercent}
              label="Hard Disk Server Terpakai"
              sublabel={`${health?.disk?.diskUsedGb ?? 0} GB / ${health?.disk?.diskTotalGb ?? 0} GB • Bebas: ${health?.disk?.diskFreeGb ?? 0} GB • Folder Storage App: ${health?.disk?.appStorageMb ?? 0} MB`}
            />
          </div>

          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <h3 className="text-sm font-semibold text-slate-900">Informasi Runtime & CPU</h3>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-slate-500">Runtime</p>
                <p className="mt-1 font-semibold text-slate-900">{health?.runtime || '-'}</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-slate-500">Platform</p>
                <p className="mt-1 font-semibold text-slate-900">{health?.platform || '-'}</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-slate-500">CPU Cores / Load 1m</p>
                <p className="mt-1 font-semibold text-slate-900">
                  {health?.cpu?.cores ?? '-'} Core • Load {health?.cpu?.loadAvg1m ?? 0}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-slate-500">Uptime Aplikasi</p>
                <p className="mt-1 font-semibold text-slate-900">{formatUptime(health?.cpu?.processUptimeSeconds)}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: USER ONLINE LIVE & AKTIVITAS */}
      {activeTab === 'online' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <h3 className="mb-3 text-sm font-semibold text-slate-900">
              User Online Saat Ini ({overview?.onlineUsers?.onlineCount ?? 0})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3">Pengguna</th>
                    <th className="py-2 pr-3">Role</th>
                    <th className="py-2 pr-3">Kelurahan</th>
                    <th className="py-2 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(overview?.onlineUsers?.users || []).length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-slate-400">
                        Belum ada sesi online tercatat di tabel sessions.
                      </td>
                    </tr>
                  ) : (
                    overview.onlineUsers.users.map((u) => (
                      <tr key={u.sessionId}>
                        <td className="py-2.5 pr-3">
                          <p className="font-semibold text-slate-900">{u.nama}</p>
                          <p className="text-[11px] text-slate-500">{u.username}</p>
                        </td>
                        <td className="py-2.5 pr-3">
                          <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700">
                            {u.role}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 text-slate-600">{u.kelurahan}</td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleForceLogout(u.sessionId)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                          >
                            <LogOut size={12} /> Putus
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <h3 className="mb-3 text-sm font-semibold text-slate-900">Live Activity Stream Web BumiWarga</h3>
            <div className="max-h-80 space-y-2 overflow-y-auto">
              {(overview?.recentActivity || []).length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-400">
                  Belum ada aktivitas write/auth terbaru sejak server dimulai.
                </p>
              ) : (
                overview.recentActivity.map((act) => (
                  <div key={act.id} className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sky-700">{act.module.toUpperCase()}</span>
                      <span className="text-[10px] text-slate-400">
                        {new Date(act.timestamp).toLocaleTimeString('id-ID')}
                      </span>
                    </div>
                    <p className="mt-1 text-slate-700">{act.summary}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: ERROR & BUG LOGS */}
      {activeTab === 'errors' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Error & Bug Tracker Terkelompok</h3>
            <span className="text-xs text-slate-500">
              Total Kejadian: {overview?.errorSummary?.totalOccurrences ?? 0}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">Modul / Aksi</th>
                  <th className="py-2 pr-3">Pesan Error</th>
                  <th className="py-2 pr-3">Jumlah</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 text-right">Tindakan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(overview?.recentErrors || []).length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-emerald-600">
                      <CheckCircle2 size={20} className="mx-auto mb-1" />
                      Tidak ada error/bug yang tercatat saat ini.
                    </td>
                  </tr>
                ) : (
                  overview.recentErrors.map((err) => (
                    <tr key={err.fingerprint}>
                      <td className="py-2.5 pr-3 font-semibold text-slate-800">
                        {err.module} <span className="font-normal text-slate-500">/ {err.action}</span>
                      </td>
                      <td className="py-2.5 pr-3 text-slate-700">{err.message}</td>
                      <td className="py-2.5 pr-3 font-semibold">{err.count}x</td>
                      <td className="py-2.5 pr-3">
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          err.status === 'RESOLVED' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                        }`}>
                          {err.status}
                        </span>
                      </td>
                      <td className="py-2.5 text-right">
                        {err.status !== 'RESOLVED' && (
                          <button
                            type="button"
                            onClick={() => handleResolveBug(err.fingerprint, 'RESOLVED')}
                            className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                          >
                            Tandai Selesai
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
