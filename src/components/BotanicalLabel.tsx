import React, { useRef, useState, useLayoutEffect, useEffect } from 'react';
import { Specimen, LabelConfig } from '../types/botanical';
import {
  capitalizeSentencesAndAfterColon,
  cleanPhenologyText,
  formatBotanicalDate,
  formatBotanicalDateParts,
  formatCollectorName,
  formatCoordinatesFromSpecimen,
  formatFloresValue,
  formatFrutosValue,
  formatSiglaTombo,
  formatUcDisplay,
  getTaxonIdentificationState,
} from '../utils/botanicalFormatter';

interface BotanicalLabelProps {
  specimen: Specimen;
  config: LabelConfig;
  className?: string;
  /** When true (e.g. inside a scaled A4 sheet preview), scales the exact physical label proportionally to fit its slot */
  fitContainer?: boolean;
}

export function getLabelPhysicalDimensionsMm(template: LabelConfig['template']): {
  widthMm: number;
  heightMm: number;
} {
  switch (template) {
    case 'standard_120x100':
      return { widthMm: 120, heightMm: 100 };
    case 'standard_100x120':
      return { widthMm: 100, heightMm: 120 };
    case 'standard_105x75':
      return { widthMm: 98, heightMm: 68 };
    case 'large_140x100':
      return { widthMm: 140, heightMm: 100 };
    case 'compact_90x60':
      return { widthMm: 90, heightMm: 60 };
    default:
      return { widthMm: 100, heightMm: 80 }; // 10,0 cm x 8,0 cm padrão JAR
  }
}

