import React, { useState, useEffect } from 'react';
import { api } from '../utils/api';
import {
  ShieldCheck, Phone, Building2, Siren, X, Save, CheckCircle2, AlertTriangle, Loader2
} from 'lucide-react';

export default function OnboardingPejabatModal({
  isOpen,
  onClose,
  kelurahanName = '',
  kecamatanName = '',
  onSaved
}) {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [recommendedEmergency, setRecommendedEmergency] = useState([]);

  const [form, setForm] = useState({
    lurah: { nama: '', nip: '', no_wa: '' },
    sekretaris_lurah: { nama: '', nip: '', no_wa: '' },
    babinsa: { nama: '', nip: '', no_wa: '' },
    bhabinkamtibmas: { nama: '', nip: '', no_wa: '' },
    puskesmas: { nama: '', no_wa: '' },
    polsek: { nama: '', no_wa: '' },
    damkar: { nama: '', no_wa: '' }
  });

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const fetchStatus = async () => {
      setLoading(true);
      setError('');
      setSuccess('');
      try {
        const qs = kelurahanName ? `?kelurahan=${encodeURIComponent(kelurahanName)}` : '';
        const res = await api.get(`/aparatur/onboarding-status${qs}`);
        const d = res?.data?.data || res?.data || {};
        if (active && d.pejabat) {
          setForm(prev => ({
            lurah: { ...prev.lurah, ...(d.pejabat.lurah || {}) },
            sekretaris_lurah: { ...prev.sekretaris_lurah, ...(d.pejabat.sekretaris_lurah || {}) },
            babinsa: { ...prev.babinsa, ...(d.pejabat.babinsa || {}) },
            bhabinkamtibmas: { ...prev.bhabinkamtibmas, ...(d.pejabat.bhabinkamtibmas || {}) },
            puskesmas: { ...prev.puskesmas, ...(d.pejabat.puskesmas || {}) },
            polsek: { ...prev.polsek, ...(d.pejabat.polsek || {}) },
            damkar: { ...prev.damkar, ...(d.pejabat.damkar || {}) }
          }));
        }
        if (active && Array.isArray(d.recommendedEmergency)) {
          setRecommendedEmergency(d.recommendedEmergency);
        }
      } catch (_err) {
        // Fallback to empty form cleanly
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchStatus();
    return () => { active = false; };
  }, [isOpen, kelurahanName]);

  if (!isOpen) return null;

  const updateField = (section, field, val) => {
    setForm(prev => ({ ...prev, [section]: { ...prev[section], [field]: val } }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const res = await api.post('/aparatur/onboarding-sync', {
        kelurahan: kelurahanName || undefined,
        kecamatan: kecamatanName || undefined,
        pejabat: form
      });
      setSuccess(res?.message || 'Data pejabat, Babinsa & nomor darurat berhasil disimpan.');
      if (onSaved) onSaved();
      setTimeout(() => { onClose(); }, 900);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Gagal menyimpan data.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3">
      <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="bg-slate-900 text-white px-5 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center">
              <ShieldCheck size={18} />
            </div>
            <div>
              <h2 className="text-sm font-bold">Onboarding Pejabat Kelurahan, Babinsa &amp; Nomor Darurat</h2>
              <p className="text-[11px] text-slate-400">Tersimpan permanen di MySQL &amp; langsung terbaca oleh Direktori Warga dan Kanaya AI</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer"><X size={18} /></button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4 text-xs">
          {loading && (
            <div className="flex items-center gap-2 text-slate-500 py-2">
              <Loader2 size={14} className="animate-spin" /> Memuat data pejabat tersimpan...
            </div>
          )}

          {error && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-2">
              <AlertTriangle size={14} /> {error}
            </div>
          )}
          {success && (
            <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-2">
              <CheckCircle2 size={14} /> {success}
            </div>
          )}

          {/* Section 1: Pejabat Inti Kelurahan */}
          <div className="border border-slate-200 rounded-xl p-3.5 space-y-2.5 bg-slate-50/50">
            <h3 className="font-bold text-slate-800 flex items-center gap-1.5 text-xs uppercase tracking-wider">
              <Building2 size={14} className="text-sky-700" /> 1. Pejabat Inti Kelurahan
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nama Lurah *</label>
                <input required type="text" value={form.lurah.nama} onChange={e => updateField('lurah', 'nama', e.target.value)} placeholder="Contoh: Ahmad Sofyan, S.IP" className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">NIP Lurah (18 digit)</label>
                <input type="text" value={form.lurah.nip} onChange={e => updateField('lurah', 'nip', e.target.value)} placeholder="197608152002121003" className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">No. WA / Telp Kantor</label>
                <input type="text" value={form.lurah.no_wa} onChange={e => updateField('lurah', 'no_wa', e.target.value)} placeholder="0812xxxxxxxx" className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white font-mono" />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nama Sekretaris Lurah</label>
                <input type="text" value={form.sekretaris_lurah.nama} onChange={e => updateField('sekretaris_lurah', 'nama', e.target.value)} placeholder="Opsional" className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">NIP Sekretaris</label>
                <input type="text" value={form.sekretaris_lurah.nip} onChange={e => updateField('sekretaris_lurah', 'nip', e.target.value)} placeholder="Opsional" className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">No. WA Sekretaris</label>
                <input type="text" value={form.sekretaris_lurah.no_wa} onChange={e => updateField('sekretaris_lurah', 'no_wa', e.target.value)} placeholder="0812xxxxxxxx" className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white font-mono" />
              </div>
            </div>
          </div>

          {/* Section 2: Tiga Pilar Keamanan (Babinsa & Bhabinkamtibmas) */}
          <div className="border border-emerald-200 rounded-xl p-3.5 space-y-2.5 bg-emerald-50/40">
            <h3 className="font-bold text-emerald-900 flex items-center gap-1.5 text-xs uppercase tracking-wider">
              <Phone size={14} className="text-emerald-700" /> 2. Tiga Pilar Keamanan Wilayah (Wajib untuk Kanaya AI)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nama Babinsa (TNI AD) *</label>
                <input required type="text" value={form.babinsa.nama} onChange={e => updateField('babinsa', 'nama', e.target.value)} placeholder="Contoh: Serma Dedi Supriadi" className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">NRP / Pangkat</label>
                <input type="text" value={form.babinsa.nip} onChange={e => updateField('babinsa', 'nip', e.target.value)} placeholder="Opsional" className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">No. HP / WA Babinsa *</label>
                <input required type="text" value={form.babinsa.no_wa} onChange={e => updateField('babinsa', 'no_wa', e.target.value)} placeholder="0813xxxxxxxx" className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white font-mono" />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nama Bhabinkamtibmas (Polri)</label>
                <input type="text" value={form.bhabinkamtibmas.nama} onChange={e => updateField('bhabinkamtibmas', 'nama', e.target.value)} placeholder="Contoh: Aipda Agus Maulana" className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">NRP / Pangkat</label>
                <input type="text" value={form.bhabinkamtibmas.nip} onChange={e => updateField('bhabinkamtibmas', 'nip', e.target.value)} placeholder="Opsional" className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">No. HP / WA Bhabinkamtibmas</label>
                <input type="text" value={form.bhabinkamtibmas.no_wa} onChange={e => updateField('bhabinkamtibmas', 'no_wa', e.target.value)} placeholder="0812xxxxxxxx" className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white font-mono" />
              </div>
            </div>
          </div>

          {/* Section 3: Nomor Penting Darurat Wilayah */}
          <div className="border border-amber-200 rounded-xl p-3.5 space-y-2.5 bg-amber-50/40">
            <h3 className="font-bold text-amber-900 flex items-center gap-1.5 text-xs uppercase tracking-wider">
              <Siren size={14} className="text-amber-700" /> 3. Nomor Penting Darurat Wilayah
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Puskesmas / Ambulans Wilayah</label>
                <input type="text" value={form.puskesmas.nama} onChange={e => updateField('puskesmas', 'nama', e.target.value)} placeholder="Contoh: Puskesmas Cikole" className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nomor Telp / WA Puskesmas (Default: 119)</label>
                <input type="text" value={form.puskesmas.no_wa} onChange={e => updateField('puskesmas', 'no_wa', e.target.value)} placeholder="0266-xxxxxx / 119" className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Polsek Wilayah</label>
                <input type="text" value={form.polsek.nama} onChange={e => updateField('polsek', 'nama', e.target.value)} placeholder="Contoh: Polsek Cikole" className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nomor Telp / WA Polsek (Default: 110)</label>
                <input type="text" value={form.polsek.no_wa} onChange={e => updateField('polsek', 'no_wa', e.target.value)} placeholder="0266-xxxxxx / 110" className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Damkar / Posko Bencana Terdekat</label>
                <input type="text" value={form.damkar.nama} onChange={e => updateField('damkar', 'nama', e.target.value)} placeholder="Contoh: Damkar Kota Sukabumi" className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nomor Telp Damkar (Default: 113 / 112)</label>
                <input type="text" value={form.damkar.no_wa} onChange={e => updateField('damkar', 'no_wa', e.target.value)} placeholder="113 / 112" className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white font-mono" />
              </div>
            </div>
            <div className="bg-white/90 border border-amber-200/80 rounded-lg p-2 text-[11px] text-slate-600">
              <strong>Nomor Darurat Jabar / Nasional otomatis aktif di Kanaya AI:</strong>{' '}
              {(recommendedEmergency.length > 0 ? recommendedEmergency : [
                { number: '112', label: 'Darurat Terpadu' },
                { number: '110', label: 'Polisi' },
                { number: '113', label: 'Damkar' },
                { number: '119', label: 'Ambulans PSC' }
              ]).slice(0, 5).map(e => `${e.number} (${e.label.split(' ')[0]})`).join(' • ')}
            </div>
          </div>

          {/* Footer */}
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-semibold cursor-pointer">Batal</button>
            <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer disabled:opacity-50">
              <Save size={14} /> {saving ? 'Menyimpan ke DB...' : 'Simpan Pejabat & Nomor Darurat'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
