import React, { useState, useMemo, useEffect } from 'react';
import { HelpCircle, Search, X, SlidersHorizontal } from 'lucide-react';

export interface BotanicalFieldFilters {
  family: string;
  genus: string;
  species: string;
  collector: string;
  area: string;
  city: string;
  state: string;
  habitat: string;
  habit: string;
  uc: string;
  identifiedBy: string;
  year: string;
}

export const EMPTY_FIELD_FILTERS: BotanicalFieldFilters = {
  family: '',
  genus: '',
  species: '',
  collector: '',
  area: '',
  city: '',
  state: '',
  habitat: '',
  habit: '',
  uc: '',
  identifiedBy: '',
  year: '',
};

interface SearchToolbarProps {
  appliedSearchFilter: string;
  appliedFieldFilters: BotanicalFieldFilters;
  onApplySearch: (search: string, fields: BotanicalFieldFilters) => void;
  onClearAll: () => void;
  clearSignal: number;
}

export const SearchToolbar: React.FC<SearchToolbarProps> = React.memo(
  ({
    appliedSearchFilter,
    appliedFieldFilters,
    onApplySearch,
    onClearAll,
    clearSignal,
  }) => {
    const [searchFilter, setSearchFilter] = useState(appliedSearchFilter);
    const [fieldFilters, setFieldFilters] = useState<BotanicalFieldFilters>(appliedFieldFilters);
    const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

    // Sync local draft state if parent triggers a full clear
    useEffect(() => {
      setSearchFilter(appliedSearchFilter);
      setFieldFilters(appliedFieldFilters);
    }, [clearSignal, appliedSearchFilter, appliedFieldFilters]);

    const activeFieldFilterCount = useMemo(() => {
      return Object.values(fieldFilters).filter((v) => v.trim().length > 0).length;
    }, [fieldFilters]);

    const hasUnappliedSearchChanges = useMemo(() => {
      if (searchFilter.trim() !== appliedSearchFilter.trim()) return true;
      return (Object.keys(EMPTY_FIELD_FILTERS) as Array<keyof BotanicalFieldFilters>).some(
        (k) => fieldFilters[k].trim() !== appliedFieldFilters[k].trim()
      );
    }, [searchFilter, appliedSearchFilter, fieldFilters, appliedFieldFilters]);

    const handleExecuteSearch = () => {
      onApplySearch(searchFilter, { ...fieldFilters });
    };

    const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleExecuteSearch();
      }
    };

    return (
      <>
        <div className="flex items-center gap-2 mb-2.5 w-full">
          {/* Botão de interrogação na frente do campo de busca que lista todos os filtros aceitos ao passar o mouse */}
          <div className="relative group shrink-0">
            <button
              type="button"
              aria-label="Filtros aceitos no campo de busca"
              className="p-2 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 text-slate-600 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-emerald-400 border border-slate-200 dark:border-slate-700 transition-colors flex items-center justify-center"
            >
              <HelpCircle className="w-4 h-4" />
            </button>

            {/* Tooltip / Popover ao passar o mouse listando todos os filtros aceitos */}
            <div className="invisible opacity-0 group-hover:visible group-hover:opacity-100 focus-within:visible focus-within:opacity-100 transition-all duration-150 absolute left-0 top-full mt-2 z-50 w-80 sm:w-96 p-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl text-xs text-slate-700 dark:text-slate-200 pointer-events-none group-hover:pointer-events-auto">
              <div className="font-bold text-slate-900 dark:text-slate-100 mb-1.5 pb-1.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <span>Filtros Aceitos na Busca</span>
                <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400">
                  Separe múltiplos por ;
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-2">
                Digite diretamente o termo ou use{' '}
                <code className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                  campo:valor
                </code>
                :
              </p>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
                <div>
                  <strong className="text-slate-900 dark:text-slate-100">Nº de Tombo:</strong>{' '}
                  <code className="font-mono text-emerald-700 dark:text-emerald-400">048291</code>,{' '}
                  <code className="font-mono">tombo:</code>
                </div>
                <div>
                  <strong className="text-slate-900 dark:text-slate-100">Intervalo Tombo:</strong>{' '}
                  <code className="font-mono text-emerald-700 dark:text-emerald-400">
                    048291-048294
                  </code>
                </div>
                <div>
                  <strong className="text-slate-900 dark:text-slate-100">Família:</strong>{' '}
                  <code className="font-mono text-emerald-700 dark:text-emerald-400">
                    familia:Fabaceae
                  </code>
                </div>
                <div>
                  <strong className="text-slate-900 dark:text-slate-100">Gênero:</strong>{' '}
                  <code className="font-mono text-emerald-700 dark:text-emerald-400">
                    genero:Handroanthus
                  </code>
                </div>
                <div>
                  <strong className="text-slate-900 dark:text-slate-100">Espécie / Táxon:</strong>{' '}
                  <code className="font-mono text-emerald-700 dark:text-emerald-400">
                    especie:alba
                  </code>
                </div>
                <div>
                  <strong className="text-slate-900 dark:text-slate-100">Autor:</strong>{' '}
                  <code className="font-mono text-emerald-700 dark:text-emerald-400">
                    autor:Mart.
                  </code>
                </div>
                <div>
                  <strong className="text-slate-900 dark:text-slate-100">Coletor:</strong>{' '}
                  <code className="font-mono text-emerald-700 dark:text-emerald-400">
                    coletor:Rizzo
                  </code>
                </div>
                <div>
                  <strong className="text-slate-900 dark:text-slate-100">Nº de Coleta:</strong>{' '}
                  <code className="font-mono text-emerald-700 dark:text-emerald-400">
                    coleta:1420
                  </code>
                </div>
                <div>
                  <strong className="text-slate-900 dark:text-slate-100">Determinador:</strong>{' '}
                  <code className="font-mono text-emerald-700 dark:text-emerald-400">
                    det:Queiroz
                  </code>
                </div>
                <div>
                  <strong className="text-slate-900 dark:text-slate-100">Área / Local:</strong>{' '}
                  <code className="font-mono text-emerald-700 dark:text-emerald-400">
                    area:Serra
                  </code>
                </div>
                <div>
                  <strong className="text-slate-900 dark:text-slate-100">Cidade:</strong>{' '}
                  <code className="font-mono text-emerald-700 dark:text-emerald-400">
                    cidade:Quirinópolis
                  </code>
                </div>
                <div>
                  <strong className="text-slate-900 dark:text-slate-100">Estado / UF:</strong>{' '}
                  <code className="font-mono text-emerald-700 dark:text-emerald-400">
                    estado:Goiás
                  </code>
                </div>
                <div>
                  <strong className="text-slate-900 dark:text-slate-100">País:</strong>{' '}
                  <code className="font-mono text-emerald-700 dark:text-emerald-400">
                    pais:Brasil
                  </code>
                </div>
                <div>
                  <strong className="text-slate-900 dark:text-slate-100">Unid. Conserv. (UC):</strong>{' '}
                  <code className="font-mono text-emerald-700 dark:text-emerald-400">uc:Sim</code>
                </div>
                <div>
                  <strong className="text-slate-900 dark:text-slate-100">Habitat:</strong>{' '}
                  <code className="font-mono text-emerald-700 dark:text-emerald-400">
                    habitat:Cerrado
                  </code>
                </div>
                <div>
                  <strong className="text-slate-900 dark:text-slate-100">Hábito / Porte:</strong>{' '}
                  <code className="font-mono text-emerald-700 dark:text-emerald-400">
                    habito:Árvore
                  </code>
                </div>
                <div>
                  <strong className="text-slate-900 dark:text-slate-100">Fenologia:</strong>{' '}
                  <code className="font-mono text-emerald-700 dark:text-emerald-400">
                    fenologia:Flores
                  </code>
                </div>
                <div>
                  <strong className="text-slate-900 dark:text-slate-100">Ano / Data:</strong>{' '}
                  <code className="font-mono text-emerald-700 dark:text-emerald-400">
                    ano:2023
                  </code>
                </div>
                <div>
                  <strong className="text-slate-900 dark:text-slate-100">Projeto:</strong>{' '}
                  <code className="font-mono text-emerald-700 dark:text-emerald-400">
                    projeto:Flora
                  </code>
                </div>
                <div>
                  <strong className="text-slate-900 dark:text-slate-100">Notas / Obs:</strong>{' '}
                  <code className="font-mono text-emerald-700 dark:text-emerald-400">
                    notas:látex
                  </code>
                </div>
              </div>
            </div>
          </div>

          {/* Campo de busca amplo (isolado para digitação instantânea sem travamentos) */}
          <div className="relative flex-1 flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder="Buscar por nº de tombo, intervalo (ex: 048291-048294), família, gênero, espécie, coletor, área, cidade, estado... (Pressione Enter ou clique em Buscar)"
                className="w-full pl-9 pr-8 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
              {(searchFilter.trim().length > 0 || appliedSearchFilter.trim().length > 0) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchFilter('');
                    onApplySearch('', fieldFilters);
                  }}
                  className="absolute right-2.5 top-2 p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded transition-colors"
                  title="Limpar texto da busca"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Botão Buscar explícito */}
            <button
              type="button"
              onClick={handleExecuteSearch}
              className={`px-3.5 py-2 text-xs font-semibold rounded-md border transition-colors flex items-center gap-1.5 shrink-0 ${
                hasUnappliedSearchChanges
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600 shadow-xs'
                  : 'bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/70 dark:hover:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
              }`}
              title="Executar busca (ou pressione Enter no campo de busca)"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Buscar</span>
            </button>
          </div>

          {/* Botão para abrir painel de filtros específicos por campo */}
          <button
            type="button"
            onClick={() => setShowAdvancedFilters((prev) => !prev)}
            className={`px-3 py-2 text-xs font-medium rounded-md border transition-colors flex items-center gap-1.5 shrink-0 ${
              showAdvancedFilters || activeFieldFilterCount > 0
                ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-800 dark:text-emerald-300'
                : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            title="Abrir filtros por Família, Gênero, Espécie, Coletor, Área, Cidade, Estado, Habitat, Hábito, UC, Determinador e Ano"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Filtros</span>
            {activeFieldFilterCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold bg-emerald-600 text-white">
                {activeFieldFilterCount}
              </span>
            )}
          </button>
        </div>

        {/* Painel de Filtros Específicos */}
        {showAdvancedFilters && (
          <div className="mb-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                Filtros por Campo Botânico e Geográfico (Pressione Enter ou clique em Aplicar Busca)
              </span>
              <div className="flex items-center gap-2">
                {activeFieldFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setFieldFilters(EMPTY_FIELD_FILTERS);
                      onApplySearch(searchFilter, EMPTY_FIELD_FILTERS);
                    }}
                    className="text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:underline"
                  >
                    Limpar campos ({activeFieldFilterCount})
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleExecuteSearch}
                  className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold rounded flex items-center gap-1 transition-colors"
                >
                  <Search className="w-3 h-3" />
                  <span>Aplicar Busca</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div>
                <label className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                  Família
                </label>
                <input
                  type="text"
                  value={fieldFilters.family}
                  onChange={(e) => setFieldFilters((p) => ({ ...p, family: e.target.value }))}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Ex: Fabaceae"
                  className="w-full px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                  Gênero
                </label>
                <input
                  type="text"
                  value={fieldFilters.genus}
                  onChange={(e) => setFieldFilters((p) => ({ ...p, genus: e.target.value }))}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Ex: Handroanthus"
                  className="w-full px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                  Espécie
                </label>
                <input
                  type="text"
                  value={fieldFilters.species}
                  onChange={(e) => setFieldFilters((p) => ({ ...p, species: e.target.value }))}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Ex: serratifolius"
                  className="w-full px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                  Coletor
                </label>
                <input
                  type="text"
                  value={fieldFilters.collector}
                  onChange={(e) => setFieldFilters((p) => ({ ...p, collector: e.target.value }))}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Ex: Rizzo"
                  className="w-full px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                  Área / Localidade
                </label>
                <input
                  type="text"
                  value={fieldFilters.area}
                  onChange={(e) => setFieldFilters((p) => ({ ...p, area: e.target.value }))}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Ex: Serra Dourada"
                  className="w-full px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                  Cidade
                </label>
                <input
                  type="text"
                  value={fieldFilters.city}
                  onChange={(e) => setFieldFilters((p) => ({ ...p, city: e.target.value }))}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Ex: Quirinópolis"
                  className="w-full px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                  Estado
                </label>
                <input
                  type="text"
                  value={fieldFilters.state}
                  onChange={(e) => setFieldFilters((p) => ({ ...p, state: e.target.value }))}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Ex: Goiás"
                  className="w-full px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                  Habitat
                </label>
                <input
                  type="text"
                  value={fieldFilters.habitat}
                  onChange={(e) => setFieldFilters((p) => ({ ...p, habitat: e.target.value }))}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Ex: Cerrado"
                  className="w-full px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                  Hábito
                </label>
                <input
                  type="text"
                  value={fieldFilters.habit}
                  onChange={(e) => setFieldFilters((p) => ({ ...p, habit: e.target.value }))}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Ex: Árvore, Arbusto"
                  className="w-full px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                  Unid. Conservação (UC)
                </label>
                <input
                  type="text"
                  value={fieldFilters.uc}
                  onChange={(e) => setFieldFilters((p) => ({ ...p, uc: e.target.value }))}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Ex: Sim, Não, Parque"
                  className="w-full px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                  Determinador
                </label>
                <input
                  type="text"
                  value={fieldFilters.identifiedBy}
                  onChange={(e) => setFieldFilters((p) => ({ ...p, identifiedBy: e.target.value }))}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Ex: Queiroz"
                  className="w-full px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                  Ano de Coleta
                </label>
                <input
                  type="text"
                  value={fieldFilters.year}
                  onChange={(e) => setFieldFilters((p) => ({ ...p, year: e.target.value }))}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Ex: 2023"
                  className="w-full px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>
            </div>
          </div>
        )}
      </>
    );
  }
);
