import React from 'react';
import {
  X,
  HelpCircle,
  FileSpreadsheet,
  Search,
  Printer,
  Edit3,
  RefreshCw,
  Maximize2,
  Sun,
  CheckCircle2,
} from 'lucide-react';

interface StandardsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const StandardsModal: React.FC<StandardsModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-4xl bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col max-h-[88vh] overflow-hidden">
        
        {/* HEADER */}
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 rounded-lg">
              <HelpCircle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Central de Ajuda e Tutorial Completo — Herbário José Ângelo Rizzo (JAR)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Guia passo a passo de todas as ferramentas de importação, filtragem, validação, edição e impressão de etiquetas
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

        {/* CONTENT */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
          
          {/* 1. IMPORTAR PLANILHA */}
          <div className="p-4 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-slate-100">
              <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>1. Como Importar a Planilha de Espécimes</span>
            </div>
            <ul className="list-disc list-inside space-y-1 text-slate-600 dark:text-slate-300">
              <li>
                Clique no botão <strong>Importar Planilha</strong> no topo da página para carregar arquivos <code>.xlsx</code>, <code>.xls</code>, <code>.csv</code>, <code>.tsv</code> ou conectar diretamente ao <strong>Google Planilhas (Google Sheets)</strong>.
              </li>
              <li>
                O sistema reconhece automaticamente as <strong>47 colunas padrão do Herbário JAR</strong> (como <code>TOMBO</code>, <code>FAMÍLIA</code>, <code>GÊNERO</code>, <code>CF</code>, <code>ESPÉCIE</code>, <code>AUTHOR</code>, <code>CAMPO ESPECIFICADO</code>, <code>CIDADE</code>, <code>ESTADO</code>, <code>PAÍS</code>, <code>UC</code>, coordenadas em graus/minutos/segundos ou decimais, <code>HABITAT</code>, <code>HÁBITO</code>, <code>FLORES</code>, <code>FRUTOS</code>, <code>OBS</code>, <code>COLETOR</code>, <code>Nº COLETA</code>, <code>DIA/MÊS/ANO</code>, <code>DETERMINAÇÃO</code> e <code>QTDE DUPLICATA</code>).
              </li>
            </ul>
          </div>

          {/* 2. CAMPO DE BUSCA, FILTROS E ORDENAÇÃO */}
          <div className="p-4 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-slate-100">
              <Search className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>2. Como Usar o Campo de Busca, Filtros e Ordenação</span>
            </div>
            <ul className="list-disc list-inside space-y-1 text-slate-600 dark:text-slate-300">
              <li>
                <strong>Busca Rápida sem Travamentos:</strong> Digite qualquer termo como família, gênero, espécie, autor, coletor, área/localidade, cidade, estado, habitat, hábito, nº de tombo avulso (ex.: <code>048291</code> ou <code>JAR048291</code>) ou <strong>intervalo de tombo</strong> (ex.: <code>048291-048294</code>) e pressione <strong>Enter</strong> ou clique no botão <strong>Buscar</strong>.
              </li>
              <li>
                <strong>Organização (Ordenação):</strong> Utilize os botões <strong>Nº de Tombo</strong> (padrão) ou <strong>Família</strong>, combinados com <strong>Crescente</strong> ou <strong>Decrescente</strong>, para organizar a lista instantaneamente.
              </li>
              <li>
                <strong>Múltiplos Critérios com Ponto e Vírgula (<code>;</code>):</strong> Você pode combinar vários números/intervalos de tombo ou filtros separando por <code>;</code> (ex.: <code>048291-048293; 048295</code> ou <code>familia:Fabaceae; cidade:Quirinópolis</code>).
              </li>
              <li>
                <strong>Ícone de Interrogação (<code>?</code>) e Botão Filtros:</strong> Passe o mouse sobre o botão <code>?</code> à esquerda do campo de busca para ver a lista de todos os prefixos aceitos (<code>familia:</code>, <code>genero:</code>, <code>especie:</code>, <code>coletor:</code>, <code>area:</code>, <code>cidade:</code>, <code>estado:</code>, <code>uc:</code>, <code>habitat:</code>, <code>habito:</code>, <code>det:</code>, <code>ano:</code>), ou clique no botão <strong>Filtros</strong> para preencher os campos individualmente.
              </li>
            </ul>
          </div>

          {/* 3. FILA DE IMPRESSÃO E DUPLICATAS */}
          <div className="p-4 bg-emerald-50/60 dark:bg-emerald-950/30 rounded-xl border border-emerald-200 dark:border-emerald-800/70 space-y-2">
            <div className="flex items-center gap-2 font-bold text-sm text-emerald-950 dark:text-emerald-200">
              <Printer className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>3. Fila de Impressão e Regra de Duplicatas (Importante)</span>
            </div>
            <ul className="list-disc list-inside space-y-1 text-slate-700 dark:text-slate-300">
              <li>
                <strong>O botão de impressão imprime exclusivamente o que está na Fila de Impressão:</strong> Para adicionar espécimes à fila, clique em <strong>Adicionar Etiqueta à Fila de Impressão</strong> na coluna de pré-visualização (ou na janela de impressão) ou clique em <strong>"Adicionar todas da busca à fila"</strong> acima da lista de busca.
              </li>
              <li>
                <strong>Cálculo Automático de Duplicatas:</strong> Se uma espécie possuir duplicatas no campo <code>QTDE DUPLICATA</code> (ex.: <code>2</code>), o sistema gera automaticamente <strong>1 etiqueta principal + 2 etiquetas de duplicata = 3 etiquetas idênticas</strong> na folha de impressão.
              </li>
              <li>
                Na seção <strong>Fila de Impressão de Etiquetas</strong> (logo abaixo da lista de busca), você pode revisar todas as espécies selecionadas, remover itens individuais ou limpar a fila.
              </li>
            </ul>
          </div>

          {/* 4. ESCOLHA DE FORMATO E FONTE ADAPTATIVA */}
          <div className="p-4 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-slate-100">
              <Maximize2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>4. Escolha do Formato da Etiqueta e Ajuste Automático de Fonte</span>
            </div>
            <ul className="list-disc list-inside space-y-1 text-slate-600 dark:text-slate-300">
              <li>
                No seletor acima da pré-visualização da etiqueta (ou dentro da janela de impressão), escolha entre os 6 formatos oficiais: <strong>10 x 8 cm (Padrão)</strong>, <strong>12 x 10 cm (Paisagem)</strong>, <strong>10 x 12 cm (Retrato)</strong>, <strong>10,5 x 7,5 cm (Internacional)</strong>, <strong>14 x 10 cm (Grande)</strong> ou <strong>9 x 6 cm (Compacto)</strong>.
              </li>
              <li>
                A etiqueta mantém sempre <strong>fonte serifada clássica na cor preta</strong>, dividida em 5 seções por linhas contínuas horizontais, e <strong>adapta automaticamente o tamanho da fonte e espaçamento</strong> para que todo o texto caiba dentro do formato escolhido sem cortes.
              </li>
            </ul>
          </div>

          {/* 5. EDITAR INFORMAÇÕES DO ESPÉCIME */}
          <div className="p-4 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-slate-100">
              <Edit3 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>5. Como Editar as Informações do Espécime</span>
            </div>
            <ul className="list-disc list-inside space-y-1 text-slate-600 dark:text-slate-300">
              <li>
                Clique sobre qualquer espécime na coluna de busca à esquerda para carregá-lo no <strong>Editor de Informações</strong> na coluna central.
              </li>
              <li>
                Qualquer alteração em Taxonomia, Localização (Campo especificado, Cidade, Estado, País, Coordenadas, Descrição da Localidade e Unidade de Conservação), Ecologia (Habitat, Hábito, Flores/Frutos — exibindo <strong>Flor presente</strong> ou <strong>Fruto presente</strong> quando marcados com <code>X</code> — e Observações consolidadas no campo <code>Notas:</code>) ou Coletor/Determinador (com datas em números arábicos <code>dia/mês/ano</code>) reflete instantaneamente na etiqueta ao lado.
              </li>
            </ul>
          </div>

          {/* 6. CONFERIR COM O FLORA E FUNGA DO BRASIL (FFB) */}
          <div className="p-4 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-slate-100">
              <RefreshCw className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>6. Conferência Taxonômica com o Flora e Funga do Brasil (FFB / JBRJ)</span>
            </div>
            <ul className="list-disc list-inside space-y-1 text-slate-600 dark:text-slate-300">
              <li>
                Clique em <strong>Conferir Espécie Destacada (Flora e Funga do Brasil)</strong> na barra acima da lista (ou dentro do editor individual) para consultar em tempo real apenas a espécie atualmente selecionada na API oficial do Jardim Botânico do Rio de Janeiro.
              </li>
              <li>
                Se o táxon possuir sinônimo atualizado, divergência na grafia do autor ou família botânica, um botão de alerta (<strong>FFB</strong>) aparecerá permitindo aplicar o <strong>nome aceito e autor oficial</strong> com apenas um clique.
              </li>
            </ul>
          </div>

          {/* 7. IMPRIMIR, EXPORTAR PDF E TEMA CLARO/ESCURO */}
          <div className="p-4 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-slate-100">
              <Sun className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>7. Impressão A4, Exportação em PDF Vetorial e Modo Claro/Escuro</span>
            </div>
            <ul className="list-disc list-inside space-y-1 text-slate-600 dark:text-slate-300">
              <li>
                <strong>Imprimir / Exportar PDF:</strong> Após adicionar as espécies desejadas à <strong>Fila de Impressão</strong>, clique em <strong>Imprimir / Exportar PDF</strong> no topo ou em <strong>Imprimir Fila</strong> para visualizar a distribuição em folhas A4 retrato, imprimir diretamente na impressora ou baixar o arquivo PDF vetorial.
              </li>
              <li>
                <strong>Modo Claro / Escuro:</strong> No topo da página, utilize o botão <strong>Modo Escuro / Modo Claro</strong> para alternar a aparência da interface (por padrão, o programa segue automaticamente o tema definido pelo seu sistema operacional).
              </li>
            </ul>
          </div>

          <div className="p-3 bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/60 rounded-lg text-emerald-900 dark:text-emerald-200 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <p>
              Todas as etiquetas geradas seguem rigorosamente o padrão oficial do <strong>Herbário José Ângelo Rizzo (JAR) — Universidade Estadual de Goiás (Campus Sudoeste: Sede Quirinópolis)</strong>.
            </p>
          </div>

        </div>

        {/* FOOTER */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md transition-colors shadow-xs"
          >
            Fechar Tutorial
          </button>
        </div>

      </div>
    </div>
  );
};
