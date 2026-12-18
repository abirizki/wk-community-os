import React, { useState, useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  MapPin, ExternalLink, Compass, Layers, Users, HeartPulse, Clock,
  Building2, ShieldCheck, CheckCircle2
} from 'lucide-react';
import { api } from '../utils/api';

// Koordinat resmi 33 Kelurahan (7 Kecamatan) Kota Sukabumi
const SUKABUMI_33_COORDS = {
  // 1. Kec. Gunungpuyuh (32.72.01)
  '32.72.01.1001': { lat: -6.9114, lng: 106.9145 }, // Gunungpuyuh
  '32.72.01.1002': { lat: -6.9062, lng: 106.9188 }, // Karamat
  '32.72.01.1003': { lat: -6.9045, lng: 106.9065 }, // Karangtengah
  '32.72.01.1004': { lat: -6.9178, lng: 106.9182 }, // Sriwidari
  // 2. Kec. Warudoyong (32.72.02)
  '32.72.02.1001': { lat: -6.9242, lng: 106.9168 }, // Benteng
  '32.72.02.1002': { lat: -6.9355, lng: 106.9052 }, // Dayeuhluhur
  '32.72.02.1003': { lat: -6.9235, lng: 106.9228 }, // Nyomplong
  '32.72.02.1004': { lat: -6.9195, lng: 106.9068 }, // Sukakarya
  '32.72.02.1005': { lat: -6.9265, lng: 106.9124 }, // Warudoyong
  // 3. Kec. Cikole (32.72.03)
  '32.72.03.1001': { lat: -6.9181, lng: 106.9277 }, // Cikole
  '32.72.03.1002': { lat: -6.9048, lng: 106.9362 }, // Cisarua
  '32.72.03.1003': { lat: -6.9195, lng: 106.9221 }, // Gunungparang
  '32.72.03.1004': { lat: -6.9224, lng: 106.9275 }, // Kebonjati
  '32.72.03.1005': { lat: -6.9125, lng: 106.9296 }, // Selabatu
  '32.72.03.1006': { lat: -6.9198, lng: 106.9425 }, // Subangjaya
  // 4. Kec. Citamiang (32.72.04)
  '32.72.04.1001': { lat: -6.9318, lng: 106.9212 }, // Cikondang
  '32.72.04.1002': { lat: -6.9324, lng: 106.9288 }, // Citamiang
  '32.72.04.1003': { lat: -6.9286, lng: 106.9255 }, // Danalumpue / Tipar
  '32.72.04.1004': { lat: -6.9292, lng: 106.9334 }, // Gedongpanjang
  '32.72.04.1005': { lat: -6.9375, lng: 106.9352 }, // Nanggeleng
  // 5. Kec. Baros (32.72.05)
  '32.72.05.1001': { lat: -6.9522, lng: 106.9331 }, // Baros
  '32.72.05.1002': { lat: -6.9478, lng: 106.9265 }, // Jayaraksa
  '32.72.05.1003': { lat: -6.9452, lng: 106.9358 }, // Jayamekar
  '32.72.05.1004': { lat: -6.9562, lng: 106.9242 }, // Sudajaya Hilir
  // 6. Kec. Cibeureum (32.72.06)
  '32.72.06.1001': { lat: -6.9365, lng: 106.9542 }, // Babakan
  '32.72.06.1002': { lat: -6.9412, lng: 106.9526 }, // Cibeureumhilir
  '32.72.06.1003': { lat: -6.9488, lng: 106.9465 }, // Limusnunggal
  '32.72.06.1004': { lat: -6.9552, lng: 106.9535 }, // Sindangpalay
  // 7. Kec. Lembursitu (32.72.07)
  '32.72.07.1001': { lat: -6.9685, lng: 106.9125 }, // Cikundul
  '32.72.07.1002': { lat: -6.9568, lng: 106.9012 }, // Cipanengah
  '32.72.07.1003': { lat: -6.9585, lng: 106.9082 }, // Lembursitu
  '32.72.07.1004': { lat: -6.9612, lng: 106.9185 }, // Sindangsari
  '32.72.07.1005': { lat: -6.9482, lng: 106.9025 }  // Situmekar
};

const DEFAULT_CENTER = { lat: -6.9224, lng: 106.9275 };

