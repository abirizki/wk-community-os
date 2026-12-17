/**
 * src/services/kanaya.gemini.js
 * Lightweight Native-Fetch Gemini Client for Kanaya AI v2 (Free-Tier & Future-Proof)
 * - Zero external dependencies (uses Node 20/22 global fetch)
 * - Automatic Dynamic Model Discovery (`GET /v1beta/models`) when a model alias is retired (404)
 * - Caches active working model in memory for fast 1-shot requests
 * - Supports both Google AI Studio (`AIza...`) and Vertex AI Express Mode (`AQ....`) keys via `x-goog-api-key`
 * - Strict Database & SOP Grounding + Role Scope enforcement
 * - Automatic graceful fallback on missing key, 429 rate limit, or timeout
 */

const DEFAULT_MODEL = 'gemini-flash-latest';
const REQUEST_TIMEOUT_MS = 10000;
const WEB_SEARCH_TIMEOUT_MS = 15000;
const DISCOVERY_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

let cachedWorkingModel = null;
let discoveredModelsCache = { models: [], fetchedAt: 0 };

function isGeminiConfigured() {
  const key = String(process.env.GEMINI_API_KEY || '').trim();
  return key.length >= 20 && !key.toLowerCase().includes('your_gemini_api_key');
}

function detectKeyType() {
  const key = String(process.env.GEMINI_API_KEY || '').trim();
  if (!isGeminiConfigured()) return 'none';
  if (key.startsWith('AQ.')) return 'vertex-express';
  return 'ai-studio';
}

function getActiveModelName() {
  return cachedWorkingModel || String(process.env.GEMINI_MODEL || DEFAULT_MODEL).trim();
}

/**
 * Dynamically discover active Gemini Flash models enabled for this AI Studio API key
 * so Kanaya AI never breaks when Google deprecates older model versions.
 */
async function discoverAiStudioModels(apiKey) {
  const now = Date.now();
  if (discoveredModelsCache.models.length > 0 && (now - discoveredModelsCache.fetchedAt) < DISCOVERY_CACHE_TTL_MS) {
    return discoveredModelsCache.models;
  }

  try {
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=100', {
      method: 'GET',
      headers: { 'x-goog-api-key': apiKey },
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(5000) : undefined
    });
    if (!res.ok) return [];

    const json = await res.json();
    const candidates = (json?.models || [])
      .filter(m =>
        Array.isArray(m.supportedGenerationMethods) &&
        m.supportedGenerationMethods.includes('generateContent') &&
        typeof m.name === 'string' &&
        m.name.includes('gemini') &&
        !m.name.includes('embedding') &&
        !m.name.includes('tts') &&
        !m.name.includes('image') &&
        !m.name.includes('robotics') &&
        !m.name.includes('computer-use')
      )
      .map(m => m.name.replace(/^models\//, ''));

    // Prioritize fast free-tier friendly flash models (latest / lite / flash)
    const scored = candidates.sort((a, b) => {
      const score = (name) => {
        let s = 0;
        if (name.includes('flash')) s += 50;
        if (name.includes('latest')) s += 20;
        if (name.includes('3.') || name.includes('3-')) s += 15;
        if (name.includes('2.5')) s += 10;
        if (name.includes('lite')) s += 8;
        if (name.includes('pro')) s += 5;
        if (name.includes('thinking') || name.includes('exp')) s -= 10;
        return s;
      };
      return score(b) - score(a);
    });

    const top = scored.slice(0, 4);
    if (top.length > 0) {
      discoveredModelsCache = { models: top, fetchedAt: now };
    }
    return top;
  } catch (_err) {
    return [];
  }
}

