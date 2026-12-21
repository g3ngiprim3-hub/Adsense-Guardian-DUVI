import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import dns from 'dns/promises';
import net from 'net';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const app = express();

app.use(cors());
app.use(express.json({ limit: '1mb' }));

const MODEL_NAME = 'gemini-helium';
const MARKET_CACHE_TTL_MS = 15 * 60 * 1000;
const SEARCH_COOLDOWN_MS = 5 * 60 * 1000;
const MAX_ADS_TXT_BYTES = 256 * 1024;

let searchGroundingCooldownUntil = 0;
const marketUpdatesCache = new Map<string, { timestamp: number; payload: Record<string, unknown> }>();

// --- Security helper: block private/loopback/link-local addresses for outbound URL checks ---
const isPrivateIp = (ip: string): boolean => {
  const normalized = ip.toLowerCase();
  if (net.isIPv4(normalized)) {
    const parts = normalized.split('.').map(Number);
    if (parts.length !== 4 || parts.some(Number.isNaN)) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // Carrier-grade NAT
    if (a >= 224) return true; // Multicast / reserved
    return false;
  }
  if (net.isIPv6(normalized)) {
    if (normalized === '::1' || normalized === '::') return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // ULA
    if (normalized.startsWith('fe80') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb')) {
      return true;
    }
    if (normalized.startsWith('::ffff:')) {
      return isPrivateIp(normalized.slice(7));
    }
    return false;
  }
  return true;
};

const assertSafePublicUrl = async (rawUrl: string): Promise<URL> => {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw Object.assign(new Error('URL inválida. Usa un formato como https://tudominio.com'), { status: 400 });
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw Object.assign(new Error('Solo se permiten URLs con protocolo http:// o https://'), { status: 400 });
  }

  if (parsed.username || parsed.password) {
    throw Object.assign(new Error('La URL no puede contener credenciales incrustadas.'), { status: 400 });
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw Object.assign(new Error('No se permiten direcciones locales o internas.'), { status: 400 });
  }

  if (net.isIP(host)) {
    if (isPrivateIp(host)) {
      throw Object.assign(new Error('No se permiten direcciones IP privadas o reservadas.'), { status: 400 });
    }
    return parsed;
  }

  let addresses: Array<{ address: string }>;
  try {
    addresses = await dns.lookup(host, { all: true });
  } catch {
    throw Object.assign(new Error(`No se pudo resolver el dominio "${host}".`), { status: 400 });
  }

  if (!addresses.length || addresses.some((item) => isPrivateIp(item.address))) {
    throw Object.assign(new Error('El dominio apunta a una dirección no pública permitida.'), { status: 400 });
  }

  return parsed;
};

const getAiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const err = new Error('GEMINI_API_KEY is not configured in the server environment.');
    (err as Error & { status?: number }).status = 500;
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
};

type SourceCitation = { url: string; title?: string };

interface InteractionLike {
  output_text?: string;
  steps?: Array<{
    type?: string;
    content?: Array<{
      type?: string;
      text?: string;
      annotations?: Array<{
        type?: string;
        url?: string;
        title?: string;
      }>;
    }>;
  }>;
}

interface ParsedSdkError {
  statusCode: number;
  message: string;
  code: string;
}

const extractSdkError = (error: unknown): ParsedSdkError => {
  const errObj = error as {
    status?: number;
    statusCode?: number;
    code?: number | string;
    message?: string;
    body?: string;
    data$?: {
      httpMeta?: { response?: { status?: number } };
      error?: { message?: string; code?: string | number };
    };
  };

  let parsedBodyMsg = '';
  let parsedBodyCode = '';
  if (typeof errObj?.body === 'string') {
    try {
      const parsed = JSON.parse(errObj.body) as { error?: { message?: string; code?: string | number } };
      parsedBodyMsg = parsed?.error?.message || '';
      parsedBodyCode = parsed?.error?.code ? String(parsed.error.code) : '';
    } catch {
      // Body is not JSON
    }
  }

  const rawStatus =
    errObj?.statusCode ??
    errObj?.status ??
    errObj?.data$?.httpMeta?.response?.status ??
    (typeof errObj?.code === 'number' ? errObj.code : 502);

  const statusCode =
    typeof rawStatus === 'number' && rawStatus >= 400 && rawStatus < 600 ? rawStatus : 502;

  const message =
    parsedBodyMsg ||
    errObj?.data$?.error?.message ||
    errObj?.message ||
    'Error inesperado al conectar con Gemini API.';

  const code =
    parsedBodyCode ||
    (errObj?.data$?.error?.code ? String(errObj.data$.error.code) : '') ||
    (typeof errObj?.code === 'string' ? errObj.code : '');

  return { statusCode, message, code };
};