function parseLatLng(coordStr) {
  if (!coordStr || typeof coordStr !== 'string') return null;
  const parts = coordStr.split(',').map(s => Number(s.trim()));
  if (parts.length === 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
    return { lat: parts[0], lng: parts[1] };
  }
  return null;
}

function getMarkerStyle(item, { isActiveKel, isSameKec, metricMode }) {
  if (metricMode === 'stunting') {
    const val = item.metrics?.kasus_stunting || 0;
    const color = val >= 4 ? '#dc2626' : val >= 3 ? '#d97706' : '#059669';
    return { color, fillColor: color, radius: isActiveKel ? 11 : 8, fillOpacity: 0.85, weight: isActiveKel ? 3 : 2 };
  }
  if (metricMode === 'desil') {
    const val = item.metrics?.kemiskinan_ekstrem_desil_1_2 || 0;
    const color = val >= 30 ? '#dc2626' : val >= 20 ? '#d97706' : '#059669';
    return { color, fillColor: color, radius: isActiveKel ? 11 : 8, fillOpacity: 0.85, weight: isActiveKel ? 3 : 2 };
  }
  if (metricMode === 'sla') {
    const val = item.metrics?.sla_proses_surat_jam || 0;
    const color = val >= 2.4 ? '#dc2626' : val >= 1.9 ? '#d97706' : '#059669';
    return { color, fillColor: color, radius: isActiveKel ? 11 : 8, fillOpacity: 0.85, weight: isActiveKel ? 3 : 2 };
  }
  // Default: 'wilayah' mode
  if (isActiveKel) {
    return { color: '#f59e0b', fillColor: '#0284c7', radius: 12, fillOpacity: 0.95, weight: 3.5 };
  }
  if (isSameKec) {
    return { color: '#ffffff', fillColor: '#0d9488', radius: 9, fillOpacity: 0.85, weight: 2 };
  }
  return { color: '#ffffff', fillColor: '#64748b', radius: 7, fillOpacity: 0.72, weight: 1.5 };
}

