import React, { useMemo, useState } from 'react';
import {
  X,
  BarChart3,
  Leaf,
  MapPin,
  Users,
  Calendar,
  Layers,
  CheckCircle2,
  Download,
  Flower2,
  Sprout,
  GitBranch,
  Search,
  AlertCircle,
} from 'lucide-react';
import { Specimen } from '../types/botanical';
import {
  extractDecimalCoordinates,
  formatCollectorName,
  formatFloresValue,
  formatFrutosValue,
  formatUcDisplay,
  getDuplicateCount,
  getTaxonIdentificationState,
} from '../utils/botanicalFormatter';
import { BotanicalFieldFilters, EMPTY_FIELD_FILTERS } from './SearchToolbar';

interface StatisticsModalProps {
  isOpen: boolean;
  onClose: () => void;
  specimens: Specimen[];
  filteredSpecimens: Specimen[];
  hasActiveFilters: boolean;
  onApplyQuickFilter?: (fields: Partial<BotanicalFieldFilters>, searchText?: string) => void;
}

type StatsTab = 'overview' | 'taxonomy' | 'geography' | 'collectors';

interface RankEntry {
  key: string;
  label: string;
  sublabel?: string;
  count: number;
  isItalic?: boolean;
  filterPatch?: Partial<BotanicalFieldFilters>;
}

