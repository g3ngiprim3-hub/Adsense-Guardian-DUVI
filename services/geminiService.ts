import {
  AdAnalysisRequest,
  AdAnalysisResult,
  AdsTxtReport,
  Language,
  MarketUpdatePayload,
  PageSpeedReport,
  SourceCitation,
} from '../types';

export interface AuditApiResult {
  text: string;
  sources: SourceCitation[];
  grounded?: boolean;
  groundingNote?: string;
}

const parseErrorMessage = async (response: Response): Promise<string> => {
  try {
    const data = await response.json();
    if (data && typeof data.error === 'string' && data.error.trim()) {
      return data.error;
    }
  } catch {
    // Ignore JSON parsing failure for non-JSON error body
  }
  return `Error del servidor (${response.status}). Por favor intenta de nuevo.`;
};

export const generateAnalysis = async (
  promptText: string,
  options?: { targetUrl?: string; language?: Language; actionId?: string }
): Promise<AuditApiResult> => {
  const response = await fetch('/api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt: promptText,
      targetUrl: options?.targetUrl,
      language: options?.language ?? 'es',
      actionId: options?.actionId,
    }),
  });

  if (!response.ok) {
    if (response.status === 404 || response.status === 405) {
      throw new Error(
        'Esta auditoría con IA requiere el servidor backend activo. En GitHub Pages estático siguen disponibles PageSpeed Insights, checklist SEO, análisis CSV de Search Console y comparativa de redes.'
      );
    }
    throw new Error(await parseErrorMessage(response));
  }

  const data = (await response.json()) as {
    text?: string;
    sources?: SourceCitation[];
    grounded?: boolean;
    groundingNote?: string;
  };
  if (!data.text) {
    throw new Error('No se pudo generar una respuesta. Por favor intenta de nuevo.');
  }

  return {
    text: data.text,
    sources: Array.isArray(data.sources) ? data.sources : [],
    grounded: data.grounded,
    groundingNote: data.groundingNote,
  };
};

export const analyzeAdFit = async (payload: AdAnalysisRequest): Promise<AdAnalysisResult> => {
  const response = await fetch('/api/analyze-ad', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    if (response.status === 404 || response.status === 405) {
      throw new Error(
        'El simulador con IA requiere el servidor backend activo (no disponible en hosting estático de GitHub Pages).'
      );
    }
    throw new Error(await parseErrorMessage(response));
  }

  return (await response.json()) as AdAnalysisResult;
};

export const fetchMarketUpdates = async (
  language: Language,
  options?: { force?: boolean }
): Promise<MarketUpdatePayload> => {
  const response = await fetch('/api/market-updates', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ language, force: Boolean(options?.force) }),
  });

  if (response.status === 404 || response.status === 405) {
    return {
      updatedAt: new Date().toISOString(),
      summary: '',
      updates: [],
      benchmarkHighlights: [],
      sources: [],
      grounded: false,
      groundingNote: 'Modo PWA estático activo: operando con datos guardados localmente.',
    };
  }

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response));
  }

  return (await response.json()) as MarketUpdatePayload;
};

export const verifyAdsTxt = async (url: string): Promise<AdsTxtReport> => {
  const response = await fetch('/api/verify-ads-txt', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  });

  if (!response.ok) {
    if (response.status === 404 || response.status === 405) {
      throw new Error(
        'La verificación directa de ads.txt requiere el servidor backend (por política CORS de navegadores en GitHub Pages).'
      );
    }
    throw new Error(await parseErrorMessage(response));
  }

  return (await response.json()) as AdsTxtReport;
};

export const fetchPageSpeedMetrics = async (
  url: string,
  strategy: 'mobile' | 'desktop'
): Promise<PageSpeedReport> => {
  if (typeof localStorage !== 'undefined' && localStorage.getItem('guardian_private_mode') === 'true') {
    throw new Error('Modo Local 100% Privado activo: conexión bloqueada.');
  }

  const customKey =
    typeof localStorage !== 'undefined'
      ? (localStorage.getItem('guardian_pagespeed_api_key') || '').trim()
      : '';

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (customKey) {
    headers['X-PageSpeed-Api-Key'] = customKey;
  }

  const response = await fetch('/api/pagespeed', {
    method: 'POST',
    headers,
    body: JSON.stringify({ url, strategy }),
  });

  // Fallback for static hosting (e.g., GitHub Pages) where /api/pagespeed is not hosted
  if (response.status === 404 || response.status === 405) {
    const parsedTarget = new URL(url.trim());
    if (parsedTarget.protocol !== 'http:' && parsedTarget.protocol !== 'https:') {
      throw new Error('URL inválida. Usa https:// o http://.');
    }

    const psiUrl = new URL('https://www.googleapis.com/pagespeedonline/v5/runPagespeed');
    psiUrl.searchParams.set('url', parsedTarget.toString());
    psiUrl.searchParams.set('strategy', strategy === 'desktop' ? 'desktop' : 'mobile');
    psiUrl.searchParams.append('category', 'performance');
    psiUrl.searchParams.append('category', 'seo');
    psiUrl.searchParams.append('category', 'accessibility');
    psiUrl.searchParams.append('category', 'best-practices');
    if (customKey) {
      psiUrl.searchParams.set('key', customKey);
    }

    const directResp = await fetch(psiUrl.toString());
    if (!directResp.ok) {
      if (directResp.status === 429) {
        throw new Error(
          'Límite temporal de PageSpeed Insights alcanzado. Agrega tu GOOGLE_PAGESPEED_API en Ajustes bajo demanda o intenta más tarde.'
        );
      }
      throw new Error(`Google PageSpeed Insights devolvió HTTP ${directResp.status}.`);
    }

    const data = (await directResp.json()) as {
      lighthouseResult?: {
        categories?: Record<string, { score?: number | null }>;
        audits?: Record<
          string,
          { id?: string; title?: string; displayValue?: string; score?: number | null; details?: { type?: string } }
        >;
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

    return {
      url: parsedTarget.toString(),
      strategy: strategy === 'desktop' ? 'desktop' : 'mobile',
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
        inp:
          audits['interaction-to-next-paint']?.displayValue ||
          audits['total-blocking-time']?.displayValue ||
          'N/D',
        fcp: audits['first-contentful-paint']?.displayValue || 'N/D',
        tbt: audits['total-blocking-time']?.displayValue || 'N/D',
        speedIndex: audits['speed-index']?.displayValue || 'N/D',
      },
      source: 'google-pagespeed-insights-v5',
      opportunities,
    };
  }

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response));
  }

  return (await response.json()) as PageSpeedReport;
};