const isQuotaOrToolError = (err: ParsedSdkError): boolean => {
  const text = `${err.code} ${err.message}`.toLowerCase();
  return (
    err.statusCode === 429 ||
    text.includes('too_many_requests') ||
    text.includes('resource_exhausted') ||
    text.includes('quota') ||
    text.includes('url_context')
  );
};

const runInteraction = async (
  ai: GoogleGenAI,
  params: {
    input: string;
    systemInstruction: string;
    tools?: Array<{ type: 'google_search' } | { type: 'url_context' }>;
    thinkingLevel?: 'minimal' | 'low' | 'medium' | 'high';
  }
): Promise<{ interaction: InteractionLike; grounded: boolean; groundingNote?: string }> => {
  const baseRequest = {
    model: MODEL_NAME,
    input: params.input,
    system_instruction: params.systemInstruction,
    store: false,
    ...(params.thinkingLevel
      ? { generation_config: { thinking_level: params.thinkingLevel } }
      : {}),
  };

  const wantsTools = Boolean(params.tools && params.tools.length > 0);
  const canTrySearch = wantsTools && Date.now() >= searchGroundingCooldownUntil;

  if (canTrySearch && params.tools) {
    try {
      const interaction = (await ai.interactions.create({
        ...baseRequest,
        tools: params.tools,
      })) as InteractionLike;
      return { interaction, grounded: true };
    } catch (error) {
      const parsed = extractSdkError(error);
      console.warn(
        `[Gemini] Grounded call (${parsed.statusCode}) fallback to standard model: ${parsed.code || 'TOOL_LIMIT'}`
      );
      if (parsed.statusCode === 429 || parsed.code.toLowerCase().includes('too_many_requests')) {
        searchGroundingCooldownUntil = Date.now() + SEARCH_COOLDOWN_MS;
      }

      if (isQuotaOrToolError(parsed)) {
        const interaction = (await ai.interactions.create(baseRequest)) as InteractionLike;
        return {
          interaction,
          grounded: false,
          groundingNote:
            'Búsqueda web en vivo temporalmente limitada por cuota; respuesta generada directamente por el modelo.',
        };
      }
      throw error;
    }
  }

  const interaction = (await ai.interactions.create(baseRequest)) as InteractionLike;
  return {
    interaction,
    grounded: false,
    ...(wantsTools
      ? {
          groundingNote:
            'Búsqueda web en vivo en pausa temporal por cuota; respuesta generada directamente por el modelo.',
        }
      : {}),
  };
};

const extractSources = (interaction: InteractionLike): SourceCitation[] => {
  const seen = new Set<string>();
  const sources: SourceCitation[] = [];
  for (const step of interaction.steps ?? []) {
    if (step.type === 'model_output') {
      for (const block of step.content ?? []) {
        if (block.type === 'text') {
          for (const ann of block.annotations ?? []) {
            if (ann.type === 'url_citation' && ann.url && !seen.has(ann.url)) {
              seen.add(ann.url);
              sources.push({ url: ann.url, title: ann.title });
            }
          }
        }
      }
    }
  }
  return sources.slice(0, 10);
};

const extractJsonObject = (rawText: string): Record<string, unknown> => {
  const trimmed = rawText.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error('La respuesta del modelo no contenía JSON válido.');
  }
  return JSON.parse(candidate.slice(firstBrace, lastBrace + 1)) as Record<string, unknown>;
};

