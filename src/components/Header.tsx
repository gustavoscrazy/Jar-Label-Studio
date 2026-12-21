import React from 'react';
import { Printer, BarChart3, Sun, Moon, HelpCircle, ListChecks } from 'lucide-react';

interface HeaderProps {
  onOpenImportSpreadsheet: () => void;
  onOpenStats: () => void;
  onOpenExternalDb: () => void;
  onOpenPrintQueueEditor: () => void;
  onOpenPrintPreview: () => void;
  onOpenStandards: () => void;
  isDarkMode?: boolean;
  themeMode?: 'system' | 'light' | 'dark';
  onToggleTheme?: () => void;
  queuedSpecimensCount?: number;
  queuedLabelsCount?: number;
}

export const Header: React.FC<HeaderProps> = ({
  onOpenStats,
  onOpenPrintQueueEditor,
  onOpenPrintPreview,
  onOpenStandards,
  isDarkMode = false,
  themeMode = 'system',
  onToggleTheme,
  queuedSpecimensCount = 0,
  queuedLabelsCount = 0,
}) => {
  return (
    <header className="sticky top-0 z-40 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 transition-colors">
      <div className="max-w-[1680px] mx-auto flex items-center justify-between gap-4 px-4 sm:px-6 py-3.5">
        
        {/* Zone 1: Herbário José Ângelo Rizzo Logo & Brand */}
        <a
          href="#"
          className="whitespace-nowrap shrink-0 flex items-center gap-2.5 group"
        >
          <img
            src="/assets/aistudio/logo_5dd7f3b5.jpg"
            alt="Logo do Herbário José Ângelo Rizzo"
            className="h-10 w-auto object-contain rounded-xs"
          />
          <div className="flex flex-col">
            <span className="leading-tight text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100 group-hover:text-emerald-700 dark:group-hover:text-emerald-400 transition-colors">
              Gerenciador de Etiquetas JAR
            </span>
          </div>
        </a>

        {/* Action buttons */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenStandards}
            className="px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 hover:text-emerald-700 dark:hover:text-emerald-400 rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 border border-slate-300 dark:border-slate-700"
            title="Abrir tutorial completo de como usar todas as funções do programa"
          >
            <HelpCircle className="w-3.5 h-3.5 text-emerald-600" />
            <span>Ajuda</span>
          </button>

          {onToggleTheme && (
            <button
              type="button"
              onClick={onToggleTheme}
              className="px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 border border-slate-300 dark:border-slate-700"
              title={
                themeMode === 'system'
                  ? `Tema atual: Padrão do Sistema (${isDarkMode ? 'Escuro' : 'Claro'}) — Clique para alternar para modo ${isDarkMode ? 'claro' : 'escuro'}`
                  : `Alternar para modo ${isDarkMode ? 'claro' : 'escuro'}`
              }
              aria-label="Alternar entre modo claro e escuro"
            >
              {isDarkMode ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                  <span className="hidden sm:inline">Modo Claro</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-slate-600" />
                  <span className="hidden sm:inline">Modo Escuro</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onOpenStats}
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 hover:text-emerald-700 dark:hover:text-emerald-400 rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 border border-slate-300 dark:border-slate-700"
            title="Visualizar estatísticas completas do acervo (famílias, gêneros, espécies, locais e coletores)"
          >
            <BarChart3 className="w-3.5 h-3.5 text-emerald-600" />
            <span>Ver Estatísticas</span>
          </button>

          <button
            type="button"
            onClick={onOpenPrintQueueEditor}
            className="px-3.5 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 border border-emerald-300 dark:border-emerald-800"
            title="Adicionar, remover, reordenar e ajustar duplicatas na Fila de Impressão"
          >
            <ListChecks className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>
              Editar Fila de Impressão
              {queuedSpecimensCount > 0 ? ` (${queuedSpecimensCount})` : ''}
            </span>
          </button>

          <button
            onClick={onOpenPrintPreview}
            className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 shadow-xs"
            title="Imprimir ou exportar em PDF os espécimes adicionados à Fila de Impressão"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>
              Imprimir / Exportar PDF
              {queuedLabelsCount > 0 ? ` (${queuedLabelsCount})` : ''}
            </span>
          </button>
        </div>

      </div>
    </header>
  );
};
