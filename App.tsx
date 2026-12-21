import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  LayoutDashboard,
  BarChart3,
  History as HistoryIcon,
  Settings,
  Moon,
  Sun,
  Search,
  Ghost,
  ShieldCheck,
  TrendingUp,
  FileText,
  Zap,
  X,
  PlayCircle,
  StopCircle,
  Trash2,
  ExternalLink,
  Linkedin,
  ChevronRight,
  ChevronDown,
  Check,
  Globe,
  Sparkles,
  AlertCircle,
  RefreshCw,
  Wrench,
  Lock,
  Scale,
  Download,
  Upload,
  LogIn,
  LogOut,
  Cloud,
  KeyRound,
  Eye,
  EyeOff,
  WifiOff,
  Smartphone,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { generateAnalysis, fetchMarketUpdates } from './services/geminiService';
import {
  testConnection,
  subscribeToAuth,
  signInWithGoogle,
  signOutAccount,
  ensureUserProfile,
  fetchCloudDomains,
  saveCloudDomain,
  updateCloudDomainStatus,
  deleteCloudDomain,
  fetchCloudReports,
  saveCloudReport,
} from './services/firebaseService';
import { playSound } from './services/audioService';
import { TRANSLATIONS, ACTIONS, DEFAULT_URL } from './constants';
import { AD_PLATFORMS } from './data/platforms';
import { getUiCopy } from './data/uiTranslations';
import {
  Language,
  HistoryItem,
  PromptAction,
  SourceCitation,
  AdAnalysisResult,
  MarketUpdatePayload,
  ManagedDomain,
} from './types';
import { MarkdownRenderer } from './components/MarkdownRenderer';
import { PlatformComparisonView } from './components/PlatformComparisonView';
import { AdAnalyzerModal } from './components/AdAnalyzerModal';
import { MarketUpdateDialog } from './components/MarketUpdateDialog';
import { TechnicalToolsView } from './components/TechnicalToolsView';
import { LegalComplianceModal } from './components/LegalComplianceModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { useOnlineStatus } from './hooks/useOnlineStatus';

const IconMap: Record<string, React.ElementType> = {
  Search,
  Ghost,
  ShieldCheck,
  TrendingUp,
  FileText,
  Zap,
};

const LANG_TO_LOCALE: Record<Language, string> = {
  es: 'es-ES',
  en: 'en-US',
  zh: 'zh-CN',
  ja: 'ja-JP',
  fil: 'fil-PH',
  hi: 'hi-IN',
  ms: 'ms-MY',
};

const LANGUAGE_OPTIONS: Array<{ code: Language; label: string }> = [
  { code: 'es', label: 'Español' },
  { code: 'en', label: 'English' },
  { code: 'zh', label: '中文' },
  { code: 'ja', label: '日本語' },
  { code: 'fil', label: 'Filipino' },
  { code: 'hi', label: 'हिन्दी' },
  { code: 'ms', label: 'Bahasa Melayu' },
];

const MARKET_STORAGE_KEY = 'guardian_market_updates';
const PRIVATE_MODE_STORAGE_KEY = 'guardian_private_mode';
const DOMAINS_STORAGE_KEY = 'guardian_domains';
const PAGESPEED_KEY_STORAGE = 'guardian_pagespeed_api_key';