const isValidHttpUrl = (value: string): boolean => {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

const getLanguageLabel = (code?: string): string => {
  const map: Record<string, string> = {
    es: 'Español',
    en: 'English',
    zh: '中文 (Simplified Chinese)',
    ja: '日本語 (Japanese)',
    fil: 'Filipino',
    hi: 'हिन्दी (Hindi)',
    ms: 'Bahasa Melayu',
  };
  return map[code || 'es'] || 'Español';
};

const handleApiError = (res: express.Response, route: string, error: unknown) => {
  const parsed = extractSdkError(error);
  console.error(`[${route}] HTTP ${parsed.statusCode} (${parsed.code || 'ERROR'}): ${parsed.message}`);

  if (
    parsed.statusCode === 403 ||
    parsed.message.includes('PERMISSION_DENIED') ||
    parsed.message.includes('API_KEY_INVALID')
  ) {
    return res.status(parsed.statusCode).json({
      error: 'Verifica tu clave API de Gemini en Settings > Secrets e inténtalo nuevamente.',
      code: 'API_KEY_ERROR',
    });
  }

  if (
    parsed.statusCode === 429 ||
    parsed.code.toLowerCase().includes('too_many_requests') ||
    parsed.message.includes('RESOURCE_EXHAUSTED')
  ) {
    return res.status(429).json({
      error:
        'Se alcanzó el límite temporal de solicitudes (cuota 429). Intenta de nuevo en unos momentos o revisa tu plan en Settings > Secrets.',
      code: 'QUOTA_EXCEEDED',
    });
  }

  return res.status(parsed.statusCode).json({
    error: parsed.message,
    code: 'UPSTREAM_ERROR',
  });
};

// 1. Classic SEO / AdSense Audit Endpoint
app.post('/api/analyze', async (req, res) => {
  try {
    const { prompt, targetUrl, language } = req.body as {
      prompt?: string;
      targetUrl?: string;
      language?: string;
    };

    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      return res.status(400).json({ error: 'El prompt de análisis es obligatorio.' });
    }

    const ai = getAiClient();
    const langLabel = getLanguageLabel(language);
    const cleanUrl = typeof targetUrl === 'string' ? targetUrl.trim() : '';
    const hasValidUrl = cleanUrl && isValidHttpUrl(cleanUrl);

    const systemInstruction = `Eres AdSense Guardian DUVI, un Oficial Senior de Cumplimiento de Google AdSense, SEO Técnico, Google Search Console y monetización digital. Responde SIEMPRE en ${langLabel}. Usa formato Markdown limpio con encabezados (##, ###), tablas Markdown cuando aporten claridad, listas accionables y bloques de código cuando entregues JSON/CSS/JS. Diferencia claramente entre datos reales verificados y recomendaciones técnicas.`;

    const finalInput = `${prompt.trim()}\n\nIdioma obligatorio de respuesta: ${langLabel}.\n${
      hasValidUrl
        ? `Si puedes acceder o consultar información pública de ${cleanUrl}, basa tu diagnóstico en hallazgos reales y verificables.`
        : ''
    }`;

    const tools: Array<{ type: 'google_search' } | { type: 'url_context' }> = hasValidUrl
      ? [{ type: 'url_context' }, { type: 'google_search' }]
      : [{ type: 'google_search' }];

    const { interaction, grounded, groundingNote } = await runInteraction(ai, {
      input: finalInput,
      systemInstruction,
      tools,
      thinkingLevel: 'low',
    });

    const text = interaction.output_text?.trim();
    if (!text) {
      return res.status(502).json({ error: 'No se recibió contenido del análisis. Inténtalo nuevamente.' });
    }

    const sources = extractSources(interaction);
    return res.json({ text, sources, grounded, groundingNote });
  } catch (error) {
    return handleApiError(res, '/api/analyze', error);
  }
});

