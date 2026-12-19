import React, { useState, useMemo } from 'react';
import {
  X,
  Plus,
  Minus,
  Trash2,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  Printer,
  ListChecks,
} from 'lucide-react';
import { Specimen } from '../types/botanical';
import {
  formatCollectorName,
  getDuplicateCount,
} from '../utils/botanicalFormatter';
import { extractDigitsAsNumber } from '../utils/tomboFilter';

interface PrintQueueEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  specimens: Specimen[];
  printQueueIds: string[];
  onSetPrintQueueIds: React.Dispatch<React.SetStateAction<string[]>>;
  onUpdateDuplicateCount: (specimenId: string, newCount: number) => void;
  onSelectSpecimen: (specimenId: string) => void;
  onOpenPrintPreview: () => void;
}

const PAGE_SIZE = 100;

export const PrintQueueEditorModal: React.FC<PrintQueueEditorModalProps> = ({
  isOpen,
  onClose,
  specimens,
  printQueueIds,
  onSetPrintQueueIds,
  onUpdateDuplicateCount,
  onSelectSpecimen,
  onOpenPrintPreview,
}) => {
  const [visibleQueueCount, setVisibleQueueCount] = useState(PAGE_SIZE);

  const specimensById = useMemo(() => {
    const map = new Map<string, Specimen>();
    for (const s of specimens) {
      map.set(s.id, s);
    }
    return map;
  }, [specimens]);

  const queuedSpecimens = useMemo(() => {
    const list: Specimen[] = [];
    for (const id of printQueueIds) {
      const spec = specimensById.get(id);
      if (spec) list.push(spec);
    }
    return list;
  }, [printQueueIds, specimensById]);

  const totalLabels = useMemo(() => {
    let total = 0;
    for (const s of queuedSpecimens) {
      total += 1 + getDuplicateCount(s);
    }
    return total;
  }, [queuedSpecimens]);

  if (!isOpen) return null;

  const handleToggleItem = (id: string) => {
    onSetPrintQueueIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleMoveItem = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= printQueueIds.length) return;
    onSetPrintQueueIds((prev) => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[targetIndex];
      next[targetIndex] = temp;
      return next;
    });
  };

  const handleSortQueue = (mode: 'tombo' | 'familia') => {
    onSetPrintQueueIds((prev) => {
      const compareTombo = (a: Specimen, b: Specimen) => {
        const rawA = String(a.TOMBO || a.catalogNumber || '').trim();
        const rawB = String(b.TOMBO || b.catalogNumber || '').trim();
        const numA = extractDigitsAsNumber(rawA);
        const numB = extractDigitsAsNumber(rawB);
        if (numA !== null && numB !== null && numA !== numB) {
          return numA - numB;
        }
        return rawA.localeCompare(rawB, 'pt-BR', { numeric: true, sensitivity: 'base' });
      };

      return [...prev].sort((idA, idB) => {
        const a = specimensById.get(idA);
        const b = specimensById.get(idB);
        if (!a || !b) return 0;
        if (mode === 'familia') {
          const famA = String(a.FAMÍLIA || a.family || '').trim();
          const famB = String(b.FAMÍLIA || b.family || '').trim();
          const cmp = famA.localeCompare(famB, 'pt-BR', { sensitivity: 'base' });
          if (cmp !== 0) return cmp;
        }
        return compareTombo(a, b);
      });
    });
  };

  const renderSpecimenSummary = (specimen: Specimen) => {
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

    return (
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
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
            {collectorLine || 'Coletor não informado'}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col max-h-[90vh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* HEADER */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 rounded-lg">
              <ListChecks className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Editar Fila de Impressão
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Remova espécies, reordene a impressão e ajuste a quantidade de duplicatas de cada etiqueta
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-md transition-colors"
            aria-label="Fechar editor da fila de impressão"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* BODY: QUEUED ITEMS MANAGEMENT */}
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <div className="flex flex-col flex-1 min-h-0">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300 flex items-center gap-2">
                  <span>Na Fila de Impressão</span>
                  <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                    {queuedSpecimens.length} {queuedSpecimens.length === 1 ? 'espécie' : 'espécies'} · {totalLabels} {totalLabels === 1 ? 'etiq.' : 'etiqs.'}
                  </span>
                </h3>

                {queuedSpecimens.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onSetPrintQueueIds([])}
                    className="px-2 py-1 text-[11px] font-medium text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-950/70 border border-rose-200 dark:border-rose-800/80 rounded-md transition-colors flex items-center gap-1"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Limpar Fila</span>
                  </button>
                )}
              </div>

              {queuedSpecimens.length > 1 && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1 mr-1">
                    <ArrowUpDown className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                    <span>Ordenar fila:</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => handleSortQueue('tombo')}
                    className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 text-slate-700 dark:text-slate-200 hover:text-emerald-700 dark:hover:text-emerald-300 border border-slate-200 dark:border-slate-700 font-medium transition-colors"
                  >
                    Por Tombo
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSortQueue('familia')}
                    className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 text-slate-700 dark:text-slate-200 hover:text-emerald-700 dark:hover:text-emerald-300 border border-slate-200 dark:border-slate-700 font-medium transition-colors"
                  >
                    Por Família
                  </button>
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
              {queuedSpecimens.slice(0, visibleQueueCount).map((spec, index) => {
                const dupCount = getDuplicateCount(spec);
                const totalForSpec = 1 + dupCount;

                return (
                  <div
                    key={spec.id}
                    className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-xs space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectSpecimen(spec.id);
                        }}
                        className="flex items-start gap-2 flex-1 min-w-0 text-left group"
                        title="Selecionar este espécime no editor"
                      >
                        <span className="text-[10px] font-mono font-bold text-slate-400 pt-0.5 shrink-0">
                          #{index + 1}
                        </span>
                        {renderSpecimenSummary(spec)}
                      </button>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleMoveItem(index, -1)}
                          disabled={index === 0}
                          className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-30 rounded transition-colors"
                          title="Mover para cima"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveItem(index, 1)}
                          disabled={index === queuedSpecimens.length - 1}
                          className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-30 rounded transition-colors"
                          title="Mover para baixo"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleItem(spec.id)}
                          className="p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded transition-colors"
                          title="Remover da fila"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Duplicates & total labels editor */}
                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/70 dark:border-slate-800/80 text-[11px]">
                      <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
                        <span>Duplicatas:</span>
                        <div className="inline-flex items-center border border-slate-300 dark:border-slate-700 rounded-md overflow-hidden bg-white dark:bg-slate-900">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateDuplicateCount(spec.id, Math.max(0, dupCount - 1))
                            }
                            disabled={dupCount === 0}
                            className="px-1.5 py-0.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                            title="Diminuir duplicatas"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <input
                            type="number"
                            min={0}
                            max={99}
                            value={dupCount}
                            onChange={(e) => {
                              const parsed = parseInt(e.target.value, 10);
                              onUpdateDuplicateCount(
                                spec.id,
                                Number.isNaN(parsed) ? 0 : Math.max(0, Math.min(99, parsed))
                              );
                            }}
                            aria-label={`Quantidade de duplicatas de ${spec.TOMBO || spec.catalogNumber}`}
                            className="w-10 text-center font-mono font-semibold text-slate-900 dark:text-slate-100 bg-transparent focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateDuplicateCount(spec.id, Math.min(99, dupCount + 1))
                            }
                            className="px-1.5 py-0.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                            title="Aumentar duplicatas"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                        {dupCount > 0
                          ? `1 + ${dupCount} dup. = ${totalForSpec} etiquetas`
                          : '1 etiqueta'}
                      </span>
                    </div>
                  </div>
                );
              })}

              {queuedSpecimens.length > visibleQueueCount && (
                <button
                  type="button"
                  onClick={() => setVisibleQueueCount((prev) => prev + PAGE_SIZE)}
                  className="w-full py-2 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-950/80 border border-emerald-200 dark:border-emerald-800 rounded-md transition-colors"
                >
                  Mostrar mais na fila ({visibleQueueCount} de {queuedSpecimens.length})
                </button>
              )}

              {queuedSpecimens.length === 0 && (
                <div className="p-10 text-center text-xs text-slate-400 space-y-1.5">
                  <p className="font-medium text-slate-500 dark:text-slate-400">
                    A fila de impressão está vazia.
                  </p>
                  <p>
                    Selecione um espécime na tela principal e clique em "Adicionar à Fila" para incluir etiquetas aqui.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* FOOTER */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-600 dark:text-slate-400 font-mono">
            Total na fila:{' '}
            <strong className="text-slate-900 dark:text-slate-100">
              {queuedSpecimens.length}
            </strong>{' '}
            {queuedSpecimens.length === 1 ? 'espécie' : 'espécies'} ·{' '}
            <strong className="text-emerald-700 dark:text-emerald-400">
              {totalLabels}
            </strong>{' '}
            {totalLabels === 1 ? 'etiqueta' : 'etiquetas'}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-lg transition-colors"
            >
              Concluir Edição
            </button>

            <button
              type="button"
              disabled={queuedSpecimens.length === 0}
              onClick={() => {
                onClose();
                onOpenPrintPreview();
              }}
              className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors flex items-center gap-1.5 shadow-xs"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Imprimir / Exportar PDF ({totalLabels})</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
