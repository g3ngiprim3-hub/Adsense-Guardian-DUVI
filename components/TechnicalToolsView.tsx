import React, { useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  FileCode2,
  Gauge,
  Globe,
  Loader2,
  Lock,
  Plus,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react';
import { fetchPageSpeedMetrics, verifyAdsTxt } from '../services/geminiService';
import {
  AdsTxtEntry,
  AdsTxtReport,
  GscCsvSummary,
  Language,
  ManagedDomain,
  PageSpeedReport,
} from '../types';
import { getUiCopy } from '../data/uiTranslations';

interface TechnicalToolsViewProps {
  targetUrl: string;
  onSelectTargetUrl: (url: string) => void;
  domains: ManagedDomain[];
  onAddDomain: (url: string, label: string) => void;
  onRemoveDomain: (id: string) => void;
  onUpdateDomainStatus: (
    url: string,
    patch: Partial<Pick<ManagedDomain, 'lastAdsTxtStatus' | 'lastPerformanceScore'>>
  ) => void;
  privateLocalMode: boolean;
  onDisablePrivateMode: () => void;
  onRequestCloudSetupInfo: () => void;
  cloudUserEmail?: string | null;
  cloudBusy?: boolean;
  language?: Language;
}

const parseAdsTxtLocally = (rawText: string, labelUrl: string): AdsTxtReport => {
  const lines = rawText.split(/\r?\n/);
  const entries: AdsTxtEntry[] = [];
  const invalidLines: AdsTxtEntry[] = [];
  const seenKeys = new Set<string>();
  const googlePubSet = new Set<string>();
  let duplicateCount = 0;
  let directCount = 0;
  let resellerCount = 0;

  lines.forEach((rawLine, idx) => {
    const withoutComment = rawLine.split('#')[0].trim();
    if (!withoutComment) return;
    if (/^[A-Z_]+=/.test(withoutComment)) return;

    const parts = withoutComment.split(',').map((p) => p.trim());
    if (parts.length < 3 || parts.length > 4) {
      invalidLines.push({
        lineNumber: idx + 1,
        domain: parts[0] || '',
        publisherId: parts[1] || '',
        relationship: 'INVALID',
        raw: withoutComment.slice(0, 180),
        error: 'Se esperan 3 o 4 campos separados por coma.',
      });
      return;
    }

    const [domain, publisherId, relRaw, certAuthorityId] = parts;
    const rel = relRaw.toUpperCase();
    const domainOk = /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(domain);
    const relOk = rel === 'DIRECT' || rel === 'RESELLER';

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
          ? 'Falta el ID de editor.'
          : 'La relación debe ser DIRECT o RESELLER.',
      });
      return;
    }

    const key = `${domain.toLowerCase()}|${publisherId}|${rel}`;
    if (seenKeys.has(key)) duplicateCount++;
    else seenKeys.add(key);

    if (rel === 'DIRECT') directCount++;
    if (rel === 'RESELLER') resellerCount++;
    if (domain.toLowerCase() === 'google.com' && /^pub-\d{10,20}$/i.test(publisherId)) {
      googlePubSet.add(publisherId);
    }

    entries.push({
      lineNumber: idx + 1,
      domain: domain.toLowerCase(),
      publisherId,
      relationship: rel as 'DIRECT' | 'RESELLER',
      ...(certAuthorityId ? { certAuthorityId } : {}),
      raw: withoutComment.slice(0, 180),
    });
  });

  const recommendations: string[] = [];
  if (googlePubSet.size === 0) {
    recommendations.push(
      'No se detectó una línea válida de Google AdSense (google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0).'
    );
  }
  if (invalidLines.length > 0) {
    recommendations.push(`Corrige ${invalidLines.length} línea(s) con error de sintaxis IAB.`);
  }
  if (duplicateCount > 0) {
    recommendations.push(`Se detectaron ${duplicateCount} línea(s) duplicada(s).`);
  }
  if (recommendations.length === 0 && entries.length > 0) {
    recommendations.push('Contenido ads.txt válido localmente (cero datos enviados a la red).');
  }

  return {
    checkedUrl: labelUrl,
    finalUrl: 'Validación local (sin conexión)',
    checkedAt: new Date().toISOString(),
    httpStatus: 200,
    found: entries.length > 0 || invalidLines.length > 0,
    totalLines: lines.length,
    validEntries: entries.length,
    directCount,
    resellerCount,
    invalidLines,
    duplicateCount,
    hasGoogleAdSense: googlePubSet.size > 0,
    googlePublisherIds: Array.from(googlePubSet),
    entries: entries.slice(0, 50),
    recommendations,
  };
};

