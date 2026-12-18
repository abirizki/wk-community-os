import { useState, useEffect, useMemo, useCallback } from 'react';
import { api } from '../../utils/api';
import {
  MessageSquare, Send, RefreshCw, CheckCircle2, AlertTriangle, Radio,
  Building2, Search, ShieldCheck, Wrench, Sparkles, Megaphone, X, Clock, Users
} from 'lucide-react';

const BUILD_TEMPLATE = (type, kelurahanLabel) => {
  const scope = kelurahanLabel && kelurahanLabel !== 'ALL' ? `Kelurahan ${kelurahanLabel}` : 'Seluruh Kelurahan BumiWarga';
  if (type === 'onboarding') {
    return `*ONBOARDING PLATFORM BUMIWARGA*\n\nYth. Admin ${scope},\n\nTenant digital ${scope} telah diaktifkan oleh SuperAdmin Platform BumiWarga.\n\nSilakan login menggunakan akun Bootstrap Admin Kelurahan yang telah diberikan untuk:\n1. Melengkapi profil kantor & pejabat kelurahan\n2. Mendaftarkan akun Lurah/Staf (NIP) & RT/RW/Kader (No. KK)\n3. Mengganti password sementara pada login pertama\n\n_Tim Operasional Platform BumiWarga_`;
  }
  if (type === 'maintenance') {
    return `*PEMBERITAHUAN PEMELIHARAAN SISTEM*\n\nYth. Pengelola ${scope},\n\nKami informasikan akan dilakukan pemeliharaan terjadwal pada layanan BumiWarga untuk wilayah *${scope}*.\n\nEstimasi durasi: 15–30 menit.\nSelama pemeliharaan berlangsung, akses layanan warga akan menampilkan halaman maintenance sementara.\n\n_Pusat Operasi Live Ops — BumiWarga_`;
  }
  if (type === 'update') {
    return `*PEMBARUAN FITUR BUMIWARGA*\n\nYth. Pengelola ${scope},\n\nPembaruan keamanan dan peningkatan performa aplikasi BumiWarga telah berhasil diterapkan.\nMohon lakukan muat ulang browser (Ctrl+Shift+R) agar pembaruan tampil optimal.\n\n_Tim Platform BumiWarga_`;
  }
  return `*UJI KONEKSI GATEWAY WHATSAPP*\n\nHalo Admin ${scope}, ini adalah pesan uji koneksi dari SuperAdmin Platform BumiWarga.\nStatus gateway: AKTIF.`;
};