export default function KelurahanGeoMap({
  kelurahan = 'Kebonjati',
  kecamatan = 'Cikole',
  kodeKelurahan = null,
  kodeKecamatan = null,
  defaultScope = 'kelurahan', // 'kelurahan' | 'kecamatan' | 'kota'
  roleMode = 'admin_kelurahan', // 'admin_kelurahan' | 'lurah' | 'camat' | 'walikota' | 'superadmin'
  facilities = [],
  rwStats = [],
  height = 'h-80'
}) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const tileLayerRef = useRef(null);
  const markersLayerRef = useRef(null);

  const [scopeMode, setScopeMode] = useState(defaultScope);
  const [basemap, setBasemap] = useState('street'); // 'street' | 'topo' | 'satellite'
  const [metricMode, setMetricMode] = useState(
    ['walikota', 'camat'].includes(roleMode) ? 'stunting' : 'wilayah'
  );
  const [allKelurahan, setAllKelurahan] = useState([]);
  const [selectedKel, setSelectedKel] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const fetchGeoLegend = async () => {
      setLoading(true);
      try {
        const res = await api.get('/wilayah/geo-legend');
        const list = res?.data?.kelurahan || res?.data?.data?.kelurahan || [];
        if (active && Array.isArray(list)) {
          const enriched = list.map(k => ({
            ...k,
            coord: SUKABUMI_33_COORDS[k.kode_kelurahan] || DEFAULT_CENTER
          }));
          setAllKelurahan(enriched);

          // Select caller's own kelurahan by default
          const match = enriched.find(k =>
            (kodeKelurahan && k.kode_kelurahan === kodeKelurahan) ||
            String(k.nama_kelurahan || '').toLowerCase() === String(kelurahan || '').toLowerCase()
          ) || enriched[0] || null;
          setSelectedKel(match);
        }
      } catch (_err) {
        // Silent graceful fallback
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchGeoLegend();
    return () => { active = false; };
  }, [kelurahan, kodeKelurahan]);

  const activeUserKel = useMemo(() => {
    return allKelurahan.find(k =>
      (kodeKelurahan && k.kode_kelurahan === kodeKelurahan) ||
      String(k.nama_kelurahan || '').toLowerCase() === String(kelurahan || '').toLowerCase()
    ) || null;
  }, [allKelurahan, kelurahan, kodeKelurahan]);

  const effectiveKodeKec = kodeKecamatan || activeUserKel?.kode_kecamatan || '32.72.03';

  const visibleKelurahan = useMemo(() => {
    if (scopeMode === 'kelurahan' && activeUserKel) {
      return [activeUserKel];
    }
    if (scopeMode === 'kecamatan') {
      const inKec = allKelurahan.filter(k => k.kode_kecamatan === effectiveKodeKec);
      return inKec.length > 0 ? inKec : allKelurahan;
    }
    return allKelurahan;
  }, [allKelurahan, scopeMode, activeUserKel, effectiveKodeKec]);

  // Initialize Leaflet Map once (NO <iframe> — 100% immune to CSP frame-src blocking!)
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [DEFAULT_CENTER.lat, DEFAULT_CENTER.lng],
      zoom: 14,
      zoomControl: true,
      scrollWheelZoom: false
    });

    // Esri ArcGIS Online Public Basemap (100% gratis tanpa API key, bebas blokir 403 & bebas pesan "API key required")
    tileLayerRef.current = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
      {
        attribution: 'Tiles &copy; Esri &mdash; Sumber: Esri, HERE, Garmin, OpenStreetMap',
        maxZoom: 19
      }
    ).addTo(map);

    markersLayerRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      tileLayerRef.current = null;
      markersLayerRef.current = null;
    };
  }, []);

  // Switch basemap dynamically (Esri Street / Esri Topo / Esri Satellite — all 100% free & keyless)
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    const urlMap = {
      street: {
        url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
        attr: 'Tiles &copy; Esri &mdash; Sumber: Esri, HERE, Garmin, OpenStreetMap'
      },
      topo: {
        url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
        attr: 'Tiles &copy; Esri &mdash; Topografi & Batas Wilayah'
      },
      satellite: {
        url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        attr: 'Tiles &copy; Esri &mdash; Citra Satelit'
      }
    };
    const cfg = urlMap[basemap] || urlMap.street;
    const layer = L.tileLayer(cfg.url, { attribution: cfg.attr, maxZoom: 19 });
    layer.addTo(map);
    tileLayerRef.current = layer;
  }, [basemap]);

  // Re-render markers & fit bounds whenever scope, metric, or data changes
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    const latLngs = [];

    visibleKelurahan.forEach((item) => {
      const { lat, lng } = item.coord || DEFAULT_CENTER;
      const isActiveKel = activeUserKel && item.kode_kelurahan === activeUserKel.kode_kelurahan;
      const isSameKec = item.kode_kecamatan === effectiveKodeKec;
      const style = getMarkerStyle(item, { isActiveKel, isSameKec, metricMode });

      const marker = L.circleMarker([lat, lng], style);
      marker.bindTooltip(
        `<strong>Kel. ${item.nama_kelurahan}</strong> (Kec. ${item.nama_kecamatan})<br/>` +
        `Warga: ${(item.metrics?.total_penduduk || 0).toLocaleString('id-ID')} • Stunting: ${item.metrics?.kasus_stunting || 0} • SLA: ${item.metrics?.sla_proses_surat_jam || 0}j`,
        { direction: 'top', offset: [0, -8] }
      );
      marker.on('click', () => {
        setSelectedKel(item);
      });
      marker.addTo(layer);
      latLngs.push([lat, lng]);
    });

    // Render facility pins when focused on own kelurahan
    if (scopeMode === 'kelurahan' && Array.isArray(facilities)) {
      facilities.slice(0, 12).forEach((f) => {
        const parsed = parseLatLng(f.koordinat_lat_lng || f.koordinat);
        if (!parsed) return;
        const fMarker = L.circleMarker([parsed.lat, parsed.lng], {
          color: '#ffffff',
          fillColor: '#7c3aed',
          radius: 7,
          fillOpacity: 0.9,
          weight: 2
        });
        fMarker.bindTooltip(`<strong>${f.nama_fasilitas || f.nama_sekolah || 'Fasilitas'}</strong><br/>${f.jenis_fasilitas || f.jenjang || 'Fasilitas Wilayah'}`);
        fMarker.addTo(layer);
        latLngs.push([parsed.lat, parsed.lng]);
      });
    }

    if (latLngs.length === 1) {
      map.setView(latLngs[0], 15, { animate: true });
    } else if (latLngs.length > 1) {
      map.fitBounds(L.latLngBounds(latLngs), { padding: [28, 28], maxZoom: 15, animate: true });
    }
  }, [visibleKelurahan, scopeMode, metricMode, activeUserKel, effectiveKodeKec, facilities]);

  const focused = selectedKel || activeUserKel;
  const gmapsUrl = focused?.coord
    ? `https://www.google.com/maps/search/?api=1&query=${focused.coord.lat},${focused.coord.lng}`
    : `https://www.google.com/maps/search/?api=1&query=${DEFAULT_CENTER.lat},${DEFAULT_CENTER.lng}`;

  const kecCount = useMemo(
    () => allKelurahan.filter(k => k.kode_kecamatan === effectiveKodeKec).length,
    [allKelurahan, effectiveKodeKec]
  );

  return (
    <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs">
      {/* Top Toolbar: Title + 3 Scope Toggles + Metric Color Mode */}
      <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50/80">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-sky-600 text-white flex items-center justify-center shadow-xs">
            <Compass size={16} />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 leading-tight">
              Peta Geografis &amp; Legend Wilayah — {scopeMode === 'kota' ? 'Kota Sukabumi (33 Kelurahan)' : scopeMode === 'kecamatan' ? `Kec. ${focused?.nama_kecamatan || kecamatan}` : `Kel. ${focused?.nama_kelurahan || kelurahan}`}
            </h3>
            <p className="text-[11px] text-slate-500">
              Klik titik kelurahan pada peta untuk melihat legend &amp; profil lengkap wilayah
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* 3 Scope Toggles */}
          <div className="inline-flex rounded-xl bg-slate-200/70 p-0.5 text-[11px] font-semibold">
            {!['walikota'].includes(roleMode) && (
              <button
                type="button"
                onClick={() => setScopeMode('kelurahan')}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${scopeMode === 'kelurahan' ? 'bg-white text-sky-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'}`}
              >
                Kelurahan Saya
              </button>
            )}
            <button
              type="button"
              onClick={() => setScopeMode('kecamatan')}
              className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${scopeMode === 'kecamatan' ? 'bg-white text-sky-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'}`}
            >
              1 Kecamatan ({kecCount || 6})
            </button>
            <button
              type="button"
              onClick={() => setScopeMode('kota')}
              className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${scopeMode === 'kota' ? 'bg-white text-sky-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'}`}
            >
              1 Kota ({allKelurahan.length || 33})
            </button>
          </div>

          {/* Metric Color Selector */}
          <select
            value={metricMode}
            onChange={(e) => setMetricMode(e.target.value)}
            className="text-[11px] font-semibold border border-slate-200 rounded-xl px-2.5 py-1.5 bg-white text-slate-700"
            title="Mode Warna Legend Peta"
          >
            <option value="wilayah">Warna: Status Wilayah</option>
            <option value="stunting">Warna: Risiko Stunting</option>
            <option value="desil">Warna: Desil 1–2</option>
            <option value="sla">Warna: Kecepatan SLA</option>
          </select>

          {/* Basemap Switcher (Peta Jalan / Topografi / Satelit) */}
          <div className="inline-flex rounded-xl bg-slate-200/70 p-0.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setBasemap('street')}
              className={`px-2 py-1 rounded-lg transition cursor-pointer ${basemap === 'street' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'}`}
            >
              Peta
            </button>
            <button
              type="button"
              onClick={() => setBasemap('topo')}
              className={`px-2 py-1 rounded-lg transition cursor-pointer ${basemap === 'topo' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'}`}
            >
              Topo
            </button>
            <button
              type="button"
              onClick={() => setBasemap('satellite')}
              className={`px-2 py-1 rounded-lg transition cursor-pointer ${basemap === 'satellite' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'}`}
            >
              Satelit
            </button>
          </div>
        </div>
      </div>

      {/* Main Split: Native Leaflet Map (8 cols) + Legend & Kelurahan Info Card (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        <div className={`lg:col-span-8 relative z-0 ${height}`}>
          <div ref={mapContainerRef} className="w-full h-full min-h-[300px]" />
          {loading && (
            <div className="absolute inset-0 bg-white/70 flex items-center justify-center text-xs font-semibold text-slate-600 z-[400]">
              Memuat peta 33 kelurahan Kota Sukabumi...
            </div>
          )}
        </div>

        {/* Interactive Legend & Selected Kelurahan Info Card */}
        <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-slate-100 p-3.5 space-y-3 bg-white flex flex-col justify-between">
          {/* Legend Box */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                <Layers size={12} className="text-sky-600" /> Legend Peta
              </span>
              <a
                href={gmapsUrl}
                target="_blank"
                rel="noreferrer"
                className="text-[11px] font-semibold text-sky-700 hover:underline inline-flex items-center gap-1"
              >
                Google Maps <ExternalLink size={11} />
              </a>
            </div>

            {metricMode === 'wilayah' ? (
              <div className="grid grid-cols-2 gap-1.5 text-[11px] text-slate-700">
                <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-sky-600 border-2 border-amber-400 shrink-0" /> Kelurahan Aktif</div>
                <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-teal-600 shrink-0" /> Se-Kecamatan</div>
                <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-slate-500 shrink-0" /> Kelurahan 1 Kota</div>
                <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-violet-600 shrink-0" /> Fasilitas Wilayah</div>
              </div>
            ) : (
              <div className="flex items-center gap-3 text-[11px] text-slate-700">
                <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-emerald-600" /> Aman/Cepat</span>
                <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-amber-600" /> Waspada</span>
                <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-red-600" /> Prioritas</span>
              </div>
            )}
          </div>

          {/* Selected Kelurahan Detail Info Card */}
          {focused ? (
            <div className="rounded-xl border border-sky-200/80 bg-sky-50/40 p-3 space-y-2.5 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] font-mono font-semibold text-sky-700">{focused.kode_kelurahan}</span>
                  <h4 className="text-sm font-extrabold text-slate-900 leading-tight">Kelurahan {focused.nama_kelurahan}</h4>
                  <p className="text-[11px] text-slate-500">Kec. {focused.nama_kecamatan}, Kota Sukabumi</p>
                </div>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  focused.is_pilot_hub ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
                }`}>
                  {focused.is_pilot_hub ? 'LIVE' : 'BASELINE'}
                </span>
              </div>

              <div className="text-[11px] text-slate-700 flex items-center gap-1.5">
                <Building2 size={12} className="text-sky-600 shrink-0" />
                <span className="truncate">Lurah: <strong>{focused.nama_lurah || '-'}</strong></span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <div className="bg-white rounded-lg p-2 border border-slate-200/80">
                  <span className="text-[10px] text-slate-500 flex items-center gap-1"><Users size={10} /> Penduduk / KK</span>
                  <p className="font-bold text-slate-900 mt-0.5">
                    {(focused.metrics?.total_penduduk || 0).toLocaleString('id-ID')} <span className="text-[10px] font-normal text-slate-500">/ {focused.metrics?.total_kk || 0} KK</span>
                  </p>
                </div>
                <div className="bg-white rounded-lg p-2 border border-slate-200/80">
                  <span className="text-[10px] text-slate-500 flex items-center gap-1"><MapPin size={10} /> Struktur</span>
                  <p className="font-bold text-slate-900 mt-0.5">{focused.jumlah_rw} RW • {focused.jumlah_rt} RT</p>
                </div>
                <div className="bg-white rounded-lg p-2 border border-slate-200/80">
                  <span className="text-[10px] text-slate-500 flex items-center gap-1"><HeartPulse size={10} /> Stunting / Desil 1–2</span>
                  <p className="font-bold text-slate-900 mt-0.5">
                    <span className="text-rose-700">{focused.metrics?.kasus_stunting || 0}</span> / <span className="text-amber-700">{focused.metrics?.kemiskinan_ekstrem_desil_1_2 || 0}</span>
                  </p>
                </div>
                <div className="bg-white rounded-lg p-2 border border-slate-200/80">
                  <span className="text-[10px] text-slate-500 flex items-center gap-1"><Clock size={10} /> Rerata SLA Surat</span>
                  <p className="font-bold text-emerald-700 mt-0.5">{focused.metrics?.sla_proses_surat_jam || 0} jam</p>
                </div>
              </div>
            </div>
          ) : (
            <div className="text-xs text-slate-400 py-4 text-center">Klik pin kelurahan di peta untuk melihat detail.</div>
          )}

          {/* Quick RW Strip if provided */}
          {rwStats && rwStats.length > 0 && scopeMode === 'kelurahan' && (
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
              <span className="flex items-center gap-1"><CheckCircle2 size={12} className="text-emerald-600" /> {rwStats.length} RW terpantau aktif</span>
              <span className="flex items-center gap-1"><ShieldCheck size={12} className="text-sky-600" /> Data Makro Publik</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