function normalizeKey(value: string): string {
  return value
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function toTitleCasePt(str: string): string {
  const cleaned = str.trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  const lowercaseWords = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'em', 'na', 'no', 'nas', 'nos']);
  return cleaned
    .toLowerCase()
    .split(' ')
    .map((word, idx) => {
      if (idx > 0 && lowercaseWords.has(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

function cleanYear(raw: unknown): string {
  const str = String(raw ?? '').trim();
  const match = str.match(/\b(18\d{2}|19\d{2}|20\d{2})\b/);
  return match ? match[1] : '';
}

function extractYearFromSpecimen(s: Specimen): string {
  const direct = cleanYear(s.ANO);
  if (direct) return direct;
  return cleanYear(s.eventDateFormatted || s.eventDate || s.DATA);
}

function sortRankMap(map: Map<string, RankEntry>, limit?: number): RankEntry[] {
  const sorted = Array.from(map.values()).sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    return a.label.localeCompare(b.label, 'pt-BR', { sensitivity: 'base' });
  });
  return limit ? sorted.slice(0, limit) : sorted;
}

function addCount(
  map: Map<string, RankEntry>,
  key: string,
  label: string,
  options?: {
    sublabel?: string;
    isItalic?: boolean;
    filterPatch?: Partial<BotanicalFieldFilters>;
  }
) {
  if (!key || !label) return;
  const existing = map.get(key);
  if (existing) {
    existing.count += 1;
  } else {
    map.set(key, {
      key,
      label,
      count: 1,
      sublabel: options?.sublabel,
      isItalic: options?.isItalic,
      filterPatch: options?.filterPatch,
    });
  }
}

interface ComputedStats {
  totalSpecimens: number;
  totalWithDuplicates: number;
  totalDuplicates: number;
  uniqueFamilies: number;
  uniqueGenera: number;
  uniqueSpecies: number;
  uniqueLocalities: number;
  uniqueCities: number;
  uniqueStates: number;
  uniqueCountries: number;
  uniqueUcs: number;
  uniqueCollectors: number;
  uniqueDeterminers: number;
  identifiedFamilyCount: number;
  identifiedGenusCount: number;
  identifiedSpeciesCount: number;
  unidentifiedFamilyCount: number;
  genusOnlyCount: number;
  withCoordinatesCount: number;
  withDateCount: number;
  withDeterminerCount: number;
  withHabitatCount: number;
  withHabitCount: number;
  withFlowersCount: number;
  withFruitsCount: number;
  yearMin: number | null;
  yearMax: number | null;
  families: RankEntry[];
  genera: RankEntry[];
  species: RankEntry[];
  localities: RankEntry[];
  cities: RankEntry[];
  states: RankEntry[];
  ucs: RankEntry[];
  habitats: RankEntry[];
  habits: RankEntry[];
  collectors: RankEntry[];
  determiners: RankEntry[];
  years: RankEntry[];
  speciesPerFamily: Map<string, number>;
}

function computeCollectionStats(items: Specimen[]): ComputedStats {
  const familiesMap = new Map<string, RankEntry>();
  const generaMap = new Map<string, RankEntry>();
  const speciesMap = new Map<string, RankEntry>();
  const localitiesMap = new Map<string, RankEntry>();
  const citiesMap = new Map<string, RankEntry>();
  const statesMap = new Map<string, RankEntry>();
  const countriesSet = new Set<string>();
  const ucsMap = new Map<string, RankEntry>();
  const habitatsMap = new Map<string, RankEntry>();
  const habitsMap = new Map<string, RankEntry>();
  const collectorsMap = new Map<string, RankEntry>();
  const determinersMap = new Map<string, RankEntry>();
  const yearsMap = new Map<string, RankEntry>();
  const speciesByFamilySets = new Map<string, Set<string>>();

  let totalDuplicates = 0;
  let identifiedFamilyCount = 0;
  let identifiedGenusCount = 0;
  let identifiedSpeciesCount = 0;
  let unidentifiedFamilyCount = 0;
  let genusOnlyCount = 0;
  let withCoordinatesCount = 0;
  let withDateCount = 0;
  let withDeterminerCount = 0;
  let withHabitatCount = 0;
  let withHabitCount = 0;
  let withFlowersCount = 0;
  let withFruitsCount = 0;
  let yearMin: number | null = null;
  let yearMax: number | null = null;

  for (const s of items) {
    totalDuplicates += getDuplicateCount(s);

    const tax = getTaxonIdentificationState(s);
    const famNorm = normalizeKey(tax.rawFamily);
    const famDisplay = famNorm ? tax.rawFamily.trim().toUpperCase() : '';

    if (tax.familyIdentified && famNorm) {
      identifiedFamilyCount += 1;
      addCount(familiesMap, famNorm, famDisplay, {
        filterPatch: { family: tax.rawFamily.trim() },
      });
    } else {
      unidentifiedFamilyCount += 1;
    }

    const genClean = tax.rawGenus.trim();
    const genNorm = normalizeKey(genClean);
    const genDisplay = genClean
      ? genClean.charAt(0).toUpperCase() + genClean.slice(1).toLowerCase()
      : '';

    if (tax.genusIdentified && genNorm) {
      identifiedGenusCount += 1;
      addCount(generaMap, genNorm, genDisplay, {
        sublabel: tax.familyIdentified ? famDisplay : undefined,
        isItalic: true,
        filterPatch: { genus: genDisplay },
      });
    }

    if (tax.speciesIdentified && genNorm) {
      identifiedSpeciesCount += 1;
      const epithetRaw = tax.rawSpecies.trim();
      const firstWord = epithetRaw.split(/\s+/)[0] || epithetRaw;
      const epithetDisplay = firstWord.toLowerCase();
      const binomialKey = `${genNorm} ${normalizeKey(epithetDisplay)}`;
      const binomialLabel = `${genDisplay} ${epithetDisplay}`;
      addCount(speciesMap, binomialKey, binomialLabel, {
        sublabel: tax.familyIdentified ? famDisplay : undefined,
        isItalic: true,
        filterPatch: { genus: genDisplay, species: epithetDisplay },
      });

      if (tax.familyIdentified && famNorm) {
        let famSpeciesSet = speciesByFamilySets.get(famNorm);
        if (!famSpeciesSet) {
          famSpeciesSet = new Set<string>();
          speciesByFamilySets.set(famNorm, famSpeciesSet);
        }
        famSpeciesSet.add(binomialKey);
      }
    } else if (tax.genusIdentified) {
      genusOnlyCount += 1;
    }

    // Geography
    const countryRaw = String(s.PAÍS || s.country || '').trim();
    if (countryRaw) countriesSet.add(normalizeKey(countryRaw));

    const stateRaw = String(s.ESTADO || s.stateProvince || '').trim();
    const stateNorm = normalizeKey(stateRaw);
    const stateDisplay = stateRaw
      ? stateRaw.length <= 3
        ? stateRaw.toUpperCase()
        : toTitleCasePt(stateRaw)
      : '';
    if (stateNorm) {
      addCount(statesMap, stateNorm, stateDisplay, {
        filterPatch: { state: stateRaw },
      });
    }

    const cityRaw = String(s.CIDADE || s.municipality || '').trim();
    const cityNorm = normalizeKey(cityRaw);
    const cityDisplay = cityRaw ? toTitleCasePt(cityRaw) : '';
    if (cityNorm) {
      const cityKey = stateNorm ? `${cityNorm}|${stateNorm}` : cityNorm;
      addCount(citiesMap, cityKey, stateDisplay ? `${cityDisplay} - ${stateDisplay}` : cityDisplay, {
        filterPatch: { city: cityRaw, ...(stateRaw ? { state: stateRaw } : {}) },
      });
    }

    const areaRaw = String(s['CAMPO ESPECIFICADO'] || '').trim();
    const ucDisplayRaw = formatUcDisplay(s.UC);
    const ucClean = ucDisplayRaw ? ucDisplayRaw.replace(/\.$/, '').trim() : '';
    if (ucClean) {
      addCount(ucsMap, normalizeKey(ucClean), ucClean, {
        filterPatch: { uc: String(s.UC || '').trim() },
      });
    }

    // Localidade única: combina cidade/UF + campo especificado (sem usar a coluna UC)
    const locLabel = areaRaw
      ? `${toTitleCasePt(areaRaw)}${cityDisplay ? ` (${cityDisplay}${stateDisplay ? ` - ${stateDisplay}` : ''})` : ''}`
      : cityDisplay
      ? `${cityDisplay}${stateDisplay ? ` - ${stateDisplay}` : ''}`
      : '';
    if (locLabel) {
      const locKey = normalizeKey(
        [cityRaw, stateRaw, areaRaw || ''].filter(Boolean).join('|')
      );
      addCount(localitiesMap, locKey, locLabel, {
        filterPatch: areaRaw
          ? { area: areaRaw, ...(cityRaw ? { city: cityRaw } : {}) }
          : { city: cityRaw },
      });
    }

    // Coordinates
    if (extractDecimalCoordinates(s)) {
      withCoordinatesCount += 1;
    }

    // Ecology
    const habitatRaw = String(s.HABITAT || s.habitat || '').trim();
    if (habitatRaw) {
      withHabitatCount += 1;
      addCount(habitatsMap, normalizeKey(habitatRaw), toTitleCasePt(habitatRaw), {
        filterPatch: { habitat: habitatRaw },
      });
    }

    const habitRaw = String(s.HÁBITO || '').trim();
    if (habitRaw) {
      withHabitCount += 1;
      addCount(habitsMap, normalizeKey(habitRaw), toTitleCasePt(habitRaw), {
        filterPatch: { habit: habitRaw },
      });
    }

    // Phenology
    const flowers = formatFloresValue(s.FLORES);
    if (flowers) withFlowersCount += 1;
    const fruits = formatFrutosValue(s.FRUTOS);
    if (fruits) withFruitsCount += 1;

    // Collector
    const rawCollector = String(s.COLETOR || s.recordedBy || '').trim();
    if (rawCollector) {
      const formattedCol = formatCollectorName(rawCollector).formatted || rawCollector;
      // Use primary collector if separated by ;
      const primaryCollector = formattedCol.split(';')[0].trim();
      if (primaryCollector) {
        addCount(collectorsMap, normalizeKey(primaryCollector), primaryCollector, {
          filterPatch: { collector: primaryCollector.split(',')[0].trim() },
        });
      }
    }

    // Determiner
    const detRaw = String(s.DETERMINAÇÃO || s.identifiedBy || '').trim();
    if (detRaw && !/^[-–—?]+$/.test(detRaw)) {
      withDeterminerCount += 1;
      const detFormatted = formatCollectorName(detRaw).formatted || detRaw;
      addCount(determinersMap, normalizeKey(detFormatted), detFormatted, {
        filterPatch: { identifiedBy: detFormatted.split(',')[0].trim() },
      });
    }

    // Year
    const yearStr = extractYearFromSpecimen(s);
    if (yearStr) {
      withDateCount += 1;
      const yNum = parseInt(yearStr, 10);
      if (!isNaN(yNum)) {
        if (yearMin === null || yNum < yearMin) yearMin = yNum;
        if (yearMax === null || yNum > yearMax) yearMax = yNum;
      }
      addCount(yearsMap, yearStr, yearStr, {
        filterPatch: { year: yearStr },
      });
    } else if (s.DIA || s.MÊS || s.eventDate || s.eventDateFormatted) {
      withDateCount += 1;
    }
  }

  const speciesPerFamily = new Map<string, number>();
  for (const [famKey, set] of speciesByFamilySets.entries()) {
    speciesPerFamily.set(famKey, set.size);
  }

  const families = sortRankMap(familiesMap);
  const genera = sortRankMap(generaMap);
  const species = sortRankMap(speciesMap);
  const localities = sortRankMap(localitiesMap);
  const cities = sortRankMap(citiesMap);
  const states = sortRankMap(statesMap);
  const ucs = sortRankMap(ucsMap);
  const habitats = sortRankMap(habitatsMap);
  const habits = sortRankMap(habitsMap);
  const collectors = sortRankMap(collectorsMap);
  const determiners = sortRankMap(determinersMap);
  const years = Array.from(yearsMap.values()).sort((a, b) => a.label.localeCompare(b.label));

  return {
    totalSpecimens: items.length,
    totalWithDuplicates: items.length + totalDuplicates,
    totalDuplicates,
    uniqueFamilies: families.length,
    uniqueGenera: genera.length,
    uniqueSpecies: species.length,
    uniqueLocalities: localities.length,
    uniqueCities: cities.length,
    uniqueStates: states.length,
    uniqueCountries: countriesSet.size,
    uniqueUcs: ucs.length,
    uniqueCollectors: collectors.length,
    uniqueDeterminers: determiners.length,
    identifiedFamilyCount,
    identifiedGenusCount,
    identifiedSpeciesCount,
    unidentifiedFamilyCount,
    genusOnlyCount,
    withCoordinatesCount,
    withDateCount,
    withDeterminerCount,
    withHabitatCount,
    withHabitCount,
    withFlowersCount,
    withFruitsCount,
    yearMin,
    yearMax,
    families,
    genera,
    species,
    localities,
    cities,
    states,
    ucs,
    habitats,
    habits,
    collectors,
    determiners,
    years,
    speciesPerFamily,
  };
}

function formatPct(part: number, total: number): string {
  if (total <= 0) return '0%';
  const pct = (part / total) * 100;
  return pct >= 10 || pct === 0 ? `${pct.toFixed(0)}%` : `${pct.toFixed(1).replace('.', ',')}%`;
}

function pctWidth(part: number, max: number): number {
  if (max <= 0 || part <= 0) return 0;
  return Math.max(2, Math.min(100, (part / max) * 100));
}

function downloadStatsCsv(stats: ComputedStats, scopeLabel: string) {
  const escape = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(';') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines: string[] = [
    ['Seção', 'Indicador', 'Quantidade', 'Observação'].map(escape).join(';'),
    ['Resumo', 'Escopo', scopeLabel, ''].map(escape).join(';'),
    ['Resumo', 'Total de espécimes', stats.totalSpecimens, ''].map(escape).join(';'),
    ['Resumo', 'Total com duplicatas', stats.totalWithDuplicates, `${stats.totalDuplicates} duplicatas`].map(escape).join(';'),
    ['Resumo', 'Famílias distintas', stats.uniqueFamilies, `${stats.identifiedFamilyCount} registros identificados`].map(escape).join(';'),
    ['Resumo', 'Gêneros distintos', stats.uniqueGenera, `${stats.identifiedGenusCount} registros identificados`].map(escape).join(';'),
    ['Resumo', 'Espécies distintas', stats.uniqueSpecies, `${stats.identifiedSpeciesCount} registros identificados`].map(escape).join(';'),
    ['Resumo', 'Locais distintos', stats.uniqueLocalities, ''].map(escape).join(';'),
    ['Resumo', 'Municípios distintos', stats.uniqueCities, ''].map(escape).join(';'),
    ['Resumo', 'Estados/UFs distintos', stats.uniqueStates, ''].map(escape).join(';'),
    ['Resumo', 'Unidades de Conservação', stats.uniqueUcs, ''].map(escape).join(';'),
    ['Resumo', 'Coletores distintos', stats.uniqueCollectors, ''].map(escape).join(';'),
    ['Resumo', 'Determinadores distintos', stats.uniqueDeterminers, ''].map(escape).join(';'),
    ['Qualidade', 'Com coordenadas', stats.withCoordinatesCount, formatPct(stats.withCoordinatesCount, stats.totalSpecimens)].map(escape).join(';'),
    ['Qualidade', 'Com data', stats.withDateCount, formatPct(stats.withDateCount, stats.totalSpecimens)].map(escape).join(';'),
    ['Qualidade', 'Com determinador', stats.withDeterminerCount, formatPct(stats.withDeterminerCount, stats.totalSpecimens)].map(escape).join(';'),
    ['Qualidade', 'Com habitat', stats.withHabitatCount, formatPct(stats.withHabitatCount, stats.totalSpecimens)].map(escape).join(';'),
    ['Qualidade', 'Com hábito', stats.withHabitCount, formatPct(stats.withHabitCount, stats.totalSpecimens)].map(escape).join(';'),
    ['Fenologia', 'Com flores', stats.withFlowersCount, formatPct(stats.withFlowersCount, stats.totalSpecimens)].map(escape).join(';'),
    ['Fenologia', 'Com frutos', stats.withFruitsCount, formatPct(stats.withFruitsCount, stats.totalSpecimens)].map(escape).join(';'),
  ];

  const pushRanking = (section: string, entries: RankEntry[]) => {
    for (const entry of entries) {
      lines.push([section, entry.label, entry.count, entry.sublabel || ''].map(escape).join(';'));
    }
  };

  pushRanking('Famílias', stats.families.slice(0, 50));
  pushRanking('Gêneros', stats.genera.slice(0, 50));
  pushRanking('Espécies', stats.species.slice(0, 50));
  pushRanking('Locais', stats.localities.slice(0, 50));
  pushRanking('Municípios', stats.cities.slice(0, 50));
  pushRanking('Estados', stats.states);
  pushRanking('Unidades de Conservação', stats.ucs);
  pushRanking('Habitats', stats.habitats);
  pushRanking('Hábitos', stats.habits);
  pushRanking('Coletores', stats.collectors.slice(0, 50));
  pushRanking('Determinadores', stats.determiners.slice(0, 50));
  pushRanking('Coletas por Ano', stats.years);

  const blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `estatisticas_herbario_jar_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

interface RankListCardProps {
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  entries: RankEntry[];
  total: number;
  limit: number;
  barClass?: string;
  extraMeta?: (entry: RankEntry) => string | undefined;
  onSelectEntry?: (entry: RankEntry) => void;
  emptyText?: string;
}

const RankListCard: React.FC<RankListCardProps> = ({
  title,
  subtitle,
  icon,
  entries,
  total,
  limit,
  barClass = 'bg-emerald-500/80 dark:bg-emerald-500/70',
  extraMeta,
  onSelectEntry,
  emptyText = 'Nenhum registro informado.',
}) => {
  const visible = limit === -1 ? entries : entries.slice(0, limit);
  const maxCount = entries.length > 0 ? entries[0].count : 0;

  return (
    <div className="bg-slate-50/70 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col">
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/70 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-emerald-600 dark:text-emerald-400 shrink-0">{icon}</span>
          <div className="min-w-0">
            <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
              {title}
            </h3>
            {subtitle && (
              <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                {subtitle}
              </p>
            )}
          </div>
        </div>
        <span className="text-[10.5px] font-mono font-semibold text-slate-500 dark:text-slate-400 shrink-0">
          {entries.length} {entries.length === 1 ? 'único' : 'únicos'}
        </span>
      </div>

      <div className="p-3 space-y-1.5 flex-1">
        {visible.length === 0 ? (
          <p className="text-[11px] text-slate-400 text-center py-6">{emptyText}</p>
        ) : (
          visible.map((entry, idx) => {
            const clickable = Boolean(onSelectEntry && entry.filterPatch);
            const meta = extraMeta ? extraMeta(entry) : entry.sublabel;
            return (
              <button
                key={entry.key}
                type="button"
                disabled={!clickable}
                onClick={() => clickable && onSelectEntry && onSelectEntry(entry)}
                title={
                  clickable
                    ? `Clique para filtrar a lista principal por "${entry.label}"`
                    : undefined
                }
                className={`w-full text-left rounded-lg px-2.5 py-1.5 transition-colors group ${
                  clickable
                    ? 'hover:bg-white dark:hover:bg-slate-900 cursor-pointer'
                    : 'cursor-default'
                }`}
              >
                <div className="flex items-baseline justify-between gap-2 text-[11.5px]">
                  <div className="flex items-baseline gap-1.5 min-w-0">
                    <span className="font-mono text-[10px] text-slate-400 w-5 shrink-0 tabular-nums">
                      {idx + 1}.
                    </span>
                    <span
                      className={`font-semibold text-slate-800 dark:text-slate-100 truncate ${
                        entry.isItalic ? 'italic' : ''
                      } ${clickable ? 'group-hover:text-emerald-700 dark:group-hover:text-emerald-400' : ''}`}
                    >
                      {entry.label}
                    </span>
                    {meta && (
                      <span className="text-[10px] text-slate-400 dark:text-slate-500 truncate hidden sm:inline">
                        {meta}
                      </span>
                    )}
                  </div>
                  <div className="flex items-baseline gap-1.5 shrink-0 font-mono tabular-nums">
                    <span className="font-bold text-slate-900 dark:text-slate-100">
                      {entry.count}
                    </span>
                    <span className="text-[10px] text-slate-400 w-9 text-right">
                      {formatPct(entry.count, total)}
                    </span>
                  </div>
                </div>
                <div className="mt-1 ml-6.5 h-1.5 bg-slate-200/80 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${barClass}`}
                    style={{ width: `${pctWidth(entry.count, maxCount)}%` }}
                  />
                </div>
              </button>
            );
          })
        )}

        {limit !== -1 && entries.length > limit && (
          <p className="text-[10.5px] text-center text-slate-400 pt-1 font-mono">
            Mostrando top {limit} de {entries.length}
          </p>
        )}
      </div>
    </div>
  );
};