function buildSystemInstruction(context, scopeLabel, groundedData, matchedSop, enableWebSearch = false) {
  return [
    'Anda adalah **Kanaya**, Asisten Layanan Publik resmi **BumiWarga** (Provinsi Jawa Barat).',
    'ATURAN WAJIB (TIDAK BOLEH DILANGGAR):',
    '1. Gunakan Bahasa Indonesia yang ramah, sopan, hangat, dan mudah dipahami masyarakat. Jika pengguna bertanya dalam Bahasa Sunda (seperti "saha", "ari", "kumaha", "punten"), jawablah dengan Bahasa Sunda lemes yang sopan dan hangat (atau campuran Sunda-Indonesia yang ramah).',
    '2. DILARANG KERAS MENYEBUT ISTILAH TEKNIS / TECH STACK: Jangan pernah menyebut kata seperti "database", "MySQL", "tabel", "API", "server", "Node.js", "React", "JSON", "query", "endpoint", "Heap", "RPM", "P95", "Error 5xx", "HTTP 404", "Gemini", "LLM", "Google Search Grounding", "mode deterministik", atau nama file/service internal. Gunakan selalu bahasa layanan publik yang manusiawi (misalnya: "Buku Kontak Wilayah", "catatan pelayanan kelurahan", "kondisi layanan berjalan lancar", "kapasitas memori").',
    enableWebSearch
      ? '3. Untuk pertanyaan pejabat publik atau layanan pemerintahan Jawa Barat & Kota Sukabumi (seperti Gubernur Jabar, Wali Kota Sukabumi, layanan Sapawarga/Disdukcapil), gunakan fakta dari referensi resmi di bawah serta informasi publik terkini bila tersedia. Jangan mengarang.'
      : '3. HANYA gunakan angka, status, nama pejabat, nomor kontak, dan fakta yang tersedia di referensi resmi di bawah. DILARANG mengarang nama pejabat, nomor WA, atau status surat.',
    '4. Jika suatu data wilayah (seperti nama Ketua RT atau nomor WA Babinsa) belum tersedia, sampaikan dengan sopan bahwa data tersebut belum dilengkapi oleh pihak Kelurahan pada Buku Kontak Wilayah.',
    '5. Patuhi kewenangan peran pengguna. Jangan menjanjikan akses ke data di luar wilayah atau hak pengguna.',
    '6. Untuk keputusan penting (kelayakan bansos final, diagnosis medis, pengesahan TTE Lurah), jelaskan prosedurnya dan arahkan ke petugas atau musyawarah kelurahan.',
    '7. Gunakan format Markdown ringan (bullet point dan **bold** pada nama/nomor/angka penting), singkat dan padat (maksimal 180 kata).',
    '',
    'PROFIL PENGGUNA:',
    JSON.stringify({
      nama: context.nama,
      peran: context.role,
      wilayah: scopeLabel
    }),
    '',
    'DATA REFERENSI RESMI:',
    JSON.stringify(groundedData || {}),
    '',
    matchedSop
      ? `PANDUAN LAYANAN RESMI:\nJudul: ${matchedSop.title}\nSumber: ${matchedSop.source_name}\nIsi:\n${matchedSop.body}`
      : ''
  ].join('\n');
}

async function tryGenerate(url, apiKey, payload, timeoutMs = REQUEST_TIMEOUT_MS) {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey
    },
    body: JSON.stringify(payload),
    signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout
      ? AbortSignal.timeout(timeoutMs)
      : undefined
  });

  if (response.status === 429) {
    return { ok: false, rateLimited: true, status: 429 };
  }

  if (!response.ok) {
    let shortMsg = '';
    try {
      const errJson = await response.json();
      shortMsg = errJson?.error?.message ? String(errJson.error.message).slice(0, 70) : '';
    } catch (_e) {
      // ignore non-json error body
    }
    return { ok: false, status: response.status, message: shortMsg };
  }

  const json = await response.json();
  const text = json?.candidates?.[0]?.content?.parts
    ?.map(p => p.text || '')
    .join('')
    .trim();

  if (!text) return { ok: false, status: 200, message: 'EMPTY_RESPONSE' };
  return { ok: true, text };
}

