import { useState, useEffect, useCallback, useRef } from 'react';
import { api } from '../../utils/api';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  FileCheck2,
  Filter,
  HardDrive,
  HeartPulse,
  LogOut,
  MapPin,
  Pause,
  Play,
  Power,
  Radio,
  RefreshCw,
  Server,
  ShieldAlert,
  Terminal,
  Trash2,
  Users,
  Wallet,
  Zap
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

const CHART_COLORS = ['#0284c7', '#10b981', '#6366f1', '#f59e0b', '#ef4444', '#14b8a6', '#8b5cf6', '#0ea5e9'];

function formatRupiah(num) {
  return `Rp ${Number(num || 0).toLocaleString('id-ID')}`;
}

function formatCompactRupiah(num) {
  const n = Number(num || 0);
  if (n >= 1_000_000_000) return `Rp ${(n / 1_000_000_000).toFixed(1)}M`;
  if (n >= 1_000_000) return `Rp ${(n / 1_000_000).toFixed(1)}Jt`;
  if (n >= 1_000) return `Rp ${(n / 1_000).toFixed(0)}Rb`;
  return `Rp ${n}`;
}

function formatUptime(sec) {
  const s = Number(sec || 0);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  return d > 0 ? `${d}h ${h}j ${m}m` : `${h}j ${m}m`;
}

function ResourceMeter({ percent, label, detail }) {
  const pct = Math.min(100, Math.max(0, Number(percent || 0)));
  const color = pct >= 90 ? 'bg-rose-500' : pct >= 80 ? 'bg-amber-500' : 'bg-sky-500';
  return (
    <div className="space-y-1.5 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-slate-700">{label}</span>
        <span className="font-bold tabular-nums text-slate-900">{pct.toFixed(1)}%</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80">
        <div className={`h-full rounded-full transition-all duration-500 ${color}`} style={{ width: `${pct}%` }} />
      </div>
      <p className="text-[11px] text-slate-500">{detail}</p>
    </div>
  );
}

