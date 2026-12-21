import React, { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import {
  CheckSquare,
  ExternalLink,
  Loader2,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { analyzeAdFit } from '../services/geminiService';
import { getUiCopy } from '../data/uiTranslations';
import { AdAnalysisResult, Language } from '../types';

interface AdAnalyzerModalProps {
  isOpen: boolean;
  onClose: () => void;
  language: Language;
  darkMode: boolean;
  initialResult?: AdAnalysisResult | null;
  onResultSaved: (result: AdAnalysisResult) => void;
}

const CHECKLIST_STORAGE_KEY = 'guardian_ad_action_checks';

export const AdAnalyzerModal: React.FC<AdAnalyzerModalProps> = ({
  isOpen,
  onClose,
  language,
  darkMode,
  initialResult,
  onResultSaved,
}) => {
  const ui = getUiCopy(language).adModal;
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [objectiveIdx, setObjectiveIdx] = useState(0);
  const [audience, setAudience] = useState('');
  const [budget, setBudget] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AdAnalysisResult | null>(null);
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>({});

  useEffect(() => {
    try {
      const saved = localStorage.getItem(CHECKLIST_STORAGE_KEY);
      if (saved) setCheckedSteps(JSON.parse(saved) as Record<string, boolean>);
    } catch {
      // Ignore invalid localStorage payload
    }
  }, []);

  useEffect(() => {
    if (isOpen && initialResult) {
      setResult(initialResult);
      setTitle(initialResult.inputTitle);
      setDescription(initialResult.inputDescription);
      setError(null);
    } else if (isOpen && !initialResult && !result) {
      setError(null);
    }
  }, [isOpen, initialResult]);

  if (!isOpen) return null;

  const toggleStep = (resultKey: string, stepId: string) => {
    const compositeKey = `${resultKey}::${stepId}`;
    setCheckedSteps((prev) => {
      const next = { ...prev, [compositeKey]: !prev[compositeKey] };
      localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) {
      setError(ui.errorRequired);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const analysis = await analyzeAdFit({
        title: title.trim(),
        description: description.trim(),
        objective: ui.objectives[objectiveIdx] || ui.objectives[0],
        audience: audience.trim(),
        budget: budget.trim(),
        language,
      });
      setResult(analysis);
      onResultSaved(analysis);
    } catch (err) {
      setError(err instanceof Error ? err.message : ui.errorRequired);
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setResult(null);
    setError(null);
  };

  const riskLabel =
    result?.policyRiskLevel === 'high'
      ? { text: ui.riskHigh, cls: 'text-rose-600 dark:text-rose-400', Icon: ShieldAlert }
      : result?.policyRiskLevel === 'medium'
      ? { text: ui.riskMedium, cls: 'text-amber-600 dark:text-amber-400', Icon: ShieldAlert }
      : { text: ui.riskLow, cls: 'text-emerald-600 dark:text-emerald-400', Icon: ShieldCheck };

  const chartData = (result?.platformScores ?? []).map((item) => ({
    platform: item.platform,
    fitScore: item.fitScore,
    metric: item.estimatedCtrOrRpm,
  }));

  const axisColor = darkMode ? '#94a3b8' : '#475569';
  const gridColor = darkMode ? '#1e293b' : '#e2e8f0';

  const resultKey = result ? `${result.analyzedAt}-${result.inputTitle}` : '';
  const completedCount = result
    ? result.actionPlan.filter((step) => checkedSteps[`${resultKey}::${step.id}`]).length
    : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 px-6 py-4 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {ui.headerTitle}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {ui.headerSub}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {result && (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <RotateCcw size={13} />
                <span>{ui.reset}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={ui.close}
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="p-6">
          {!result && (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">
                  {ui.labelTitle}
                </label>
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={ui.placeholderTitle}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-guardian-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">
                  {ui.labelDesc}
                </label>
                <textarea
                  required
                  rows={4}
                  maxLength={700}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={ui.placeholderDesc}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-guardian-500 resize-none"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    {ui.labelObjective}
                  </label>
                  <select
                    value={objectiveIdx}
                    onChange={(e) => setObjectiveIdx(Number(e.target.value))}
                    className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-guardian-500"
                  >
                    {ui.objectives.map((obj, idx) => (
                      <option key={idx} value={idx}>
                        {obj}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    {ui.labelAudience}
                  </label>
                  <input
                    type="text"
                    value={audience}
                    onChange={(e) => setAudience(e.target.value)}
                    placeholder={ui.placeholderAudience}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-guardian-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    {ui.labelBudget}
                  </label>
                  <input
                    type="text"
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    placeholder={ui.placeholderBudget}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-guardian-500"
                  />
                </div>
              </div>

              {error && (
                <div className="p-3.5 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 text-sm text-rose-700 dark:text-rose-300">
                  {error}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  {ui.close}
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium rounded-lg bg-guardian-600 hover:bg-guardian-700 text-white transition-colors cursor-pointer disabled:opacity-60"
                >
                  {loading ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      <span>{ui.submitLoading}</span>
                    </>
                  ) : (
                    <>
                      <Sparkles size={16} />
                      <span>{ui.submitIdle}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}

          {result && (
            <div className="space-y-8">
              {/* Winner Recommendation */}
              <div className="pb-6 border-b border-slate-200 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-2">
                  <span>{ui.bestMatchLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span className={`inline-flex items-center gap-1 font-medium ${riskLabel.cls}`}>
                    <riskLabel.Icon size={13} />
                    {riskLabel.text}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {new Date(result.analyzedAt).toLocaleDateString(language)}
                  </span>
                </div>
                <h3 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                  {result.bestPlatform}
                </h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {result.executiveSummary}
                </p>
                <div className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                  <span className="text-slate-700 dark:text-slate-300 font-medium">{result.inputTitle}</span>
                </div>
              </div>

              {/* Fit Comparison Chart */}
              <div>
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-1">
                  {ui.fitScoreHeading}
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
                  {ui.fitScoreSub}
                </p>
                <div className="h-[260px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={chartData}
                      layout="vertical"
                      margin={{ top: 4, right: 24, left: 16, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={gridColor} horizontal={false} />
                      <XAxis type="number" domain={[0, 100]} tick={{ fill: axisColor, fontSize: 12 }} />
                      <YAxis
                        type="category"
                        dataKey="platform"
                        width={150}
                        tick={{ fill: axisColor, fontSize: 12 }}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: darkMode ? '#0f172a' : '#ffffff',
                          borderColor: darkMode ? '#334155' : '#e2e8f0',
                          borderRadius: '8px',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="fitScore" name={ui.fitScoreTooltip} radius={[0, 4, 4, 0]} maxBarSize={26}>
                        {chartData.map((_, idx) => (
                          <Cell key={idx} fill={idx === 0 ? '#0284c7' : darkMode ? '#334155' : '#94a3b8'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Platform Breakdown Table */}
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left border-collapse text-sm">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs font-semibold text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-2.5 px-4">Platform</th>
                      <th className="py-2.5 px-4 text-right whitespace-nowrap">{ui.fitScoreTooltip}</th>
                      <th className="py-2.5 px-4 whitespace-nowrap">RPM / CTR</th>
                      <th className="py-2.5 px-4">{ui.fitScoreSub}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {result.platformScores.map((p, idx) => (
                      <tr key={idx}>
                        <td className="py-3 px-4 align-top font-medium text-slate-900 dark:text-slate-100">
                          {p.platform}
                          <div className="text-xs font-normal text-slate-500 dark:text-slate-400">
                            {p.category}
                          </div>
                        </td>
                        <td className="py-3 px-4 align-top text-right font-mono tabular-nums font-semibold text-guardian-700 dark:text-guardian-400">
                          {p.fitScore}/100
                        </td>
                        <td className="py-3 px-4 align-top text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {p.estimatedCtrOrRpm}
                        </td>
                        <td className="py-3 px-4 align-top text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                          {p.reason}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Policy Notes & Market Benchmarks */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2.5">
                    {ui.policiesHeading}
                  </h4>
                  <ul className="space-y-1.5 text-sm text-slate-600 dark:text-slate-300 list-disc pl-5">
                    {result.policyNotes.map((note, idx) => (
                      <li key={idx}>{note}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2.5">
                    {ui.benchmarksHeading}
                  </h4>
                  <div className="space-y-2.5">
                    {result.marketBenchmarks.map((b, idx) => (
                      <div key={idx} className="text-sm border-b border-slate-100 dark:border-slate-800 pb-2 last:border-b-0">
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="font-medium text-slate-900 dark:text-slate-100">{b.insight}</span>
                          <span className="font-mono text-xs tabular-nums text-guardian-600 dark:text-guardian-400 shrink-0">
                            {b.metric}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{b.context}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Automatic Action Plan Checklist (Persistent) */}
              <div className="pt-5 border-t border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between gap-3 mb-4">
                  <div>
                    <h4 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                      {ui.actionPlanHeading}
                    </h4>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    {completedCount}/{result.actionPlan.length}
                  </span>
                </div>
                <div className="space-y-2.5">
                  {result.actionPlan.map((step) => {
                    const checked = Boolean(checkedSteps[`${resultKey}::${step.id}`]);
                    return (
                      <button
                        key={step.id}
                        type="button"
                        onClick={() => toggleStep(resultKey, step.id)}
                        className={`w-full text-left flex items-start gap-3 p-3.5 rounded-xl border transition-colors cursor-pointer ${
                          checked
                            ? 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 opacity-75'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-guardian-500/60'
                        }`}
                      >
                        <span className="mt-0.5 text-guardian-600 dark:text-guardian-400 shrink-0">
                          {checked ? <CheckSquare size={18} /> : <Square size={18} />}
                        </span>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            <span>{step.phase}</span>
                            <span aria-hidden="true"> · </span>
                            <span
                              className={
                                step.priority === 'alta'
                                  ? 'text-amber-600 dark:text-amber-400 font-medium'
                                  : ''
                              }
                            >
                              Prioridad {step.priority}
                            </span>
                            <span aria-hidden="true"> · </span>
                            <span className="font-mono">{step.kpi}</span>
                          </div>
                          <div
                            className={`text-sm font-semibold mt-0.5 ${
                              checked
                                ? 'line-through text-slate-500 dark:text-slate-400'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {step.title}
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                            {step.detail}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Grounded Sources */}
              {result.sources && result.sources.length > 0 && (
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                  <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                    {ui.sourcesHeading}
                  </h4>
                  <ul className="space-y-1">
                    {result.sources.map((src, i) => (
                      <li key={i}>
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs text-guardian-600 dark:text-guardian-400 hover:underline break-all"
                        >
                          <ExternalLink size={12} className="shrink-0" />
                          <span>{src.title || src.url}</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