const parseCsvLine = (line: string): string[] => {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
};

const parseNumberLoose = (val?: string): number => {
  if (!val) return 0;
  const cleaned = val.replace(/[%$,\s]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
};

const GSC_STORAGE_KEY = 'guardian_gsc_csv_summary';

export const TechnicalToolsView: React.FC<TechnicalToolsViewProps> = ({
  targetUrl,
  onSelectTargetUrl,
  domains,
  onAddDomain,
  onRemoveDomain,
  onUpdateDomainStatus,
  privateLocalMode,
  onDisablePrivateMode,
  onRequestCloudSetupInfo,
  cloudUserEmail,
  cloudBusy,
  language = 'es',
}) => {
  const ui = getUiCopy(language).tools;
  // Multi-domain state
  const [newDomainUrl, setNewDomainUrl] = useState('');
  const [newDomainLabel, setNewDomainLabel] = useState('');
  const [domainError, setDomainError] = useState<string | null>(null);

  // ads.txt state
  const [adsLoading, setAdsLoading] = useState(false);
  const [adsError, setAdsError] = useState<string | null>(null);
  const [adsReport, setAdsReport] = useState<AdsTxtReport | null>(null);
  const [localAdsInput, setLocalAdsInput] = useState('');

  // PageSpeed state
  const [psiStrategy, setPsiStrategy] = useState<'mobile' | 'desktop'>('mobile');
  const [psiLoading, setPsiLoading] = useState(false);
  const [psiError, setPsiError] = useState<string | null>(null);
  const [psiReport, setPsiReport] = useState<PageSpeedReport | null>(null);

  // Search Console CSV Local Importer state
  const [gscError, setGscError] = useState<string | null>(null);
  const [gscSummary, setGscSummary] = useState<GscCsvSummary | null>(() => {
    try {
      const saved = localStorage.getItem(GSC_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as GscCsvSummary) : null;
    } catch {
      return null;
    }
  });

  const handleAddDomainSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const parsed = new URL(newDomainUrl.trim());
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new Error('Protocolo inválido');
      }
      onAddDomain(parsed.origin + '/', newDomainLabel.trim() || parsed.hostname);
      setNewDomainUrl('');
      setNewDomainLabel('');
      setDomainError(null);
    } catch {
      setDomainError('Ingresa una URL válida con https:// (ej: https://tudominio.com)');
    }
  };

  const handleVerifyAdsOnline = async () => {
    if (privateLocalMode) {
      setAdsError('Estás en Modo Local 100% Privado. Usa el validador local de abajo o desactiva el modo privado.');
      return;
    }
    setAdsLoading(true);
    setAdsError(null);
    try {
      const report = await verifyAdsTxt(targetUrl);
      setAdsReport(report);
      onUpdateDomainStatus(targetUrl, {
        lastAdsTxtStatus: !report.found
          ? 'missing'
          : report.invalidLines.length > 0 || !report.hasGoogleAdSense
          ? 'issues'
          : 'valid',
      });
    } catch (err) {
      setAdsError(err instanceof Error ? err.message : 'Error al verificar /ads.txt');
    } finally {
      setAdsLoading(false);
    }
  };

  const handleVerifyAdsLocal = () => {
    if (!localAdsInput.trim()) {
      setAdsError('Pega el contenido de tu archivo ads.txt para validarlo localmente.');
      return;
    }
    setAdsError(null);
    const report = parseAdsTxtLocally(localAdsInput, targetUrl);
    setAdsReport(report);
  };

  const handleRunPageSpeed = async () => {
    if (privateLocalMode) {
      setPsiError('El Modo Local 100% Privado bloquea consultas externas. Desactívalo para consultar PageSpeed Insights.');
      return;
    }
    setPsiLoading(true);
    setPsiError(null);
    try {
      const report = await fetchPageSpeedMetrics(targetUrl, psiStrategy);
      setPsiReport(report);
      onUpdateDomainStatus(targetUrl, { lastPerformanceScore: report.scores.performance });
    } catch (err) {
      setPsiError(err instanceof Error ? err.message : 'No se pudieron obtener métricas de PageSpeed Insights.');
    } finally {
      setPsiLoading(false);
    }
  };

  const handleGscCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setGscError('El archivo supera el límite local de 5 MB.');
      return;
    }
    setGscError(null);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result || '');
        const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
        if (lines.length < 2) {
          setGscError('El archivo CSV no contiene filas de datos válidas.');
          return;
        }
        const headers = parseCsvLine(lines[0]);
        const lowerHeaders = headers.map((h) => h.toLowerCase());
        const findIdx = (patterns: string[]) =>
          lowerHeaders.findIndex((h) => patterns.some((p) => h.includes(p)));

        const keyIdx = 0;
        const clicksIdx = findIdx(['click', 'clic']);
        const impIdx = findIdx(['impress', 'impres']);
        const ctrIdx = findIdx(['ctr']);
        const posIdx = findIdx(['position', 'posición', 'posicion']);

        let totalClicks = 0;
        let totalImpressions = 0;
        let ctrSum = 0;
        let ctrCount = 0;
        let posSum = 0;
        let posCount = 0;

        const rows = lines.slice(1).map((line) => {
          const cols = parseCsvLine(line);
          const clicks = clicksIdx >= 0 ? parseNumberLoose(cols[clicksIdx]) : 0;
          const impressions = impIdx >= 0 ? parseNumberLoose(cols[impIdx]) : 0;
          const ctrRaw = ctrIdx >= 0 ? parseNumberLoose(cols[ctrIdx]) : 0;
          const posRaw = posIdx >= 0 ? parseNumberLoose(cols[posIdx]) : 0;

          totalClicks += clicks;
          totalImpressions += impressions;
          if (ctrIdx >= 0) {
            ctrSum += ctrRaw;
            ctrCount++;
          }
          if (posIdx >= 0 && posRaw > 0) {
            posSum += posRaw;
            posCount++;
          }

          return {
            key: cols[keyIdx] || '(vacío)',
            clicks,
            impressions,
            ctr: ctrRaw,
            position: posRaw,
          };
        });

        rows.sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions);

        const summary: GscCsvSummary = {
          fileName: file.name,
          importedAt: new Date().toISOString(),
          totalRows: rows.length,
          headers,
          totalClicks: Math.round(totalClicks),
          totalImpressions: Math.round(totalImpressions),
          avgCtrPercent:
            totalImpressions > 0 && clicksIdx >= 0
              ? Number(((totalClicks / totalImpressions) * 100).toFixed(2))
              : ctrCount > 0
              ? Number((ctrSum / ctrCount).toFixed(2))
              : null,
          avgPosition: posCount > 0 ? Number((posSum / posCount).toFixed(1)) : null,
          topRows: rows.slice(0, 12),
        };

        setGscSummary(summary);
        localStorage.setItem(GSC_STORAGE_KEY, JSON.stringify(summary));
      } catch {
        setGscError('No se pudo leer el archivo CSV. Exporta Queries.csv o Pages.csv desde Search Console.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const scoreClass = (val: number | null) => {
    if (val === null) return 'text-slate-400';
    if (val >= 90) return 'text-emerald-600 dark:text-emerald-400';
    if (val >= 50) return 'text-amber-600 dark:text-amber-400';
    return 'text-rose-600 dark:text-rose-400';
  };

  return (
    <div className="space-y-8 animate-view-in">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {ui.title}
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {ui.subtitle}
          </p>
        </div>
        {privateLocalMode && (
          <button
            type="button"
            onClick={onDisablePrivateMode}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Lock size={14} />
            <span>{ui.privateActiveBtn}</span>
          </button>
        )}
      </div>

      {/* Multi-domain manager */}
      <section className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Globe size={17} className="text-guardian-600 dark:text-guardian-400" />
              <span>{ui.domainsTitle}</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {privateLocalMode
                ? ui.domainsPrivateDesc
                : cloudUserEmail
                ? `${ui.domainsCloudDesc} ${cloudUserEmail}.`
                : ui.domainsLocalDesc}
            </p>
          </div>
          <button
            type="button"
            onClick={onRequestCloudSetupInfo}
            disabled={cloudBusy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <Cloud size={14} />
            <span>
              {cloudBusy
                ? ui.connecting
                : cloudUserEmail
                ? ui.syncCloud
                : ui.connectGoogle}
            </span>
          </button>
        </div>

        <form onSubmit={handleAddDomainSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <input
            type="text"
            value={newDomainLabel}
            onChange={(e) => setNewDomainLabel(e.target.value)}
            placeholder={ui.domainNamePh}
            className="md:col-span-3 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-guardian-500"
          />
          <input
            type="url"
            required
            value={newDomainUrl}
            onChange={(e) => setNewDomainUrl(e.target.value)}
            placeholder={ui.domainUrlPh}
            className="md:col-span-7 px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-guardian-500"
          />
          <button
            type="submit"
            className="md:col-span-2 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-guardian-600 hover:bg-guardian-700 text-white cursor-pointer"
          >
            <Plus size={15} />
            <span>{ui.addDomain}</span>
          </button>
        </form>
        {domainError && <p className="text-xs text-rose-600 dark:text-rose-400">{domainError}</p>}

        {domains.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
            {ui.domainsEmpty}
          </p>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800">
            {domains.map((dom) => {
              const isSelected = dom.url.replace(/\/$/, '') === targetUrl.replace(/\/$/, '');
              return (
                <div
                  key={dom.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
                >
                  <button
                    type="button"
                    onClick={() => onSelectTargetUrl(dom.url)}
                    className="text-left min-w-0 cursor-pointer"
                  >
                    <div className="font-medium text-slate-900 dark:text-slate-100">
                      {dom.label}
                      {isSelected && (
                        <span className="ml-2 text-xs font-normal text-guardian-600 dark:text-guardian-400">
                          · {ui.activeLabel}
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                      {dom.url}
                      {dom.lastAdsTxtStatus && (
                        <span>
                          {' '}
                          · ads.txt:{' '}
                          {dom.lastAdsTxtStatus === 'valid'
                            ? 'OK'
                            : dom.lastAdsTxtStatus === 'missing'
                            ? ui.adsStatusMissing
                            : ui.adsInvalid}
                        </span>
                      )}
                      {typeof dom.lastPerformanceScore === 'number' && (
                        <span className="tabular-nums"> · PSI: {dom.lastPerformanceScore}/100</span>
                      )}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveDomain(dom.id)}
                    aria-label={ui.removeAria}
                    className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ads.txt Verifier */}
      <section className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <FileCode2 size={17} className="text-guardian-600 dark:text-guardian-400" />
              <span>{ui.adsTitle}</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {ui.adsDesc} · <span className="font-mono">{targetUrl.replace(/\/$/, '')}/ads.txt</span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleVerifyAdsOnline()}
            disabled={adsLoading}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-guardian-600 hover:bg-guardian-700 text-white disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
          >
            {adsLoading ? <Loader2 size={15} className="animate-spin" /> : <FileCode2 size={15} />}
            <span>{adsLoading ? ui.adsVerifying : ui.adsVerifyLive}</span>
          </button>
        </div>

        <div className="space-y-2">
          <textarea
            rows={3}
            value={localAdsInput}
            onChange={(e) => setLocalAdsInput(e.target.value)}
            placeholder={ui.adsLocalPlaceholder}
            className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-guardian-500"
          />
          <button
            type="button"
            onClick={handleVerifyAdsLocal}
            className="px-3.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            {ui.adsValidateLocal}
          </button>
        </div>

        {adsError && (
          <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 text-xs text-rose-700 dark:text-rose-300">
            {adsError}
          </div>
        )}

        {adsReport && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">{ui.adsStatusFound}</div>
                <div className="mt-0.5 text-sm font-semibold flex items-center gap-1.5">
                  {adsReport.found && adsReport.hasGoogleAdSense && adsReport.invalidLines.length === 0 ? (
                    <span className="text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                      <CheckCircle2 size={14} /> OK
                    </span>
                  ) : (
                    <span className="text-amber-600 dark:text-amber-400 inline-flex items-center gap-1">
                      <ShieldAlert size={14} /> {ui.adsStatusMissing}
                    </span>
                  )}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">{ui.adsValidLines}</div>
                <div className="mt-0.5 text-sm font-mono tabular-nums font-semibold">
                  {adsReport.httpStatus} · {adsReport.validEntries}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">{ui.adsDirect} / {ui.adsReseller}</div>
                <div className="mt-0.5 text-sm font-mono tabular-nums font-semibold">
                  {adsReport.directCount} / {adsReport.resellerCount}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">{ui.adsGoogleAuth}</div>
                <div className="mt-0.5 text-sm font-semibold">
                  {adsReport.hasGoogleAdSense ? `${ui.adsGoogleYes} (${adsReport.googlePublisherIds.length})` : ui.adsGoogleNo}
                </div>
              </div>
            </div>

            <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300 list-disc pl-5">
              {adsReport.recommendations.map((rec, i) => (
                <li key={i}>{rec}</li>
              ))}
            </ul>

            {adsReport.invalidLines.length > 0 && (
              <div className="text-xs space-y-1 text-rose-700 dark:text-rose-300">
                <div className="font-semibold">{ui.adsInvalid}:</div>
                {adsReport.invalidLines.map((inv) => (
                  <div key={inv.lineNumber} className="font-mono">
                    #{inv.lineNumber}: {inv.raw} — {inv.error}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Google PageSpeed Insights v5 */}
      <section className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Gauge size={17} className="text-guardian-600 dark:text-guardian-400" />
              <span>{ui.psiTitle}</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {ui.psiDesc} · <span className="font-mono">{targetUrl}</span>
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setPsiStrategy('mobile')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  psiStrategy === 'mobile'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {ui.psiMobile}
              </button>
              <button
                type="button"
                onClick={() => setPsiStrategy('desktop')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  psiStrategy === 'desktop'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {ui.psiDesktop}
              </button>
            </div>
            <button
              type="button"
              onClick={() => void handleRunPageSpeed()}
              disabled={psiLoading}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-guardian-600 hover:bg-guardian-700 text-white disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              {psiLoading ? <Loader2 size={14} className="animate-spin" /> : <Gauge size={14} />}
              <span>{psiLoading ? ui.psiRunning : ui.psiRun}</span>
            </button>
          </div>
        </div>

        {psiError && (
          <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 text-xs text-rose-700 dark:text-rose-300">
            {psiError}
          </div>
        )}

        {psiReport && (
          <div className="space-y-5 pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">{ui.psiPerf}</div>
                <div className={`text-2xl font-bold tabular-nums ${scoreClass(psiReport.scores.performance)}`}>
                  {psiReport.scores.performance ?? '—'}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">{ui.psiSeo}</div>
                <div className={`text-2xl font-bold tabular-nums ${scoreClass(psiReport.scores.seo)}`}>
                  {psiReport.scores.seo ?? '—'}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">{ui.psiAcc}</div>
                <div className={`text-2xl font-bold tabular-nums ${scoreClass(psiReport.scores.accessibility)}`}>
                  {psiReport.scores.accessibility ?? '—'}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">{ui.psiBest}</div>
                <div className={`text-2xl font-bold tabular-nums ${scoreClass(psiReport.scores.bestPractices)}`}>
                  {psiReport.scores.bestPractices ?? '—'}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs pt-3 border-t border-slate-100 dark:border-slate-800">
              <div><span className="text-slate-500 block">LCP</span><span className="font-mono tabular-nums font-semibold">{psiReport.metrics.lcp}</span></div>
              <div><span className="text-slate-500 block">CLS</span><span className="font-mono tabular-nums font-semibold">{psiReport.metrics.cls}</span></div>
              <div><span className="text-slate-500 block">INP / TBT</span><span className="font-mono tabular-nums font-semibold">{psiReport.metrics.inp}</span></div>
              <div><span className="text-slate-500 block">FCP</span><span className="font-mono tabular-nums font-semibold">{psiReport.metrics.fcp}</span></div>
              <div><span className="text-slate-500 block">TBT</span><span className="font-mono tabular-nums font-semibold">{psiReport.metrics.tbt}</span></div>
              <div><span className="text-slate-500 block">Speed Index</span><span className="font-mono tabular-nums font-semibold">{psiReport.metrics.speedIndex}</span></div>
            </div>

            {psiReport.opportunities.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  {ui.psiOpportunities}
                </h4>
                <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300 list-disc pl-5">
                  {psiReport.opportunities.map((opp) => (
                    <li key={opp.id}>
                      {opp.title}
                      {opp.displayValue ? ` (${opp.displayValue})` : ''}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Google Search Console CSV Local Importer (100% Private) */}
      <section className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Upload size={17} className="text-guardian-600 dark:text-guardian-400" />
              <span>{ui.gscTitle}</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {ui.gscDesc}
            </p>
          </div>
          <label className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0">
            <Upload size={14} />
            <span>{ui.gscImportBtn}</span>
            <input type="file" accept=".csv,text/csv" onChange={handleGscCsvUpload} className="hidden" />
          </label>
        </div>

        {gscError && (
          <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 text-xs text-rose-700 dark:text-rose-300">
            {gscError}
          </div>
        )}

        {gscSummary && (
          <div className="space-y-4 pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>{gscSummary.fileName} · {gscSummary.totalRows}</span>
              <button
                type="button"
                onClick={() => {
                  setGscSummary(null);
                  localStorage.removeItem(GSC_STORAGE_KEY);
                }}
                className="text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
              >
                {ui.gscClearBtn}
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <div className="text-xs text-slate-500">{ui.gscClicks}</div>
                <div className="text-xl font-bold tabular-nums">{gscSummary.totalClicks.toLocaleString(language)}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">{ui.gscImpressions}</div>
                <div className="text-xl font-bold tabular-nums">{gscSummary.totalImpressions.toLocaleString(language)}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">{ui.gscCtr}</div>
                <div className="text-xl font-bold tabular-nums">
                  {gscSummary.avgCtrPercent !== null ? `${gscSummary.avgCtrPercent}%` : '—'}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">{ui.gscPos}</div>
                <div className="text-xl font-bold tabular-nums">
                  {gscSummary.avgPosition !== null ? gscSummary.avgPosition : '—'}
                </div>
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-2 px-3">{gscSummary.headers[0] || ui.gscQueryCol}</th>
                    <th className="py-2 px-3 text-right">{ui.gscClicks}</th>
                    <th className="py-2 px-3 text-right">{ui.gscImpressions}</th>
                    <th className="py-2 px-3 text-right">CTR</th>
                    <th className="py-2 px-3 text-right">{ui.gscPos}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {gscSummary.topRows.map((row, idx) => (
                    <tr key={idx}>
                      <td className="py-2 px-3 font-medium text-slate-900 dark:text-slate-100 max-w-[260px] truncate">
                        {row.key}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">{row.clicks}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">{row.impressions}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">
                        {row.ctr > 0 ? `${row.ctr}%` : '—'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">
                        {row.position > 0 ? row.position.toFixed(1) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