// 2. Ad Title & Description Platform Matcher + Automatic Action Plan
app.post('/api/analyze-ad', async (req, res) => {
  try {
    const { title, description, objective, audience, budget, language } = req.body as {
      title?: string;
      description?: string;
      objective?: string;
      audience?: string;
      budget?: string;
      language?: string;
    };

    if (!title || !title.trim() || !description || !description.trim()) {
      return res.status(400).json({ error: 'Ingresa el título y una breve descripción del anuncio.' });
    }

    const ai = getAiClient();
    const langLabel = getLanguageLabel(language);
    const today = new Date().toISOString().slice(0, 10);

    const systemInstruction = `Eres un Director Estratégico de AdTech, Monetización Web y Media Buying con dominio de Google AdSense, Google Ads, Meta Audience Network (conocido coloquialmente como "Facebook AdSense"), Meta Ads (Facebook/Instagram), YouTube Ads, TikTok Ads, LinkedIn Ads, Ezoic, Mediavine, Raptive y redes nativas (Taboola/MGID).
Fecha actual: ${today}.
Fundamenta tus recomendaciones en estudios de mercado, benchmarks (RPM, CPC, CTR, ROAS) y políticas vigentes.
Responde ÚNICAMENTE con un objeto JSON válido (sin texto fuera del JSON) redactado en ${langLabel}.`;

    const userPrompt = `Analiza el siguiente anuncio/producto y determina en qué plataforma(s) de anuncios o monetización encaja mejor para lograr el máximo éxito real, evaluando también riesgos de políticas y creando un plan de acción automático realista y accionable.

Título: "${title.trim()}"
Descripción: "${description.trim()}"
Objetivo principal: "${objective || 'Maximizar éxito comercial y alcance'}"
Público objetivo: "${audience || 'No especificado'}"
Presupuesto estimado: "${budget || 'No especificado'}"

Evalúa entre 5 y 6 plataformas relevantes (incluyendo siempre al menos Google AdSense o Google Ads, Meta Audience Network / Meta Ads, y las que mejor correspondan al nicho como YouTube, TikTok, LinkedIn, Taboola, Ezoic o Mediavine).

Devuelve EXACTAMENTE esta estructura JSON:
{
  "bestPlatform": "Nombre de la plataforma principal recomendada",
  "bestPlatformType": "monetization | advertising | hybrid",
  "executiveSummary": "Resumen ejecutivo claro de 2-3 frases explicando por qué gana esta plataforma según datos actuales.",
  "policyRiskLevel": "low | medium | high",
  "policyNotes": ["Nota concreta de política o condición clave 1", "Nota 2", "Nota 3"],
  "platformScores": [
    {
      "platform": "Nombre exacto",
      "category": "Monetización | Publicidad | Híbrida",
      "fitScore": 92,
      "estimatedCtrOrRpm": "Ej: CTR 1.8%-3.2% o RPM $6-$14",
      "reason": "Justificación específica para este título y descripción",
      "strengths": ["Fortaleza clave 1", "Fortaleza clave 2"],
      "caveats": ["Limitación o requisito 1"]
    }
  ],
  "actionPlan": [
    {
      "id": "step-1",
      "phase": "Fase 1 · Días 1-3",
      "title": "Título breve y concreto de la acción",
      "detail": "Instrucción ejecutable real paso a paso",
      "kpi": "Métrica de éxito concreta (ej: CTR >= 2.0%, LCP < 2.5s)",
      "priority": "alta"
    }
  ],
  "marketBenchmarks": [
    {
      "insight": "Hallazgo real de estudio o tendencia del mercado actual",
      "metric": "Cifra o rango de referencia",
      "context": "Aplicación directa a esta campaña"
    }
  ]
}
Asegúrate de incluir entre 5 y 6 pasos en actionPlan y entre 3 y 4 elementos en marketBenchmarks. Ordena platformScores de mayor a menor fitScore (número de 1 a 100).`;

    const { interaction, grounded, groundingNote } = await runInteraction(ai, {
      input: userPrompt,
      systemInstruction,
      tools: [{ type: 'google_search' }],
      thinkingLevel: 'low',
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      return res.status(502).json({ error: 'No se pudo generar el análisis de anuncio.' });
    }

    const parsed = extractJsonObject(rawText);
    const sources = extractSources(interaction);

    return res.json({
      ...parsed,
      analyzedAt: new Date().toISOString(),
      inputTitle: title.trim(),
      inputDescription: description.trim(),
      sources,
      grounded,
      groundingNote,
    });
  } catch (error) {
    return handleApiError(res, '/api/analyze-ad', error);
  }
});

// 3. Background Enterprise Optimization Updates for AdSense & Ad Platforms
app.post('/api/market-updates', async (req, res) => {
  try {
    const { language, force } = req.body as { language?: string; force?: boolean };
    const langKey = language || 'es';

    const cached = marketUpdatesCache.get(langKey);
    if (!force && cached && Date.now() - cached.timestamp < MARKET_CACHE_TTL_MS) {
      return res.json(cached.payload);
    }

    const ai = getAiClient();
    const langLabel = getLanguageLabel(langKey);
    const today = new Date().toISOString().slice(0, 10);

    const systemInstruction = `Eres un analista de inteligencia empresarial especializado en Google AdSense, Meta Audience Network, Ezoic, Mediavine, Raptive, Media.net, Taboola, privacidad web (Google CMP / TCF v2.2 / Consent Mode v2) y Core Web Vitals (INP, LCP, CLS).
Fecha actual: ${today}.
Devuelve ÚNICAMENTE un objeto JSON válido en ${langLabel}.`;

    const prompt = `Sintetiza las actualizaciones más recientes y accionables sobre optimización empresarial de Google AdSense y plataformas de monetización/anuncios competidoras (Meta Audience Network, Mediavine/Journey, Raptive, Ezoic y redes nativas).

Devuelve EXACTAMENTE este JSON:
{
  "summary": "Resumen de 1-2 frases sobre las novedades empresariales detectadas.",
  "updates": [
    {
      "id": "upd-1",
      "platform": "Google AdSense | Meta Audience Network | Ezoic | Mediavine | Raptive | Industria AdTech",
      "category": "Políticas | RPM y Subasta | Rendimiento Web | Privacidad / CMP | Formatos",
      "title": "Título conciso de la actualización o hallazgo",
      "impact": "alto",
      "summary": "Qué cambió o qué revela el estudio actual.",
      "actionRequired": "Acción práctica que debe ejecutar un editor o anunciante.",
      "date": "${today}"
    }
  ],
  "benchmarkHighlights": [
    {
      "platformId": "adsense",
      "rpmLowUsd": 4,
      "rpmHighUsd": 18,
      "marketNote": "Nota breve de tendencia actual"
    }
  ]
}
Incluye exactamente 5 elementos en "updates" y hasta 6 elementos en "benchmarkHighlights" con platformId exactos entre: "adsense", "meta-audience", "ezoic", "mediavine", "raptive", "taboola" (valores RPM numéricos en USD por cada 1,000 sesiones/visitas, realistas para mercado mixto internacional). Usa solo "alto" o "medio" en impact.`;

    const { interaction, grounded, groundingNote } = await runInteraction(ai, {
      input: prompt,
      systemInstruction,
      tools: [{ type: 'google_search' }],
      thinkingLevel: 'low',
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      return res.status(502).json({ error: 'No se recibieron datos de actualización.' });
    }

    const parsed = extractJsonObject(rawText);
    const sources = extractSources(interaction);

    const batchStamp = Date.now().toString(36);
    const normalizedUpdates = Array.isArray(parsed.updates)
      ? parsed.updates.map((item, idx) => {
          const rec = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
          return {
            ...rec,
            id: `upd-${batchStamp}-${idx + 1}`,
          };
        })
      : [];

    const payload = {
      updatedAt: new Date().toISOString(),
      summary: typeof parsed.summary === 'string' ? parsed.summary : '',
      updates: normalizedUpdates,
      benchmarkHighlights: Array.isArray(parsed.benchmarkHighlights) ? parsed.benchmarkHighlights : [],
      sources,
      grounded,
      groundingNote,
    };

    marketUpdatesCache.set(langKey, { timestamp: Date.now(), payload });
    return res.json(payload);
  } catch (error) {
    return handleApiError(res, '/api/market-updates', error);
  }
});

// 4. Direct ads.txt Verifier (SSRF-hardened, validates IAB Tech Lab syntax & Google AdSense pub-IDs)
app.post('/api/verify-ads-txt', async (req, res) => {
  try {
    const { url } = req.body as { url?: string };
    if (!url || typeof url !== 'string') {
      return res.status(400).json({ error: 'Ingresa la URL de tu dominio.' });
    }

    const safeBase = await assertSafePublicUrl(url);
    let currentUrl = `${safeBase.origin}/ads.txt`;
    let finalResponse: Response | null = null;
    let redirects = 0;

    while (redirects <= 3) {
      const targetUrl = await assertSafePublicUrl(currentUrl);
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      try {
        const resp = await fetch(targetUrl.toString(), {
          method: 'GET',
          redirect: 'manual',
          signal: controller.signal,
          headers: {
            'User-Agent': 'AdSenseGuardianDUVI-AdsTxtVerifier/1.0',
            Accept: 'text/plain,*/*;q=0.5',
          },
        });
        if ([301, 302, 303, 307, 308].includes(resp.status)) {
          const location = resp.headers.get('location');
          if (!location) {
            finalResponse = resp;
            break;
          }
          currentUrl = new URL(location, targetUrl).toString();
          redirects++;
          continue;
        }
        finalResponse = resp;
        break;
      } finally {
        clearTimeout(timeout);
      }
    }

    if (!finalResponse) {
      return res.status(502).json({ error: 'Demasiadas redirecciones al intentar consultar /ads.txt.' });
    }

    const checkedUrl = `${safeBase.origin}/ads.txt`;
    if (finalResponse.status >= 400) {
      return res.json({
        checkedUrl,
        finalUrl: currentUrl,
        checkedAt: new Date().toISOString(),
        httpStatus: finalResponse.status,
        found: false,
        totalLines: 0,
        validEntries: 0,
        directCount: 0,
        resellerCount: 0,
        invalidLines: [],
        duplicateCount: 0,
        hasGoogleAdSense: false,
        googlePublisherIds: [],
        entries: [],
        recommendations: [
          `No se encontró un archivo ads.txt accesible (HTTP ${finalResponse.status}).`,
          'Crea un archivo de texto plano llamado ads.txt en la raíz de tu dominio con tu línea de editor: google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0',
          'Asegúrate de que el servidor devuelva Content-Type: text/plain y código HTTP 200 sin bloqueos de robots ni WAF.',
        ],
      });
    }

    // Read body with safe byte cap
    const reader = finalResponse.body?.getReader();
    let text = '';
    if (reader) {
      const decoder = new TextDecoder('utf-8');
      let bytesRead = 0;
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        bytesRead += value.byteLength;
        if (bytesRead > MAX_ADS_TXT_BYTES) {
          void reader.cancel();
          break;
        }
        text += decoder.decode(value, { stream: true });
      }
      text += decoder.decode();
    } else {
      text = (await finalResponse.text()).slice(0, MAX_ADS_TXT_BYTES);
    }

    const contentType = finalResponse.headers.get('content-type') || '';
    const looksLikeHtml = contentType.includes('text/html') || /^\s*<!doctype html|^\s*<html/i.test(text);

    const lines = text.split(/\r?\n/);
    const entries: Array<Record<string, unknown>> = [];
    const invalidLines: Array<Record<string, unknown>> = [];
    const seenKeys = new Set<string>();
    const googlePubSet = new Set<string>();
    let duplicateCount = 0;
    let directCount = 0;
    let resellerCount = 0;

    if (!looksLikeHtml) {
      lines.forEach((rawLine, idx) => {
        const withoutComment = rawLine.split('#')[0].trim();
        if (!withoutComment) return;
        // Skip variable declarations (e.g., OWNERDOMAIN=example.com, CONTACT=..., MANAGERDOMAIN=...)
        if (/^[A-Z_]+=/.test(withoutComment)) return;

        const parts = withoutComment.split(',').map((p) => p.trim());
        if (parts.length < 3 || parts.length > 4) {
          invalidLines.push({
            lineNumber: idx + 1,
            domain: parts[0] || '',
            publisherId: parts[1] || '',
            relationship: 'INVALID',
            raw: withoutComment.slice(0, 180),
            error: 'Se esperan 3 o 4 campos separados por coma (dominio, id_editor, relación, [id_autoridad]).',
          });
          return;
        }

        const [domain, publisherId, relRaw, certAuthorityId] = parts;
        const relationship = relRaw.toUpperCase();
        const domainOk = /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(domain);
        const relOk = relationship === 'DIRECT' || relationship === 'RESELLER';

        if (!domainOk || !publisherId || !relOk) {
          invalidLines.push({
            lineNumber: idx + 1,
            domain,
            publisherId,
            relationship: 'INVALID',
            certAuthorityId,
            raw: withoutComment.slice(0, 180),
            error: !domainOk
              ? 'Dominio de sistema publicitario inválido.'
              : !publisherId
              ? 'Falta el identificador de editor.'
              : 'La relación debe ser DIRECT o RESELLER.',
          });
          return;
        }

        const dedupeKey = `${domain.toLowerCase()}|${publisherId}|${relationship}`;
        if (seenKeys.has(dedupeKey)) {
          duplicateCount++;
        } else {
          seenKeys.add(dedupeKey);
        }

        if (relationship === 'DIRECT') directCount++;
        if (relationship === 'RESELLER') resellerCount++;
        if (domain.toLowerCase() === 'google.com' && /^pub-\d{10,20}$/i.test(publisherId)) {
          googlePubSet.add(publisherId);
        }

        entries.push({
          lineNumber: idx + 1,
          domain: domain.toLowerCase(),
          publisherId,
          relationship,
          ...(certAuthorityId ? { certAuthorityId } : {}),
          raw: withoutComment.slice(0, 180),
        });
      });
    }

    const recommendations: string[] = [];
    if (looksLikeHtml) {
      recommendations.push(
        'La URL /ads.txt devolvió una página HTML en lugar de texto plano. Verifica tu configuración de rutas o redirecciones 404 suaves.'
      );
    }
    if (googlePubSet.size === 0 && !looksLikeHtml) {
      recommendations.push(
        'No se detectó ninguna línea autorizada de Google AdSense (google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0).'
      );
    }
    if (invalidLines.length > 0) {
      recommendations.push(`Corrige ${invalidLines.length} línea(s) con errores de sintaxis según la especificación IAB Tech Lab.`);
    }
    if (duplicateCount > 0) {
      recommendations.push(`Se encontraron ${duplicateCount} entrada(s) duplicada(s). Elimínalas para mantener el archivo limpio.`);
    }
    if (recommendations.length === 0 && entries.length > 0) {
      recommendations.push('Archivo ads.txt válido, accesible y con autorización directa de Google detectada.');
    }

    return res.json({
      checkedUrl,
      finalUrl: currentUrl,
      checkedAt: new Date().toISOString(),
      httpStatus: finalResponse.status,
      found: !looksLikeHtml && (entries.length > 0 || invalidLines.length > 0),
      totalLines: lines.length,
      validEntries: entries.length,
      directCount,
      resellerCount,
      invalidLines: invalidLines.slice(0, 20),
      duplicateCount,
      hasGoogleAdSense: googlePubSet.size > 0,
      googlePublisherIds: Array.from(googlePubSet),
      entries: entries.slice(0, 50),
      recommendations,
    });
  } catch (error) {
    const errObj = error as { status?: number; name?: string; message?: string };
    if (errObj?.name === 'AbortError') {
      return res.status(504).json({ error: 'Tiempo de espera agotado al consultar /ads.txt.' });
    }
    return res.status(errObj?.status || 500).json({
      error: errObj?.message || 'No se pudo verificar el archivo ads.txt.',
    });
  }
});

// 5. Real Google PageSpeed Insights v5 Integration (Core Web Vitals & Lighthouse scores)
app.post('/api/pagespeed', async (req, res) => {
  try {
    const { url, strategy } = req.body as { url?: string; strategy?: 'mobile' | 'desktop' };
    if (!url || typeof url !== 'string') {
      return res.status(400).json({ error: 'Ingresa una URL válida para analizar.' });
    }

    const safeUrl = await assertSafePublicUrl(url);
    const chosenStrategy = strategy === 'desktop' ? 'desktop' : 'mobile';

    const customKeyRaw = req.header('x-pagespeed-api-key')?.trim();
    if (customKeyRaw && !/^[A-Za-z0-9_-]{10,128}$/.test(customKeyRaw)) {
      return res.status(400).json({ error: 'Formato inválido para GOOGLE_PAGESPEED_API.' });
    }
    const pageSpeedKey = customKeyRaw || process.env.GOOGLE_PAGESPEED_API_KEY;

    const apiUrl = new URL('https://www.googleapis.com/pagespeedonline/v5/runPagespeed');
    apiUrl.searchParams.set('url', safeUrl.toString());
    apiUrl.searchParams.set('strategy', chosenStrategy);
    apiUrl.searchParams.append('category', 'performance');
    apiUrl.searchParams.append('category', 'seo');
    apiUrl.searchParams.append('category', 'accessibility');
    apiUrl.searchParams.append('category', 'best-practices');
    if (pageSpeedKey) {
      apiUrl.searchParams.set('key', pageSpeedKey);
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25000);
    let psiResp: Response;
    try {
      psiResp = await fetch(apiUrl.toString(), { signal: controller.signal });
    } finally {
      clearTimeout(timeout);
    }

    if (!psiResp.ok) {
      if (psiResp.status === 429) {
        return res.status(429).json({
          error:
            'Límite temporal alcanzado en Google PageSpeed Insights. Ingresa tu GOOGLE_PAGESPEED_API bajo demanda en Ajustes o inténtalo más tarde.',
        });
      }
      const errBody = await psiResp.text();
      return res.status(psiResp.status).json({
        error: `Google PageSpeed Insights devolvió HTTP ${psiResp.status}. Verifica que el dominio sea público y accesible.`,
        detail: errBody.slice(0, 180),
      });
    }

    const data = (await psiResp.json()) as {
      lighthouseResult?: {
        categories?: Record<string, { score?: number | null }>;
        audits?: Record<string, { id?: string; title?: string; displayValue?: string; score?: number | null; details?: { type?: string } }>;
      };
    };

    const categories = data.lighthouseResult?.categories ?? {};
    const audits = data.lighthouseResult?.audits ?? {};
    const toPercent = (score?: number | null) =>
      typeof score === 'number' ? Math.round(score * 100) : null;

    const opportunities = Object.values(audits)
      .filter((a) => a && a.details?.type === 'opportunity' && typeof a.score === 'number' && a.score < 0.9 && a.title)
      .slice(0, 6)
      .map((a) => ({
        id: a.id || a.title || 'opp',
        title: a.title || '',
        displayValue: a.displayValue,
      }));

    return res.json({
      url: safeUrl.toString(),
      strategy: chosenStrategy,
      fetchedAt: new Date().toISOString(),
      scores: {
        performance: toPercent(categories.performance?.score),
        seo: toPercent(categories.seo?.score),
        accessibility: toPercent(categories.accessibility?.score),
        bestPractices: toPercent(categories['best-practices']?.score),
      },
      metrics: {
        lcp: audits['largest-contentful-paint']?.displayValue || 'N/D',
        cls: audits['cumulative-layout-shift']?.displayValue || 'N/D',
        inp: audits['interaction-to-next-paint']?.displayValue || audits['total-blocking-time']?.displayValue || 'N/D',
        fcp: audits['first-contentful-paint']?.displayValue || 'N/D',
        tbt: audits['total-blocking-time']?.displayValue || 'N/D',
        speedIndex: audits['speed-index']?.displayValue || 'N/D',
      },
      source: 'google-pagespeed-insights-v5',
      opportunities,
    });
  } catch (error) {
    const errObj = error as { status?: number; name?: string; message?: string };
    if (errObj?.name === 'AbortError') {
      return res.status(504).json({ error: 'Tiempo de espera agotado al consultar Google PageSpeed Insights.' });
    }
    return res.status(errObj?.status || 500).json({
      error: errObj?.message || 'Error al obtener métricas reales de rendimiento.',
    });
  }
});

// Health endpoint
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', hasApiKey: Boolean(process.env.GEMINI_API_KEY) });
});

async function startServer() {
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get(/^(?!\/api).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AdSense Guardian DUVI server listening on http://localhost:${PORT}`);
  });
}

startServer();
