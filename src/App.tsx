import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  Trash2,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  HelpCircle,
  ArrowRight,
  X,
  ArrowUp,
  ArrowDown,
  Plus,
  Search,
  Pencil,
  Eye,
  RefreshCw,
} from 'lucide-react';

import { Specimen, LabelConfig } from './types/botanical';
import { Header } from './components/Header';
import { BotanicalLabel, getLabelPhysicalDimensionsMm } from './components/BotanicalLabel';
import { SpecimenEditor } from './components/SpecimenEditor';
import { ExternalDbModal } from './components/ExternalDbModal';
import { PrintPreviewModal } from './components/PrintPreviewModal';
import { PrintQueueEditorModal } from './components/PrintQueueEditorModal';
import { StandardsModal } from './components/StandardsModal';
import { StatisticsModal } from './components/StatisticsModal';
import { ImportSpreadsheetModal } from './components/ImportSpreadsheetModal';
import {
  SearchToolbar,
  BotanicalFieldFilters,
  EMPTY_FIELD_FILTERS,
} from './components/SearchToolbar';
import { exportSpecimensToPdfSheet } from './utils/pdfGenerator';
import {
  exportDatabaseTable,
  formatCollectorName,
  formatCoordinatesWithCheck,
  getDuplicateCount,
  expandSpecimensWithDuplicates,
} from './utils/botanicalFormatter';
import { getTomboFilterResult, extractDigitsAsNumber } from './utils/tomboFilter';
import {
  fetchAndParseGoogleSheet,
  DEFAULT_GOOGLE_SHEET_URL,
} from './utils/spreadsheetParser';

const INITIAL_VISIBLE_SPECIMENS = 100;
const VISIBLE_INCREMENT = 100;