async function generateGroundedReply({ message, history = [], context, scopeLabel, groundedData, matchedSop = null, enableWebSearch = false }) {
  if (!isGeminiConfigured()) {
    return { usedGemini: false, reason: 'NO_API_KEY' };
  }

  const apiKey = String(process.env.GEMINI_API_KEY).trim();
  const isVertexKey = apiKey.startsWith('AQ.');
  const envModel = String(process.env.GEMINI_MODEL || '').trim();

  const contents = [];
  for (const turn of (history || []).slice(-8)) {
    if (!turn || !turn.content) continue;
    contents.push({
      role: turn.role === 'user' ? 'user' : 'model',
      parts: [{ text: String(turn.content).slice(0, 1000) }]
    });
  }
  contents.push({
    role: 'user',
    parts: [{ text: String(message).slice(0, 2000) }]
  });

  const basePayload = {
    systemInstruction: {
      parts: [{ text: buildSystemInstruction(context, scopeLabel, groundedData, matchedSop, enableWebSearch) }]
    },
    contents,
    generationConfig: {
      temperature: 0.25,
      maxOutputTokens: 512,
      topP: 0.9
    }
  };
  const payload = enableWebSearch
    ? { ...basePayload, tools: [{ google_search: {} }] }
    : basePayload;

  // Initial model priority list (put cachedWorkingModel first for 1-shot speed)
  const initialModels = Array.from(new Set([
    cachedWorkingModel,
    envModel || DEFAULT_MODEL,
    'gemini-flash-latest',
    'gemini-2.5-flash-lite'
  ].filter(Boolean)));

  const buildUrl = (m) => isVertexKey
    ? `https://aiplatform.googleapis.com/v1/publishers/google/models/${encodeURIComponent(m)}:generateContent`
    : `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`;

  const attempts = [];
  let saw404 = false;
  const timeoutMs = enableWebSearch ? WEB_SEARCH_TIMEOUT_MS : REQUEST_TIMEOUT_MS;

  for (const model of initialModels) {
    try {
      let res = await tryGenerate(buildUrl(model), apiKey, payload, timeoutMs);
      // If Google Search tool is unsupported on a specific model/tier (400), retry cleanly without tools
      if (!res.ok && res.status === 400 && enableWebSearch) {
        res = await tryGenerate(buildUrl(model), apiKey, basePayload, REQUEST_TIMEOUT_MS);
      }
      if (res.rateLimited) return { usedGemini: false, reason: 'RATE_LIMITED_FREE_TIER' };
      if (res.ok) {
        cachedWorkingModel = model;
        return { usedGemini: true, model, reply: res.text, webSearchUsed: enableWebSearch };
      }
      if (res.status === 404) saw404 = true;
      attempts.push(`${model}=${res.status}${res.message ? `:${res.message}` : ''}`);
    } catch (err) {
      attempts.push(`${model}=${err.name === 'TimeoutError' ? 'TIMEOUT' : 'NET_ERR'}`);
    }
  }

  // If AI Studio key hit 404 on static aliases, dynamically discover active models for this key!
  if (!isVertexKey && saw404) {
    const discovered = await discoverAiStudioModels(apiKey);
    for (const model of discovered) {
      if (initialModels.includes(model)) continue;
      try {
        let res = await tryGenerate(buildUrl(model), apiKey, payload, timeoutMs);
        if (!res.ok && res.status === 400 && enableWebSearch) {
          res = await tryGenerate(buildUrl(model), apiKey, basePayload, REQUEST_TIMEOUT_MS);
        }
        if (res.rateLimited) return { usedGemini: false, reason: 'RATE_LIMITED_FREE_TIER' };
        if (res.ok) {
          cachedWorkingModel = model;
          return { usedGemini: true, model, reply: res.text };
        }
        attempts.push(`auto/${model}=${res.status}${res.message ? `:${res.message}` : ''}`);
      } catch (err) {
        attempts.push(`auto/${model}=${err.name === 'TimeoutError' ? 'TIMEOUT' : 'NET_ERR'}`);
      }
    }
  }

  return { usedGemini: false, reason: attempts.slice(0, 3).join(' | ') || 'UNKNOWN_ERROR' };
}

module.exports = {
  isGeminiConfigured,
  detectKeyType,
  getActiveModelName,
  generateGroundedReply
};
