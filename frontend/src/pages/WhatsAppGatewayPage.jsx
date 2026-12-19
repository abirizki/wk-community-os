import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  MessageSquare, Send, CheckCircle2, AlertTriangle, RefreshCw, Clock,
  ShieldCheck, Radio, Users, Search, Megaphone, FileCheck2, Gift, HeartPulse, X
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../utils/api';
import SuperAdminWhatsAppHub from './superadmin/SuperAdminWhatsAppHub';

export default function WhatsAppGatewayPage() {
  const { user } = useAuth();
  if (user?.role === 'superadmin') {
    return <SuperAdminWhatsAppHub />;
  }
  return <RoleWhatsAppGatewayPage />;
}

const BUILD_KELURAHAN_TEMPLATE = (type, kelName) => {
  const kel = kelName || 'Kelurahan Anda';
  if (type === 'surat') {
    return `🏛️ *LAYANAN SURAT KELURAHAN ${kel.toUpperCase()}*\n\nYth. Bpk/Ibu Warga,\n\nPermohonan surat keterangan Anda telah disetujui dan disahkan secara digital oleh Lurah ${kel}.\nSilakan unduh surat resmi Anda melalui menu *Layanan Surat* di aplikasi BumiWarga.\n\n_Pemerintah Kelurahan ${kel} — BumiWarga_`;
  }
  if (type === 'bansos') {
    return `🎁 *PEMBERITAHUAN BANTUAN SOSIAL — KEL. ${kel.toUpperCase()}*\n\nYth. Bpk/Ibu Penerima Manfaat,\n\nPenyaluran bantuan sosial wilayah Kelurahan ${kel} akan dilaksanakan sesuai jadwal RW setempat.\nHarap membawa KTP-el asli dan Kartu Keluarga saat pengambilan.\n\n_Kelurahan ${kel} — BumiWarga_`;
  }
  if (type === 'posyandu') {
    return `🩺 *PENGINGAT JADWAL POSYANDU — KEL. ${kel.toUpperCase()}*\n\nYth. Bpk/Ibu Warga,\n\nJangan lewatkan jadwal penimbangan balita, vitamin A, dan pemeriksaan kesehatan lansia di Posyandu RW setempat pekan ini.\n\n_Kader Posyandu & Kelurahan ${kel}_`;
  }
  if (type === 'ikd') {
    return `📱 *JEMPUT BOLA AKTIVASI IKD (KTP DIGITAL) — KEL. ${kel.toUpperCase()}*\n\nYth. Bpk/Ibu Warga Wajib KTP,\n\nMari aktifkan Identitas Kependudukan Digital (IKD) untuk kemudahan layanan surat & bansos tanpa fotokopi KTP.\nSiapkan HP Android/iOS, KTP-el asli, dan email aktif saat jadwal layanan keliling RT/RW bersama Disdukcapil Kota Sukabumi.\n\n_Pemerintah Kelurahan ${kel} — BumiWarga_`;
  }
  return `📢 *PENGUMUMAN RESMI KELURAHAN ${kel.toUpperCase()}*\n\nYth. Pengurus RT/RW & Warga Kelurahan ${kel},\n\n[Tuliskan pengumuman atau himbauan wilayah Anda di sini]\n\n_Pemerintah Kelurahan ${kel} — BumiWarga_`;
};