interface CompletenessRowProps {
  label: string;
  count: number;
  total: number;
  colorClass?: string;
}

const CompletenessRow: React.FC<CompletenessRowProps> = ({
  label,
  count,
  total,
  colorClass = 'bg-emerald-500',
}) => {
  const width = total > 0 ? Math.min(100, (count / total) * 100) : 0;
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2 text-[11.5px]">
        <span className="text-slate-700 dark:text-slate-300 font-medium">{label}</span>
        <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
          <strong className="text-slate-900 dark:text-slate-100">{count}</strong> / {total} ({formatPct(count, total)})
        </span>
      </div>
      <div className="h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all ${colorClass}`}
          style={{ width: `${width}%` }}
        />
      </div>
    </div>
  );
};

export const StatisticsModal: React.FC<StatisticsModalProps> = ({
  isOpen,
  onClose,
  specimens,
  filteredSpecimens,
  hasActiveFilters,
  onApplyQuickFilter,
}) => {
  const [scope, setScope] = useState<'all' | 'filtered'>('all');
  const [activeTab, setActiveTab] = useState<StatsTab>('overview');
  const [rankLimit, setRankLimit] = useState<number>(10);
  const [filterTerm, setFilterTerm] = useState('');

  const effectiveScope: 'all' | 'filtered' =
    hasActiveFilters && scope === 'filtered' ? 'filtered' : 'all';

  const activeItems = effectiveScope === 'filtered' ? filteredSpecimens : specimens;

  const stats = useMemo(() => {
    if (!isOpen) return null;
    return computeCollectionStats(activeItems);
  }, [isOpen, activeItems]);

  const filterEntries = (entries: RankEntry[]): RankEntry[] => {
    const q = normalizeKey(filterTerm);
    if (!q) return entries;
    return entries.filter(
      (e) =>
        normalizeKey(e.label).includes(q) ||
        (e.sublabel ? normalizeKey(e.sublabel).includes(q) : false)
    );
  };

  if (!isOpen || !stats) return null;

  const handleSelectEntry = (entry: RankEntry) => {
    if (!onApplyQuickFilter || !entry.filterPatch) return;
    onApplyQuickFilter({ ...EMPTY_FIELD_FILTERS, ...entry.filterPatch });
    onClose();
  };

  const maxYearCount =
    stats.years.length > 0 ? Math.max(...stats.years.map((y) => y.count)) : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-3 sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-6xl bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col max-h-[92vh] overflow-hidden">
        {/* HEADER */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/80 dark:bg-slate-950/60">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 rounded-lg border border-emerald-200/80 dark:border-emerald-800/60 shrink-0">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 leading-tight">
                Estatísticas do Acervo
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Panorama taxonômico, geográfico, ecológico e de coletas do Herbário JAR
                {stats.yearMin !== null && stats.yearMax !== null
                  ? ` · ${stats.yearMin === stats.yearMax ? stats.yearMin : `${stats.yearMin}–${stats.yearMax}`}`
                  : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                downloadStatsCsv(
                  stats,
                  effectiveScope === 'filtered' ? 'Resultados filtrados' : 'Acervo completo'
                )
              }
              disabled={stats.totalSpecimens === 0}
              className="px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg transition-colors flex items-center gap-1.5 disabled:opacity-50"
              title="Baixar resumo completo das estatísticas em planilha CSV"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600" />
              <span className="hidden sm:inline">Exportar CSV</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar estatísticas"
              className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* CONTROLS BAR (Tabs + Scope + Limit) */}
        <div className="px-5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 bg-slate-100 dark:bg-slate-950 p-1 rounded-lg border border-slate-200 dark:border-slate-800">
            {(
              [
                { id: 'overview', label: 'Visão Geral' },
                { id: 'taxonomy', label: 'Taxonomia' },
                { id: 'geography', label: 'Geografia e Ecologia' },
                { id: 'collectors', label: 'Coletores e Tempo' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-300 shadow-2xs border border-slate-200/80 dark:border-slate-700'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {hasActiveFilters && (
              <div className="flex items-center p-0.5 bg-slate-100 dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800 text-[11px]">
                <button
                  type="button"
                  onClick={() => setScope('all')}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                    effectiveScope === 'all'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Acervo ({specimens.length})
                </button>
                <button
                  type="button"
                  onClick={() => setScope('filtered')}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                    effectiveScope === 'filtered'
                      ? 'bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-300 shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Filtrados ({filteredSpecimens.length})
                </button>
              </div>
            )}

            {activeTab !== 'overview' && (
              <>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={filterTerm}
                    onChange={(e) => setFilterTerm(e.target.value)}
                    placeholder="Filtrar nos rankings..."
                    className="pl-8 pr-2.5 py-1 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500 w-44 text-slate-800 dark:text-slate-100 placeholder:text-slate-400"
                  />
                </div>
                <select
                  value={rankLimit}
                  onChange={(e) => setRankLimit(Number(e.target.value))}
                  aria-label="Quantidade de itens nos rankings"
                  className="px-2 py-1 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                >
                  <option value={10}>Top 10</option>
                  <option value={25}>Top 25</option>
                  <option value={50}>Top 50</option>
                  <option value={-1}>Mostrar todos</option>
                </select>
              </>
            )}
          </div>
        </div>

        {/* BODY */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {stats.totalSpecimens === 0 ? (
            <div className="py-16 text-center space-y-2 text-slate-500 dark:text-slate-400">
              <AlertCircle className="w-8 h-8 mx-auto text-amber-500/80" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                Nenhum espécime disponível para gerar estatísticas
              </p>
              <p className="text-xs">
                Aguarde o carregamento da planilha ou limpe os filtros de busca atuais.
              </p>
            </div>
          ) : (
            <>
              {/* KPI CARDS (always visible on overview, compact on other tabs) */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {[
                  {
                    label: 'Espécimes',
                    value: stats.totalSpecimens.toLocaleString('pt-BR'),
                    note:
                      stats.totalDuplicates > 0
                        ? `${stats.totalWithDuplicates.toLocaleString('pt-BR')} c/ duplicatas`
                        : 'Sem duplicatas',
                    icon: <Layers className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
                  },
                  {
                    label: 'Famílias',
                    value: stats.uniqueFamilies.toLocaleString('pt-BR'),
                    note: `${formatPct(stats.identifiedFamilyCount, stats.totalSpecimens)} ident.`,
                    icon: <GitBranch className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
                  },
                  {
                    label: 'Gêneros',
                    value: stats.uniqueGenera.toLocaleString('pt-BR'),
                    note: `${formatPct(stats.identifiedGenusCount, stats.totalSpecimens)} ident.`,
                    icon: <Sprout className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
                  },
                  {
                    label: 'Espécies',
                    value: stats.uniqueSpecies.toLocaleString('pt-BR'),
                    note: `${formatPct(stats.identifiedSpeciesCount, stats.totalSpecimens)} ident.`,
                    icon: <Leaf className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
                  },
                  {
                    label: 'Locais',
                    value: stats.uniqueLocalities.toLocaleString('pt-BR'),
                    note: `${stats.uniqueCities} municípios · ${stats.uniqueStates} UFs`,
                    icon: <MapPin className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
                  },
                  {
                    label: 'Coletores',
                    value: stats.uniqueCollectors.toLocaleString('pt-BR'),
                    note: `${stats.uniqueDeterminers} determinadores`,
                    icon: <Users className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
                  },
                ].map((card) => (
                  <div
                    key={card.label}
                    className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                        {card.label}
                      </span>
                      {card.icon}
                    </div>
                    <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 leading-none">
                      {card.value}
                    </div>
                    <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                      {card.note}
                    </p>
                  </div>
                ))}
              </div>

              {/* TAB: VISÃO GERAL */}
              {activeTab === 'overview' && (
                <div className="space-y-5">
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                    <RankListCard
                      title="Famílias mais registradas"
                      subtitle="Clique em um item para filtrar"
                      icon={<GitBranch className="w-4 h-4" />}
                      entries={stats.families}
                      total={stats.totalSpecimens}
                      limit={6}
                      onSelectEntry={onApplyQuickFilter ? handleSelectEntry : undefined}
                      extraMeta={(e) => {
                        const spCount = stats.speciesPerFamily.get(e.key);
                        return spCount ? `(${spCount} spp.)` : undefined;
                      }}
                    />
                    <RankListCard
                      title="Gêneros mais registrados"
                      subtitle="Clique em um item para filtrar"
                      icon={<Sprout className="w-4 h-4" />}
                      entries={stats.genera}
                      total={stats.totalSpecimens}
                      limit={6}
                      barClass="bg-teal-500/80 dark:bg-teal-500/70"
                      onSelectEntry={onApplyQuickFilter ? handleSelectEntry : undefined}
                    />
                    <RankListCard
                      title="Espécies mais registradas"
                      subtitle="Clique em um item para filtrar"
                      icon={<Leaf className="w-4 h-4" />}
                      entries={stats.species}
                      total={stats.totalSpecimens}
                      limit={6}
                      barClass="bg-emerald-600/80 dark:bg-emerald-500/75"
                      onSelectEntry={onApplyQuickFilter ? handleSelectEntry : undefined}
                    />
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                    <RankListCard
                      title="Locais mais coletados"
                      subtitle="Município e área especificada"
                      icon={<MapPin className="w-4 h-4" />}
                      entries={stats.localities}
                      total={stats.totalSpecimens}
                      limit={6}
                      barClass="bg-sky-500/80 dark:bg-sky-500/70"
                      onSelectEntry={onApplyQuickFilter ? handleSelectEntry : undefined}
                    />
                    <RankListCard
                      title="Coletores mais ativos"
                      subtitle="Primeiro coletor informado"
                      icon={<Users className="w-4 h-4" />}
                      entries={stats.collectors}
                      total={stats.totalSpecimens}
                      limit={6}
                      barClass="bg-indigo-500/80 dark:bg-indigo-500/70"
                      onSelectEntry={onApplyQuickFilter ? handleSelectEntry : undefined}
                    />

                    {/* Qualidade e completude */}
                    <div className="bg-slate-50/70 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col">
                      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/70 flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <div>
                          <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                            Completude dos Registros
                          </h3>
                          <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                            Preenchimento taxonômico e de campo
                          </p>
                        </div>
                      </div>
                      <div className="p-4 space-y-3 flex-1">
                        <CompletenessRow
                          label="Identificados até Família"
                          count={stats.identifiedFamilyCount}
                          total={stats.totalSpecimens}
                        />
                        <CompletenessRow
                          label="Identificados até Gênero"
                          count={stats.identifiedGenusCount}
                          total={stats.totalSpecimens}
                          colorClass="bg-teal-500"
                        />
                        <CompletenessRow
                          label="Identificados até Espécie"
                          count={stats.identifiedSpeciesCount}
                          total={stats.totalSpecimens}
                          colorClass="bg-emerald-600"
                        />
                        <CompletenessRow
                          label="Com coordenadas geográficas"
                          count={stats.withCoordinatesCount}
                          total={stats.totalSpecimens}
                          colorClass="bg-sky-500"
                        />
                        <CompletenessRow
                          label="Com determinador"
                          count={stats.withDeterminerCount}
                          total={stats.totalSpecimens}
                          colorClass="bg-indigo-500"
                        />
                        <CompletenessRow
                          label="Com habitat preenchido"
                          count={stats.withHabitatCount}
                          total={stats.totalSpecimens}
                          colorClass="bg-amber-500"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Quick summary strip: identification gap + phenology */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70">
                      <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                        Sem família identificada
                      </p>
                      <p className="text-lg font-bold font-mono tabular-nums text-amber-950 dark:text-amber-100 mt-0.5">
                        {stats.unidentifiedFamilyCount}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70">
                      <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                        Somente até gênero (sp.)
                      </p>
                      <p className="text-lg font-bold font-mono tabular-nums text-amber-950 dark:text-amber-100 mt-0.5">
                        {stats.genusOnlyCount}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-rose-50/60 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/70 flex items-center justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-semibold text-rose-800 dark:text-rose-300">
                          Com flores
                        </p>
                        <p className="text-lg font-bold font-mono tabular-nums text-rose-950 dark:text-rose-100 mt-0.5">
                          {stats.withFlowersCount}
                        </p>
                      </div>
                      <Flower2 className="w-5 h-5 text-rose-500/80 shrink-0" />
                    </div>
                    <div className="p-3 rounded-xl bg-orange-50/60 dark:bg-orange-950/30 border border-orange-200 dark:border-orange-800/70 flex items-center justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-semibold text-orange-800 dark:text-orange-300">
                          Com frutos
                        </p>
                        <p className="text-lg font-bold font-mono tabular-nums text-orange-950 dark:text-orange-100 mt-0.5">
                          {stats.withFruitsCount}
                        </p>
                      </div>
                      <Sprout className="w-5 h-5 text-orange-500/80 shrink-0" />
                    </div>
                  </div>
                </div>
              )}

              {/* TAB: TAXONOMIA */}
              {activeTab === 'taxonomy' && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  <RankListCard
                    title="Famílias"
                    subtitle="Entre parênteses: espécies distintas"
                    icon={<GitBranch className="w-4 h-4" />}
                    entries={filterEntries(stats.families)}
                    total={stats.totalSpecimens}
                    limit={rankLimit}
                    onSelectEntry={onApplyQuickFilter ? handleSelectEntry : undefined}
                    extraMeta={(e) => {
                      const spCount = stats.speciesPerFamily.get(e.key);
                      return spCount ? `(${spCount} spp.)` : undefined;
                    }}
                  />
                  <RankListCard
                    title="Gêneros"
                    subtitle="Classificados por número de registros"
                    icon={<Sprout className="w-4 h-4" />}
                    entries={filterEntries(stats.genera)}
                    total={stats.totalSpecimens}
                    limit={rankLimit}
                    barClass="bg-teal-500/80 dark:bg-teal-500/70"
                    onSelectEntry={onApplyQuickFilter ? handleSelectEntry : undefined}
                  />
                  <RankListCard
                    title="Espécies"
                    subtitle="Binômios identificados"
                    icon={<Leaf className="w-4 h-4" />}
                    entries={filterEntries(stats.species)}
                    total={stats.totalSpecimens}
                    limit={rankLimit}
                    barClass="bg-emerald-600/80 dark:bg-emerald-500/75"
                    onSelectEntry={onApplyQuickFilter ? handleSelectEntry : undefined}
                  />
                </div>
              )}

              {/* TAB: GEOGRAFIA E ECOLOGIA */}
              {activeTab === 'geography' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <RankListCard
                      title="Locais específicos"
                      subtitle="Combinação de área especificada e município"
                      icon={<MapPin className="w-4 h-4" />}
                      entries={filterEntries(stats.localities)}
                      total={stats.totalSpecimens}
                      limit={rankLimit}
                      barClass="bg-sky-500/80 dark:bg-sky-500/70"
                      onSelectEntry={onApplyQuickFilter ? handleSelectEntry : undefined}
                    />
                    <RankListCard
                      title="Municípios"
                      subtitle="Distribuição por cidade e UF"
                      icon={<MapPin className="w-4 h-4" />}
                      entries={filterEntries(stats.cities)}
                      total={stats.totalSpecimens}
                      limit={rankLimit}
                      barClass="bg-blue-500/80 dark:bg-blue-500/70"
                      onSelectEntry={onApplyQuickFilter ? handleSelectEntry : undefined}
                    />
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                    <RankListCard
                      title="Estados (UF)"
                      subtitle={`${stats.uniqueCountries} ${stats.uniqueCountries === 1 ? 'país' : 'países'} no acervo`}
                      icon={<MapPin className="w-4 h-4" />}
                      entries={filterEntries(stats.states)}
                      total={stats.totalSpecimens}
                      limit={rankLimit}
                      barClass="bg-cyan-500/80 dark:bg-cyan-500/70"
                      onSelectEntry={onApplyQuickFilter ? handleSelectEntry : undefined}
                    />
                    <RankListCard
                      title="Unidades de Conservação"
                      subtitle="UCs informadas nos registros"
                      icon={<Leaf className="w-4 h-4" />}
                      entries={filterEntries(stats.ucs)}
                      total={stats.totalSpecimens}
                      limit={rankLimit}
                      barClass="bg-emerald-500/80 dark:bg-emerald-500/70"
                      onSelectEntry={onApplyQuickFilter ? handleSelectEntry : undefined}
                    />
                    <RankListCard
                      title="Habitats e Fitofisionomias"
                      subtitle={`${formatPct(stats.withHabitatCount, stats.totalSpecimens)} preenchidos`}
                      icon={<Sprout className="w-4 h-4" />}
                      entries={filterEntries(stats.habitats)}
                      total={stats.totalSpecimens}
                      limit={rankLimit}
                      barClass="bg-amber-500/80 dark:bg-amber-500/70"
                      onSelectEntry={onApplyQuickFilter ? handleSelectEntry : undefined}
                    />
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <RankListCard
                      title="Hábitos (forma de vida)"
                      subtitle={`${formatPct(stats.withHabitCount, stats.totalSpecimens)} preenchidos`}
                      icon={<Sprout className="w-4 h-4" />}
                      entries={filterEntries(stats.habits)}
                      total={stats.totalSpecimens}
                      limit={rankLimit}
                      barClass="bg-lime-600/80 dark:bg-lime-500/70"
                      onSelectEntry={onApplyQuickFilter ? handleSelectEntry : undefined}
                    />
                    <div className="bg-slate-50/70 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                      <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                        <MapPin className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                        <span>Cobertura Geográfica e Fenologia</span>
                      </h3>
                      <CompletenessRow
                        label="Registros com coordenadas"
                        count={stats.withCoordinatesCount}
                        total={stats.totalSpecimens}
                        colorClass="bg-sky-500"
                      />
                      <CompletenessRow
                        label="Registros com data de coleta"
                        count={stats.withDateCount}
                        total={stats.totalSpecimens}
                        colorClass="bg-indigo-500"
                      />
                      <CompletenessRow
                        label="Espécimes com flores"
                        count={stats.withFlowersCount}
                        total={stats.totalSpecimens}
                        colorClass="bg-rose-500"
                      />
                      <CompletenessRow
                        label="Espécimes com frutos"
                        count={stats.withFruitsCount}
                        total={stats.totalSpecimens}
                        colorClass="bg-orange-500"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* TAB: COLETORES E TEMPO */}
              {activeTab === 'collectors' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <RankListCard
                      title="Coletores mais ativos"
                      subtitle="Clique em um coletor para filtrar"
                      icon={<Users className="w-4 h-4" />}
                      entries={filterEntries(stats.collectors)}
                      total={stats.totalSpecimens}
                      limit={rankLimit}
                      barClass="bg-indigo-500/80 dark:bg-indigo-500/70"
                      onSelectEntry={onApplyQuickFilter ? handleSelectEntry : undefined}
                    />
                    <RankListCard
                      title="Determinadores"
                      subtitle={`${formatPct(stats.withDeterminerCount, stats.totalSpecimens)} com determinação`}
                      icon={<CheckCircle2 className="w-4 h-4" />}
                      entries={filterEntries(stats.determiners)}
                      total={stats.totalSpecimens}
                      limit={rankLimit}
                      barClass="bg-violet-500/80 dark:bg-violet-500/70"
                      onSelectEntry={onApplyQuickFilter ? handleSelectEntry : undefined}
                    />
                  </div>

                  {/* Coletas por ano chart */}
                  <div className="bg-slate-50/70 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/70 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Calendar className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        <div>
                          <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                            Coletas por Ano
                          </h3>
                          <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                            Clique em um ano para filtrar os registros desse período
                          </p>
                        </div>
                      </div>
                      <span className="text-[10.5px] font-mono font-semibold text-slate-500 dark:text-slate-400">
                        {stats.years.length} {stats.years.length === 1 ? 'ano' : 'anos'}
                      </span>
                    </div>

                    {stats.years.length === 0 ? (
                      <p className="text-[11px] text-slate-400 text-center py-8">
                        Nenhum ano de coleta informado nos registros.
                      </p>
                    ) : (
                      <div className="p-4 overflow-x-auto">
                        <div className="flex items-end gap-1.5 min-w-fit h-44 pt-5">
                          {stats.years.map((y) => {
                            const heightPct = maxYearCount > 0 ? Math.max(4, (y.count / maxYearCount) * 100) : 4;
                            return (
                              <button
                                key={y.key}
                                type="button"
                                onClick={() => onApplyQuickFilter && handleSelectEntry(y)}
                                title={`${y.label}: ${y.count} espécimes (${formatPct(y.count, stats.totalSpecimens)}) — Clique para filtrar`}
                                className="flex flex-col items-center justify-end gap-1 h-full w-9 sm:w-10 shrink-0 group"
                              >
                                <span className="text-[9.5px] font-mono font-semibold text-slate-500 dark:text-slate-400 group-hover:text-emerald-600 dark:group-hover:text-emerald-400">
                                  {y.count}
                                </span>
                                <div className="w-full flex-1 flex items-end">
                                  <div
                                    className="w-full bg-emerald-500/80 dark:bg-emerald-500/70 group-hover:bg-emerald-600 dark:group-hover:bg-emerald-400 rounded-t transition-all"
                                    style={{ height: `${heightPct}%` }}
                                  />
                                </div>
                                <span className="text-[10px] font-mono text-slate-600 dark:text-slate-400 group-hover:font-bold group-hover:text-slate-900 dark:group-hover:text-slate-100">
                                  {y.label}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* FOOTER */}
        <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 flex items-center justify-between gap-3 text-[11px] text-slate-500 dark:text-slate-400">
          <span>
            {onApplyQuickFilter
              ? 'Dica: clique em qualquer item dos rankings para filtrar automaticamente a lista principal.'
              : 'Resumo calculado com base nos registros carregados.'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg transition-colors"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