export default function App() {
  const [specimens, setSpecimens] = useState<Specimen[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [isLoadingDefaultSheet, setIsLoadingDefaultSheet] = useState<boolean>(true);
  const [defaultSheetError, setDefaultSheetError] = useState<string | null>(null);

  const loadDefaultGoogleSheet = useCallback(async () => {
    setIsLoadingDefaultSheet(true);
    setDefaultSheetError(null);
    try {
      const result = await fetchAndParseGoogleSheet(DEFAULT_GOOGLE_SHEET_URL);
      setSpecimens(result.specimens);
      if (result.specimens.length > 0) {
        setSelectedId((prev) =>
          prev && result.specimens.some((s) => s.id === prev)
            ? prev
            : result.specimens[0].id
        );
      }
    } catch (err: any) {
      console.error('Erro ao carregar planilha padrão do Google Sheets:', err);
      setDefaultSheetError(
        err?.message || 'Não foi possível carregar a planilha padrão do Google Sheets.'
      );
    } finally {
      setIsLoadingDefaultSheet(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const initLoad = async () => {
      setIsLoadingDefaultSheet(true);
      setDefaultSheetError(null);
      try {
        const result = await fetchAndParseGoogleSheet(DEFAULT_GOOGLE_SHEET_URL);
        if (!active) return;
        setSpecimens(result.specimens);
        if (result.specimens.length > 0) {
          setSelectedId(result.specimens[0].id);
        }
      } catch (err: any) {
        if (!active) return;
        console.error('Erro ao carregar planilha padrão do Google Sheets:', err);
        setDefaultSheetError(
          err?.message || 'Não foi possível carregar a planilha padrão do Google Sheets.'
        );
      } finally {
        if (active) {
          setIsLoadingDefaultSheet(false);
        }
      }
    };
    initLoad();
    return () => {
      active = false;
    };
  }, []);

  // Committed search states (only applied when pressing Enter or clicking "Buscar")
  const [appliedSearchFilter, setAppliedSearchFilter] = useState('');
  const [appliedFieldFilters, setAppliedFieldFilters] =
    useState<BotanicalFieldFilters>(EMPTY_FIELD_FILTERS);
  const [clearSearchSignal, setClearSearchSignal] = useState(0);

  // Tombo range filter states (Intervalo: [nº de tombo] - [nº de tombo])
  const [tomboRangeStart, setTomboRangeStart] = useState('');
  const [tomboRangeEnd, setTomboRangeEnd] = useState('');

  // Sorting order state: ascending ('asc') or descending ('desc') by Nº de Tombo
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  const [printQueueIds, setPrintQueueIds] = useState<string[]>([]);

  // Windowed rendering limits to keep DOM fast even with 10,000+ records
  const [visibleCount, setVisibleCount] = useState<number>(INITIAL_VISIBLE_SPECIMENS);
  const [visibleQueueCount, setVisibleQueueCount] = useState<number>(INITIAL_VISIBLE_SPECIMENS);

  // Theme mode: default is system preference ('system')
  const [themeMode, setThemeMode] = useState<'system' | 'light' | 'dark'>('system');
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return false;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mediaQuery.addEventListener('change', handler);
    return () => mediaQuery.removeEventListener('change', handler);
  }, []);

  const isDarkMode = themeMode === 'system' ? systemPrefersDark : themeMode === 'dark';

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDarkMode);
  }, [isDarkMode]);

  const handleToggleTheme = () => {
    setThemeMode(isDarkMode ? 'light' : 'dark');
  };

  // Modal & Drawer states
  const [isImportSpreadsheetOpen, setIsImportSpreadsheetOpen] = useState(false);
  const [isExternalDbOpen, setIsExternalDbOpen] = useState(false);
  const [isPrintQueueEditorOpen, setIsPrintQueueEditorOpen] = useState(false);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [printModalInitialScope, setPrintModalInitialScope] = useState<
    'all' | 'current' | 'selected' | 'queue'
  >('all');
  const [isStandardsOpen, setIsStandardsOpen] = useState(false);
  const [isStatsModalOpen, setIsStatsModalOpen] = useState(false);

  // Label configuration
  const [labelConfig, setLabelConfig] = useState<LabelConfig>({
    template: 'standard_100x80',
    institutionHeader: 'Herbário José Ângelo Rizzo (JAR)',
    herbariumAcronym: 'JAR',
    subHeader: 'Universidade Estadual de Goiás - Campus Sudoeste: Sede Quirinópolis',
    showQrCode: false,
    showHerbariumSeal: true,
    showBarcode: true,
    showBorders: true,
    fontFamily: 'serif',
    fontScale: 'md',
    labelsPerPage: 4,
    paperSize: 'A4',
  });

  // Combine APPLIED searchFilter and structured fieldFilters into unified query evaluation
  const combinedSearchQuery = useMemo(() => {
    const parts: string[] = [];
    if (appliedSearchFilter.trim()) parts.push(appliedSearchFilter.trim());
    if (appliedFieldFilters.family.trim()) parts.push(`familia:${appliedFieldFilters.family.trim()}`);
    if (appliedFieldFilters.genus.trim()) parts.push(`genero:${appliedFieldFilters.genus.trim()}`);
    if (appliedFieldFilters.species.trim()) parts.push(`especie:${appliedFieldFilters.species.trim()}`);
    if (appliedFieldFilters.collector.trim()) parts.push(`coletor:${appliedFieldFilters.collector.trim()}`);
    if (appliedFieldFilters.area.trim()) parts.push(`area:${appliedFieldFilters.area.trim()}`);
    if (appliedFieldFilters.city.trim()) parts.push(`cidade:${appliedFieldFilters.city.trim()}`);
    if (appliedFieldFilters.state.trim()) parts.push(`estado:${appliedFieldFilters.state.trim()}`);
    if (appliedFieldFilters.habitat.trim()) parts.push(`habitat:${appliedFieldFilters.habitat.trim()}`);
    if (appliedFieldFilters.habit.trim()) parts.push(`habito:${appliedFieldFilters.habit.trim()}`);
    if (appliedFieldFilters.uc.trim()) parts.push(`uc:${appliedFieldFilters.uc.trim()}`);
    if (appliedFieldFilters.identifiedBy.trim())
      parts.push(`determinador:${appliedFieldFilters.identifiedBy.trim()}`);
    if (appliedFieldFilters.year.trim()) parts.push(`ano:${appliedFieldFilters.year.trim()}`);
    return parts.join('; ');
  }, [appliedSearchFilter, appliedFieldFilters]);

  const handleApplySearch = useCallback(
    (search: string, fields: BotanicalFieldFilters) => {
      setAppliedSearchFilter(search);
      setAppliedFieldFilters(fields);
      setVisibleCount(INITIAL_VISIBLE_SPECIMENS);
    },
    []
  );

  const clearAllFilters = useCallback(() => {
    setAppliedSearchFilter('');
    setAppliedFieldFilters(EMPTY_FIELD_FILTERS);
    setTomboRangeStart('');
    setTomboRangeEnd('');
    setClearSearchSignal((prev) => prev + 1);
    setVisibleCount(INITIAL_VISIBLE_SPECIMENS);
  }, []);

  const hasTomboRangeFilter = Boolean(tomboRangeStart.trim() || tomboRangeEnd.trim());

  // Unified search evaluation (táxon, família, gênero, espécie, coletor, área, cidade, estado, nº de tombo e intervalo)
  const tomboResult = useMemo(() => {
    return getTomboFilterResult(specimens, combinedSearchQuery);
  }, [specimens, combinedSearchQuery]);

  // Filtered and sorted specimen list
  const filteredSpecimens = useMemo(() => {
    let filtered = tomboResult.isQueryActive
      ? specimens.filter((s) => tomboResult.matchedIds.has(s.id))
      : specimens;

    const startTrim = tomboRangeStart.trim();
    const endTrim = tomboRangeEnd.trim();
    if (startTrim || endTrim) {
      const startNum = extractDigitsAsNumber(startTrim);
      const endNum = extractDigitsAsNumber(endTrim);
      filtered = filtered.filter((s) => {
        const rawTombo = String(s.TOMBO || s.catalogNumber || '').trim();
        const tomboNum = extractDigitsAsNumber(rawTombo);
        if (tomboNum === null) return false;
        if (startNum !== null && endNum !== null) {
          const min = Math.min(startNum, endNum);
          const max = Math.max(startNum, endNum);
          return tomboNum >= min && tomboNum <= max;
        }
        if (startNum !== null) {
          return tomboNum >= startNum;
        }
        if (endNum !== null) {
          return tomboNum <= endNum;
        }
        return true;
      });
    }

    const compareTombo = (a: Specimen, b: Specimen): number => {
      const rawA = String(a.TOMBO || a.catalogNumber || '').trim();
      const rawB = String(b.TOMBO || b.catalogNumber || '').trim();
      const numA = extractDigitsAsNumber(rawA);
      const numB = extractDigitsAsNumber(rawB);
      if (numA !== null && numB !== null && numA !== numB) {
        return numA - numB;
      }
      return rawA.localeCompare(rawB, 'pt-BR', { numeric: true, sensitivity: 'base' });
    };

    const sorted = [...filtered].sort((a, b) => {
      const cmp = compareTombo(a, b);
      return sortOrder === 'asc' ? cmp : -cmp;
    });

    return sorted;
  }, [specimens, tomboResult, tomboRangeStart, tomboRangeEnd, sortOrder]);

  // Fast O(1) lookup Map for specimens by ID
  const specimensById = useMemo(() => {
    const map = new Map<string, Specimen>();
    for (const s of specimens) {
      map.set(s.id, s);
    }
    return map;
  }, [specimens]);

  // Fast O(1) lookup Set for printQueueIds
  const printQueueSet = useMemo(() => new Set(printQueueIds), [printQueueIds]);

  const currentSpecimen = useMemo(() => {
    return (
      specimensById.get(selectedId) ||
      filteredSpecimens[0] ||
      specimens[0] ||
      null
    );
  }, [specimensById, selectedId, filteredSpecimens, specimens]);

  // Visible slice of filteredSpecimens for fast DOM rendering
  const visibleSpecimens = useMemo(() => {
    return filteredSpecimens.slice(0, visibleCount);
  }, [filteredSpecimens, visibleCount]);

  // Specimen CRUD
  const handleUpdateSpecimen = (updated: Specimen) => {
    setSpecimens((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
  };

  const handleDeleteSpecimen = (id: string) => {
    const remaining = specimens.filter((s) => s.id !== id);
    setSpecimens(remaining);
    setPrintQueueIds((prev) => prev.filter((itemId) => itemId !== id));
    if (selectedId === id && remaining.length > 0) {
      setSelectedId(remaining[0].id);
    }
  };

  // Print queue management (O(N) via Map instead of O(N^2) via .find)
  const queuedSpecimens = useMemo(() => {
    const result: Specimen[] = [];
    for (const id of printQueueIds) {
      const found = specimensById.get(id);
      if (found) result.push(found);
    }
    return result;
  }, [printQueueIds, specimensById]);

  const visibleQueuedSpecimens = useMemo(() => {
    return queuedSpecimens.slice(0, visibleQueueCount);
  }, [queuedSpecimens, visibleQueueCount]);

  const totalQueuedLabels = useMemo(() => {
    let total = 0;
    for (const s of queuedSpecimens) {
      total += 1 + getDuplicateCount(s);
    }
    return total;
  }, [queuedSpecimens]);

  const togglePrintQueue = (id: string) => {
    setPrintQueueIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleUpdateDuplicateCount = (specimenId: string, newCount: number) => {
    setSpecimens((prev) =>
      prev.map((s) =>
        s.id === specimenId
          ? { ...s, 'QTDE DUPLICATA': newCount === 0 ? '' : String(newCount) }
          : s
      )
    );
  };

  const allFilteredInQueue = useMemo(() => {
    if (filteredSpecimens.length === 0) return false;
    for (const s of filteredSpecimens) {
      if (!printQueueSet.has(s.id)) return false;
    }
    return true;
  }, [filteredSpecimens, printQueueSet]);

  const handleToggleAllFilteredToQueue = () => {
    if (allFilteredInQueue) {
      const filteredSet = new Set(filteredSpecimens.map((s) => s.id));
      setPrintQueueIds((prev) => prev.filter((id) => !filteredSet.has(id)));
    } else {
      setPrintQueueIds((prev) => {
        const existing = new Set(prev);
        const next = [...prev];
        for (const s of filteredSpecimens) {
          if (!existing.has(s.id)) {
            existing.add(s.id);
            next.push(s.id);
          }
        }
        return next;
      });
    }
  };

  const handleOpenPrintQueueModal = () => {
    setPrintModalInitialScope('queue');
    setIsPrintModalOpen(true);
  };

  // Export full collection matching the 47 database columns
  const handleExportDatabaseCsv = (format: 'csv' | 'tsv' = 'csv') => {
    const content = exportDatabaseTable(specimens, format);
    const mime = format === 'csv' ? 'text/csv;charset=utf-8;' : 'text/tab-separated-values;charset=utf-8;';
    const ext = format === 'csv' ? 'csv' : 'tsv';
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `banco_herbario_47_colunas_${new Date().toISOString().slice(0, 10)}.${ext}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Actions specifically for the selected tombos
  const handleOpenPrintSelected = () => {
    setPrintModalInitialScope('selected');
    setIsPrintModalOpen(true);
  };

  const handleExportSelectedTombosCsv = () => {
    const target = tomboResult.isQueryActive ? tomboResult.matchedSpecimens : specimens;
    const content = exportDatabaseTable(target, 'csv');
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tombos_selecionados_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleSpecimenListScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 120) {
      if (visibleCount < filteredSpecimens.length) {
        setVisibleCount((prev) => Math.min(prev + VISIBLE_INCREMENT, filteredSpecimens.length));
      }
    }
  };

  const handleQueueListScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 120) {
      if (visibleQueueCount < queuedSpecimens.length) {
        setVisibleQueueCount((prev) => Math.min(prev + VISIBLE_INCREMENT, queuedSpecimens.length));
      }
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-sans transition-colors">
      <div className="no-print flex-1 flex flex-col">
      {/* 3-ZONE TOP BAR */}
      <Header
        onOpenImportSpreadsheet={() => setIsImportSpreadsheetOpen(true)}
        onOpenStats={() => setIsStatsModalOpen(true)}
        onOpenExternalDb={() => setIsExternalDbOpen(true)}
        onOpenPrintQueueEditor={() => setIsPrintQueueEditorOpen(true)}
        onOpenPrintPreview={() => setIsPrintModalOpen(true)}
        onOpenStandards={() => setIsStandardsOpen(true)}
        isDarkMode={isDarkMode}
        themeMode={themeMode}
        onToggleTheme={handleToggleTheme}
        queuedSpecimensCount={queuedSpecimens.length}
        queuedLabelsCount={totalQueuedLabels}
      />

      {/* COLLECTION SUMMARY RIBBON */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-[1680px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-4 text-xs">
          
          {/* Metadata badges with clean unboxed text and dot separators */}
          <div className="flex items-center gap-3 text-slate-600 dark:text-slate-400 font-mono tabular-nums">
            <span>
              Total: <strong className="text-slate-900 dark:text-slate-100">{specimens.length}</strong> espécimes
            </span>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
            <span className="text-emerald-700 dark:text-emerald-400">
              Na fila: <strong>{queuedSpecimens.length}</strong> ({totalQueuedLabels} {totalQueuedLabels === 1 ? 'etiqueta' : 'etiquetas'})
            </span>
          </div>

          <button
            type="button"
            onClick={loadDefaultGoogleSheet}
            disabled={isLoadingDefaultSheet}
            className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors disabled:opacity-50"
            title="Recarregar dados mais recentes da planilha padrão do Google Sheets"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoadingDefaultSheet ? 'animate-spin text-emerald-600' : ''}`} />
            <span>{isLoadingDefaultSheet ? 'Carregando planilha...' : 'Atualizar planilha'}</span>
          </button>

        </div>
      </div>

      {/* MAIN SCIENTIFIC WORKSPACE (3 COLUMNS: BUSCA | EDITOR | PRÉ-VISUALIZAÇÃO) */}
      <main className="flex-1 max-w-[1680px] w-full mx-auto p-4 sm:p-6 space-y-6">

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* JANELA 1: BUSCA E LISTA DE ESPÉCIES (4 Cols — acompanha a rolagem) */}
          <section className="lg:col-span-4 lg:sticky lg:top-20">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden flex flex-col lg:max-h-[calc(100vh-5.75rem)]">
              {/* WINDOW 1 TITLE BAR */}
              <div className="shrink-0 px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/70 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border border-emerald-200/70 dark:border-emerald-800/60 shrink-0">
                    <Search className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-tight truncate">
                      Busca e Lista de Espécies
                    </h2>
                  </div>
                </div>
                <span className="text-[10.5px] font-mono font-semibold text-slate-600 dark:text-slate-400 bg-white dark:bg-slate-900 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-800 shrink-0">
                  {filteredSpecimens.length}/{specimens.length}
                </span>
              </div>

              {/* WINDOW 1 BODY */}
              <div className="p-4 flex flex-col flex-1 min-h-0">
                {/* BARRA DE BUSCA EM LARGURA TOTAL (isolada em SearchToolbar para digitação instantânea mesmo com 10.000+ registros) */}
                <SearchToolbar
                  appliedSearchFilter={appliedSearchFilter}
                  appliedFieldFilters={appliedFieldFilters}
                  onApplySearch={handleApplySearch}
                  onClearAll={clearAllFilters}
                  clearSignal={clearSearchSignal}
                />

            {/* BARRA DE INTERVALO DE TOMBO E ORDENAÇÃO (Crescente ou Decrescente) */}
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5 px-2.5 py-1.5 bg-slate-50/80 dark:bg-slate-950/50 border border-slate-200/80 dark:border-slate-800 rounded-lg text-[11px]">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-slate-600 dark:text-slate-400 shrink-0">
                    Intervalo:
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={tomboRangeStart}
                    onChange={(e) => {
                      setTomboRangeStart(e.target.value);
                      setVisibleCount(INITIAL_VISIBLE_SPECIMENS);
                    }}
                    placeholder="nº de tombo"
                    aria-label="Número de tombo inicial"
                    className="w-24 px-2 py-0.5 text-[11px] font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-1 focus:ring-emerald-500 text-slate-800 dark:text-slate-100 placeholder:text-slate-400"
                  />
                  <span className="text-slate-400 dark:text-slate-500 font-semibold">-</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={tomboRangeEnd}
                    onChange={(e) => {
                      setTomboRangeEnd(e.target.value);
                      setVisibleCount(INITIAL_VISIBLE_SPECIMENS);
                    }}
                    placeholder="nº de tombo"
                    aria-label="Número de tombo final"
                    className="w-24 px-2 py-0.5 text-[11px] font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-1 focus:ring-emerald-500 text-slate-800 dark:text-slate-100 placeholder:text-slate-400"
                  />
                  {hasTomboRangeFilter && (
                    <button
                      type="button"
                      onClick={() => {
                        setTomboRangeStart('');
                        setTomboRangeEnd('');
                        setVisibleCount(INITIAL_VISIBLE_SPECIMENS);
                      }}
                      className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded transition-colors"
                      title="Limpar intervalo"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="inline-flex items-center p-0.5 bg-slate-200/70 dark:bg-slate-900 rounded-md border border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setSortOrder('asc');
                      setVisibleCount(INITIAL_VISIBLE_SPECIMENS);
                    }}
                    className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors flex items-center gap-1 ${
                      sortOrder === 'asc'
                        ? 'bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-300 font-semibold shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                    title="Ordem Crescente (0→9 / A→Z)"
                  >
                    <ArrowUp className="w-3 h-3" />
                    <span>Crescente</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSortOrder('desc');
                      setVisibleCount(INITIAL_VISIBLE_SPECIMENS);
                    }}
                    className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors flex items-center gap-1 ${
                      sortOrder === 'desc'
                        ? 'bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-300 font-semibold shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                    title="Ordem Decrescente (9→0 / Z→A)"
                  >
                    <ArrowDown className="w-3 h-3" />
                    <span>Decrescente</span>
                  </button>
                </div>
              </div>

              <span className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400">
                Exibindo <strong>{filteredSpecimens.length}</strong> de {specimens.length}
              </span>
            </div>

            {/* Dica e filtros ativos de táxon / tombo / intervalo */}
            {tomboResult.isQueryActive && (
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5 text-[11px] text-slate-500 dark:text-slate-400">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-medium">Filtros ativos:</span>
                  {tomboResult.clauses.map((clause, idx) => (
                    <span
                      key={idx}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-medium border ${
                        clause.type === 'range'
                          ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
                          : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      }`}
                    >
                      {clause.type === 'range' ? (
                        <>
                          <span>Intervalo:</span>
                          <strong className="font-bold">{clause.start}</strong>
                          <ArrowRight className="w-2.5 h-2.5 opacity-70" />
                          <strong className="font-bold">{clause.end}</strong>
                        </>
                      ) : (
                        <>
                          <span>{clause.fieldPrefix ? `${clause.fieldPrefix}:` : 'Filtro:'}</span>
                          <strong className="font-bold">{clause.value}</strong>
                        </>
                      )}
                    </span>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                >
                  Limpar todos
                </button>
              </div>
            )}

            {/* Specimen Items Scroll List (windowed for instant performance with 10,000+ records) */}
            <div
              onScroll={handleSpecimenListScroll}
              className="flex-1 min-h-0 max-h-96 lg:max-h-none overflow-y-auto space-y-1.5 pr-1"
            >
              {visibleSpecimens.map((specimen) => {
                const isSelected = specimen.id === selectedId;
                const isInQueue = printQueueSet.has(specimen.id);
                const tombo = String(specimen.TOMBO || specimen.catalogNumber || '').trim();
                const familia = String(specimen.FAMÍLIA || specimen.family || '').trim();
                const genero = String(specimen.GÊNERO || '').trim();
                const cf = String(specimen.CF || '').trim();
                const especie = String(specimen.ESPÉCIE || '').trim();
                const genusSpecies =
                  [genero, cf, especie].filter(Boolean).join(' ') ||
                  String(specimen.scientificName || '').trim();
                const colInfo = formatCollectorName(specimen.COLETOR || specimen.recordedBy);
                const collectorDisplay =
                  colInfo.formatted || String(specimen.COLETOR || specimen.recordedBy || '').trim();
                const collectorNumber = String(
                  specimen['Nº COLETA'] || specimen.recordNumber || ''
                ).trim();
                const collectorLine = [
                  collectorDisplay,
                  collectorNumber ? `nº ${collectorNumber}` : '',
                ]
                  .filter(Boolean)
                  .join(' ');
                const dupCount = getDuplicateCount(specimen);

                return (
                  <div
                    key={specimen.id}
                    onClick={() => setSelectedId(specimen.id)}
                    className={`p-2.5 rounded-lg border text-xs cursor-pointer transition-colors flex items-center justify-between gap-3 ${
                      isSelected
                        ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-500 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'bg-white dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div className="flex-1 min-w-0 flex items-start">
                      {tombo && (
                        <div className="shrink-0 leading-snug">
                          <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                            {tombo}
                          </span>
                          {(familia || genusSpecies) && (
                            <span className="text-slate-400 dark:text-slate-500 mx-1.5">-</span>
                          )}
                        </div>
                      )}

                      <div className="flex-1 min-w-0">
                        <div className="leading-snug break-words">
                          {familia && (
                            <span className="uppercase font-semibold text-slate-700 dark:text-slate-300">
                              {familia}
                            </span>
                          )}
                          {familia && genusSpecies && <span> </span>}
                          {genusSpecies && (
                            <span className="font-bold text-slate-900 dark:text-slate-100 italic">
                              {genusSpecies}
                            </span>
                          )}
                          {isInQueue && (
                            <span className="ml-1.5 inline-block align-middle text-[9.5px] font-mono font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950/80 px-1.5 py-0.5 rounded border border-emerald-300 dark:border-emerald-800">
                              Na Fila
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          <span className="truncate">
                            {collectorLine || 'Coletor não informado'}
                          </span>
                          {dupCount > 0 && (
                            <span className="text-[9.5px] font-mono font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.2 rounded border border-slate-200 dark:border-slate-700 shrink-0">
                              +{dupCount} dup.
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Ação de remover */}
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteSpecimen(specimen.id);
                        }}
                        className="p-1 text-slate-400 hover:text-rose-600 transition-colors"
                        title="Remover espécime"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}

              {filteredSpecimens.length > visibleCount && (
                <div className="pt-1 pb-0.5 text-center">
                  <button
                    type="button"
                    onClick={() =>
                      setVisibleCount((prev) =>
                        Math.min(prev + VISIBLE_INCREMENT, filteredSpecimens.length)
                      )
                    }
                    className="w-full py-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-950/80 border border-emerald-200 dark:border-emerald-800 rounded-md transition-colors"
                  >
                    Mostrar mais resultados ({visibleCount} de {filteredSpecimens.length} exibidos — role a lista ou clique aqui)
                  </button>
                </div>
              )}

              {filteredSpecimens.length === 0 && (
                <div className="p-8 text-center text-slate-400 space-y-2">
                  {isLoadingDefaultSheet && specimens.length === 0 ? (
                    <>
                      <RefreshCw className="w-7 h-7 mx-auto text-emerald-600 animate-spin" />
                      <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                        Carregando planilha padrão do Google Sheets...
                      </p>
                    </>
                  ) : defaultSheetError && specimens.length === 0 ? (
                    <>
                      <AlertCircle className="w-8 h-8 mx-auto text-amber-500/80" />
                      <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                        {defaultSheetError}
                      </p>
                      <button
                        type="button"
                        onClick={loadDefaultGoogleSheet}
                        className="inline-flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 hover:underline font-semibold"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Tentar carregar novamente</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <AlertCircle className="w-8 h-8 mx-auto text-amber-500/70" />
                      <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                        {specimens.length === 0
                          ? 'A lista está vazia. Clique em "Importar Planilha" no topo para adicionar espécimes.'
                          : 'Nenhum espécime encontrado com os critérios de busca atuais.'}
                      </p>
                      {specimens.length > 0 && (tomboResult.isQueryActive || hasTomboRangeFilter) && (
                        <button
                          onClick={clearAllFilters}
                          className="text-xs text-emerald-600 dark:text-emerald-400 hover:underline font-medium"
                        >
                          Limpar filtros de busca
                        </button>
                      )}
                    </>
                  )}
                </div>
              )}
                </div>
              </div>
            </div>
          </section>

        {/* JANELA 2: EDITAR INFORMAÇÕES DO ESPÉCIME (4 Cols) */}
        <section className="lg:col-span-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
            {/* WINDOW 2 TITLE BAR */}
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/70 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border border-emerald-200/70 dark:border-emerald-800/60 shrink-0">
                  <Pencil className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-tight truncate">
                    Editar Informações da Etiqueta
                  </h2>
                </div>
              </div>
              {currentSpecimen && (currentSpecimen.TOMBO || currentSpecimen.catalogNumber) && (
                <span className="text-[10.5px] font-mono font-bold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800 shrink-0">
                  {currentSpecimen.TOMBO || currentSpecimen.catalogNumber}
                </span>
              )}
            </div>

            {/* WINDOW 2 BODY */}
            {currentSpecimen ? (
              <SpecimenEditor
                specimen={currentSpecimen}
                onChange={handleUpdateSpecimen}
              />
            ) : (
              <div className="p-8 text-center space-y-2">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Nenhum espécime selecionado
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Importe uma planilha e selecione um espécime na janela de busca à esquerda para editar seus dados taxonômicos, geográficos e ecológicos.
                </p>
              </div>
            )}
          </div>
        </section>

        {/* JANELA 3: PRÉ-VISUALIZAÇÃO DA ETIQUETA (4 Cols — acompanha a rolagem) */}
        <section className="lg:col-span-4 lg:sticky lg:top-20">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden flex flex-col lg:max-h-[calc(100vh-5.75rem)]">
            {/* WINDOW 3 TITLE BAR */}
            <div className="shrink-0 px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/70 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border border-emerald-200/70 dark:border-emerald-800/60 shrink-0">
                  <Eye className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-tight truncate">
                    Pré-visualização da Etiqueta
                  </h2>
                </div>
              </div>

              <button
                onClick={() => setIsStandardsOpen(true)}
                className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors shrink-0"
                title="Normas de Herbário"
              >
                <HelpCircle className="w-4 h-4" />
              </button>
            </div>

            {/* WINDOW 3 BODY */}
            <div className="p-4 space-y-4 overflow-y-auto flex-1">
              {/* FORMATO DA ETIQUETA + ADICIONAR À FILA */}
              <div className="flex flex-nowrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <label
                    htmlFor="label-template-select"
                    className="text-xs font-semibold text-slate-600 dark:text-slate-400 shrink-0"
                  >
                    Formato:
                  </label>
                  <select
                    id="label-template-select"
                    value={labelConfig.template}
                    onChange={(e) =>
                      setLabelConfig((prev) => ({
                        ...prev,
                        template: e.target.value as any,
                      }))
                    }
                    aria-label="Formato da Etiqueta"
                    className="min-w-0 flex-1 py-1.5 px-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500 truncate"
                  >
                    <option value="standard_100x80">10 x 8 cm (Padrão)</option>
                    <option value="standard_120x100">12 x 10 cm (Paisagem)</option>
                    <option value="standard_100x120">10 x 12 cm (Retrato)</option>
                    <option value="standard_105x75">10,5 x 7,5 cm (Internacional)</option>
                    <option value="large_140x100">14 x 10 cm (Grande)</option>
                    <option value="compact_90x60">9 x 6 cm (Compacto)</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => currentSpecimen && togglePrintQueue(currentSpecimen.id)}
                  disabled={!currentSpecimen}
                  title={
                    currentSpecimen && printQueueSet.has(currentSpecimen.id)
                      ? 'Remover esta etiqueta da Fila de Impressão'
                      : 'Adicionar esta etiqueta à Fila de Impressão'
                  }
                  className={`px-2.5 py-1.5 border text-xs font-semibold rounded-md transition-colors flex items-center justify-center gap-1.5 shadow-2xs whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed ${
                    currentSpecimen && printQueueSet.has(currentSpecimen.id)
                      ? 'bg-emerald-50 dark:bg-emerald-950/70 border-emerald-500 text-emerald-800 dark:text-emerald-300'
                      : 'bg-white dark:bg-slate-900 border-emerald-600/60 dark:border-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
                  }`}
                >
                  {currentSpecimen && printQueueSet.has(currentSpecimen.id) ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>Remover da Fila</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>Adicionar à Fila</span>
                    </>
                  )}
                </button>
              </div>
              {/* LIVE BOTANICAL LABEL COMPONENT (TAMANHO REAL DE IMPRESSÃO) */}
              {currentSpecimen ? (
                (() => {
                  const { widthMm, heightMm } = getLabelPhysicalDimensionsMm(labelConfig.template);
                  const formatCm = (mmVal: number) => (mmVal / 10).toFixed(1).replace('.', ',');
                  return (
                    <div className="bg-slate-100 dark:bg-slate-950/60 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-inner space-y-2.5">
                      <div className="w-full overflow-x-auto pb-1">
                        <div className="w-fit mx-auto">
                          <BotanicalLabel
                            specimen={currentSpecimen}
                            config={labelConfig}
                          />
                        </div>
                      </div>
                      <p className="text-[11px] text-center font-mono text-slate-500 dark:text-slate-400">
                        Tamanho real de impressão: {formatCm(widthMm)} × {formatCm(heightMm)} cm
                      </p>
                    </div>
                  );
                })()
              ) : (
                <div className="p-8 text-center text-xs text-slate-400 bg-slate-50 dark:bg-slate-950/40 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                  Nenhum espécime selecionado
                </div>
              )}

              {/* AVISO DE CORREÇÃO AUTOMÁTICA DO COLETOR NA ETIQUETA */}
              {currentSpecimen && (() => {
                const colCheck = formatCollectorName(currentSpecimen.COLETOR || currentSpecimen.recordedBy);
                if (!colCheck.wasCorrected) return null;
                return (
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 text-xs text-amber-950 dark:text-amber-200 space-y-2 shadow-2xs">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <div className="space-y-1 flex-1">
                        <p className="font-bold text-amber-950 dark:text-amber-100">
                          Coletor corrigido na etiqueta — Atualize no Banco de Dados
                        </p>
                        <p className="text-[11px] leading-relaxed text-amber-900 dark:text-amber-200">
                          O coletor deve sempre aparecer com o sobrenome na frente e em maiúsculas. A etiqueta já foi corrigida automaticamente, mas <strong>faça a alteração no seu banco de dados / planilha</strong>:
                        </p>
                        <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px] font-mono">
                          <span className="px-2 py-0.5 rounded bg-rose-100 dark:bg-rose-950/80 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                            Errado (no BD): <strong>{colCheck.original}</strong>
                          </span>
                          <span>→</span>
                          <span className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                            Certo (na etiqueta): <strong>{colCheck.formatted}</strong>
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* AVISO DE REMOÇÃO AUTOMÁTICA DE SINAL NEGATIVO NAS COORDENADAS GMS */}
              {currentSpecimen && (() => {
                const coordCheck = formatCoordinatesWithCheck(currentSpecimen);
                if (!coordCheck.hadNegativeSign) return null;
                return (
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 text-xs text-amber-950 dark:text-amber-200 space-y-2 shadow-2xs">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <div className="space-y-1 flex-1">
                        <p className="font-bold text-amber-950 dark:text-amber-100">
                          Sinal "-" removido das coordenadas — Atualize no Banco de Dados
                        </p>
                        <p className="text-[11px] leading-relaxed text-amber-900 dark:text-amber-200">
                          As coordenadas em graus/minutos/segundos não devem conter sinal negativo (-). O sinal já foi removido automaticamente na etiqueta, mas <strong>faça a alteração no seu banco de dados / planilha</strong>:
                        </p>
                        <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px] font-mono">
                          <span className="px-2 py-0.5 rounded bg-rose-100 dark:bg-rose-950/80 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                            Errado (no BD): <strong>{coordCheck.original}</strong>
                          </span>
                          <span>→</span>
                          <span className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                            Certo (na etiqueta): <strong>{coordCheck.formatted}</strong>
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

            </div>
          </div>
        </section>

        </div>
      </main>

      {/* FOOTER */}
      <footer className="border-t border-slate-200 dark:border-slate-800 py-4 px-6 text-center text-xs text-slate-500">
        <p>
          Gerenciador de Etiquetas JAR · Sistema Científico para Herbários e Coleções Botânicas · Em conformidade com Index Herbariorum e APG IV
        </p>
      </footer>
      </div>

      {/* DRAWERS AND MODALS */}
      <ImportSpreadsheetModal
        isOpen={isImportSpreadsheetOpen}
        onClose={() => setIsImportSpreadsheetOpen(false)}
        onImportSpecimens={(imported, mode) => {
          if (mode === 'replace') {
            setSpecimens(imported);
          } else {
            setSpecimens((prev) => [...imported, ...prev]);
          }
          if (imported.length > 0) {
            setSelectedId(imported[0].id);
          }
        }}
      />

      <ExternalDbModal
        isOpen={isExternalDbOpen}
        onClose={() => setIsExternalDbOpen(false)}
        onOpenImportSpreadsheet={() => {
          setIsExternalDbOpen(false);
          setIsImportSpreadsheetOpen(true);
        }}
        onImportSpecimens={(imported) => {
          setSpecimens((prev) => [...imported, ...prev]);
          if (imported.length > 0) {
            setSelectedId(imported[0].id);
          }
        }}
      />

      <PrintQueueEditorModal
        isOpen={isPrintQueueEditorOpen}
        onClose={() => setIsPrintQueueEditorOpen(false)}
        specimens={specimens}
        printQueueIds={printQueueIds}
        onSetPrintQueueIds={setPrintQueueIds}
        onUpdateDuplicateCount={handleUpdateDuplicateCount}
        onSelectSpecimen={(id) => setSelectedId(id)}
        onOpenPrintPreview={handleOpenPrintQueueModal}
      />

      <PrintPreviewModal
        isOpen={isPrintModalOpen}
        onClose={() => {
          setIsPrintModalOpen(false);
          setPrintModalInitialScope('all');
        }}
        specimens={specimens}
        queuedSpecimens={queuedSpecimens}
        selectedSpecimens={
          tomboResult.isQueryActive || hasTomboRangeFilter
            ? filteredSpecimens
            : tomboResult.matchedSpecimens
        }
        currentSpecimen={currentSpecimen}
        config={labelConfig}
        onChangeConfig={setLabelConfig}
        initialScope={printModalInitialScope}
        onTogglePrintQueue={togglePrintQueue}
        isCurrentInQueue={currentSpecimen ? printQueueSet.has(currentSpecimen.id) : false}
      />

      <StandardsModal
        isOpen={isStandardsOpen}
        onClose={() => setIsStandardsOpen(false)}
      />

      <StatisticsModal
        isOpen={isStatsModalOpen}
        onClose={() => setIsStatsModalOpen(false)}
        specimens={specimens}
        filteredSpecimens={filteredSpecimens}
        hasActiveFilters={tomboResult.isQueryActive || hasTomboRangeFilter}
        onApplyQuickFilter={(fields, searchText) => {
          handleApplySearch(searchText || '', {
            ...EMPTY_FIELD_FILTERS,
            ...fields,
          });
        }}
      />

    </div>
  );
}
