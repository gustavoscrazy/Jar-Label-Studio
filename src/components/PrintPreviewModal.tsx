import React, { useState } from 'react';
import {
  Printer,
  Download,
  X,
  Plus,
} from 'lucide-react';
import { Specimen, LabelConfig } from '../types/botanical';
import { BotanicalLabel } from './BotanicalLabel';
import { exportSpecimensToPdfSheet } from '../utils/pdfGenerator';
import { expandSpecimensWithDuplicates } from '../utils/botanicalFormatter';

interface PrintPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  specimens: Specimen[];
  queuedSpecimens?: Specimen[];
  selectedSpecimens?: Specimen[];
  currentSpecimen: Specimen | null;
  config: LabelConfig;
  onChangeConfig: (newConfig: LabelConfig) => void;
  initialScope?: 'current' | 'all' | 'selected' | 'queue';
  onTogglePrintQueue?: (id: string) => void;
  isCurrentInQueue?: boolean;
}

export const PrintPreviewModal: React.FC<PrintPreviewModalProps> = ({
  isOpen,
  onClose,
  queuedSpecimens = [],
  currentSpecimen,
  config,
  onTogglePrintQueue,
}) => {
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  if (!isOpen) return null;

  // O menu de impressão exibe e imprime exclusivamente o que está na fila de impressão
  const targetSpecimens = expandSpecimensWithDuplicates(queuedSpecimens, true);

  const handleSavePdf = async () => {
    if (targetSpecimens.length === 0) return;
    setIsExportingPdf(true);
    try {
      await exportSpecimensToPdfSheet(targetSpecimens, config, false);
    } catch (e) {
      console.error('Erro ao salvar PDF:', e);
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleDirectPrint = () => {
    if (targetSpecimens.length === 0) return;
    window.print();
  };

  const templateDescriptions: Record<string, string> = {
    standard_100x80: '10,0 cm (largura) × 8,0 cm (altura)',
    standard_120x100: '12,0 cm (largura) × 10,0 cm (altura)',
    standard_100x120: '10,0 cm (largura) × 12,0 cm (altura)',
    standard_105x75: '10,5 cm (largura) × 7,5 cm (altura)',
    large_140x100: '14,0 cm (largura) × 10,0 cm (altura)',
    compact_90x60: '9,0 cm (largura) × 6,0 cm (altura)',
  };
  const currentTemplateDesc =
    templateDescriptions[config.template] || '10,0 cm (largura) × 8,0 cm (altura)';

  // Match exact A4 Portrait (210 x 297 mm) sheet layout and centering from pdfGenerator.ts
  const sheetLayout = (() => {
    switch (config.template) {
      case 'standard_120x100':
        return { labelW: 120, cols: 1, rows: 2 };
      case 'standard_100x120':
        return { labelW: 100, cols: 2, rows: 2 };
      case 'standard_105x75':
        return { labelW: 98, cols: 2, rows: 4 };
      case 'large_140x100':
        return { labelW: 140, cols: 1, rows: 2 };
      case 'compact_90x60':
        return { labelW: 90, cols: 2, rows: 4 };
      default:
        return { labelW: 100, cols: 2, rows: 3 };
    }
  })();

  const pageWidthMm = 210;
  const labelsPerSheet = sheetLayout.cols * sheetLayout.rows;
  const pages: Specimen[][] = [];
  for (let i = 0; i < targetSpecimens.length; i += labelsPerSheet) {
    pages.push(targetSpecimens.slice(i, i + labelsPerSheet));
  }

  return (
    <div className="print-modal-root fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
      <div className="print-modal-dialog w-full max-w-5xl bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col max-h-[92vh] overflow-hidden">

        {/* HEADER */}
        <div className="no-print p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 rounded-lg">
              <Printer className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Impressão e Exportação da Fila de Impressão
              </h2>
              <p className="text-xs text-slate-500">
                Imprime exclusivamente os espécimes adicionados à Fila de Impressão (incluindo duplicatas)
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-md transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* WORKSPACE */}
        <div className="print-modal-body flex-1 flex flex-col overflow-hidden">
          {/* LIVE PRINT PREVIEW */}
          <div className="print-preview-scroll flex-1 p-6 overflow-y-auto bg-slate-200 dark:bg-slate-950 flex flex-col items-center space-y-4">
            <div className="no-print w-full max-w-4xl flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 font-mono">
              <span>
                Visualização da Folha de Impressão A4 ({targetSpecimens.length} {targetSpecimens.length === 1 ? 'etiqueta' : 'etiquetas'} em {pages.length} {pages.length === 1 ? 'página' : 'páginas'} · 600 DPI)
              </span>
            </div>

            {targetSpecimens.length === 0 ? (
              <div className="no-print w-full max-w-lg my-auto bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-8 text-center space-y-3 shadow-sm">
                <Printer className="w-8 h-8 text-slate-400 mx-auto" />
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  A Fila de Impressão está vazia
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  O menu de impressão utiliza exclusivamente os espécimes adicionados à Fila de Impressão. Adicione a etiqueta selecionada abaixo ou use o botão "Adicionar todas da busca à fila" na tela principal.
                </p>
                {currentSpecimen && onTogglePrintQueue && (
                  <button
                    type="button"
                    onClick={() => onTogglePrintQueue(currentSpecimen.id)}
                    className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg transition-colors shadow-xs"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Adicionar Etiqueta à Fila de Impressão</span>
                  </button>
                )}
              </div>
            ) : (
              /* Simulated A4 Portrait Sheets (centered horizontally and vertically just like the PDF) */
              pages.map((pageSpecimens, pageIdx) => {
                const pageCols = Math.min(sheetLayout.cols, pageSpecimens.length);
                const gridWidthMm = pageCols * sheetLayout.labelW + (pageCols - 1) * 0.5;
                const gridWidthPercent = Math.min(96, (gridWidthMm / pageWidthMm) * 100);

                return (
                  <div
                    key={`sheet-${pageIdx}`}
                    className="w-full max-w-2xl aspect-[210/297] bg-white shadow-xl p-3 border border-slate-300 print-page flex flex-col"
                  >
                    <div className="no-print flex items-center justify-between text-[10px] font-mono text-slate-400 border-b border-slate-100 pb-1.5 shrink-0">
                      <span>Folha A4 Retrato #{pageIdx + 1} de {pages.length}</span>
                      <span>Formato Etiqueta: {currentTemplateDesc}</span>
                    </div>
                    <div className="flex-1 flex items-center justify-center">
                      <div
                        data-cols={pageCols}
                        className={`print-page-grid grid gap-[2px] ${
                          pageCols === 1 ? 'grid-cols-1' : 'grid-cols-2'
                        }`}
                        style={{ width: `${gridWidthPercent.toFixed(2)}%` }}
                      >
                        {pageSpecimens.map((specimen, idx) => (
                          <div
                            key={`${specimen.id}-page-${pageIdx}-copy-${idx}`}
                            className="print-label-item flex items-center justify-center"
                          >
                            <BotanicalLabel
                              specimen={specimen}
                              config={config}
                              fitContainer
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* FOOTER ACTIONS */}
        <div className="no-print p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-between">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-md transition-colors"
          >
            Fechar
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDirectPrint}
              disabled={targetSpecimens.length === 0}
              className="px-4 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed shadow-2xs"
            >
              <Printer className="w-4 h-4 text-emerald-600" />
              <span>Imprimir direto</span>
            </button>

            <button
              type="button"
              onClick={handleSavePdf}
              disabled={isExportingPdf || targetSpecimens.length === 0}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-md shadow-xs transition-colors flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Download className="w-4 h-4" />
              <span>{isExportingPdf ? 'Salvando PDF...' : 'Salvar PDF'}</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