export const BotanicalLabel: React.FC<BotanicalLabelProps> = ({
  specimen,
  config,
  className = '',
  fitContainer = false,
}) => {
  const slotRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const headerBoxRef = useRef<HTMLDivElement>(null);
  const headerLine1Ref = useRef<HTMLHeadingElement>(null);
  const headerLine2Ref = useRef<HTMLParagraphElement>(null);
  const headerLine3Ref = useRef<HTMLDivElement>(null);

  const [fitScale, setFitScale] = useState<number>(1);
  const [headerTextFit, setHeaderTextFit] = useState<number>(1);
  const [containerZoom, setContainerZoom] = useState<number>(1);

  const { widthMm, heightMm } = getLabelPhysicalDimensionsMm(config.template);

  // Measure proportional zoom ONLY when fitContainer=true (e.g., inside A4 sheet preview)
  useEffect(() => {
    if (!fitContainer) {
      setContainerZoom(1);
      return;
    }

    const slot = slotRef.current;
    const labelEl = containerRef.current;
    if (!slot || !labelEl) return;

    const updateZoom = () => {
      const availW = slot.clientWidth;
      const realW = labelEl.offsetWidth;
      if (availW > 0 && realW > 0) {
        setContainerZoom(Math.min(1, availW / realW));
      }
    };

    updateZoom();
    const ro = new ResizeObserver(updateZoom);
    ro.observe(slot);
    return () => ro.disconnect();
  }, [fitContainer, widthMm, heightMm]);

  const tombo = specimen.TOMBO || specimen.catalogNumber || '';
  const institution = 'Herbário José Ângelo Rizzo (JAR)';
  const subInstitution = capitalizeSentencesAndAfterColon(
    config.subHeader || 'Universidade Estadual de Goiás - Campus Sudoeste: Sede Quirinópolis'
  );

  // Evaluate identification state for handwritten lines
  const taxonState = getTaxonIdentificationState(specimen);

  // Scientific name composition taking CF into account
  const sciGenus = taxonState.genusIdentified
    ? capitalizeSentencesAndAfterColon(taxonState.rawGenus)
    : '';
  const sciCf = specimen.CF ? `${specimen.CF} ` : '';
  const sciSp = taxonState.speciesIdentified ? taxonState.rawSpecies : '';
  const sciAuthor = taxonState.genusIdentified
    ? specimen.AUTHOR || specimen.scientificNameAuthorship || ''
    : '';
  const family = taxonState.familyIdentified ? taxonState.rawFamily.toUpperCase() : '';
  const vernacularDisplay = specimen.vernacularName
    ? capitalizeSentencesAndAfterColon(specimen.vernacularName)
    : '';

  // Date composition in Arabic numerals: dia/mes/ano
  const collectionDate =
    specimen.DIA || specimen.MÊS || specimen.ANO
      ? formatBotanicalDateParts(specimen.DIA, specimen.MÊS, specimen.ANO)
      : formatBotanicalDate(specimen.eventDate || specimen.eventDateFormatted || specimen.DATA) ||
        's.d.';

  // Determination date in Arabic numerals: dia/mes/ano
  const detDate =
    specimen.DIA_DET || specimen.MÊS_DET || specimen.ANO_DET
      ? formatBotanicalDateParts(specimen.DIA_DET, specimen.MÊS_DET, specimen.ANO_DET)
      : formatBotanicalDate(specimen.dateIdentified);

  // Formatted coordinates from DMS or decimal columns
  const formattedCoords = formatCoordinatesFromSpecimen(specimen);

  // Match exact baseScale and header scale from pdfGenerator.ts (100x80mm is reference = 1.0)
  const baseScale =
    heightMm >= 96
      ? Math.min(1.16, Math.min(widthMm / 100, heightMm / 82))
      : Math.min(widthMm / 100, heightMm / 80);

  // Location fields with sentence & post-colon capitalization
  const locLine1 = [
    specimen['CAMPO ESPECIFICADO']
      ? capitalizeSentencesAndAfterColon(specimen['CAMPO ESPECIFICADO'])
      : '',
    specimen.CIDADE || specimen.municipality
      ? capitalizeSentencesAndAfterColon(specimen.CIDADE || specimen.municipality)
      : '',
    specimen.ESTADO || specimen.stateProvince
      ? capitalizeSentencesAndAfterColon(specimen.ESTADO || specimen.stateProvince)
      : '',
    capitalizeSentencesAndAfterColon(specimen.PAÍS || specimen.country || 'Brasil'),
  ]
    .filter(Boolean)
    .join(', ');

  const locDetail = capitalizeSentencesAndAfterColon(
    specimen['DESCRIÇÃO LOCALIDADE'] || specimen.locality || ''
  );
  const ucDisplay = formatUcDisplay(specimen.UC);
  const obsLocDisplay = capitalizeSentencesAndAfterColon(
    specimen['OBSERVAÇÃO LOCALIDADE'] || ''
  );

  // Habitat, Habit, Height & Phenology (all capitalized at start and after ':')
  const habitatDisplay = capitalizeSentencesAndAfterColon(
    specimen.HABITAT || specimen.habitat || ''
  );

  const rawHabit = [
    specimen.HÁBITO ? capitalizeSentencesAndAfterColon(specimen.HÁBITO) : '',
    specimen.ALTURA ? `${specimen.ALTURA} ${specimen['UN ALT'] || 'm'} alt.` : '',
  ]
    .filter(Boolean)
    .join(', ');
  const habitStr = capitalizeSentencesAndAfterColon(rawHabit);

  const phenologyNotes = [
    formatFloresValue(specimen.FLORES),
    formatFrutosValue(specimen.FRUTOS),
    !specimen.FLORES && !specimen.FRUTOS && specimen.phenology
      ? cleanPhenologyText(specimen.phenology)
      : '',
  ]
    .filter(Boolean)
    .join('. ')
    .replace(/\.+$/, '')
    .trim();

  const rawObs = capitalizeSentencesAndAfterColon(
    specimen.OBS || specimen.plantDescription || ''
  );
  const combinedNotes = capitalizeSentencesAndAfterColon(
    [phenologyNotes ? `${phenologyNotes}.` : '', rawObs].filter(Boolean).join(' ')
  );

  // Acronym & Tombo
  const herbariumAcronym = 'JAR';
  const siglaTombo = formatSiglaTombo(herbariumAcronym, tombo);

  // Reset fitScale when specimen or template changes, then gently step down only if content overflows the physical height
  const contentSignature = `${config.template}|${config.showHerbariumSeal}|${siglaTombo}|${taxonState.needsHandwrittenFamily}|${taxonState.needsHandwrittenSpecies}|${taxonState.needsHandwrittenDet}|${family}|${sciGenus}|${sciCf}|${sciSp}|${sciAuthor}|${vernacularDisplay}|${locLine1}|${formattedCoords}|${specimen.ALTITUDE || ''}|${locDetail}|${ucDisplay}|${obsLocDisplay}|${habitatDisplay}|${habitStr}|${combinedNotes}|${specimen.COLETOR || ''}|${specimen['Nº COLETA'] || ''}|${collectionDate}|${specimen.DETERMINAÇÃO || ''}|${detDate}`;

  useLayoutEffect(() => {
    setFitScale(1);
    setHeaderTextFit(1);
  }, [contentSignature]);

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el || el.clientHeight <= 0) return;

    // Step down gently just like pdfGenerator.ts (s *= 0.97) so typography stays at max legible size up to 10pt
    if (el.scrollHeight > el.clientHeight + 1 && fitScale > 0.52) {
      const ratio = el.clientHeight / el.scrollHeight;
      const nextScale = Math.max(0.52, Math.min(fitScale * 0.97, fitScale * Math.sqrt(ratio)));
      if (fitScale - nextScale >= 0.005) {
        setFitScale(Number(nextScale.toFixed(3)));
      }
    }
  }, [fitScale, contentSignature]);

  // Keep the 3 header lines strictly on 3 single lines without wrapping or clipping (mirrors pdfGenerator.ts)
  useLayoutEffect(() => {
    const box = headerBoxRef.current;
    const l1 = headerLine1Ref.current;
    const l2 = headerLine2Ref.current;
    const l3 = headerLine3Ref.current;
    if (!box || box.clientWidth <= 0) return;

    const maxTextW = Math.max(
      l1 ? l1.scrollWidth : 0,
      l2 ? l2.scrollWidth : 0,
      l3 ? l3.scrollWidth : 0
    );
    if (maxTextW > box.clientWidth + 1 && headerTextFit > 0.55) {
      const ratio = (box.clientWidth - 1) / maxTextW;
      const nextFit = Math.max(0.55, Number((headerTextFit * ratio).toFixed(3)));
      if (headerTextFit - nextFit >= 0.005) {
        setHeaderTextFit(nextFit);
      }
    }
  }, [headerTextFit, fitScale, contentSignature]);

  // Exact physical units (mm & pt) matching pdfGenerator.ts 1:1
  const s = baseScale * fitScale;
  const hs = Math.min(1.12, Math.max(0.76, baseScale));
  const paddingMm = Math.max(2.0, 2.4 * Math.min(1, hs));
  const infoScale = Math.min(1.0, s);

  const mm = (val: number) => `${(val * infoScale).toFixed(2)}mm`;
  const hmm = (val: number) => `${(val * hs).toFixed(2)}mm`;
  const pt = (val: number) => `${val.toFixed(2)}pt`;

  // Standard 10pt for all specimen info below the header — never larger than 10pt
  const infoFont = pt(10.0 * infoScale);
  const instFont = pt(11.2 * hs * headerTextFit);
  const subFont = pt(8.2 * hs * headerTextFit);
  const regLabelFont = pt(8.8 * hs * headerTextFit);
  const regValFont = pt(10.4 * hs * headerTextFit);

  const sectionGapMm = `${Math.max(1.1, 1.55 * infoScale).toFixed(2)}mm`;

  const labelNode = (
    <div
      ref={containerRef}
      className={`relative bg-white text-black border border-black shadow-sm select-text flex flex-col justify-between font-serif-botanical overflow-hidden shrink-0 ${className}`}
      style={{
        width: `${widthMm}mm`,
        height: `${heightMm}mm`,
        minWidth: `${widthMm}mm`,
        minHeight: `${heightMm}mm`,
        boxSizing: 'border-box',
        padding: `${paddingMm.toFixed(2)}mm`,
      }}
    >
      {/* 1. CABEÇALHO: LOGO + NOME DO HERBÁRIO + SUB-CABEÇALHO + REGISTRO (SEMPRE 3 LINHAS) */}
      <div
        className="border-b border-black text-black shrink-0"
        style={{ paddingBottom: `${(1.2 * hs).toFixed(2)}mm`, marginBottom: sectionGapMm }}
      >
        <div className="flex items-center" style={{ gap: hmm(2.0) }}>
          {config.showHerbariumSeal && (
            <img
              src="/assets/aistudio/Logo_jar_b5849e1f.png"
              alt="Logo do Herbário José Ângelo Rizzo"
              referrerPolicy="no-referrer"
              className="w-auto object-contain shrink-0"
              style={{ height: hmm(12.2) }}
            />
          )}

          <div ref={headerBoxRef} className="flex-1 min-w-0 text-center text-black">
            <h1
              ref={headerLine1Ref}
              className="font-bold tracking-tight leading-none text-black whitespace-nowrap"
              style={{ fontSize: instFont }}
            >
              {institution}
            </h1>
            <p
              ref={headerLine2Ref}
              className="font-normal text-black leading-tight whitespace-nowrap"
              style={{ fontSize: subFont, marginTop: hmm(0.7) }}
            >
              {subInstitution}
            </p>
            <div
              ref={headerLine3Ref}
              className="flex items-baseline justify-center text-black whitespace-nowrap leading-none"
              style={{ gap: hmm(1.0), marginTop: hmm(0.8) }}
            >
              <span
                className="font-bold uppercase tracking-wide text-black"
                style={{ fontSize: regLabelFont }}
              >
                REGISTRO:
              </span>
              <span
                className="font-bold tracking-wide text-black"
                style={{ fontSize: regValFont }}
              >
                {siglaTombo || 's.n.'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. FAMÍLIA + ESPÉCIE */}
      <div
        className="border-b border-black text-black"
        style={{
          paddingBottom: sectionGapMm,
          marginBottom: sectionGapMm,
          fontSize: infoFont,
          lineHeight: 1.15,
        }}
      >
        {taxonState.needsHandwrittenFamily ? (
          <div
            className="flex items-end text-black"
            style={{ gap: mm(1.4), marginBottom: mm(1.2), paddingTop: mm(0.5) }}
          >
            <span
              className="font-bold uppercase tracking-wide leading-none text-black shrink-0"
              style={{ fontSize: infoFont }}
            >
              FAMÍLIA:
            </span>
            <span
              className="flex-1 border-b border-black"
              style={{ height: mm(3.2) }}
              aria-label="Linha para escrita manual da família"
            />
          </div>
        ) : (
          <div style={{ marginBottom: mm(0.5) }}>
            <span
              className="font-bold uppercase tracking-wide block leading-tight text-black"
              style={{ fontSize: infoFont }}
            >
              {family}
            </span>
          </div>
        )}

        {taxonState.needsHandwrittenSpecies ? (
          <div style={{ paddingTop: mm(0.6) }}>
            <div className="flex items-end text-black" style={{ gap: mm(1.4) }}>
              <span
                className="font-bold leading-none text-black shrink-0"
                style={{ fontSize: infoFont }}
              >
                Espécie:
              </span>
              <span
                className="flex-1 border-b border-black"
                style={{ height: mm(3.2) }}
                aria-label="Linha para escrita manual da espécie"
              />
            </div>
            {vernacularDisplay && (
              <span
                className="italic text-black block"
                style={{ fontSize: infoFont, marginTop: mm(0.8) }}
              >
                N.V.: {vernacularDisplay}
              </span>
            )}
          </div>
        ) : (
          <div className="leading-tight text-black" style={{ fontSize: infoFont }}>
            <span className="italic font-bold text-black">
              {sciGenus}
            </span>
            {sciCf ? (
              <span
                className="not-italic font-normal mx-1 text-black"
                style={{ fontSize: infoFont }}
              >
                {sciCf}
              </span>
            ) : (
              sciSp ? ' ' : ''
            )}
            {sciSp && (
              <span className="italic font-bold text-black">
                {sciSp}
              </span>
            )}
            {sciAuthor && (
              <span
                className="not-italic ml-1.5 font-normal text-black"
                style={{ fontSize: infoFont }}
              >
                {sciAuthor}
              </span>
            )}
            {vernacularDisplay && (
              <span
                className="italic text-black block"
                style={{ fontSize: infoFont, marginTop: mm(0.5) }}
              >
                N.V.: {vernacularDisplay}
              </span>
            )}
          </div>
        )}
      </div>

      {/* 3. INFORMAÇÕES DE LOCALIZAÇÃO */}
      <div
        className="border-b border-black text-black"
        style={{
          paddingBottom: sectionGapMm,
          marginBottom: sectionGapMm,
          fontSize: infoFont,
          lineHeight: 1.15,
        }}
      >
        {/* Linha 1: Campo especificado, Cidade, Estado, País */}
        <div>
          <span className="font-bold text-black" style={{ fontSize: infoFont }}>
            {locLine1}
          </span>
        </div>

        {/* Linha 2: Coordenadas: Latitude, Longitude */}
        {(formattedCoords || specimen.ALTITUDE || specimen.elevation) && (
          <div
            className="flex flex-wrap items-center gap-x-2 text-black"
            style={{ marginTop: mm(0.5) }}
          >
            {formattedCoords && (
              <span>
                <span className="font-bold text-black">Coordenadas:</span>{' '}
                <span className="tabular-nums text-black">{formattedCoords}</span>
              </span>
            )}
            {specimen.datum && (
              <span className="text-black" style={{ fontSize: infoFont }}>
                ({specimen.datum})
              </span>
            )}
            {(specimen.ALTITUDE || specimen.elevation) && (
              <span className="tabular-nums text-black">
                Alt.: {specimen.ALTITUDE || specimen.elevation} {specimen.UN || 'm'}
              </span>
            )}
          </div>
        )}

        {/* Linha 3: Descrição da Localidade: */}
        {locDetail && (
          <p className="text-black" style={{ marginTop: mm(0.5) }}>
            <span className="font-bold text-black">Descrição da Localidade:</span>{' '}
            {locDetail}
          </p>
        )}

        {/* Linha 4: É unidade de conservação: */}
        <p className="text-black" style={{ marginTop: mm(0.5) }}>
          <span className="font-bold text-black">É unidade de conservação:</span>{' '}
          {ucDisplay}
        </p>

        {obsLocDisplay && (
          <p
            className="italic text-black"
            style={{ fontSize: infoFont, marginTop: mm(0.5) }}
          >
            Obs. loc.: {obsLocDisplay}
          </p>
        )}
      </div>

      {/* 4. HABITAT, HÁBITO, NOTAS (INCLUINDO FENOLOGIA) */}
      <div
        className="text-black"
        style={{
          fontSize: infoFont,
          lineHeight: 1.15,
          paddingBottom: sectionGapMm,
        }}
      >
        {habitatDisplay && (
          <p className="text-black" style={{ marginBottom: mm(0.5) }}>
            <span className="font-bold text-black">Habitat:</span>{' '}
            <span className="text-black">{habitatDisplay}</span>
          </p>
        )}

        {habitStr && (
          <p className="text-black" style={{ marginBottom: mm(0.5) }}>
            <span className="font-bold text-black">Hábito:</span> {habitStr}.
          </p>
        )}

        {combinedNotes && (
          <p className="text-black">
            <span className="font-bold text-black">Notas:</span> {combinedNotes}
          </p>
        )}
      </div>

      {/* 5. COLETOR E DET */}
      <div
        className="border-t border-black mt-auto text-black shrink-0"
        style={{
          paddingTop: sectionGapMm,
          fontSize: infoFont,
          lineHeight: 1.15,
        }}
      >
        <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-black">
          <span className="font-bold text-black" style={{ fontSize: infoFont }}>
            Col.: {formatCollectorName(specimen.COLETOR || specimen.recordedBy).formatted} nº{' '}
            {specimen['Nº COLETA'] || specimen.recordNumber || 's.n.'}
          </span>
          <span className="font-normal text-black tabular-nums" style={{ fontSize: infoFont }}>
            Data: {collectionDate}
          </span>
        </div>

        {taxonState.needsHandwrittenDet ? (
          <div
            className="text-black flex items-end gap-x-2"
            style={{ fontSize: infoFont, marginTop: mm(1.0) }}
          >
            <div className="flex items-end flex-1 min-w-0" style={{ gap: mm(1.2) }}>
              <span className="font-bold leading-none text-black shrink-0">
                Det.:
              </span>
              <span
                className="flex-1 border-b border-black"
                style={{ height: mm(3.0) }}
                aria-label="Linha para escrita manual do determinador"
              />
            </div>
            <div className="flex items-end shrink-0" style={{ gap: mm(1.2), width: '40%' }}>
              <span
                className="font-bold leading-none text-black shrink-0"
                style={{ fontSize: infoFont }}
              >
                Data Det.:
              </span>
              <span
                className="flex-1 border-b border-black"
                style={{ height: mm(3.0) }}
                aria-label="Linha para escrita manual da data da determinação"
              />
            </div>
          </div>
        ) : (
          (specimen.DETERMINAÇÃO || specimen.identifiedBy) && (
            <div
              className="text-black flex flex-wrap items-center justify-between gap-x-2"
              style={{ fontSize: infoFont, marginTop: mm(0.5) }}
            >
              <span className="text-black">
                <span className="font-bold text-black">Det.:</span>{' '}
                {formatCollectorName(specimen.DETERMINAÇÃO || specimen.identifiedBy).formatted}
              </span>
              {detDate && (
                <span className="text-black tabular-nums" style={{ fontSize: infoFont }}>
                  Data Det.: {detDate}
                </span>
              )}
            </div>
          )
        )}
      </div>
    </div>
  );

  if (!fitContainer) {
    return labelNode;
  }

  return (
    <div
      ref={slotRef}
      className="print-label-scale-slot w-full overflow-hidden relative"
      style={{ aspectRatio: `${widthMm} / ${heightMm}` }}
    >
      <div
        className="print-label-scale-inner origin-top-left"
        style={{
          transform: containerZoom < 0.999 ? `scale(${containerZoom.toFixed(4)})` : undefined,
        }}
      >
        {labelNode}
      </div>
    </div>
  );
};