function RoleWhatsAppGatewayPage() {
  const { user } = useAuth();
  const kelurahanName = user?.kelurahan || 'Kelurahan Anda';

  const [gatewayStatus, setGatewayStatus] = useState({
    provider: 'SIMULATOR',
    is_connected: true,
    sender_number: '-',
    total_sent_today: 0,
    quota_remaining: 'UNLIMITED_SANDBOX'
  });
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [probing, setProbing] = useState(false);
  const [loadingAudience, setLoadingAudience] = useState(false);
  const [feedback, setFeedback] = useState(null);

  // Audience Picker & Broadcast Composer
  const [audienceGroup, setAudienceGroup] = useState('rtrw');
  const [filterRw, setFilterRw] = useState(user?.rw || '');
  const [filterRt, setFilterRt] = useState('');
  const [phonesInput, setPhonesInput] = useState('');
  const [recipientLabel, setRecipientLabel] = useState('Pengurus RT/RW');
  const [selectedTemplate, setSelectedTemplate] = useState('pengumuman');
  const [messageText, setMessageText] = useState(() => BUILD_KELURAHAN_TEMPLATE('pengumuman', kelurahanName));
  const [logSearch, setLogSearch] = useState('');

  const showToast = (type, text) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 5000);
  };

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [statusRes, logsRes] = await Promise.allSettled([
        api.get('/whatsapp/status'),
        api.get('/whatsapp/logs?limit=30')
      ]);
      if (statusRes.status === 'fulfilled' && statusRes.value?.data) setGatewayStatus(statusRes.value.data);
      if (logsRes.status === 'fulfilled' && logsRes.value?.data) setLogs(logsRes.value.data);
    } catch (_e) {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleVerifyConnection = async () => {
    setProbing(true);
    try {
      const res = await api.post('/whatsapp/verify-connection', {});
      const d = res?.data?.data || res?.data || {};
      if (d.connected) {
        showToast('success', `${d.provider} TERHUBUNG (${d.device_status || 'OK'}) — ${d.detail || ''}`);
      } else {
        showToast('error', `${d.provider || 'Gateway'} belum terhubung: ${d.detail || 'Periksa konfigurasi'}`);
      }
      fetchData();
    } catch (err) {
      showToast('error', err.response?.data?.message || err.message || 'Gagal menguji koneksi gateway.');
    } finally {
      setProbing(false);
    }
  };

  const handleLoadAudience = async () => {
    setLoadingAudience(true);
    try {
      const qs = new URLSearchParams({ group: audienceGroup, limit: '50' });
      if (filterRw.trim()) qs.set('rw', filterRw.trim());
      if (filterRt.trim()) qs.set('rt', filterRt.trim());
      const res = await api.get(`/whatsapp/recipients?${qs.toString()}`);
      const d = res?.data?.data || res?.data || {};
      const list = d.recipients || [];
      if (list.length === 0) {
        showToast('error', `Belum ada nomor WA valid pada kelompok tersebut di Kel. ${kelurahanName}.`);
      } else {
        setPhonesInput(list.map(r => r.phone).join(', '));
        const labelMap = { aparatur: 'Pejabat & Tiga Pilar', rtrw: 'Pengurus RT/RW', posyandu: 'Kader Posyandu', warga: 'Warga Kelurahan' };
        setRecipientLabel(labelMap[audienceGroup] || 'Warga');
        showToast('success', `${list.length} nomor WA valid dimuat otomatis dari Kel. ${kelurahanName}.`);
      }
    } catch (err) {
      showToast('error', err.response?.data?.message || err.message || 'Gagal memuat daftar nomor.');
    } finally {
      setLoadingAudience(false);
    }
  };

  const handleTemplateSelect = (type) => {
    setSelectedTemplate(type);
    setMessageText(BUILD_KELURAHAN_TEMPLATE(type, kelurahanName));
  };

  const handleSendBroadcast = async (e) => {
    e.preventDefault();
    const rawPhones = phonesInput.split(/[\n,;]+/).map(s => s.trim()).filter(Boolean);
    if (rawPhones.length === 0) {
      return showToast('error', 'Masukkan minimal 1 nomor WA atau klik Muat Nomor Otomatis.');
    }

    setSending(true);
    try {
      const eventMap = {
        pengumuman: 'PENGUMUMAN_KELURAHAN',
        surat: 'SURAT_SELESAI',
        bansos: 'BANSOS_PENYERAHAN',
        posyandu: 'POSYANDU_JADWAL'
      };
      const recipients = rawPhones.map(phone => ({
        phone,
        nama: recipientLabel || 'Warga',
        kelurahan: kelurahanName
      }));
      const res = await api.post('/whatsapp/broadcast-kelurahan', {
        recipients,
        message: messageText,
        event_type: eventMap[selectedTemplate] || 'PENGUMUMAN_KELURAHAN',
        kelurahan_label: `Kel. ${kelurahanName}`
      });
      showToast('success', res.message || `Pesan berhasil dikirim (${recipients.length} tujuan).`);
      fetchData();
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
    <div className="space-y-3 pb-8">
      {/* Compact Header */}
      <div className="bg-gradient-to-r from-emerald-800 via-teal-800 to-emerald-950 text-white rounded-2xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center text-emerald-200">
            <MessageSquare size={19} />
          </div>
          <div>
            <h1 className="text-base font-bold leading-tight">Gerbang Pesan &amp; Broadcast WhatsApp — Kel. {kelurahanName}</h1>
            <p className="text-[11px] text-emerald-100/80">Broadcast otomatis ke RT/RW, Kader &amp; Warga • Jeda anti-blokir Fonnte • Notifikasi surat otomatis</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleVerifyConnection}
            disabled={probing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white text-xs font-semibold transition cursor-pointer disabled:opacity-50"
          >
            <Radio size={13} className={probing ? 'animate-pulse' : ''} /> {probing ? 'Mengecek...' : 'Cek Koneksi Live'}
          </button>
          <button
            onClick={fetchData}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition cursor-pointer"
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

      {/* 4 Compact Status Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-medium text-slate-500">Provider Gateway</p>
            <p className="text-base font-bold text-slate-900">{gatewayStatus.provider}</p>
          </div>
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${gatewayStatus.is_connected ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
            {gatewayStatus.is_connected ? 'ONLINE' : 'OFFLINE'}
          </span>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5">
          <p className="text-[11px] font-medium text-slate-500">Nomor Pengirim</p>
          <p className="text-xs font-bold text-slate-800 truncate mt-1">{gatewayStatus.sender_number}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-medium text-slate-500">Terkirim Hari Ini</p>
            <p className="text-xl font-bold text-emerald-700">{gatewayStatus.total_sent_today}</p>
          </div>
          <Radio size={17} className="text-emerald-400" />
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-medium text-slate-500">Wilayah Aktif</p>
            <p className="text-xs font-bold text-slate-800 mt-1">Kel. {kelurahanName}</p>
          </div>
          <ShieldCheck size={17} className="text-sky-500" />
        </div>
      </div>

      {/* Main 2-Column Bento */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* Composer */}
        <form onSubmit={handleSendBroadcast} className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
              <Megaphone size={14} className="text-emerald-600" /> Kirim Broadcast Wilayah Kel. {kelurahanName}
            </h2>
            <div className="flex flex-wrap gap-1">
              {[
                { id: 'pengumuman', label: 'Pengumuman', icon: <Megaphone size={11} /> },
                { id: 'surat', label: 'Surat', icon: <FileCheck2 size={11} /> },
                { id: 'bansos', label: 'Bansos', icon: <Gift size={11} /> },
                { id: 'posyandu', label: 'Posyandu', icon: <HeartPulse size={11} /> },
                { id: 'ikd', label: 'Jemput Bola IKD', icon: <CheckCircle2 size={11} /> }
              ].map(t => (
                <button
                  type="button"
                  key={t.id}
                  onClick={() => handleTemplateSelect(t.id)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition ${
                    selectedTemplate === t.id ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {t.icon} {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Audience Picker Otomatis per Kelurahan / RW / RT */}
          <div className="p-2.5 rounded-xl bg-sky-50/70 border border-sky-200/80 space-y-2 text-xs">
            <div className="flex items-center gap-1.5 text-sky-900 font-semibold">
              <Users size={13} className="text-sky-700" />
              <span>Ambil Nomor Otomatis dari Database Kel. {kelurahanName}:</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <select
                value={audienceGroup}
                onChange={e => setAudienceGroup(e.target.value)}
                className="text-[11px] border border-sky-200 rounded-lg px-2 py-1.5 bg-white text-slate-700 flex-1 min-w-[160px]"
              >
                <option value="rtrw">Pengurus RT &amp; RW</option>
                <option value="aparatur">Pejabat &amp; Tiga Pilar (Lurah, Babinsa, Bhabin)</option>
                <option value="posyandu">Kader Posyandu</option>
                <option value="warga">Warga Terdaftar</option>
              </select>
              <input
                type="text"
                value={filterRw}
                onChange={e => setFilterRw(e.target.value)}
                placeholder="RW (opsional)"
                className="text-[11px] border border-sky-200 rounded-lg px-2 py-1.5 bg-white w-24"
              />
              <input
                type="text"
                value={filterRt}
                onChange={e => setFilterRt(e.target.value)}
                placeholder="RT (opsional)"
                className="text-[11px] border border-sky-200 rounded-lg px-2 py-1.5 bg-white w-24"
              />
              <button
                type="button"
                onClick={handleLoadAudience}
                disabled={loadingAudience}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
              >
                <RefreshCw size={11} className={loadingAudience ? 'animate-spin' : ''} /> {loadingAudience ? 'Memuat...' : 'Muat Nomor'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Nomor WA Tujuan (bisa banyak, pisahkan koma)</label>
              <input
                type="text"
                required
                value={phonesInput}
                onChange={e => setPhonesInput(e.target.value)}
                placeholder="0812xxxxxxxx, 0813xxxxxxxx"
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 font-mono bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Label Penerima</label>
              <input
                type="text"
                value={recipientLabel}
                onChange={e => setRecipientLabel(e.target.value)}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div className="text-xs">
            <label className="block font-semibold text-slate-700 mb-1">Isi Pesan WhatsApp</label>
            <textarea
              rows={6}
              required
              value={messageText}
              onChange={e => setMessageText(e.target.value)}
              className="w-full border border-slate-200 rounded-xl p-2.5 text-xs bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
          </div>

          <div className="flex items-center justify-between pt-1">
            <span className="text-[11px] text-slate-400">Maks. 50 nomor per batch dengan jeda otomatis 2–5 detik anti-blokir.</span>
            <button
              type="submit"
              disabled={sending}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              <Send size={13} /> {sending ? 'Mengirim...' : 'Kirim Broadcast'}
            </button>
          </div>
        </form>

        {/* Live Logs */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-4 flex flex-col shadow-sm">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
              <Clock size={14} className="text-emerald-600" /> Riwayat Pengiriman ({filteredLogs.length})
            </h2>
            <div className="relative">
              <Search size={12} className="absolute left-2 top-2 text-slate-400" />
              <input
                type="text"
                value={logSearch}
                onChange={e => setLogSearch(e.target.value)}
                placeholder="Cari nomor/event..."
                className="text-[11px] pl-7 pr-2.5 py-1 border border-slate-200 rounded-lg bg-slate-50 w-36"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto max-h-[360px] divide-y divide-slate-100 border border-slate-100 rounded-xl">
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