export default function DashboardSuperAdmin() {
  const [activeTab, setActiveTab] = useState('visualisasi');
  const [dataFocus, setDataFocus] = useState('DEMOGRAFI');
  const [demografiRightChart, setDemografiRightChart] = useState('RW');
  const [autoRefresh, setAutoRefresh] = useState(false);

  const [overview, setOverview] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [loadingAnalytics, setLoadingAnalytics] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);

  // Filter wilayah dinamis
  const [kecamatan, setKecamatan] = useState('ALL');
  const [kelurahan, setKelurahan] = useState('ALL');
  const [rw, setRw] = useState('ALL');
  const [rt, setRt] = useState('ALL');

  // Live Operations (SSE + APM + SLA Watchdog + Incident Controls)
  const [liveOps, setLiveOps] = useState(null);
  const [liveEvents, setLiveEvents] = useState([]);
  const [sseConnected, setSseConnected] = useState(false);
  const [streamPaused, setStreamPaused] = useState(false);
  const [severityFilter, setSeverityFilter] = useState('ALL');
  const [maintTargetKel, setMaintTargetKel] = useState('Kebonjati');
  const [probeResult, setProbeResult] = useState(null);
  const [opsBusy, setOpsBusy] = useState(false);
  const streamPausedRef = useRef(false);
  streamPausedRef.current = streamPaused;

  const fetchOverview = useCallback(async () => {
    try {
      setLoadingOverview(true);
      const res = await api.get('/superadmin/overview');
      if (res.success) setOverview(res.data);
    } catch (err) {
      setErrorMsg(err.message || 'Gagal memuat status sistem SuperAdmin.');
    } finally {
      setLoadingOverview(false);
    }
  }, []);

  const fetchAnalytics = useCallback(async () => {
    try {
      setLoadingAnalytics(true);
      const params = new URLSearchParams({ kecamatan, kelurahan, rw, rt });
      const res = await api.get(`/superadmin/kelurahan-analytics?${params.toString()}`);
      if (res.success) setAnalytics(res.data);
    } catch (err) {
      setErrorMsg(err.message || 'Gagal memuat visualisasi data per kelurahan.');
    } finally {
      setLoadingAnalytics(false);
    }
  }, [kecamatan, kelurahan, rw, rt]);

  const fetchLiveOpsSnapshot = useCallback(async () => {
    try {
      const res = await api.get('/superadmin/live-ops/snapshot');
      if (res.success && res.data) {
        setLiveOps(res.data);
        if (!streamPausedRef.current) {
          setLiveEvents(res.data.recentEvents || []);
        }
      }
    } catch (_err) {
      // Silent fallback error
    }
  }, []);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  // Connect SSE when Live Ops tab is active (with automatic fallback polling)
  useEffect(() => {
    if (activeTab !== 'liveops') {
      setSseConnected(false);
      return undefined;
    }

    fetchLiveOpsSnapshot();
    let es = null;
    let fallbackTimer = null;

    if (typeof EventSource !== 'undefined') {
      es = new EventSource('/api/superadmin/live-stream', { withCredentials: true });
      es.onopen = () => setSseConnected(true);
      es.addEventListener('init', (ev) => {
        try {
          const data = JSON.parse(ev.data);
          setSseConnected(true);
          setLiveOps((prev) => ({ ...(prev || {}), ...data }));
          if (!streamPausedRef.current && Array.isArray(data.recentEvents)) {
            setLiveEvents(data.recentEvents);
          }
        } catch (_e) {}
      });
      es.addEventListener('heartbeat', (ev) => {
        try {
          const data = JSON.parse(ev.data);
          setLiveOps((prev) => ({ ...(prev || {}), ...data }));
        } catch (_e) {}
      });
      es.addEventListener('maintenance', (ev) => {
        try {
          const maint = JSON.parse(ev.data);
          setLiveOps((prev) => ({ ...(prev || {}), maintenance: maint }));
        } catch (_e) {}
      });
      es.addEventListener('event', (ev) => {
        if (streamPausedRef.current) return;
        try {
          const entry = JSON.parse(ev.data);
          setLiveEvents((prev) => [entry, ...prev].slice(0, 100));
        } catch (_e) {}
      });
      es.onerror = () => {
        setSseConnected(false);
      };
    }

    fallbackTimer = setInterval(() => {
      fetchLiveOpsSnapshot();
    }, 15000);

    return () => {
      if (es) es.close();
      if (fallbackTimer) clearInterval(fallbackTimer);
    };
  }, [activeTab, fetchLiveOpsSnapshot]);

  const handleToggleMaintenance = async (scope, enabled) => {
    try {
      setOpsBusy(true);
      const res = await api.post('/superadmin/live-ops/maintenance', {
        scope,
        targetKelurahan: scope === 'kelurahan' ? maintTargetKel : null,
        enabled
      });
      if (res.success) {
        setLiveOps((prev) => ({ ...(prev || {}), maintenance: res.data }));
      }
    } catch (err) {
      setErrorMsg(err.message || 'Gagal mengubah mode maintenance.');
    } finally {
      setOpsBusy(false);
    }
  };

  const handleLiveProbe = async () => {
    try {
      setOpsBusy(true);
      const res = await api.post('/superadmin/live-ops/probe', {});
      if (res.success) {
        setProbeResult(res.data);
      }
    } catch (err) {
      setErrorMsg(err.message || 'Gagal menjalankan Live Health Probe.');
    } finally {
      setOpsBusy(false);
    }
  };

  const handleCleanupSessions = async () => {
    try {
      setOpsBusy(true);
      await api.post('/superadmin/live-ops/cleanup-sessions', {});
      fetchOverview();
      fetchLiveOpsSnapshot();
    } catch (err) {
      setErrorMsg(err.message || 'Gagal membersihkan sesi kedaluwarsa.');
    } finally {
      setOpsBusy(false);
    }
  };

  useEffect(() => {
    if (!autoRefresh) return undefined;
    const id = setInterval(() => {
      fetchOverview();
      fetchAnalytics();
    }, 30000);
    return () => clearInterval(id);
  }, [autoRefresh, fetchOverview, fetchAnalytics]);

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

  const statusPillClass =
    health?.status === 'CRITICAL'
      ? 'bg-rose-50 text-rose-700 border-rose-200'
      : health?.status === 'DEGRADED'
        ? 'bg-amber-50 text-amber-700 border-amber-200'
        : 'bg-emerald-50 text-emerald-700 border-emerald-200';

  return (
    <div className="mx-auto max-w-[1600px] space-y-3 overflow-x-hidden">
      {/* Slim Unified Executive Header & Tab Bar */}
      <div className="flex flex-col gap-2.5 rounded-2xl border border-sky-100 bg-white px-4 py-3 shadow-2xs xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-sky-600 to-blue-700 text-white shadow-xs">
            <Server size={18} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <h1 className="text-sm font-bold tracking-tight text-slate-900">
                SuperAdmin Control Plane
              </h1>
              <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${statusPillClass}`}>
                <Activity size={10} /> {health?.status || 'LOADING'}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                <Database size={10} className="text-sky-600" />
                MySQL {overview?.database?.connected === false ? 'Offline' : 'OK'}
              </span>
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
              <span>Online: <strong className="tabular-nums text-emerald-700">{overview?.onlineUsers?.onlineCount ?? 0}</strong></span>
              <span>RAM: <strong className="tabular-nums text-slate-800">{health?.memory ? `${health.memory.hostUsedPercent}%` : '-'}</strong></span>
              <span>Disk: <strong className="tabular-nums text-slate-800">{health?.disk ? `${health.disk.diskUsedPercent}%` : '-'}</strong></span>
              <span>Bug: <strong className={`tabular-nums ${(overview?.errorSummary?.openBugs ?? 0) > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>{overview?.errorSummary?.openBugs ?? 0}</strong></span>
            </div>
          </div>
        </div>

        {/* Inline Segmented Tabs + Live Refresh */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
            {[
              { id: 'visualisasi', label: 'Visualisasi', icon: <BarChart3 size={13} /> },
              {
                id: 'liveops',
                label: 'Live Ops',
                icon: (
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                  </span>
                )
              },
              { id: 'server', label: 'Server', icon: <Cpu size={13} /> },
              { id: 'online', label: `Online (${overview?.onlineUsers?.onlineCount ?? 0})`, icon: <Users size={13} /> },
              { id: 'errors', label: `Error (${overview?.errorSummary?.openBugs ?? 0})`, icon: <AlertTriangle size={13} /> }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  activeTab === tab.id
                    ? 'bg-sky-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:bg-white hover:text-sky-700'
                }`}
              >
                {tab.icon}
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setAutoRefresh((v) => !v)}
            title="Auto-refresh setiap 30 detik"
            className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-[11px] font-semibold transition ${
              autoRefresh
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Radio size={13} className={autoRefresh ? 'animate-pulse text-emerald-600' : ''} />
            Live
          </button>

          <button
            type="button"
            onClick={() => {
              fetchOverview();
              fetchAnalytics();
            }}
            title="Muat ulang data sekarang"
            className="inline-flex items-center justify-center rounded-xl bg-sky-600 p-2 text-white shadow-2xs transition hover:bg-sky-700"
          >
            <RefreshCw size={14} className={loadingOverview || loadingAnalytics ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-700">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="font-semibold underline">
            Tutup
          </button>
        </div>
      )}

      {/* TAB 1: SINGLE-SCREEN EXECUTIVE VISUALISASI PER KELURAHAN */}
      {activeTab === 'visualisasi' && (
        <div className="space-y-3">
          {/* Compact Filter & Module Switcher Bar */}
          <div className="flex flex-col gap-2.5 rounded-2xl border border-slate-200/80 bg-white px-3.5 py-2.5 shadow-2xs xl:flex-row xl:items-center xl:justify-between">
            <div className="grid flex-1 grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                <Filter size={12} className="shrink-0 text-sky-600" />
                <select
                  aria-label="Filter Kecamatan"
                  value={kecamatan}
                  onChange={(e) => handleKecamatanChange(e.target.value)}
                  className="w-full bg-transparent text-xs font-medium text-slate-800 focus:outline-none"
                >
                  <option value="ALL">Semua Kecamatan</option>
                  {(filters?.kecamatanList || []).map((k) => (
                    <option key={k.kode_kecamatan} value={k.kode_kecamatan}>{k.nama_kecamatan}</option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                <MapPin size={12} className="shrink-0 text-sky-600" />
                <select
                  aria-label="Filter Kelurahan"
                  value={kelurahan}
                  onChange={(e) => handleKelurahanChange(e.target.value)}
                  className="w-full bg-transparent text-xs font-medium text-slate-800 focus:outline-none"
                >
                  <option value="ALL">Semua Kelurahan</option>
                  {(filters?.kelurahanList || []).map((k) => (
                    <option key={k.kode_kelurahan} value={k.nama_kelurahan}>
                      {k.nama_kelurahan}
                    </option>
                  ))}
                </select>
              </div>

              <select
                aria-label="Filter RW"
                value={rw}
                onChange={(e) => handleRwChange(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-sky-500 focus:bg-white focus:outline-none"
              >
                <option value="ALL">Semua RW</option>
                {(filters?.rwList || []).map((r) => (
                  <option key={r} value={r}>RW {r}</option>
                ))}
              </select>

              <select
                aria-label="Filter RT"
                value={rt}
                onChange={(e) => setRt(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-sky-500 focus:bg-white focus:outline-none"
              >
                <option value="ALL">Semua RT</option>
                {(filters?.rtList || []).map((r) => (
                  <option key={r} value={r}>RT {r}</option>
                ))}
              </select>
            </div>

            {/* Data Focus Segmented Switcher */}
            <div className="inline-flex shrink-0 rounded-xl border border-sky-100 bg-sky-50/70 p-1">
              {[
                { id: 'DEMOGRAFI', label: 'Demografi' },
                { id: 'DOKUMEN', label: 'Dokumen' },
                { id: 'PENGADUAN_PBB', label: 'Aduan & PBB' },
                { id: 'STAKEHOLDER', label: 'Stakeholder' }
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setDataFocus(m.id)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                    dataFocus === m.id
                      ? 'bg-sky-600 text-white shadow-2xs'
                      : 'text-sky-800 hover:bg-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Crisp 6-Column Compact KPI Strip */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-6">
            <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 shadow-2xs transition hover:border-sky-200">
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
                <span>Total Warga</span>
                <Users size={13} className="text-sky-600" />
              </div>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="text-lg font-bold tabular-nums text-slate-900">{(kpis?.totalWarga ?? 0).toLocaleString('id-ID')}</span>
                <span className="text-[10px] font-medium text-sky-600">{kpis?.totalKK ?? 0} KK</span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 shadow-2xs transition hover:border-emerald-200">
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
                <span>Dokumen Terbit</span>
                <FileCheck2 size={13} className="text-emerald-600" />
              </div>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="text-lg font-bold tabular-nums text-emerald-700">{kpis?.dokumenBerhasil ?? 0}</span>
                <span className="text-[10px] text-slate-500">Pend: {kpis?.dokumenPending ?? 0} • Tolak: {kpis?.dokumenDitolak ?? 0}</span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 shadow-2xs transition hover:border-amber-200">
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
                <span>Pengaduan</span>
                <ShieldAlert size={13} className="text-amber-500" />
              </div>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="text-lg font-bold tabular-nums text-slate-900">{kpis?.totalPengaduan ?? 0}</span>
                <span className="text-[10px] font-medium text-emerald-600">Selesai: {kpis?.pengaduanSelesai ?? 0}</span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 shadow-2xs transition hover:border-sky-200">
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
                <span>PBB Terkumpul</span>
                <Wallet size={13} className="text-sky-600" />
              </div>
              <div className="mt-1 flex items-baseline justify-between gap-1">
                <span className="text-base font-bold tabular-nums text-slate-900" title={formatRupiah(kpis?.pbbTerkumpul)}>
                  {formatCompactRupiah(kpis?.pbbTerkumpul)}
                </span>
                <span className="truncate text-[10px] text-amber-600" title={formatRupiah(kpis?.pbbTunggakan)}>
                  Tunggak: {formatCompactRupiah(kpis?.pbbTunggakan)}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 shadow-2xs transition hover:border-rose-200">
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
                <span>Posyandu</span>
                <HeartPulse size={13} className="text-rose-500" />
              </div>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="text-lg font-bold tabular-nums text-slate-900">{kpis?.totalPosyandu ?? 0}</span>
                <span className="text-[10px] text-slate-500">{kpis?.posyanduUnikWarga ?? 0} unik</span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 shadow-2xs transition hover:border-indigo-200">
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
                <span>Akun Wilayah</span>
                <MapPin size={13} className="text-indigo-500" />
              </div>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="text-lg font-bold tabular-nums text-slate-900">{kpis?.totalUserAktif ?? 0}</span>
                <span className="max-w-[90px] truncate text-[10px] text-slate-500">
                  {kelurahan === 'ALL' ? `${overview?.globalSummary?.totalKelurahan ?? 0} Kel.` : kelurahan}
                </span>
              </div>
            </div>
          </div>

          {/* Single-Screen Bento Chart Canvas */}
          {dataFocus === 'DEMOGRAFI' && (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
              <div className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs lg:col-span-5">
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">Distribusi Kelompok Usia</h3>
                  <span className="text-[11px] text-slate-400">5 Rentang Usia</span>
                </div>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={charts?.ageDistribution || []} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Bar dataKey="value" name="Warga" fill="#0284c7" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs lg:col-span-3">
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">Gender Warga</h3>
                  <span className="text-[11px] text-slate-400">L / P</span>
                </div>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={charts?.genderDistribution || []}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="46%"
                        innerRadius={45}
                        outerRadius={72}
                        paddingAngle={3}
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
              </div>

              <div className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs lg:col-span-4">
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                    {demografiRightChart === 'RW' ? 'Sebaran Warga per RW' : 'Top Pekerjaan Warga'}
                  </h3>
                  <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[10px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setDemografiRightChart('RW')}
                      className={`rounded-md px-2 py-0.5 ${demografiRightChart === 'RW' ? 'bg-sky-600 text-white' : 'text-slate-600'}`}
                    >
                      Per RW
                    </button>
                    <button
                      type="button"
                      onClick={() => setDemografiRightChart('OCC')}
                      className={`rounded-md px-2 py-0.5 ${demografiRightChart === 'OCC' ? 'bg-sky-600 text-white' : 'text-slate-600'}`}
                    >
                      Pekerjaan
                    </button>
                  </div>
                </div>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={demografiRightChart === 'RW' ? (charts?.rwDistribution || []) : (charts?.occupationDistribution || [])}
                      margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Bar
                        dataKey="value"
                        name="Warga"
                        fill={demografiRightChart === 'RW' ? '#10b981' : '#6366f1'}
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {dataFocus === 'DOKUMEN' && (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
              <div className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs lg:col-span-5">
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-700">
                  Status Transaksi Dokumen (Berhasil / Pending / Ditolak)
                </h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={charts?.documentStatusDistribution || []}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="46%"
                        innerRadius={48}
                        outerRadius={78}
                        paddingAngle={3}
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

              <div className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs lg:col-span-7">
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-700">
                  Jenis Surat / Dokumen Terbanyak
                </h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={charts?.documentTypeDistribution || []} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Bar dataKey="value" name="Pengajuan" fill="#0ea5e9" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {dataFocus === 'PENGADUAN_PBB' && (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
              <div className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs lg:col-span-7">
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-700">
                  Pengaduan Warga per Kategori
                </h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={charts?.complaintCategoryDistribution || []} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Bar dataKey="value" name="Aduan" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs lg:col-span-5">
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-700">
                  Realisasi Pembayaran SPPT PBB
                </h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={charts?.pbbStatusDistribution || []}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="46%"
                        innerRadius={48}
                        outerRadius={78}
                        paddingAngle={3}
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
            </div>
          )}

          {dataFocus === 'STAKEHOLDER' && (
            <div className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                  Distribusi Akun Stakeholder & Warga per Role
                </h3>
                <span className="text-[11px] text-slate-500">
                  Cakupan: {kelurahan === 'ALL' ? 'Seluruh Kelurahan' : `Kelurahan ${kelurahan}`}
                </span>
              </div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={charts?.userRoleDistribution || []} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Bar dataKey="value" name="Jumlah Akun" fill="#0284c7" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB LIVE OPS: REAL-TIME SSE STREAM, APM, SLA WATCHDOG & INCIDENT CONTROLS */}
      {activeTab === 'liveops' && (
        <div className="space-y-3">
          {/* 4 Live APM & SLA KPI Cards */}
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 shadow-2xs">
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
                <span>Throughput (RPM)</span>
                <span className={`inline-flex items-center gap-1 text-[10px] font-bold ${sseConnected ? 'text-emerald-600' : 'text-amber-600'}`}>
                  <Radio size={11} className={sseConnected ? 'animate-pulse' : ''} />
                  {sseConnected ? 'SSE LIVE' : 'POLLING'}
                </span>
              </div>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="text-lg font-bold tabular-nums text-slate-900">{liveOps?.apm?.rpm ?? 0} req/mnt</span>
                <span className="text-[10px] text-slate-500">15m: {liveOps?.apm?.totalRequests15m ?? 0}</span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 shadow-2xs">
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
                <span>API Latency (Avg / P95)</span>
                <Zap size={13} className="text-sky-600" />
              </div>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="text-lg font-bold tabular-nums text-slate-900">{liveOps?.apm?.avgLatencyMs ?? 0} ms</span>
                <span className="text-[10px] text-slate-500">P95: {liveOps?.apm?.p95LatencyMs ?? 0} ms</span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 shadow-2xs">
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
                <span>Error Rate (5xx / 4xx)</span>
                <AlertTriangle size={13} className={(liveOps?.apm?.count5xx ?? 0) > 0 ? 'text-rose-600' : 'text-emerald-600'} />
              </div>
              <div className="mt-1 flex items-baseline justify-between">
                <span className={`text-lg font-bold tabular-nums ${(liveOps?.apm?.count5xx ?? 0) > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                  {liveOps?.apm?.errorRate5xx ?? 0}%
                </span>
                <span className="text-[10px] text-slate-500">
                  5xx: {liveOps?.apm?.count5xx ?? 0} • 4xx: {liveOps?.apm?.count4xx ?? 0}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 shadow-2xs">
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
                <span>SLA Breach & DB Pool</span>
                <Clock size={13} className={(liveOps?.slaWatchdog?.totalBreaches ?? 0) > 0 ? 'text-amber-600' : 'text-sky-600'} />
              </div>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="text-lg font-bold tabular-nums text-slate-900">
                  {liveOps?.slaWatchdog?.totalBreaches ?? 0} macet
                </span>
                <span className="text-[10px] text-slate-500">
                  Pool: {liveOps?.dbPool?.allConnections ?? 0}/{liveOps?.dbPool?.connectionLimit ?? 5}
                </span>
              </div>
            </div>
          </div>

          {/* 12-Col Bento: Live Operations Console (Left 7) + Watchdog & Controls (Right 5) */}
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
            {/* Live Operations Event Console */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs lg:col-span-7">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Terminal size={14} className="text-sky-600" />
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                    Live Operations Console
                  </h3>
                </div>
                <div className="flex items-center gap-1.5">
                  <select
                    value={severityFilter}
                    onChange={(e) => setSeverityFilter(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 focus:outline-none"
                  >
                    <option value="ALL">Semua Level</option>
                    <option value="SUCCESS">SUCCESS</option>
                    <option value="INFO">INFO</option>
                    <option value="WARN">WARN</option>
                    <option value="CRITICAL">CRITICAL</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setStreamPaused((p) => !p)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold ${
                      streamPaused
                        ? 'border-amber-200 bg-amber-50 text-amber-700'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {streamPaused ? <Play size={11} /> : <Pause size={11} />}
                    {streamPaused ? 'Lanjutkan' : 'Jeda'}
                  </button>
                </div>
              </div>

              <div className="max-h-[340px] space-y-1.5 overflow-y-auto pr-1 font-mono text-[11px]">
                {liveEvents.filter((e) => severityFilter === 'ALL' || e.severity === severityFilter).length === 0 ? (
                  <p className="py-12 text-center font-sans text-xs text-slate-400">
                    Menunggu event transaksi / aktivitas web BumiWarga secara real-time...
                  </p>
                ) : (
                  liveEvents
                    .filter((e) => severityFilter === 'ALL' || e.severity === severityFilter)
                    .map((ev) => {
                      const badge =
                        ev.severity === 'CRITICAL'
                          ? 'bg-rose-100 text-rose-700'
                          : ev.severity === 'WARN'
                            ? 'bg-amber-100 text-amber-700'
                            : ev.severity === 'SUCCESS'
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-sky-100 text-sky-700';
                      return (
                        <div key={ev.id} className="flex items-start justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/80 px-2.5 py-1.5">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${badge}`}>{ev.severity}</span>
                              <span className="font-semibold text-slate-700">[{ev.module}]</span>
                              <span className="text-[10px] text-sky-700">{ev.kelurahan}</span>
                            </div>
                            <p className="mt-0.5 truncate text-slate-700" title={ev.summary}>{ev.summary}</p>
                          </div>
                          <span className="shrink-0 text-[10px] tabular-nums text-slate-400">
                            {new Date(ev.timestamp).toLocaleTimeString('id-ID')}
                          </span>
                        </div>
                      );
                    })
                )}
              </div>
            </div>

            {/* Right Panel: Incident Controls & SLA Watchdog */}
            <div className="flex flex-col gap-3 lg:col-span-5">
              {/* 1-Click Incident Controls */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
                <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wide text-slate-700">
                  Kontrol Darurat & Maintenance Mode
                </h3>
                <div className="space-y-2.5 text-xs">
                  <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2">
                    <div>
                      <p className="font-semibold text-slate-800">Maintenance Global</p>
                      <p className="text-[10px] text-slate-500">Hentikan sementara akses non-superadmin</p>
                    </div>
                    <button
                      type="button"
                      disabled={opsBusy}
                      onClick={() => handleToggleMaintenance('global', !liveOps?.maintenance?.global)}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold text-white transition ${
                        liveOps?.maintenance?.global ? 'bg-rose-600 hover:bg-rose-700' : 'bg-slate-700 hover:bg-slate-800'
                      }`}
                    >
                      <Power size={11} />
                      {liveOps?.maintenance?.global ? 'AKTIF' : 'NONAKTIF'}
                    </button>
                  </div>

                  <div className="flex items-center gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2">
                    <select
                      value={maintTargetKel}
                      onChange={(e) => setMaintTargetKel(e.target.value)}
                      className="flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-800"
                    >
                      {(filters?.kelurahanList || [{ nama_kelurahan: 'Kebonjati' }, { nama_kelurahan: 'Cikole' }]).map((k) => (
                        <option key={k.nama_kelurahan} value={k.nama_kelurahan}>
                          Kel. {k.nama_kelurahan}
                        </option>
                      ))}
                    </select>
                    {(() => {
                      const isKelMaint = (liveOps?.maintenance?.kelurahan || []).includes(maintTargetKel.toLowerCase());
                      return (
                        <button
                          type="button"
                          disabled={opsBusy}
                          onClick={() => handleToggleMaintenance('kelurahan', !isKelMaint)}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-bold text-white ${
                            isKelMaint ? 'bg-amber-600 hover:bg-amber-700' : 'bg-sky-600 hover:bg-sky-700'
                          }`}
                        >
                          {isKelMaint ? 'Buka Kembali' : 'Kunci Kelurahan'}
                        </button>
                      );
                    })()}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={opsBusy}
                      onClick={handleLiveProbe}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-[11px] font-semibold text-sky-700 hover:bg-sky-100"
                    >
                      <Zap size={12} /> Live Health Probe
                    </button>
                    <button
                      type="button"
                      disabled={opsBusy}
                      onClick={handleCleanupSessions}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Trash2 size={12} /> Bersihkan Sesi
                    </button>
                  </div>

                  {probeResult && (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[11px] text-emerald-800">
                      Probe OK • MySQL: <strong>{probeResult.dbOk ? `${probeResult.dbLatencyMs}ms` : 'DOWN'}</strong> • RAM: <strong>{probeResult.systemHealth?.memory?.hostUsedPercent}%</strong>
                    </div>
                  )}
                </div>
              </div>

              {/* SLA Watchdog Compact List */}
              <div className="flex-1 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                    SLA Watchdog (Antrian &gt; 24 Jam)
                  </h3>
                  <span className="text-[10px] font-semibold text-amber-600">
                    {liveOps?.slaWatchdog?.overdueDocumentsCount ?? 0} Surat • {liveOps?.slaWatchdog?.overdueComplaintsCount ?? 0} Aduan
                  </span>
                </div>
                <div className="max-h-[145px] space-y-1.5 overflow-y-auto pr-1 text-[11px]">
                  {(liveOps?.slaWatchdog?.overdueDocuments || []).length === 0 && (liveOps?.slaWatchdog?.overdueComplaints || []).length === 0 ? (
                    <p className="py-5 text-center text-emerald-600">
                      <CheckCircle2 size={16} className="mx-auto mb-1" />
                      Semua antrian surat & aduan dalam batas SLA normal.
                    </p>
                  ) : (
                    <>
                      {(liveOps?.slaWatchdog?.overdueDocuments || []).map((d) => (
                        <div key={`doc-${d.id}`} className="flex items-center justify-between rounded-lg border border-amber-100 bg-amber-50/70 px-2.5 py-1.5">
                          <span className="truncate font-medium text-slate-800">
                            [SURAT] {d.jenis_surat} ({d.kelurahan})
                          </span>
                          <span className="shrink-0 font-bold text-amber-700">{d.hours_waiting}j</span>
                        </div>
                      ))}
                      {(liveOps?.slaWatchdog?.overdueComplaints || []).map((c) => (
                        <div key={`cmp-${c.id}`} className="flex items-center justify-between rounded-lg border border-rose-100 bg-rose-50/70 px-2.5 py-1.5">
                          <span className="truncate font-medium text-slate-800">
                            [ADUAN] {c.judul} ({c.kelurahan})
                          </span>
                          <span className="shrink-0 font-bold text-rose-700">{c.hours_waiting}j</span>
                        </div>
                      ))}
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: RESOURCE SERVER & KESEHATAN */}
      {activeTab === 'server' && (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
          <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs lg:col-span-7">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
              Utilisasi Memory & Hard Disk Server
            </h3>
            <ResourceMeter
              percent={health?.memory?.hostUsedPercent}
              label="Memory Server (RAM)"
              detail={`Terpakai ${health?.memory?.hostUsedMb ?? 0} MB / ${health?.memory?.hostTotalMb ?? 0} MB • Node RSS: ${health?.memory?.processRssMb ?? 0} MB • Heap: ${health?.memory?.processHeapUsedMb ?? 0} MB`}
            />
            <ResourceMeter
              percent={health?.disk?.diskUsedPercent}
              label="Hard Disk & Storage Aplikasi"
              detail={`Terpakai ${health?.disk?.diskUsedGb ?? 0} GB / ${health?.disk?.diskTotalGb ?? 0} GB • Bebas: ${health?.disk?.diskFreeGb ?? 0} GB • Folder Storage App: ${health?.disk?.appStorageMb ?? 0} MB`}
            />
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs lg:col-span-5">
            <h3 className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-700">
              Spesifikasi Runtime, CPU & Database
            </h3>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                <p className="text-[11px] text-slate-500">Runtime Engine</p>
                <p className="mt-1 font-bold text-slate-900">{health?.runtime || '-'}</p>
              </div>
              <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                <p className="text-[11px] text-slate-500">Platform OS</p>
                <p className="mt-1 font-bold text-slate-900">{health?.platform || '-'}</p>
              </div>
              <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                <p className="text-[11px] text-slate-500">CPU / Load Average</p>
                <p className="mt-1 font-bold text-slate-900">
                  {health?.cpu?.cores ?? '-'} Core • {health?.cpu?.loadAvg1m ?? 0}
                </p>
              </div>
              <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                <p className="text-[11px] text-slate-500">Uptime Node.js</p>
                <p className="mt-1 font-bold text-slate-900">{formatUptime(health?.cpu?.processUptimeSeconds)}</p>
              </div>
              <div className="col-span-2 rounded-xl border border-sky-100 bg-sky-50/70 p-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-sky-800">Status Koneksi MySQL</span>
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                    {overview?.database?.connected === false ? 'DISCONNECTED' : 'CONNECTED (utf8mb4)'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: USER ONLINE LIVE & AKTIVITAS */}
      {activeTab === 'online' && (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs lg:col-span-7">
            <div className="mb-2.5 flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                User Online Saat Ini ({overview?.onlineUsers?.onlineCount ?? 0})
              </h3>
              <span className="text-[11px] text-slate-400">
                {overview?.onlineUsers?.activeSessionsCount ?? 0} sesi aktif
              </span>
            </div>
            <div className="max-h-[380px] overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-white">
                  <tr className="border-b border-slate-200 text-[11px] text-slate-500">
                    <th className="py-2 pr-3">Pengguna</th>
                    <th className="py-2 pr-3">Role</th>
                    <th className="py-2 pr-3">Kelurahan</th>
                    <th className="py-2 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(overview?.onlineUsers?.users || []).length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-10 text-center text-slate-400">
                        Belum ada sesi online tercatat di tabel sessions.
                      </td>
                    </tr>
                  ) : (
                    overview.onlineUsers.users.map((u) => (
                      <tr key={u.sessionId} className="hover:bg-slate-50">
                        <td className="py-2 pr-3">
                          <p className="font-semibold text-slate-900">{u.nama}</p>
                          <p className="text-[10px] text-slate-500">{u.username}</p>
                        </td>
                        <td className="py-2 pr-3">
                          <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700">
                            {u.role}
                          </span>
                        </td>
                        <td className="py-2 pr-3 text-slate-600">{u.kelurahan}</td>
                        <td className="py-2 text-right">
                          <button
                            type="button"
                            onClick={() => handleForceLogout(u.sessionId)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[10px] font-semibold text-rose-700 hover:bg-rose-100"
                          >
                            <LogOut size={11} /> Putus
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs lg:col-span-5">
            <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wide text-slate-700">
              Live Activity Stream
            </h3>
            <div className="max-h-[380px] space-y-2 overflow-y-auto pr-1">
              {(overview?.recentActivity || []).length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-400">
                  Belum ada aktivitas write/auth terbaru sejak server dimulai.
                </p>
              ) : (
                overview.recentActivity.map((act) => (
                  <div key={act.id} className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase text-sky-700">{act.module}</span>
                      <span className="text-[10px] tabular-nums text-slate-400">
                        {new Date(act.timestamp).toLocaleTimeString('id-ID')}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-700">{act.summary}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: ERROR & BUG LOGS */}
      {activeTab === 'errors' && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
              Error & Bug Tracker Terkelompok
            </h3>
            <span className="text-[11px] text-slate-500">
              Total Kejadian: <strong>{overview?.errorSummary?.totalOccurrences ?? 0}</strong>
            </span>
          </div>
          <div className="max-h-[380px] overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-white">
                <tr className="border-b border-slate-200 text-[11px] text-slate-500">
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
                    <td colSpan={5} className="py-10 text-center text-emerald-600">
                      <CheckCircle2 size={20} className="mx-auto mb-1" />
                      Tidak ada error/bug yang tercatat saat ini.
                    </td>
                  </tr>
                ) : (
                  overview.recentErrors.map((err) => (
                    <tr key={err.fingerprint} className="hover:bg-slate-50">
                      <td className="py-2 pr-3 font-semibold text-slate-800">
                        {err.module} <span className="font-normal text-slate-500">/ {err.action}</span>
                      </td>
                      <td className="py-2 pr-3 text-slate-700">{err.message}</td>
                      <td className="py-2 pr-3 font-semibold tabular-nums">{err.count}x</td>
                      <td className="py-2 pr-3">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          err.status === 'RESOLVED' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                        }`}>
                          {err.status}
                        </span>
                      </td>
                      <td className="py-2 text-right">
                        {err.status !== 'RESOLVED' && (
                          <button
                            type="button"
                            onClick={() => handleResolveBug(err.fingerprint, 'RESOLVED')}
                            className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-emerald-700"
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
