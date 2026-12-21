import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
} from 'recharts';
import {
  ExternalLink,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { AdPlatformProfile, Language, MarketUpdatePayload, PlatformBenchmarkUpdate, PlatformTier } from '../types';
import { getUiCopy } from '../data/uiTranslations';

interface PlatformComparisonViewProps {
  platforms: AdPlatformProfile[];
  marketUpdates: MarketUpdatePayload | null;
  isUpdatingMarket: boolean;
  onRefreshMarketUpdates: () => void;
  onOpenAdAnalyzer: () => void;
  darkMode: boolean;
  language?: Language;
}

type ChartMode = 'rpm' | 'share' | 'benefits';
type TierFilter = 'all' | PlatformTier;

export const PlatformComparisonView: React.FC<PlatformComparisonViewProps> = ({
  platforms,
  marketUpdates,
  isUpdatingMarket,
  onRefreshMarketUpdates,
  onOpenAdAnalyzer,
  darkMode,
  language = 'es',
}) => {
  const ui = getUiCopy(language).platforms;
  const tierFilters: Array<{ id: TierFilter; label: string }> = [
    { id: 'all', label: ui.tierAll },
    { id: 'easy', label: ui.tierEasy },
    { id: 'medium', label: ui.tierMedium },
    { id: 'premium', label: ui.tierPremium },
  ];
  const [chartMode, setChartMode] = useState<ChartMode>('rpm');
  const [tierFilter, setTierFilter] = useState<TierFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPlatform, setSelectedPlatform] = useState<AdPlatformProfile | null>(null);
  const [radarCompareIds, setRadarCompareIds] = useState<string[]>(['adsense', 'meta-audience', 'mediavine']);

  // Merge live background RPM benchmarks into platform records when available
  const enrichedPlatforms = useMemo(() => {
    const benchmarkMap = new Map<AdPlatformProfile['id'], PlatformBenchmarkUpdate>(
      (marketUpdates?.benchmarkHighlights ?? []).map((b) => [b.platformId, b])
    );

    return platforms.map((p) => {
      const live = benchmarkMap.get(p.id);
      if (!live) return { ...p, liveMarketNote: undefined as string | undefined };
      const validLow = typeof live.rpmLowUsd === 'number' && live.rpmLowUsd > 0 ? live.rpmLowUsd : p.rpmLowUsd;
      const validHigh = typeof live.rpmHighUsd === 'number' && live.rpmHighUsd >= validLow ? live.rpmHighUsd : p.rpmHighUsd;
      return {
        ...p,
        rpmLowUsd: Math.round(validLow),
        rpmHighUsd: Math.round(validHigh),
        liveMarketNote: live.marketNote,
      };
    });
  }, [platforms, marketUpdates]);

  const filteredPlatforms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedPlatforms.filter((p) => {
      const matchesTier = tierFilter === 'all' || p.tier === tierFilter;
      if (!matchesTier) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.ecosystem.toLowerCase().includes(q) ||
        p.bestFor.toLowerCase().includes(q) ||
        p.strengths.some((s) => s.toLowerCase().includes(q)) ||
        p.policies.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [enrichedPlatforms, tierFilter, searchQuery]);

  const rpmChartData = useMemo(
    () =>
      filteredPlatforms.map((p) => ({
        name: p.shortName,
        [ui.rpmLowLabel]: p.rpmLowUsd,
        [ui.rpmHighLabel]: p.rpmHighUsd,
      })),
    [filteredPlatforms, ui.rpmLowLabel, ui.rpmHighLabel]
  );

  const shareChartData = useMemo(
    () =>
      filteredPlatforms.map((p) => ({
        name: p.shortName,
        [ui.pubShareLabel]: p.revenueSharePublisher,
        [ui.platformKeepLabel]: 100 - p.revenueSharePublisher,
        [ui.approvalEaseLabel]: p.approvalEaseScore,
      })),
    [filteredPlatforms, ui.pubShareLabel, ui.platformKeepLabel, ui.approvalEaseLabel]
  );

  const radarData = useMemo(() => {
    const selected = enrichedPlatforms.filter((p) => radarCompareIds.includes(p.id));
    const activeSet = selected.length > 0 ? selected : enrichedPlatforms.slice(0, 3);
    const metrics = [
      { metric: ui.uxScoreLabel, key: 'uxImpactScore' as const },
      { metric: ui.cwvScoreLabel, key: 'cwvScore' as const },
      { metric: ui.controlScoreLabel, key: 'controlScore' as const },
      { metric: ui.approvalEaseLabel, key: 'approvalEaseScore' as const },
      { metric: ui.pubShareLabel, key: 'revenueSharePublisher' as const },
    ];
    return {
      platforms: activeSet,
      rows: metrics.map((m) => {
        const entry: Record<string, string | number> = { metric: m.metric };
        for (const p of activeSet) {
          entry[p.shortName] = p[m.key];
        }
        return entry;
      }),
    };
  }, [enrichedPlatforms, radarCompareIds, ui.uxScoreLabel, ui.cwvScoreLabel, ui.controlScoreLabel, ui.approvalEaseLabel, ui.pubShareLabel]);

  const toggleRadarPlatform = (id: string) => {
    setRadarCompareIds((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((item) => item !== id) : prev;
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), id];
      }
      return [...prev, id];
    });
  };

  const axisTextColor = darkMode ? '#94a3b8' : '#475569';
  const gridColor = darkMode ? '#1e293b' : '#e2e8f0';
  const tooltipStyle = {
    backgroundColor: darkMode ? '#0f172a' : '#ffffff',
    borderColor: darkMode ? '#334155' : '#e2e8f0',
    borderRadius: '8px',
    color: darkMode ? '#f1f5f9' : '#0f172a',
    fontSize: '12px',
  };

  const topRpm = Math.max(...enrichedPlatforms.map((p) => p.rpmHighUsd));
  const avgShare = Math.round(
    enrichedPlatforms.reduce((acc, p) => acc + p.revenueSharePublisher, 0) / enrichedPlatforms.length
  );
  const lowestPayout = Math.min(...enrichedPlatforms.map((p) => p.minPayoutUsd));

  return (
    <div className="space-y-8 animate-view-in">
      {/* Intro & Primary CTA */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {ui.title}
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            {ui.subtitle}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onRefreshMarketUpdates}
            disabled={isUpdatingMarket}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw size={15} className={isUpdatingMarket ? 'animate-spin' : ''} />
            <span>{isUpdatingMarket ? ui.syncing : ui.refreshUpdates}</span>
          </button>
          <button
            type="button"
            onClick={onOpenAdAnalyzer}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-guardian-600 hover:bg-guardian-700 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles size={15} />
            <span>{ui.analyzeMyAd}</span>
          </button>
        </div>
      </div>

      {/* Key Summary Strip (Flat single-elevation) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500 dark:text-slate-400">{ui.colPlatform}</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {enrichedPlatforms.length}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{ui.tierAll}</div>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500 dark:text-slate-400">{ui.rpmHighLabel}</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            ${topRpm} USD
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{ui.colRpm}</div>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500 dark:text-slate-400">{ui.pubShareLabel}</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {avgShare}%
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">55% – 90%</div>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500 dark:text-slate-400">{ui.colPayout}</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            ${lowestPayout} USD
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">Ezoic NET-30</div>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80">
          {tierFilters.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setTierFilter(f.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tierFilter === f.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="relative w-full md:w-72">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={ui.searchPlaceholder}
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-guardian-500"
          />
        </div>
      </div>

      {/* Dynamic Charts Section */}
      <section className="p-5 md:p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {chartMode === 'rpm'
                ? ui.chartRpmHeading
                : chartMode === 'share'
                ? ui.chartShareHeading
                : ui.chartBenefitsHeading}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {chartMode === 'rpm'
                ? ui.chartRpmDesc
                : chartMode === 'share'
                ? ui.chartShareDesc
                : ui.chartBenefitsDesc}
            </p>
          </div>
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setChartMode('rpm')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                chartMode === 'rpm'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {ui.chartRpm}
            </button>
            <button
              type="button"
              onClick={() => setChartMode('share')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                chartMode === 'share'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {ui.chartShare}
            </button>
            <button
              type="button"
              onClick={() => setChartMode('benefits')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                chartMode === 'benefits'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {ui.chartBenefits}
            </button>
          </div>
        </div>

        {chartMode === 'benefits' && (
          <div className="mb-4 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400 mr-1">{ui.radarCompare}</span>
            {enrichedPlatforms.map((p) => {
              const active = radarCompareIds.includes(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => toggleRadarPlatform(p.id)}
                  className={`px-2.5 py-1 rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-guardian-600 bg-guardian-50 dark:bg-guardian-950/60 text-guardian-700 dark:text-guardian-300 font-medium'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {p.shortName}
                </button>
              );
            })}
          </div>
        )}

        <div className="h-[320px] w-full">
          {filteredPlatforms.length === 0 ? (
            <div className="h-full flex items-center justify-center text-sm text-slate-500">
              {ui.emptyFilter}
            </div>
          ) : chartMode === 'rpm' ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rpmChartData} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="name" tick={{ fill: axisTextColor, fontSize: 12 }} axisLine={{ stroke: gridColor }} tickLine={false} />
                <YAxis tick={{ fill: axisTextColor, fontSize: 12 }} axisLine={false} tickLine={false} unit="$" />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey={ui.rpmLowLabel} fill="#38bdf8" radius={[4, 4, 0, 0]} maxBarSize={36} />
                <Bar dataKey={ui.rpmHighLabel} fill="#0284c7" radius={[4, 4, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          ) : chartMode === 'share' ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={shareChartData} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="name" tick={{ fill: axisTextColor, fontSize: 12 }} axisLine={{ stroke: gridColor }} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fill: axisTextColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey={ui.pubShareLabel} fill="#0284c7" radius={[4, 4, 0, 0]} maxBarSize={26} />
                <Bar dataKey={ui.platformKeepLabel} fill="#d97706" radius={[4, 4, 0, 0]} maxBarSize={26} />
                <Bar dataKey={ui.approvalEaseLabel} fill="#059669" radius={[4, 4, 0, 0]} maxBarSize={26} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData.rows} outerRadius="74%">
                <PolarGrid stroke={gridColor} />
                <PolarAngleAxis dataKey="metric" tick={{ fill: axisTextColor, fontSize: 12 }} />
                <PolarRadiusAxis angle={30} domain={[0, 100]} tick={{ fill: axisTextColor, fontSize: 10 }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                {radarData.platforms.map((p) => (
                  <Radar
                    key={p.id}
                    name={p.shortName}
                    dataKey={p.shortName}
                    stroke={p.accentColor}
                    fill={p.accentColor}
                    fillOpacity={0.18}
                    strokeWidth={2}
                  />
                ))}
              </RadarChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>

      {/* Complete Side-by-Side Comparison Table */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {ui.title}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {ui.subtitle}
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {filteredPlatforms.length} / {enrichedPlatforms.length}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/60 text-xs font-semibold text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                <th className="py-3 px-4 min-w-[200px]">{ui.colPlatform}</th>
                <th className="py-3 px-4 min-w-[160px]">{ui.colMinTraffic}</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">{ui.colRpm}</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">{ui.colShare}</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">{ui.colPayout}</th>
                <th className="py-3 px-4 min-w-[220px]">{ui.detailStrengths}</th>
                <th className="py-3 px-4 min-w-[220px]">{ui.detailPolicies}</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">{ui.colDetail}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {filteredPlatforms.map((platform) => (
                <tr
                  key={platform.id}
                  onClick={() => setSelectedPlatform(platform)}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
                >
                  <td className="py-3.5 px-4 align-top">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">{platform.name}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {platform.tierLabel} · {platform.ecosystem}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 align-top text-xs text-slate-600 dark:text-slate-300">
                    {platform.minTraffic}
                  </td>
                  <td className="py-3.5 px-4 align-top text-right font-mono tabular-nums text-xs font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    ${platform.rpmLowUsd}–${platform.rpmHighUsd}
                  </td>
                  <td className="py-3.5 px-4 align-top text-right font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {platform.revenueSharePublisher}%
                  </td>
                  <td className="py-3.5 px-4 align-top text-right font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    ${platform.minPayoutUsd} USD
                  </td>
                  <td className="py-3.5 px-4 align-top text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {platform.strengths[0]}
                  </td>
                  <td className="py-3.5 px-4 align-top text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {platform.policies[0]}
                  </td>
                  <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedPlatform(platform);
                      }}
                      className="text-xs font-medium text-guardian-600 dark:text-guardian-400 hover:underline cursor-pointer"
                    >
                      {ui.viewFile}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Persisted Enterprise Optimization Updates */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {ui.updatesSectionTitle}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {marketUpdates?.summary || ui.updatesSectionDesc}
            </p>
          </div>
          {marketUpdates?.updatedAt && (
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
              {ui.lastUpdate} {new Date(marketUpdates.updatedAt).toLocaleString(language, { dateStyle: 'short', timeStyle: 'short' })}
            </span>
          )}
        </div>

        {!marketUpdates || marketUpdates.updates.length === 0 ? (
          <div className="p-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center">
            <p className="text-sm text-slate-600 dark:text-slate-400 mb-4">
              {isUpdatingMarket ? ui.syncing : ui.updatesEmpty}
            </p>
            <button
              type="button"
              onClick={onRefreshMarketUpdates}
              disabled={isUpdatingMarket}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-guardian-600 hover:bg-guardian-700 text-white transition-colors cursor-pointer disabled:opacity-60"
            >
              <RefreshCw size={14} className={isUpdatingMarket ? 'animate-spin' : ''} />
              <span>{ui.fetchUpdatesNow}</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {marketUpdates.updates.map((upd, idx) => (
              <article
                key={`${upd.id || 'upd'}-${idx}`}
                className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col gap-2.5"
              >
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  <span>{upd.platform}</span>
                  <span aria-hidden="true"> · </span>
                  <span>{upd.category}</span>
                  <span aria-hidden="true"> · </span>
                  <span
                    className={
                      upd.impact === 'alto'
                        ? 'text-amber-600 dark:text-amber-400 font-medium'
                        : 'text-slate-500 dark:text-slate-400'
                    }
                  >
                    {ui.impactLabel}: {upd.impact}
                  </span>
                </div>
                <h4 className="font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                  {upd.title}
                </h4>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {upd.summary}
                </p>
                <div className="pt-2 mt-auto border-t border-slate-100 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">{ui.recommendedAction} </span>
                  {upd.actionRequired}
                </div>
              </article>
            ))}
          </div>
        )}

        {marketUpdates?.sources && marketUpdates.sources.length > 0 && (
          <div className="pt-2">
            <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
              {ui.sourcesTitle}
            </h4>
            <div className="flex flex-wrap gap-x-5 gap-y-1.5">
              {marketUpdates.sources.map((s, idx) => (
                <a
                  key={`${s.url}-${idx}`}
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-guardian-600 dark:text-guardian-400 hover:underline"
                >
                  <ExternalLink size={12} />
                  <span>{s.title || s.url}</span>
                </a>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Detailed Platform Modal / Sheet */}
      {selectedPlatform && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[2px]"
          onClick={() => setSelectedPlatform(null)}
        >
          <div
            className="w-full max-w-3xl max-h-[88vh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 flex items-start justify-between gap-4 px-6 py-5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {selectedPlatform.tierLabel} · {selectedPlatform.ecosystem}
                </div>
                <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                  {selectedPlatform.name}
                </h3>
                {selectedPlatform.aliasNote && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {selectedPlatform.aliasNote}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedPlatform(null)}
                aria-label={ui.close}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-6 space-y-6">
              {/* Economic Terms */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">{ui.colRpm}</div>
                  <div className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                    ${selectedPlatform.rpmLowUsd}–${selectedPlatform.rpmHighUsd}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">{ui.colShare}</div>
                  <div className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                    {selectedPlatform.revenueSharePublisher}%
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">{ui.colPayout}</div>
                  <div className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                    ${selectedPlatform.minPayoutUsd} USD
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">{ui.colMinTraffic}</div>
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100 mt-0.5">
                    {selectedPlatform.approvalTime}
                  </div>
                </div>
              </div>

              <div className="text-sm text-slate-600 dark:text-slate-300 space-y-1.5">
                <p>
                  <strong className="text-slate-900 dark:text-slate-100">{ui.colShare}: </strong>
                  {selectedPlatform.revenueShareNote}
                </p>
                <p>
                  <strong className="text-slate-900 dark:text-slate-100">{ui.colPayout}: </strong>
                  {selectedPlatform.paymentCycle}
                </p>
                <p>
                  <strong className="text-slate-900 dark:text-slate-100">{ui.detailFormats}: </strong>
                  {selectedPlatform.formats.join(' · ')}
                </p>
              </div>

              {/* Strengths & Weaknesses */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <h4 className="flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-400 mb-2.5">
                    <CheckCircle2 size={16} /> {ui.detailStrengths}
                  </h4>
                  <ul className="space-y-1.5 text-sm text-slate-600 dark:text-slate-300 list-disc pl-5">
                    {selectedPlatform.strengths.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h4 className="flex items-center gap-2 text-sm font-semibold text-amber-700 dark:text-amber-400 mb-2.5">
                    <AlertTriangle size={16} /> {ui.detailWeaknesses}
                  </h4>
                  <ul className="space-y-1.5 text-sm text-slate-600 dark:text-slate-300 list-disc pl-5">
                    {selectedPlatform.weaknesses.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Policies & Prohibitions */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-5 border-t border-slate-200 dark:border-slate-800">
                <div>
                  <h4 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2.5">
                    <ShieldCheck size={16} className="text-guardian-600 dark:text-guardian-400" />
                    {ui.detailPolicies}
                  </h4>
                  <ul className="space-y-1.5 text-sm text-slate-600 dark:text-slate-300 list-disc pl-5">
                    {selectedPlatform.policies.map((pol, i) => (
                      <li key={i}>{pol}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h4 className="flex items-center gap-2 text-sm font-semibold text-rose-700 dark:text-rose-400 mb-2.5">
                    <ShieldAlert size={16} /> {ui.detailProhibitions}
                  </h4>
                  <ul className="space-y-1.5 text-sm text-slate-600 dark:text-slate-300 list-disc pl-5">
                    {selectedPlatform.prohibitions.map((pr, i) => (
                      <li key={i}>{pr}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* User Benefits */}
              <div className="pt-5 border-t border-slate-200 dark:border-slate-800">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2.5">
                  {ui.detailBenefits}
                </h4>
                <ul className="space-y-1.5 text-sm text-slate-600 dark:text-slate-300 list-disc pl-5">
                  {selectedPlatform.userBenefits.map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
              </div>

              <div className="pt-4 flex justify-end">
                <a
                  href={selectedPlatform.officialUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-guardian-600 hover:bg-guardian-700 text-white transition-colors"
                >
                  <span>{ui.officialSite}</span>
                  <ExternalLink size={14} />
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
