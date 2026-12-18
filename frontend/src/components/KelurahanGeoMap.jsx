import React, { useState, useMemo } from 'react';
import { MapPin, ExternalLink, Building2, HeartPulse, GraduationCap, Compass } from 'lucide-react';

// Koordinat resmi kelurahan/kecamatan Kota Sukabumi (OpenStreetMap, 100% gratis tanpa API key)
const KELURAHAN_COORDS = {
  cikole: { lat: -6.9181, lng: 106.9277, kecamatan: 'Cikole' },
  kebonjati: { lat: -6.9212, lng: 106.9254, kecamatan: 'Cikole' },
  cisarua: { lat: -6.9098, lng: 106.9355, kecamatan: 'Cikole' },
  gunungparang: { lat: -6.9195, lng: 106.9211, kecamatan: 'Cikole' },
  selabatu: { lat: -6.9125, lng: 106.9296, kecamatan: 'Cikole' },
  subangjaya: { lat: -6.9228, lng: 106.9421, kecamatan: 'Cikole' },
  gunungpuyuh: { lat: -6.9114, lng: 106.9145, kecamatan: 'Gunungpuyuh' },
  warudoyong: { lat: -6.9265, lng: 106.9124, kecamatan: 'Warudoyong' },
  citamiang: { lat: -6.9324, lng: 106.9288, kecamatan: 'Citamiang' },
  baros: { lat: -6.9522, lng: 106.9331, kecamatan: 'Baros' },
  cibeureum: { lat: -6.9412, lng: 106.9526, kecamatan: 'Cibeureum' },
  lembursitu: { lat: -6.9585, lng: 106.9062, kecamatan: 'Lembursitu' }
};

function parseLatLng(coordStr) {
  if (!coordStr || typeof coordStr !== 'string') return null;
  const parts = coordStr.split(',').map(s => Number(s.trim()));
  if (parts.length === 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
    return { lat: parts[0], lng: parts[1] };
  }
  return null;
}

export default function KelurahanGeoMap({
  kelurahan = 'Kebonjati',
  kecamatan = 'Cikole',
  facilities = [],
  rwStats = [],
  height = 'h-72'
}) {
  const key = String(kelurahan || 'kebonjati').toLowerCase().replace(/\s+/g, '');
  const baseCoord = KELURAHAN_COORDS[key] || { lat: -6.9212, lng: 106.9254, kecamatan: kecamatan || 'Cikole' };

  const points = useMemo(() => {
    const list = [
      {
        id: 'kantor',
        name: `Kantor Kelurahan ${kelurahan}`,
        category: 'Kantor Pemerintahan',
        lat: baseCoord.lat,
        lng: baseCoord.lng,
        icon: Building2
      }
    ];
    for (const f of (facilities || []).slice(0, 8)) {
      const parsed = parseLatLng(f.koordinat_lat_lng || f.koordinat);
      if (parsed) {
        list.push({
          id: f.id || f.nama_fasilitas || f.nama_sekolah || f.nama_usaha,
          name: f.nama_fasilitas || f.nama_sekolah || f.nama_usaha || 'Fasilitas Wilayah',
          category: f.jenis_fasilitas || f.jenjang || f.kategori || 'Fasilitas',
          lat: parsed.lat,
          lng: parsed.lng,
          icon: f.jenjang ? GraduationCap : HeartPulse
        });
      }
    }
    return list;
  }, [kelurahan, baseCoord, facilities]);

  const [activePoint, setActivePoint] = useState(points[0]);
  const center = activePoint || points[0];
  const delta = 0.008;
  const bbox = `${(center.lng - delta).toFixed(5)},${(center.lat - delta).toFixed(5)},${(center.lng + delta).toFixed(5)},${(center.lat + delta).toFixed(5)}`;
  const osmUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${center.lat.toFixed(5)},${center.lng.toFixed(5)}`;
  const gmapsUrl = `https://www.google.com/maps/search/?api=1&query=${center.lat},${center.lng}`;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs">
      <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center">
            <Compass size={16} />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">Peta Geografis Wilayah — Kelurahan {kelurahan}</h3>
            <p className="text-[11px] text-slate-500">
              Kec. {kecamatan || baseCoord.kecamatan}, Kota Sukabumi • Koordinat {center.lat.toFixed(4)}, {center.lng.toFixed(4)}
            </p>
          </div>
        </div>
        <a
          href={gmapsUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold transition"
        >
          <ExternalLink size={12} /> Buka Google Maps
        </a>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Interactive OpenStreetMap Viewport */}
        <div className={`lg:col-span-8 relative bg-slate-100 ${height}`}>
          <iframe
            title={`Peta Kelurahan ${kelurahan}`}
            src={osmUrl}
            className="w-full h-full border-0"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
          />
        </div>

        {/* Interactive Landmark & RW Summary Sidebar */}
        <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-slate-100 p-3 space-y-2.5 bg-white max-h-72 overflow-y-auto">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Titik Lokasi &amp; Fasilitas</p>
          <div className="space-y-1.5">
            {points.map((pt) => {
              const Icon = pt.icon || MapPin;
              const isSelected = activePoint?.id === pt.id;
              return (
                <button
                  key={pt.id}
                  type="button"
                  onClick={() => setActivePoint(pt)}
                  className={`w-full text-left px-2.5 py-2 rounded-xl border text-xs flex items-center gap-2 transition cursor-pointer ${
                    isSelected
                      ? 'bg-sky-50 border-sky-300 text-sky-900 font-semibold'
                      : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Icon size={14} className={isSelected ? 'text-sky-600 shrink-0' : 'text-slate-400 shrink-0'} />
                  <div className="min-w-0">
                    <div className="truncate">{pt.name}</div>
                    <div className="text-[10px] text-slate-400 truncate">{pt.category}</div>
                  </div>
                </button>
              );
            })}
          </div>

          {rwStats && rwStats.length > 0 && (
            <div className="pt-2 border-t border-slate-100 space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Sebaran RW ({rwStats.length} RW)</p>
              <div className="grid grid-cols-2 gap-1.5">
                {rwStats.slice(0, 6).map((r, i) => (
                  <div key={r.rw || i} className="px-2 py-1.5 rounded-lg bg-slate-50 border border-slate-200/70 text-[11px]">
                    <span className="font-bold text-slate-800">RW {r.rw}</span>
                    <span className="block text-[10px] text-slate-500">{r.total_warga ?? r.warga ?? 0} jiwa</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