export default function SuperAdminWhatsAppHub() {
  const [status, setStatus] = useState({
    provider: 'SIMULATOR',
    is_connected: true,
    sender_number: '-',
    total_sent_today: 0,
    quota_remaining: 'UNLIMITED_SANDBOX'
  });
  const [logs, setLogs] = useState([]);
  const [kelurahanList, setKelurahanList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [probing, setProbing] = useState(false);
  const [feedback, setFeedback] = useState(null);

  // Composer state
  const [targetKelurahan, setTargetKelurahan] = useState('ALL');
  const [audienceGroup, setAudienceGroup] = useState('aparatur');
  const [loadingAudience, setLoadingAudience] = useState(false);
  const [templateType, setTemplateType] = useState('onboarding');
  const [phonesInput, setPhonesInput] = useState('');
  const [recipientName, setRecipientName] = useState('Admin Kelurahan');
  const [messageText, setMessageText] = useState(() => BUILD_TEMPLATE('onboarding', 'ALL'));
  const [logSearch, setLogSearch] = useState('');

  const showToast = (type, text) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 5000);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [stRes, lgRes, kelRes] = await Promise.allSettled([
        api.get('/whatsapp/status'),
        api.get('/whatsapp/logs?limit=40'),
        api.get('/wilayah/kelurahan')
      ]);
      if (stRes.status === 'fulfilled' && stRes.value?.data) setStatus(stRes.value.data);
      if (lgRes.status === 'fulfilled' && lgRes.value?.data) setLogs(lgRes.value.data);
      if (kelRes.status === 'fulfilled') setKelurahanList(kelRes.value?.data?.data || kelRes.value?.data || []);
    } catch (err) {
      showToast('error', err.message || 'Gagal memuat WhatsApp Gateway.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const handleVerifyConnection = async () => {
    setProbing(true);
    try {
      const res = await api.post('/whatsapp/verify-connection', {});
      const d = res?.data?.data || res?.data || {};
      if (d.connected) {
        showToast('success', `${d.provider} TERHUBUNG (${d.device_status || 'OK'})${d.quota != null ? ` • Kuota: ${d.quota}` : ''} — ${d.detail || ''}`);
      } else {
        showToast('error', `${d.provider || 'Gateway'} belum terhubung: ${d.detail || 'Periksa token & perangkat'}`);
      }
      loadData();
    } catch (err) {
      showToast('error', err.response?.data?.message || err.message || 'Gagal menguji koneksi gateway.');
    } finally {
      setProbing(false);
    }
  };

  const handleLoadAudience = async () => {
    setLoadingAudience(true);
    try {
      const qs = new URLSearchParams({ group: audienceGroup, kelurahan: targetKelurahan, limit: '50' });
      const res = await api.get(`/whatsapp/recipients?${qs.toString()}`);
      const d = res?.data?.data || res?.data || {};
      const list = d.recipients || [];
      if (list.length === 0) {
        showToast('error', `Belum ada nomor WA valid pada kelompok '${audienceGroup}' (${targetKelurahan === 'ALL' ? 'Semua Kelurahan' : `Kel. ${targetKelurahan}`}).`);
      } else {
        setPhonesInput(list.map(r => r.phone).join(', '));
        const labelMap = { aparatur: 'Pejabat & Tiga Pilar', rtrw: 'Pengurus RT/RW', posyandu: 'Kader Posyandu', warga: 'Warga Terdaftar' };
        setRecipientName(labelMap[audienceGroup] || 'Penerima');
        showToast('success', `${list.length} nomor WA valid berhasil dimuat otomatis dari database (${labelMap[audienceGroup] || audienceGroup}).`);
      }
    } catch (err) {
      showToast('error', err.response?.data?.message || err.message || 'Gagal memuat daftar nomor WA.');
    } finally {
      setLoadingAudience(false);
    }
  };

  const applyTemplate = (nextType, nextKel) => {
    setTemplateType(nextType);
    setTargetKelurahan(nextKel);
    setMessageText(BUILD_TEMPLATE(nextType, nextKel));
  };

  const handleDispatch = async (e) => {
    e.preventDefault();
    const rawPhones = phonesInput
      .split(/[\n,;]+/)
      .map(s => s.trim())
      .filter(Boolean);

    if (rawPhones.length === 0) {
      return showToast('error', 'Masukkan minimal 1 nomor WhatsApp tujuan.');
    }

    setSending(true);
    try {
      const eventMap = {
        onboarding: 'TENANT_ONBOARDING',
        maintenance: 'MAINTENANCE_NOTICE',
        update: 'PLATFORM_UPDATE',
        test: 'TEST_DIRECT'
      };
      const recipients = rawPhones.map(phone => ({
        phone,
        nama: recipientName || 'Admin Kelurahan',
        kelurahan: targetKelurahan === 'ALL' ? 'Lintas Kelurahan' : targetKelurahan
      }));
      const res = await api.post('/whatsapp/broadcast-kelurahan', {
        recipients,
        message: messageText,
        event_type: eventMap[templateType] || 'PLATFORM_BROADCAST',
        kelurahan_label: targetKelurahan === 'ALL' ? 'Global (Lintas Kelurahan)' : `Kel. ${targetKelurahan}`
      });
      showToast('success', res.message || `Pesan berhasil dikirim (${recipients.length} tujuan).`);
      loadData();
    } catch (err) {
      showToast('error', err.response?.data?.message || err.message || 'Gagal mengirim pesan WhatsApp.');
    } finally {
      setSending(false);
    }
  };

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter(l =>
      `${l.target_phone || ''} ${l.target_nama || ''} ${l.event_type || ''} ${l.pesan || ''}`.toLowerCase().includes(q)
    );
  }, [logs, logSearch]);

  return (
    <div className="space-y-3">
      {/* Compact Header */}
      <div className="bg-slate-900 text-white rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-300">
            <MessageSquare size={19} />
          </div>
          <div>
            <h1 className="text-base font-bold leading-tight">Gerbang Pesan WhatsApp Platform</h1>
            <p className="text-[11px] text-slate-400">Broadcast multi-kelurahan • Notifikasi Onboarding &amp; Maintenance • Monitoring Log Pengiriman</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleVerifyConnection}
            disabled={probing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition cursor-pointer disabled:opacity-50"
          >
            <Radio size={13} className={probing ? 'animate-pulse' : ''} /> {probing ? 'Mengecek...' : 'Cek Koneksi Live'}
          </button>
          <button
            onClick={loadData}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition cursor-pointer"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Refresh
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

      {/* 4 Compact KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-medium text-slate-500">Provider Aktif</p>
            <p className="text-base font-bold text-slate-900">{status.provider}</p>
          </div>
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${status.is_connected ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
            {status.is_connected ? 'ONLINE' : 'OFFLINE'}
          </span>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5">
          <p className="text-[11px] font-medium text-slate-500">Nomor Pengirim</p>
          <p className="text-xs font-bold text-slate-800 truncate mt-1">{status.sender_number}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-medium text-slate-500">Terkirim Hari Ini</p>
            <p className="text-xl font-bold text-indigo-700">{status.total_sent_today}</p>
          </div>
          <Radio size={17} className="text-indigo-400" />
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-medium text-slate-500">Kuota / Mode</p>
            <p className="text-xs font-bold text-emerald-700 mt-1">{String(status.quota_remaining)}</p>
          </div>
          <ShieldCheck size={17} className="text-emerald-400" />
        </div>
      </div>

      {/* Single-Screen Bento Grid: Left Composer (7) + Right Live Logs (5) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* Composer */}
        <form onSubmit={handleDispatch} className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-3.5 space-y-2.5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
              <Megaphone size={14} className="text-indigo-600" /> Broadcast &amp; Pengiriman Pesan Platform
            </h2>
            <div className="flex items-center gap-1.5">
              <Building2 size={13} className="text-slate-400" />
              <select
                value={targetKelurahan}
                onChange={(e) => applyTemplate(templateType, e.target.value)}
                className="text-xs border border-slate-200 rounded-lg px-2 py-1 bg-slate-50 text-slate-700"
              >
                <option value="ALL">Global (Lintas Kelurahan)</option>
                {kelurahanList.map(k => (
                  <option key={k.kode_kelurahan} value={k.nama_kelurahan}>Kel. {k.nama_kelurahan} (Kec. {k.nama_kecamatan})</option>
                ))}
              </select>
            </div>
          </div>

          {/* Template Quick Pills */}
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'onboarding', label: 'Onboarding Admin', icon: <Sparkles size={12} /> },
              { id: 'maintenance', label: 'Notice Maintenance', icon: <Wrench size={12} /> },
              { id: 'update', label: 'Update Sistem', icon: <Megaphone size={12} /> },
              { id: 'test', label: 'Uji Koneksi', icon: <Radio size={12} /> }
            ].map(t => (
              <button
                type="button"
                key={t.id}
                onClick={() => applyTemplate(t.id, targetKelurahan)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                  templateType === t.id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {t.icon} {t.label}
              </button>
            ))}
          </div>

          {/* Audience Picker Otomatis dari Database */}
          <div className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-xl bg-sky-50/70 border border-sky-200/80 text-xs">
            <div className="flex items-center gap-1.5 text-sky-900 font-semibold">
              <Users size={13} className="text-sky-700" />
              <span>Ambil Nomor Otomatis:</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <select
                value={audienceGroup}
                onChange={e => setAudienceGroup(e.target.value)}
                className="text-[11px] border border-sky-200 rounded-lg px-2 py-1 bg-white text-slate-700"
              >
                <option value="aparatur">Pejabat &amp; Tiga Pilar (Lurah, Babinsa, Bhabin)</option>
                <option value="rtrw">Pengurus RT &amp; RW</option>
                <option value="posyandu">Kader Posyandu</option>
                <option value="warga">Warga Terdaftar</option>
              </select>
              <button
                type="button"
                onClick={handleLoadAudience}
                disabled={loadingAudience}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
              >
                <RefreshCw size={11} className={loadingAudience ? 'animate-spin' : ''} /> {loadingAudience ? 'Memuat...' : 'Muat Nomor'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Nomor WA Tujuan (pisahkan koma/baris untuk batch)</label>
              <input
                type="text"
                required
                value={phonesInput}
                onChange={e => setPhonesInput(e.target.value)}
                placeholder="081234567890, 081298765432"
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 font-mono bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Label Penerima</label>
              <input
                type="text"
                value={recipientName}
                onChange={e => setRecipientName(e.target.value)}
                placeholder="Admin Kelurahan / Pejabat"
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="text-xs">
            <label className="block font-semibold text-slate-700 mb-1">Isi Pesan WhatsApp</label>
            <textarea
              rows={7}
              required
              value={messageText}
              onChange={e => setMessageText(e.target.value)}
              className="w-full border border-slate-200 rounded-xl p-2.5 font-sans text-xs bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          <div className="flex items-center justify-between pt-1">
            <span className="text-[11px] text-slate-400">Mendukung hingga 50 nomor sekaligus per batch (tercatat di Live Ops).</span>
            <button
              type="submit"
              disabled={sending}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition cursor-pointer disabled:opacity-50"
            >
              <Send size={13} /> {sending ? 'Mengirim...' : 'Kirim Pesan / Broadcast'}
            </button>
          </div>
        </form>

        {/* Live Delivery Logs */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-3.5 flex flex-col shadow-sm">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
              <Clock size={14} className="text-emerald-600" /> Log Pengiriman ({filteredLogs.length})
            </h2>
            <div className="relative">
              <Search size={12} className="absolute left-2 top-2 text-slate-400" />
              <input
                type="text"
                value={logSearch}
                onChange={e => setLogSearch(e.target.value)}
                placeholder="Cari nomor/event..."
                className="text-[11px] pl-7 pr-2.5 py-1 border border-slate-200 rounded-lg bg-slate-50 w-40"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto max-h-[340px] divide-y divide-slate-100 border border-slate-100 rounded-xl">
            {filteredLogs.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">Belum ada riwayat pengiriman WhatsApp.</div>
            ) : filteredLogs.map((l, idx) => (
              <div key={l.id || idx} className="p-2.5 hover:bg-slate-50 transition text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-slate-800">{l.target_phone}</span>
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                    l.status === 'FAILED' ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'
                  }`}>
                    {l.status || 'SENT'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[10px] text-slate-500 mt-0.5">
                  <span>{l.target_nama || '-'} • <strong>{l.event_type}</strong></span>
                  <span>{l.created_at ? new Date(l.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : ''}</span>
                </div>
                <p className="text-[11px] text-slate-600 line-clamp-2 mt-1">{l.pesan}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