const isValidHttpUrl = (value: string): boolean => {
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

function App() {
  const isOnline = useOnlineStatus();
  const [activeTab, setActiveTab] = useState<'dashboard' | 'platforms' | 'tools' | 'settings'>('dashboard');
  const [settingsSection, setSettingsSection] = useState<'general' | 'history' | 'cloud'>('general');
  const [targetUrl, setTargetUrl] = useState<string>(DEFAULT_URL);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [language, setLanguage] = useState<Language>('es');
  const [darkMode, setDarkMode] = useState<boolean>(true);
  const [privateLocalMode, setPrivateLocalMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(PRIVATE_MODE_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [pageSpeedApiKey, setPageSpeedApiKey] = useState<string>(() => {
    try {
      return localStorage.getItem(PAGESPEED_KEY_STORAGE) || '';
    } catch {
      return '';
    }
  });
  const [showPageSpeedKey, setShowPageSpeedKey] = useState<boolean>(false);
  const [pageSpeedKeyNotice, setPageSpeedKeyNotice] = useState<string | null>(null);
  const [domains, setDomains] = useState<ManagedDomain[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [currentResult, setCurrentResult] = useState<string | null>(null);
  const [currentSources, setCurrentSources] = useState<SourceCitation[]>([]);
  const [currentTitle, setCurrentTitle] = useState<string>('');
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [legalModalOpen, setLegalModalOpen] = useState<boolean>(false);
  const [cloudNotice, setCloudNotice] = useState<string | null>(null);
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [cloudBusy, setCloudBusy] = useState<boolean>(false);
  const [cloudError, setCloudError] = useState<string | null>(null);

  // Ad Analyzer Modal state
  const [adModalOpen, setAdModalOpen] = useState<boolean>(false);
  const [selectedAdHistory, setSelectedAdHistory] = useState<AdAnalysisResult | null>(null);

  // Persisted Background Enterprise Market Updates state
  const [marketUpdates, setMarketUpdates] = useState<MarketUpdatePayload | null>(null);
  const [isUpdatingMarket, setIsUpdatingMarket] = useState<boolean>(false);
  const [updateDialogVisible, setUpdateDialogVisible] = useState<boolean>(false);
  const [updateDialogStatus, setUpdateDialogStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [updateDialogMessage, setUpdateDialogMessage] = useState<string>('');
  const [langMenuOpen, setLangMenuOpen] = useState<boolean>(false);

  const resultRef = useRef<HTMLDivElement>(null);
  const langMenuRef = useRef<HTMLDivElement>(null);
  const startupSyncRanRef = useRef<boolean>(false);
  const dismissTimerRef = useRef<number | null>(null);
  const connectionCheckedRef = useRef<boolean>(false);
  const domainsRef = useRef<ManagedDomain[]>([]);
  const historyRef = useRef<HistoryItem[]>([]);
  const languageRef = useRef<Language>('es');

  useEffect(() => {
    if (!langMenuOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (langMenuRef.current && !langMenuRef.current.contains(event.target as Node)) {
        setLangMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setLangMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [langMenuOpen]);

  const t = TRANSLATIONS[language];
  const ui = getUiCopy(language);

  // Hydrate persisted state safely
  useEffect(() => {
    try {
      const savedUrl = localStorage.getItem('guardian_url');
      if (savedUrl) setTargetUrl(savedUrl);

      const savedLang = localStorage.getItem('guardian_lang') as Language | null;
      if (savedLang && TRANSLATIONS[savedLang]) setLanguage(savedLang);

      const savedHistory = localStorage.getItem('guardian_history');
      if (savedHistory) {
        const parsed = JSON.parse(savedHistory);
        if (Array.isArray(parsed)) setHistory(parsed);
      }

      const savedTheme = localStorage.getItem('guardian_theme');
      if (savedTheme === 'light') {
        setDarkMode(false);
      }

      const savedUpdates = localStorage.getItem(MARKET_STORAGE_KEY);
      if (savedUpdates) {
        const parsedUpdates = JSON.parse(savedUpdates) as MarketUpdatePayload;
        if (parsedUpdates && Array.isArray(parsedUpdates.updates)) {
          const seenIds = new Set<string>();
          const uniqueUpdates = parsedUpdates.updates.map((u, idx) => {
            let nextId = u.id || `upd-${idx}`;
            if (seenIds.has(nextId)) {
              nextId = `${nextId}-${idx}`;
            }
            seenIds.add(nextId);
            return { ...u, id: nextId };
          });
          const normalized = { ...parsedUpdates, updates: uniqueUpdates };
          setMarketUpdates(normalized);
          localStorage.setItem(MARKET_STORAGE_KEY, JSON.stringify(normalized));
        }
      }

      const savedPrivateMode = localStorage.getItem(PRIVATE_MODE_STORAGE_KEY);
      if (savedPrivateMode === 'true') {
        setPrivateLocalMode(true);
      }

      const savedDomains = localStorage.getItem(DOMAINS_STORAGE_KEY);
      if (savedDomains) {
        const parsedDomains = JSON.parse(savedDomains) as ManagedDomain[];
        if (Array.isArray(parsedDomains)) {
          setDomains(parsedDomains);
        }
      }
    } catch {
      // Ignore corrupted localStorage values cleanly
    }
  }, []);

  // Theme & document language effects
  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('guardian_theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('guardian_theme', 'light');
    }
  }, [darkMode]);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    domainsRef.current = domains;
  }, [domains]);

  useEffect(() => {
    historyRef.current = history;
  }, [history]);

  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  const formatCloudError = useCallback((err: unknown): string => {
    const fallback = 'No se pudo sincronizar con la nube. Tus datos siguen seguros en este dispositivo.';
    if (!(err instanceof Error)) return fallback;
    try {
      const parsed = JSON.parse(err.message) as { error?: string };
      if (parsed.error && /permission|insufficient/i.test(parsed.error)) {
        return 'Sin permiso para acceder a esos datos en la nube. Verifica que tu correo de Google esté verificado.';
      }
      return parsed.error || err.message || fallback;
    } catch {
      return err.message || fallback;
    }
  }, []);

  // Merge cloud and local records without losing unsynced local items
  const hydrateCloudAccountData = useCallback(
    async (user: User) => {
      if (!user.emailVerified) {
        setCloudError('Tu cuenta de Google debe tener el correo verificado para sincronizar en la nube.');
        return;
      }
      setCloudBusy(true);
      setCloudError(null);
      try {
        await ensureUserProfile(user, languageRef.current);
        const [remoteDomains, remoteReports] = await Promise.all([
          fetchCloudDomains(user.uid),
          fetchCloudReports(user.uid),
        ]);

        setDomains((prev) => {
          const map = new Map<string, ManagedDomain>();
          for (const d of remoteDomains) {
            map.set(d.url.replace(/\/$/, ''), d);
          }
          for (const d of prev) {
            const key = d.url.replace(/\/$/, '');
            if (!map.has(key)) {
              map.set(key, d);
            }
          }
          const merged = Array.from(map.values()).slice(0, 30);
          localStorage.setItem(DOMAINS_STORAGE_KEY, JSON.stringify(merged));
          return merged;
        });

        setHistory((prev) => {
          const map = new Map<string, HistoryItem>();
          for (const item of remoteReports) {
            map.set(item.id, item);
          }
          for (const item of prev) {
            const existing = map.get(item.id);
            if (!existing) {
              map.set(item.id, item);
            } else if (item.adResult && !existing.adResult) {
              map.set(item.id, { ...existing, adResult: item.adResult, sources: item.sources });
            }
          }
          const merged = Array.from(map.values())
            .sort((a, b) => b.timestamp - a.timestamp)
            .slice(0, 20);
          localStorage.setItem('guardian_history', JSON.stringify(merged));
          return merged;
        });
      } catch (err) {
        setCloudError(formatCloudError(err));
      } finally {
        setCloudBusy(false);
      }
    },
    [formatCloudError]
  );

  // Firebase Auth listener & connection check — strictly disabled in 100% Private Local Mode
  useEffect(() => {
    if (privateLocalMode) {
      setCloudUser(null);
      setAuthReady(true);
      setCloudBusy(false);
      return;
    }

    if (!connectionCheckedRef.current) {
      connectionCheckedRef.current = true;
      void testConnection();
    }

    let active = true;
    const unsubscribe = subscribeToAuth((user) => {
      if (!active) return;
      setCloudUser(user);
      setAuthReady(true);
      if (user) {
        void hydrateCloudAccountData(user);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [privateLocalMode, hydrateCloudAccountData]);

  // Cancel speech on unmount
  useEffect(() => {
    return () => {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      if (dismissTimerRef.current) {
        window.clearTimeout(dismissTimerRef.current);
      }
    };
  }, []);

  const scheduleDialogDismiss = useCallback((ms = 7500) => {
    if (dismissTimerRef.current) {
      window.clearTimeout(dismissTimerRef.current);
    }
    dismissTimerRef.current = window.setTimeout(() => {
      setUpdateDialogVisible(false);
    }, ms);
  }, []);

  const runBackgroundMarketSync = useCallback(
    async (langToUse: Language, showDialog = true, force = false) => {
      const localOnly = localStorage.getItem(PRIVATE_MODE_STORAGE_KEY) === 'true';
      if (localOnly) {
        if (showDialog) {
          setUpdateDialogStatus('success');
          setUpdateDialogMessage('Modo Local 100% Privado activo: no se realizó ninguna conexión externa.');
          setUpdateDialogVisible(true);
          scheduleDialogDismiss(5000);
        }
        return;
      }
      if (!navigator.onLine) {
        return;
      }
      setIsUpdatingMarket(true);
      if (showDialog) {
        setUpdateDialogStatus('loading');
        setUpdateDialogMessage('Buscando cambios recientes en políticas, RPM y optimización empresarial...');
        setUpdateDialogVisible(true);
      }

      try {
        const fresh = await fetchMarketUpdates(langToUse, { force });
        setMarketUpdates((prev) => {
          // Merge keeping newest unique updates by title while persisting everything locally
          const mergedMap = new Map<string, MarketUpdatePayload['updates'][number]>();
          for (const item of fresh.updates) {
            mergedMap.set(item.title.toLowerCase(), item);
          }
          if (prev?.updates) {
            for (const oldItem of prev.updates) {
              const key = oldItem.title.toLowerCase();
              if (!mergedMap.has(key) && mergedMap.size < 10) {
                mergedMap.set(key, oldItem);
              }
            }
          }
          const seenIds = new Set<string>();
          const uniqueMerged = Array.from(mergedMap.values())
            .slice(0, 8)
            .map((item, idx) => {
              let nextId = item.id || `upd-${Date.now()}-${idx}`;
              if (seenIds.has(nextId)) {
                nextId = `${nextId}-${idx}-${Date.now().toString(36)}`;
              }
              seenIds.add(nextId);
              return { ...item, id: nextId };
            });

          const combined: MarketUpdatePayload = {
            updatedAt: fresh.updatedAt || new Date().toISOString(),
            summary: fresh.summary || prev?.summary || '',
            updates: uniqueMerged,
            benchmarkHighlights:
              fresh.benchmarkHighlights.length > 0
                ? fresh.benchmarkHighlights
                : prev?.benchmarkHighlights ?? [],
            sources: fresh.sources.length > 0 ? fresh.sources : prev?.sources ?? [],
            grounded: fresh.grounded,
            groundingNote: fresh.groundingNote,
          };
          localStorage.setItem(MARKET_STORAGE_KEY, JSON.stringify(combined));
          return combined;
        });

        if (showDialog) {
          setUpdateDialogStatus('success');
          setUpdateDialogMessage(
            fresh.groundingNote
              ? 'Actualizaciones guardadas localmente. ' + fresh.groundingNote
              : 'Datos actualizados y guardados de forma persistente.'
          );
          scheduleDialogDismiss(8500);
        }
      } catch (err) {
        if (showDialog) {
          setUpdateDialogStatus('error');
          setUpdateDialogMessage(
            err instanceof Error
              ? err.message
              : 'Se mantienen los últimos datos guardados localmente.'
          );
          scheduleDialogDismiss(6500);
        }
      } finally {
        setIsUpdatingMarket(false);
      }
    },
    [scheduleDialogDismiss]
  );

  // Automatic background enterprise update check on app start when online and NOT in private local mode
  useEffect(() => {
    if (startupSyncRanRef.current) return;
    startupSyncRanRef.current = true;
    const isLocalOnly = localStorage.getItem(PRIVATE_MODE_STORAGE_KEY) === 'true';
    if (isLocalOnly) return;
    const savedLang = (localStorage.getItem('guardian_lang') as Language | null) || 'es';
    const validLang = TRANSLATIONS[savedLang] ? savedLang : 'es';
    if (navigator.onLine) {
      void runBackgroundMarketSync(validLang, true);
    }
  }, [runBackgroundMarketSync]);

  // Handlers
  const handleUrlChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setTargetUrl(val);
    localStorage.setItem('guardian_url', val);
    if (!val.trim() || isValidHttpUrl(val)) {
      setUrlError(null);
    } else {
      setUrlError('Ingresa una URL válida que comience con https:// o http://');
    }
  };

  const handleLanguageChange = (lang: Language) => {
    setLanguage(lang);
    localStorage.setItem('guardian_lang', lang);
    playSound('click');
  };

  const saveHistory = useCallback(
    (item: HistoryItem) => {
      setHistory((prev) => {
        const next = [item, ...prev].slice(0, 20);
        localStorage.setItem('guardian_history', JSON.stringify(next));
        return next;
      });
      if (!privateLocalMode && cloudUser && cloudUser.emailVerified) {
        void saveCloudReport(cloudUser.uid, item).catch((err) => {
          setCloudError(formatCloudError(err));
        });
      }
    },
    [privateLocalMode, cloudUser, formatCloudError]
  );

  const clearHistory = () => {
    setHistory([]);
    localStorage.removeItem('guardian_history');
    if (cloudUser && !privateLocalMode) {
      setCloudNotice('Historial local limpiado. Los reportes ya guardados en tu nube permanecen seguros.');
    }
    playSound('click');
  };

  const togglePrivateLocalMode = (next: boolean) => {
    setPrivateLocalMode(next);
    localStorage.setItem(PRIVATE_MODE_STORAGE_KEY, next ? 'true' : 'false');
    if (next) {
      setCloudError(null);
      setCloudNotice('Modo Local 100% Privado activado: se pausaron todas las conexiones con Firebase y APIs externas.');
    } else {
      setCloudNotice(null);
    }
    playSound('click');
  };

  const handleGoogleSignIn = async () => {
    if (privateLocalMode) {
      setCloudError(
        'Modo Local 100% Privado activo: desactívalo en Ajustes para iniciar sesión con Google y sincronizar en la nube.'
      );
      setCloudNotice(
        'Modo Local 100% Privado activo: desactívalo en Ajustes para iniciar sesión con Google y sincronizar en la nube.'
      );
      return;
    }
    setCloudBusy(true);
    setCloudError(null);
    setCloudNotice(null);
    try {
      const user = await signInWithGoogle();
      setCloudUser(user);
      await hydrateCloudAccountData(user);
      setCloudNotice(`Cuenta conectada: ${user.email || user.displayName || 'Google'}.`);
      playSound('success');
    } catch (err) {
      const msg = formatCloudError(err);
      if (!/popup-closed-by-user|cancelled-popup-request/i.test(msg)) {
        setCloudError(msg);
        setCloudNotice(msg);
      }
    } finally {
      setCloudBusy(false);
    }
  };

  const handleGoogleSignOut = async () => {
    if (privateLocalMode) {
      setCloudUser(null);
      return;
    }
    setCloudBusy(true);
    setCloudError(null);
    try {
      await signOutAccount();
      setCloudUser(null);
      setCloudNotice('Sesión cerrada. Los datos continúan guardados en este dispositivo.');
      playSound('click');
    } catch (err) {
      setCloudError(formatCloudError(err));
    } finally {
      setCloudBusy(false);
    }
  };

  const handleSyncLocalToCloud = async () => {
    if (privateLocalMode) {
      setCloudNotice('Desactiva el Modo Local 100% Privado para sincronizar con la nube.');
      return;
    }
    if (!cloudUser) {
      await handleGoogleSignIn();
      return;
    }
    if (!cloudUser.emailVerified) {
      setCloudError('Tu cuenta de Google debe tener el correo verificado para sincronizar.');
      return;
    }
    setCloudBusy(true);
    setCloudError(null);
    try {
      await ensureUserProfile(cloudUser, languageRef.current);
      const localDomains = domainsRef.current.slice(0, 30);
      const localHistory = historyRef.current.slice(0, 20);
      await Promise.all([
        ...localDomains.map((d) => saveCloudDomain(cloudUser.uid, d)),
        ...localHistory.map((item) => saveCloudReport(cloudUser.uid, item)),
      ]);
      await hydrateCloudAccountData(cloudUser);
      setCloudNotice(
        `Sincronización completada (${localDomains.length} dominios y ${localHistory.length} informes).`
      );
      playSound('success');
    } catch (err) {
      const msg = formatCloudError(err);
      setCloudError(msg);
      setCloudNotice(msg);
    } finally {
      setCloudBusy(false);
    }
  };

  const handleAddDomain = (url: string, label: string) => {
    const normalized = url.replace(/\/$/, '');
    const exists = domainsRef.current.some((d) => d.url.replace(/\/$/, '') === normalized);
    const newDomain: ManagedDomain = {
      id: `dom-${Date.now()}`,
      url,
      label,
      addedAt: new Date().toISOString(),
    };
    if (!exists) {
      setDomains((prev) => {
        const next: ManagedDomain[] = [newDomain, ...prev].slice(0, 30);
        localStorage.setItem(DOMAINS_STORAGE_KEY, JSON.stringify(next));
        return next;
      });
      if (!privateLocalMode && cloudUser && cloudUser.emailVerified) {
        void saveCloudDomain(cloudUser.uid, newDomain).catch((err) => {
          setCloudError(formatCloudError(err));
        });
      }
    }
    setTargetUrl(url);
    localStorage.setItem('guardian_url', url);
    setUrlError(null);
    playSound('click');
  };

  const handleRemoveDomain = (id: string) => {
    setDomains((prev) => {
      const next = prev.filter((d) => d.id !== id);
      localStorage.setItem(DOMAINS_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
    if (!privateLocalMode && cloudUser && cloudUser.emailVerified) {
      void deleteCloudDomain(cloudUser.uid, id).catch((err) => {
        setCloudError(formatCloudError(err));
      });
    }
    playSound('click');
  };

  const handleUpdateDomainStatus = (
    url: string,
    patch: Partial<Pick<ManagedDomain, 'lastAdsTxtStatus' | 'lastPerformanceScore'>>
  ) => {
    const norm = url.replace(/\/$/, '');
    const matching = domainsRef.current.find((d) => d.url.replace(/\/$/, '') === norm);
    setDomains((prev) => {
      const next = prev.map((d) => (d.url.replace(/\/$/, '') === norm ? { ...d, ...patch } : d));
      localStorage.setItem(DOMAINS_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
    if (matching && !privateLocalMode && cloudUser && cloudUser.emailVerified) {
      void updateCloudDomainStatus(cloudUser.uid, matching.id, patch).catch((err) => {
        setCloudError(formatCloudError(err));
      });
    }
  };

  const handleExportLocalBackup = () => {
    const backup = {
      exportedAt: new Date().toISOString(),
      targetUrl,
      language,
      domains,
      history,
      marketUpdates,
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `duvi-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportLocalBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}')) as {
          targetUrl?: string;
          domains?: ManagedDomain[];
          history?: HistoryItem[];
        };
        if (parsed.targetUrl && isValidHttpUrl(parsed.targetUrl)) {
          setTargetUrl(parsed.targetUrl);
          localStorage.setItem('guardian_url', parsed.targetUrl);
        }
        if (Array.isArray(parsed.domains)) {
          setDomains(parsed.domains.slice(0, 30));
          localStorage.setItem(DOMAINS_STORAGE_KEY, JSON.stringify(parsed.domains.slice(0, 30)));
        }
        if (Array.isArray(parsed.history)) {
          setHistory(parsed.history.slice(0, 20));
          localStorage.setItem('guardian_history', JSON.stringify(parsed.history.slice(0, 20)));
        }
        playSound('success');
      } catch {
        setAuditError('No se pudo importar el archivo de respaldo JSON.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSavePageSpeedKey = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pageSpeedApiKey.trim();
    if (!cleaned) {
      localStorage.removeItem(PAGESPEED_KEY_STORAGE);
      setPageSpeedApiKey('');
      setPageSpeedKeyNotice(ui.settings.psiClearedMsg);
      playSound('click');
      return;
    }
    if (!/^[A-Za-z0-9_-]{10,128}$/.test(cleaned)) {
      setPageSpeedKeyNotice(ui.settings.psiInvalidMsg);
      return;
    }
    localStorage.setItem(PAGESPEED_KEY_STORAGE, cleaned);
    setPageSpeedApiKey(cleaned);
    setPageSpeedKeyNotice(ui.settings.psiSavedMsg);
    playSound('success');
  };

  const handleClearPageSpeedKey = () => {
    localStorage.removeItem(PAGESPEED_KEY_STORAGE);
    setPageSpeedApiKey('');
    setPageSpeedKeyNotice(ui.settings.psiRemovedMsg);
    playSound('click');
  };

  const handleWipeAllLocalData = () => {
    [
      'guardian_url',
      'guardian_lang',
      'guardian_history',
      'guardian_market_updates',
      'guardian_domains',
      'guardian_gsc_csv_summary',
      'guardian_ad_action_checks',
      PAGESPEED_KEY_STORAGE,
    ].forEach((k) => localStorage.removeItem(k));
    setHistory([]);
    setDomains([]);
    setMarketUpdates(null);
    setPageSpeedApiKey('');
    setPageSpeedKeyNotice(null);
    setTargetUrl(DEFAULT_URL);
    setCurrentResult(null);
    setCurrentSources([]);
    playSound('click');
  };

  const stopSpeaking = useCallback(() => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, []);

  const toggleSpeak = (text: string) => {
    if (!('speechSynthesis' in window)) return;

    if (isSpeaking) {
      stopSpeaking();
      return;
    }

    window.speechSynthesis.cancel();
    const summary = text
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/[#*`|>]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 480);

    if (!summary) return;

    const utterance = new SpeechSynthesisUtterance(summary);
    const locale = LANG_TO_LOCALE[language] || 'es-ES';
    utterance.lang = locale;
    const voices = window.speechSynthesis.getVoices();
    const voice =
      voices.find((v) => v.lang.toLowerCase() === locale.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(language));
    if (voice) utterance.voice = voice;

    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const handleAction = async (action: PromptAction) => {
    if (privateLocalMode) {
      setAuditError(
        'Modo Local 100% Privado activo: las auditorías online están bloqueadas para evitar enviar datos. Puedes usar el validador local de ads.txt, el importador CSV de Search Console o desactivar el modo privado en Ajustes.'
      );
      setActiveTab('dashboard');
      return;
    }

    if (!isValidHttpUrl(targetUrl)) {
      setUrlError('Configura una URL válida (https://...) en Ajustes antes de ejecutar el análisis.');
      setActiveTab('settings');
      return;
    }

    playSound('click');
    stopSpeaking();
    setLoading(true);
    setAuditError(null);
    setCurrentResult(null);
    setCurrentSources([]);
    setCurrentTitle(t.prompts[action.titleKey]);
    setActiveTab('dashboard');

    window.scrollTo({ top: 0, behavior: 'smooth' });

    const fullPrompt = `${action.systemPrompt} ${targetUrl.trim()}`;

    try {
      const result = await generateAnalysis(fullPrompt, {
        targetUrl: targetUrl.trim(),
        language,
        actionId: action.id,
      });

      setCurrentResult(result.text);
      setCurrentSources(result.sources);
      playSound('success');

      saveHistory({
        id: Date.now().toString(),
        timestamp: Date.now(),
        kind: 'audit',
        promptTitle: t.prompts[action.titleKey],
        response: result.text,
        url: targetUrl.trim(),
        sources: result.sources,
      });
    } catch (error) {
      setAuditError(
        error instanceof Error ? error.message : 'Error al procesar el análisis. Verifica tu conexión.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleAdResultSaved = (adResult: AdAnalysisResult) => {
    playSound('success');
    saveHistory({
      id: `ad-${Date.now()}`,
      timestamp: Date.now(),
      kind: 'ad-analysis',
      promptTitle: `Anuncio: ${adResult.inputTitle}`,
      response: `${adResult.bestPlatform} — ${adResult.executiveSummary}`,
      url: adResult.bestPlatform,
      sources: adResult.sources,
      adResult,
    });
  };

  const openAdModal = (existing?: AdAnalysisResult | null) => {
    if (privateLocalMode && !existing) {
      setAuditError(
        'Modo Local 100% Privado activo: desactívalo en Ajustes para enviar consultas al analizador de anuncios online.'
      );
      setActiveTab('dashboard');
      return;
    }
    playSound('click');
    setSelectedAdHistory(existing ?? null);
    setAdModalOpen(true);
  };

  const formatDate = (timestamp: number) => {
    return new Date(timestamp).toLocaleDateString(LANG_TO_LOCALE[language] || 'es-ES', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const BrandMark = ({ compact = false }: { compact?: boolean }) => (
    <div
      className={`flex items-center justify-center rounded-xl bg-guardian-600 text-white shrink-0 ${
        compact ? 'w-8 h-8' : 'w-10 h-10'
      }`}
    >
      <svg
        viewBox="0 0 24 24"
        className={compact ? 'w-5 h-5' : 'w-6 h-6'}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        <circle cx="12" cy="11" r="3" />
      </svg>
    </div>
  );

  const switchDockItems: Array<{
    id: 'dashboard' | 'ad' | 'platforms' | 'tools' | 'settings';
    shortLabel: string;
    fullLabel: string;
    Icon: React.ElementType;
  }> = [
    { id: 'dashboard', shortLabel: ui.dock.dashboard, fullLabel: t.dashboard, Icon: LayoutDashboard },
    { id: 'ad', shortLabel: ui.dock.ad, fullLabel: t.adAnalyzer, Icon: Sparkles },
    { id: 'platforms', shortLabel: ui.dock.platforms, fullLabel: t.platforms, Icon: BarChart3 },
    { id: 'tools', shortLabel: ui.dock.tools, fullLabel: ui.dock.toolsFull, Icon: Wrench },
    { id: 'settings', shortLabel: ui.dock.settings, fullLabel: t.settings, Icon: Settings },
  ];

  const activeTabLabel =
    activeTab === 'dashboard'
      ? t.dashboard
      : activeTab === 'platforms'
      ? t.platforms
      : activeTab === 'tools'
      ? ui.dock.toolsFull
      : t.settings;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Main Content */}
      <main className="flex-1 min-w-0 flex flex-col">
        {/* Compact Top Bar (Mobile & Desktop) */}
        <header className="sticky top-0 z-30 backdrop-blur-md bg-white/85 dark:bg-slate-900/85 border-b border-slate-200 dark:border-slate-800 px-4 md:px-8 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <BrandMark compact />
            <div className="min-w-0 flex items-center gap-2">
              <span className="font-bold text-sm sm:text-base tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
                AdSense Guardian DUVI
              </span>
              <span className="hidden md:inline text-slate-300 dark:text-slate-700">/</span>
              <span className="hidden md:inline text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                {activeTabLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {!isOnline && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs font-medium whitespace-nowrap shrink-0">
                <WifiOff size={13} />
                <span className="hidden sm:inline">{ui.topbar.offline}</span>
              </span>
            )}
            {privateLocalMode && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('settings');
                  setSettingsSection('cloud');
                  playSound('click');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
                title={ui.settings.privateActive}
              >
                <Lock size={12} />
                <span className="hidden sm:inline">{ui.topbar.localOnly}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setActiveTab('settings');
                setSettingsSection('general');
                playSound('click');
              }}
              className="hidden sm:inline-flex text-xs font-mono text-slate-600 dark:text-slate-300 hover:text-guardian-600 dark:hover:text-guardian-400 truncate max-w-[200px] cursor-pointer"
              title={targetUrl}
            >
              {targetUrl}
            </button>

            {/* Cascading Language Selector */}
            <div className="relative" ref={langMenuRef}>
              <button
                type="button"
                onClick={() => {
                  setLangMenuOpen((prev) => !prev);
                  playSound('click');
                }}
                aria-haspopup="listbox"
                aria-expanded={langMenuOpen}
                aria-label={ui.topbar.selectLang}
                title={ui.topbar.selectLang}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Globe size={14} className="text-guardian-600 dark:text-guardian-400 shrink-0" />
                <span>{language.toUpperCase()}</span>
                <ChevronDown
                  size={13}
                  className={`transition-transform duration-150 ${langMenuOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {langMenuOpen && (
                <div
                  role="listbox"
                  aria-label={ui.topbar.availableLangs}
                  className="absolute right-0 mt-2 w-44 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl py-1.5 z-50 animate-view-in"
                >
                  {LANGUAGE_OPTIONS.map((opt) => {
                    const selected = language === opt.code;
                    return (
                      <button
                        key={opt.code}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={() => {
                          handleLanguageChange(opt.code);
                          setLangMenuOpen(false);
                        }}
                        className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          selected
                            ? 'bg-guardian-50 dark:bg-guardian-950/50 text-guardian-700 dark:text-guardian-300 font-semibold'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <span className="font-mono text-[11px] uppercase w-6 text-slate-400 dark:text-slate-500">
                            {opt.code}
                          </span>
                          <span>{opt.label}</span>
                        </span>
                        {selected && <Check size={13} className="text-guardian-600 dark:text-guardian-400 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Dark / Light Mode Toggle */}
            <button
              type="button"
              onClick={() => {
                setDarkMode(!darkMode);
                playSound('click');
              }}
              aria-label={darkMode ? t.lightMode : t.darkMode}
              title={darkMode ? t.lightMode : t.darkMode}
              className="inline-flex items-center justify-center p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer shrink-0"
            >
              {darkMode ? (
                <Sun size={15} className="text-amber-400" />
              ) : (
                <Moon size={15} className="text-guardian-600" />
              )}
            </button>

            <PWAInstallButton compact language={language} />
          </div>
        </header>

        {/* Viewport Container */}
        <div className="flex-1 w-full max-w-6xl mx-auto px-4 py-6 md:px-8 md:py-8">
          {/* DASHBOARD VIEW */}
          {activeTab === 'dashboard' && (
            <div className="space-y-8 animate-view-in">
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                <div>
                  <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                    {t.title}
                  </h1>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                    {t.subtitle} · {targetUrl}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('platforms');
                      playSound('click');
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <BarChart3 size={16} />
                    <span>{ui.dashboard.viewComparison}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openAdModal(null)}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-guardian-600 hover:bg-guardian-700 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Sparkles size={16} />
                    <span>{t.adAnalyzer}</span>
                  </button>
                </div>
              </div>

              {/* Error Banner */}
              {auditError && (
                <div className="flex items-start gap-3 p-4 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 text-sm text-rose-800 dark:text-rose-200">
                  <AlertCircle size={18} className="shrink-0 mt-0.5" />
                  <div className="flex-1">{auditError}</div>
                  <button
                    type="button"
                    onClick={() => setAuditError(null)}
                    className="text-rose-600 dark:text-rose-300 hover:opacity-75 cursor-pointer"
                  >
                    <X size={16} />
                  </button>
                </div>
              )}

              {/* Existing 6 Core Audit Cards */}
              {!currentResult && !loading && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {ACTIONS.map((action) => {
                      const Icon = IconMap[action.iconName] || Search;
                      return (
                        <button
                          key={action.id}
                          type="button"
                          onClick={() => handleAction(action)}
                          className="group relative flex flex-col items-start p-6 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-guardian-500/70 transition-colors text-left cursor-pointer"
                        >
                          <div className="p-2.5 bg-guardian-50 dark:bg-guardian-950/60 text-guardian-600 dark:text-guardian-400 rounded-lg mb-4">
                            <Icon size={20} />
                          </div>
                          <h3 className="text-base font-semibold mb-1.5 text-slate-900 dark:text-slate-100 group-hover:text-guardian-600 dark:group-hover:text-guardian-400 transition-colors">
                            {t.prompts[action.titleKey]}
                          </h3>
                          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                            {t.promptDescriptions[action.titleKey]}
                          </p>
                          <div className="mt-4 pt-3 w-full border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs font-medium text-guardian-600 dark:text-guardian-400">
                            <span>{ui.dashboard.runAudit}</span>
                            <ChevronRight size={14} className="transform group-hover:translate-x-0.5 transition-transform" />
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Quick Summary Strip Linking to New Modules */}
                  <section className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                    <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-4">
                      <div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {ui.dashboard.platformCardTag}
                        </div>
                        <h3 className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100">
                          {ui.dashboard.platformCardTitle}
                        </h3>
                        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                          {ui.dashboard.platformCardDesc} ({AD_PLATFORMS.length})
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab('platforms');
                          playSound('click');
                        }}
                        className="self-start inline-flex items-center gap-1.5 text-sm font-medium text-guardian-600 dark:text-guardian-400 hover:underline cursor-pointer"
                      >
                        <span>{ui.dashboard.platformCardCta}</span>
                        <ChevronRight size={15} />
                      </button>
                    </div>

                    <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-4">
                      <div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {ui.dashboard.adCardTag}
                        </div>
                        <h3 className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100">
                          {ui.dashboard.adCardTitle}
                        </h3>
                        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                          {ui.dashboard.adCardDesc}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openAdModal(null)}
                        className="self-start inline-flex items-center gap-1.5 text-sm font-medium text-guardian-600 dark:text-guardian-400 hover:underline cursor-pointer"
                      >
                        <span>{ui.dashboard.adCardCta}</span>
                        <ChevronRight size={15} />
                      </button>
                    </div>
                  </section>
                </>
              )}

              {/* Loading State */}
              {loading && (
                <div className="flex flex-col items-center justify-center py-20 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="w-12 h-12 mb-5 rounded-full border-4 border-slate-200 dark:border-slate-700 border-t-guardian-600 animate-spin" />
                  <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{t.processing}</h3>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 font-mono">{targetUrl}</p>
                </div>
              )}

              {/* Result View */}
              {currentResult && !loading && (
                <div
                  ref={resultRef}
                  className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden animate-view-in"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
                    <div>
                      <h3 className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                        <FileText size={17} className="text-guardian-600 dark:text-guardian-400" />
                        <span>{currentTitle || t.results}</span>
                      </h3>
                      <div className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5">{targetUrl}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleSpeak(currentResult)}
                        title={isSpeaking ? ui.dashboard.stop : ui.dashboard.listen}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                          isSpeaking
                            ? 'border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                            : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {isSpeaking ? <StopCircle size={15} /> : <PlayCircle size={15} />}
                        <span>{isSpeaking ? ui.dashboard.stop : ui.dashboard.listen}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          stopSpeaking();
                          setCurrentResult(null);
                          setCurrentSources([]);
                        }}
                        aria-label={ui.dashboard.closeResults}
                        className="p-2 rounded-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                      >
                        <X size={18} />
                      </button>
                    </div>
                  </div>
                  <div className="p-6 md:p-8">
                    <MarkdownRenderer content={currentResult} sources={currentSources} />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* PLATFORM COMPARISON VIEW */}
          {activeTab === 'platforms' && (
            <PlatformComparisonView
              platforms={AD_PLATFORMS}
              marketUpdates={marketUpdates}
              isUpdatingMarket={isUpdatingMarket}
              onRefreshMarketUpdates={() => void runBackgroundMarketSync(language, true, true)}
              onOpenAdAnalyzer={() => openAdModal(null)}
              darkMode={darkMode}
              language={language}
            />
          )}

          {/* TECHNICAL TOOLS VIEW (ads.txt, PageSpeed Insights, Search Console CSV, Multi-Domain) */}
          {activeTab === 'tools' && (
            <div className="space-y-4">
              {cloudNotice && (
                <div className="p-4 rounded-xl bg-guardian-50 dark:bg-guardian-950/40 border border-guardian-200 dark:border-guardian-900 text-xs text-slate-700 dark:text-slate-200 flex items-center justify-between gap-3">
                  <span>{cloudNotice}</span>
                  <button
                    type="button"
                    onClick={() => setCloudNotice(null)}
                    className="p-1 cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                </div>
              )}
              <TechnicalToolsView
                targetUrl={targetUrl}
                onSelectTargetUrl={(url) => {
                  setTargetUrl(url);
                  localStorage.setItem('guardian_url', url);
                  setUrlError(null);
                  playSound('click');
                }}
                domains={domains}
                onAddDomain={handleAddDomain}
                onRemoveDomain={handleRemoveDomain}
                onUpdateDomainStatus={handleUpdateDomainStatus}
                privateLocalMode={privateLocalMode}
                onDisablePrivateMode={() => togglePrivateLocalMode(false)}
                onRequestCloudSetupInfo={() => void handleSyncLocalToCloud()}
                cloudUserEmail={cloudUser?.email ?? null}
                cloudBusy={cloudBusy}
                language={language}
              />
            </div>
          )}

          {/* SETTINGS VIEW (Holds secondary tools: PageSpeed API, Theme, Language, History, Privacy, Cloud, PWA Install) */}
          {activeTab === 'settings' && (
            <div className="max-w-3xl space-y-6 animate-view-in">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100">{t.settings}</h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    {ui.settings.subtitle}
                  </p>
                </div>
                <div className="inline-flex p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 shrink-0">
                  {(
                    [
                      { id: 'general', label: ui.settings.tabGeneral },
                      { id: 'history', label: `${t.history} (${history.length})` },
                      { id: 'cloud', label: ui.settings.tabCloud },
                    ] as const
                  ).map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => {
                        setSettingsSection(sub.id);
                        playSound('click');
                      }}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                        settingsSection === sub.id
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      {sub.label}
                    </button>
                  ))}
                </div>
              </div>

              {settingsSection === 'general' && (
                <div className="space-y-5">
                  {/* Target URL */}
                  <div className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800">
                    <label className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2">
                      <Globe size={16} />
                      <span>{t.targetUrl}</span>
                    </label>
                    <input
                      type="url"
                      value={targetUrl}
                      onChange={handleUrlChange}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-4 py-2.5 text-sm font-mono focus:ring-2 focus:ring-guardian-500 focus:outline-none"
                      placeholder="https://example.com"
                    />
                    {urlError ? (
                      <p className="text-xs text-rose-600 dark:text-rose-400 mt-2">{urlError}</p>
                    ) : (
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
                        {ui.settings.targetUrlDesc}
                      </p>
                    )}
                  </div>

                  {/* GOOGLE_PAGESPEED_API On Demand */}
                  <form
                    onSubmit={handleSavePageSpeedKey}
                    className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <label
                          htmlFor="pagespeed-api-input"
                          className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100"
                        >
                          <KeyRound size={16} className="text-guardian-600 dark:text-guardian-400" />
                          <span>{ui.settings.psiTitle}</span>
                        </label>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                          {ui.settings.psiDesc}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <div className="relative flex-1">
                        <input
                          id="pagespeed-api-input"
                          type={showPageSpeedKey ? 'text' : 'password'}
                          value={pageSpeedApiKey}
                          onChange={(e) => {
                            setPageSpeedApiKey(e.target.value);
                            setPageSpeedKeyNotice(null);
                          }}
                          autoComplete="off"
                          spellCheck={false}
                          placeholder={ui.settings.psiPlaceholder}
                          className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg pl-4 pr-10 py-2.5 text-sm font-mono focus:ring-2 focus:ring-guardian-500 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPageSpeedKey((prev) => !prev)}
                          aria-label={showPageSpeedKey ? ui.settings.psiHide : ui.settings.psiShow}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                        >
                          {showPageSpeedKey ? <EyeOff size={15} /> : <Eye size={15} />}
                        </button>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="submit"
                          className="px-4 py-2.5 text-xs font-medium rounded-lg bg-guardian-600 hover:bg-guardian-700 text-white transition-colors whitespace-nowrap cursor-pointer"
                        >
                          {ui.settings.psiSave}
                        </button>
                        {pageSpeedApiKey && (
                          <button
                            type="button"
                            onClick={handleClearPageSpeedKey}
                            className="px-3 py-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors whitespace-nowrap cursor-pointer"
                          >
                            {ui.settings.psiClear}
                          </button>
                        )}
                      </div>
                    </div>

                    {pageSpeedKeyNotice && (
                      <p className="text-xs text-guardian-600 dark:text-guardian-400">{pageSpeedKeyNotice}</p>
                    )}
                  </form>

                  {/* Theme & PWA Install */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {ui.settings.appearance}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {darkMode ? t.darkMode : t.lightMode}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setDarkMode(!darkMode);
                          playSound('click');
                        }}
                        className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer shrink-0"
                      >
                        {darkMode ? (
                          <Moon size={15} className="text-guardian-400" />
                        ) : (
                          <Sun size={15} className="text-amber-500" />
                        )}
                        <span>{ui.settings.changeTheme}</span>
                      </button>
                    </div>

                    <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                          <Smartphone size={15} className="text-guardian-600 dark:text-guardian-400" />
                          <span>{ui.settings.pwaCardTitle}</span>
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {ui.settings.pwaCardDesc}
                        </p>
                      </div>
                      <PWAInstallButton compact showWhenInstalled language={language} />
                    </div>
                  </div>

                  {/* Language Selector */}
                  <div className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800">
                    <label className="block text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
                      {ui.settings.languageLabel}
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {(['es', 'en', 'zh', 'ja', 'fil', 'hi', 'ms'] as Language[]).map((lang) => (
                        <button
                          key={lang}
                          type="button"
                          onClick={() => handleLanguageChange(lang)}
                          className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                            language === lang
                              ? 'bg-guardian-600 text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                          }`}
                        >
                          {lang.toUpperCase()}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {settingsSection === 'history' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-4">
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      {ui.settings.historyDesc}
                    </p>
                    {history.length > 0 && (
                      <button
                        type="button"
                        onClick={clearHistory}
                        className="inline-flex items-center gap-2 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 px-3 py-2 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Trash2 size={14} />
                        <span>{t.clearHistory}</span>
                      </button>
                    )}
                  </div>

                  {history.length === 0 ? (
                    <div className="text-center py-16 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <HistoryIcon size={34} className="mx-auto mb-3 text-slate-400" />
                      <p className="text-sm text-slate-600 dark:text-slate-400">
                        {ui.settings.historyEmpty}
                      </p>
                      <button
                        type="button"
                        onClick={() => setActiveTab('dashboard')}
                        className="mt-4 px-4 py-2 text-sm font-medium rounded-lg bg-guardian-600 hover:bg-guardian-700 text-white transition-colors cursor-pointer"
                      >
                        {ui.settings.goToDashboard}
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {history.map((item) => (
                        <div
                          key={item.id}
                          className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800"
                        >
                          <div className="flex flex-wrap justify-between items-start gap-2 mb-2">
                            <div>
                              <div className="text-xs text-slate-500 dark:text-slate-400">
                                <span>{item.kind === 'ad-analysis' ? ui.settings.adEvaluation : ui.settings.webAudit}</span>
                                <span aria-hidden="true"> · </span>
                                <span className="font-mono">{item.url}</span>
                              </div>
                              <h4 className="font-semibold text-base text-slate-900 dark:text-slate-100 mt-0.5">
                                {item.promptTitle}
                              </h4>
                            </div>
                            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                              {formatDate(item.timestamp)}
                            </span>
                          </div>
                          <p className="text-sm text-slate-600 dark:text-slate-300 line-clamp-2 mb-3">
                            {item.response.replace(/[#*`]/g, '')}
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              if (item.kind === 'ad-analysis' && item.adResult) {
                                openAdModal(item.adResult);
                              } else {
                                setCurrentTitle(item.promptTitle);
                                setCurrentResult(item.response);
                                setCurrentSources(item.sources ?? []);
                                setActiveTab('dashboard');
                              }
                            }}
                            className="inline-flex items-center gap-1.5 text-sm font-medium text-guardian-600 dark:text-guardian-400 hover:underline cursor-pointer"
                          >
                            <span>
                              {item.kind === 'ad-analysis' ? ui.settings.openActionPlan : ui.settings.viewFullReport}
                            </span>
                            <ExternalLink size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {settingsSection === 'cloud' && (
                <div className="space-y-5">
                  <div className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                          <Lock size={15} className="text-emerald-600 dark:text-emerald-400" />
                          <span>{ui.settings.privateTitle}</span>
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                          {ui.settings.privateDesc}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => togglePrivateLocalMode(!privateLocalMode)}
                        className={`px-4 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          privateLocalMode
                            ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                            : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {privateLocalMode ? ui.settings.privateActive : ui.settings.privateEnable}
                      </button>
                    </div>

                    <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={handleExportLocalBackup}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Download size={13} />
                        <span>{ui.settings.exportBackup}</span>
                      </button>
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                        <Upload size={13} />
                        <span>{ui.settings.importBackup}</span>
                        <input type="file" accept=".json,application/json" onChange={handleImportLocalBackup} className="hidden" />
                      </label>
                      <button
                        type="button"
                        onClick={handleWipeAllLocalData}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                      >
                        <Trash2 size={13} />
                        <span>{ui.settings.wipeData}</span>
                      </button>
                    </div>
                  </div>

                  <div className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                          <Cloud size={15} className="text-guardian-600 dark:text-guardian-400" />
                          <span>{ui.settings.cloudTitle}</span>
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                          {privateLocalMode
                            ? ui.settings.cloudDescPrivate
                            : cloudUser
                            ? `${cloudUser.email || cloudUser.displayName} · ${ui.settings.cloudDescSignedIn}`
                            : ui.settings.cloudDescSignedOut}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {!privateLocalMode && cloudUser ? (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleSyncLocalToCloud()}
                              disabled={cloudBusy}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-guardian-600 hover:bg-guardian-700 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                            >
                              <RefreshCw size={13} className={cloudBusy ? 'animate-spin' : ''} />
                              <span>{cloudBusy ? ui.settings.syncing : ui.settings.syncNow}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleGoogleSignOut()}
                              disabled={cloudBusy}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                            >
                              <LogOut size={13} />
                              <span>{ui.settings.signOut}</span>
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleGoogleSignIn()}
                            disabled={privateLocalMode || cloudBusy || !authReady}
                            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-guardian-600 hover:bg-guardian-700 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                          >
                            <LogIn size={14} />
                            <span>{cloudBusy ? ui.settings.connecting : ui.settings.signInGoogle}</span>
                          </button>
                        )}
                      </div>
                    </div>
                    {cloudError && (
                      <div className="flex items-start gap-2 text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 rounded-lg px-3 py-2">
                        <AlertCircle size={14} className="shrink-0 mt-0.5" />
                        <span>{cloudError}</span>
                      </div>
                    )}
                  </div>

                  <div className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {ui.settings.updatesTitle}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        {privateLocalMode
                          ? ui.settings.updatesPaused
                          : marketUpdates?.updatedAt
                          ? `${ui.settings.updatesLastSync} ${new Date(marketUpdates.updatedAt).toLocaleString(LANG_TO_LOCALE[language] || 'es-ES')}`
                          : ui.settings.updatesAutoDesc}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void runBackgroundMarketSync(language, true, true)}
                      disabled={isUpdatingMarket || privateLocalMode}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                    >
                      <RefreshCw size={14} className={isUpdatingMarket ? 'animate-spin' : ''} />
                      <span>{isUpdatingMarket ? ui.settings.syncing : ui.settings.syncNow}</span>
                    </button>
                  </div>

                  <div className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                        <Scale size={15} className="text-guardian-600 dark:text-guardian-400" />
                        <span>{ui.settings.legalTitle}</span>
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        {ui.settings.legalDesc}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setLegalModalOpen(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Scale size={14} />
                      <span>{ui.settings.openLegalCenter}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer (extra bottom spacing so Nintendo Switch dock never overlaps) */}
        <footer className="mt-auto px-4 md:px-8 pt-6 pb-28 border-t border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500 dark:text-slate-400 space-y-2">
          <div className="flex flex-wrap items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => setLegalModalOpen(true)}
              className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 hover:text-guardian-600 dark:hover:text-guardian-400 hover:underline cursor-pointer"
            >
              <Scale size={13} />
              <span>{ui.settings.footerLegalLink}</span>
            </button>
            {privateLocalMode && (
              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                <Lock size={12} /> {ui.settings.footerLocalBadge}
              </span>
            )}
          </div>
          <p>{t.footerRights}</p>
          <div className="flex items-center justify-center gap-1.5">
            <span>{t.footerCredits.split('Jaime')[0]}</span>
            <a
              href="https://www.linkedin.com/in/jaime-andrés-dueñas-vicuña"
              target="_blank"
              rel="noopener noreferrer"
              className="text-guardian-600 dark:text-guardian-400 hover:underline inline-flex items-center gap-1 font-medium"
            >
              Jaime Andrés Dueñas Vicuña <Linkedin size={13} />
            </a>
          </div>
        </footer>
      </main>

      {/* Nintendo Switch-style Floating Bottom Dock (60% Opacity) */}
      <nav
        aria-label={ui.dock.navAria}
        className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 px-3 sm:px-4 py-2 rounded-full bg-white/60 dark:bg-slate-900/60 backdrop-blur-xl border border-slate-300/60 dark:border-slate-700/60 shadow-2xl flex items-center gap-2 sm:gap-3"
      >
        {switchDockItems.map(({ id, shortLabel, fullLabel, Icon }) => {
          const isActive = id === 'ad' ? adModalOpen : activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                if (id === 'ad') {
                  openAdModal(null);
                } else {
                  setActiveTab(id);
                  playSound('click');
                }
              }}
              title={fullLabel}
              aria-label={fullLabel}
              aria-current={isActive ? 'page' : undefined}
              className={`group relative flex flex-col items-center justify-center w-12 h-12 sm:w-14 sm:h-14 rounded-full transition-all duration-150 cursor-pointer shrink-0 ${
                isActive
                  ? 'bg-guardian-600 text-white ring-2 ring-cyan-400 dark:ring-cyan-400 shadow-lg scale-105'
                  : 'bg-slate-100/80 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:scale-105 hover:ring-2 hover:ring-cyan-400/70'
              }`}
            >
              <Icon size={20} className="shrink-0" />
              <span className="text-[9px] sm:text-[10px] font-medium leading-none mt-1 tracking-tight">
                {shortLabel}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Modals & Floating Dialog */}
      <AdAnalyzerModal
        isOpen={adModalOpen}
        onClose={() => setAdModalOpen(false)}
        language={language}
        darkMode={darkMode}
        initialResult={selectedAdHistory}
        onResultSaved={handleAdResultSaved}
      />

      <LegalComplianceModal
        isOpen={legalModalOpen}
        onClose={() => setLegalModalOpen(false)}
        privateLocalMode={privateLocalMode}
        language={language}
      />

      <MarketUpdateDialog
        visible={updateDialogVisible}
        status={updateDialogStatus}
        message={updateDialogMessage}
        updatedCount={marketUpdates?.updates.length}
        onClose={() => setUpdateDialogVisible(false)}
        onViewUpdates={() => {
          setUpdateDialogVisible(false);
          setActiveTab('platforms');
          playSound('click');
        }}
        language={language}
      />
    </div>
  );
}

export default App;