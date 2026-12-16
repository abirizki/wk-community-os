/**
 * src/services/kanaya.gemini.js
 * Lightweight Native-Fetch Gemini Client for Kanaya AI v2 (Free-Tier Compatible)
 * - Zero external dependencies (uses Node 20/22 global fetch)
 * - Model default: gemini-2.5-flash (fast, generous Google AI Studio Free Tier)
 * - Strict Database & SOP Grounding + Role Scope enforcement
 * - Automatic graceful fallback on missing key, 429 rate limit, or timeout
 */

const DEFAULT_MODEL = 'gemini-2.5-flash';
const REQUEST_TIMEOUT_MS = 9000;

function isGeminiConfigured() {
  const key = String(process.env.GEMINI_API_KEY || '').trim();
  return key.length >= 20 && !key.toLowerCase().includes('your_gemini_api_key');
}

function buildSystemInstruction(context, scopeLabel, groundedData, matchedSop) {
  return [
    'Anda adalah **Kanaya**, Asisten AI resmi aplikasi pemerintahan digital **BumiWarga**.',
    'ATURAN WAJIB (TIDAK BOLEH DILANGGAR):',
    '1. Gunakan Bahasa Indonesia yang sopan, hangat, ringkas, dan profesional (boleh menyapa "Sampurasun" di awal bila sesuai).',
    '2. HANYA gunakan angka, status, nama pejabat, nomor kontak, dan fakta yang tersedia di blok `GROUNDED_DATABASE_CONTEXT` dan `SOP_CONTEXT` di bawah. DILARANG KERAS mengarang angka, nama pejabat, nomor WA, atau status dokumen.',
    '3. Jika suatu data bernilai `null`, kosong (`[]`), atau `dbAvailable: false`, katakan dengan jujur bahwa data belum tersedia/belum diisi di database, jangan menebak.',
    '4. Patuhi otoritas role pengguna. Jangan pernah menjanjikan akses ke data di luar scope pengguna.',
    '5. Untuk keputusan berdampak tinggi (penetapan kelayakan bansos final, diagnosis medis, pengesahan TTE Lurah), jelaskan prosedurnya dan arahkan ke petugas/musyawarah manusia.',
    '6. Gunakan format Markdown ringan (bullet point dan **bold** pada angka/status penting), maksimal 180 kata agar mudah dibaca di chat.',
    '',
    'PROFIL PENGGUNA SAAT INI (DARI SESSION SERVER):',
    JSON.stringify({
      nama: context.nama,
      role: context.role,
      scope: scopeLabel
    }),
    '',
    'GROUNDED_DATABASE_CONTEXT (DATA RIIL MYSQL & TELEMETRI):',
    JSON.stringify(groundedData || {}),
    '',
    matchedSop
      ? `SOP_CONTEXT:\nJudul: ${matchedSop.title}\nSumber: ${matchedSop.source_name} (v${matchedSop.version})\nIsi:\n${matchedSop.body}`
      : 'SOP_CONTEXT: Tidak ada SOP khusus yang cocok.'
  ].join('\n');
}

async function generateGroundedReply({ message, history = [], context, scopeLabel, groundedData, matchedSop = null }) {
  if (!isGeminiConfigured()) {
    return { usedGemini: false, reason: 'NO_API_KEY' };
  }

  const apiKey = String(process.env.GEMINI_API_KEY).trim();
  const model = String(process.env.GEMINI_MODEL || DEFAULT_MODEL).trim();
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  // Convert sanitized conversation history (last 8 turns) into Gemini contents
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

  const payload = {
    system_instruction: {
      parts: [{ text: buildSystemInstruction(context, scopeLabel, groundedData, matchedSop) }]
    },
    contents,
    generationConfig: {
      temperature: 0.25,
      maxOutputTokens: 512,
      topP: 0.9
    }
  };

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout
        ? AbortSignal.timeout(REQUEST_TIMEOUT_MS)
        : undefined
    });

    if (response.status === 429) {
      return { usedGemini: false, reason: 'RATE_LIMITED_FREE_TIER' };
    }
    if (!response.ok) {
      return { usedGemini: false, reason: `HTTP_${response.status}` };
    }

    const json = await response.json();
    const text = json?.candidates?.[0]?.content?.parts
      ?.map(p => p.text || '')
      .join('')
      .trim();

    if (!text) {
      return { usedGemini: false, reason: 'EMPTY_RESPONSE' };
    }

    return {
      usedGemini: true,
      model,
      reply: text
    };
  } catch (err) {
    return {
      usedGemini: false,
      reason: err.name === 'TimeoutError' ? 'TIMEOUT' : 'NETWORK_ERROR'
    };
  }
}

module.exports = {
  isGeminiConfigured,
  generateGroundedReply
};
