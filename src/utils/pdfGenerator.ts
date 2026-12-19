import { jsPDF } from 'jspdf';
import { Specimen, LabelConfig } from '../types/botanical';
import {
  capitalizeSentencesAndAfterColon,
  cleanPhenologyText,
  expandSpecimensWithDuplicates,
  formatBotanicalDate,
  formatBotanicalDateParts,
  formatCollectorName,
  formatCoordinatesFromSpecimen,
  formatFloresValue,
  formatFrutosValue,
  formatSiglaTombo,
  formatUcDisplay,
  getDuplicateCount,
  getTaxonIdentificationState,
} from './botanicalFormatter';

// Herbário José Ângelo Rizzo official logo path
const HERBARIUM_SEAL_IMG = '/assets/aistudio/Logo_jar_b5849e1f.png';

/** Target print resolution (DPI) for crisp 600 DPI herbarium label output */
export const PRINT_DPI = 600;
const HERBARIUM_SEAL_ALIAS = 'jar-herbarium-logo-600dpi';

let cachedSealBase64: string | null = null;
let sealLoadPromise: Promise<string | null> | null = null;

/**
 * Loads an image from URL, composites PNGs onto a pure white background at high resolution
 * (guaranteeing >= 600 DPI with zero alpha artifacts on printer drivers), and caches base64.
 */
async function getBase64ImageFromUrl(imageUrl: string): Promise<string | null> {
  if (imageUrl === HERBARIUM_SEAL_IMG && cachedSealBase64) {
    return cachedSealBase64;
  }
  if (imageUrl === HERBARIUM_SEAL_IMG && sealLoadPromise) {
    return sealLoadPromise;
  }

  const loadTask = (async () => {
    try {
      const res = await fetch(imageUrl);
      const blob = await res.blob();

      // Composite onto an opaque white canvas preserving full native resolution (>= 600 DPI)
      // so laser/inkjet printer drivers never produce gray boxes or jagged alpha edges.
      if (typeof document !== 'undefined' && typeof createImageBitmap === 'function') {
        try {
          const bitmap = await createImageBitmap(blob);
          const canvas = document.createElement('canvas');
          canvas.width = bitmap.width;
          canvas.height = bitmap.height;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(bitmap, 0, 0);
            bitmap.close();
            const pngDataUrl = canvas.toDataURL('image/png');
            if (imageUrl === HERBARIUM_SEAL_IMG) {
              cachedSealBase64 = pngDataUrl;
            }
            return pngDataUrl;
          }
          bitmap.close();
        } catch {
          // Fallback to raw FileReader data URL below
        }
      }

      return await new Promise<string | null>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const base64 = reader.result as string;
          if (imageUrl === HERBARIUM_SEAL_IMG) {
            cachedSealBase64 = base64;
          }
          resolve(base64);
        };
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
      });
    } catch (e) {
      console.warn('Failed to load image for PDF:', e);
      return null;
    }
  })();

  if (imageUrl === HERBARIUM_SEAL_IMG) {
    sealLoadPromise = loadTask;
  }
  return loadTask;
}

// Preload official herbarium logo immediately in background so print actions are instantaneous
if (typeof window !== 'undefined') {
  getBase64ImageFromUrl(HERBARIUM_SEAL_IMG).catch(() => {});
}

/**
 * Helper to draw a paragraph where the prefix label is bold and the rest of the text is normal,
 * wrapping cleanly within maxWidth. Returns the new Y coordinate after all lines.
 */
function drawLabeledParagraph(
  doc: jsPDF,
  fontName: string,
  fontSize: number,
  lineHeight: number,
  label: string,
  value: string,
  x: number,
  y: number,
  maxWidth: number,
  textColor: [number, number, number] = [0, 0, 0]
): number {
  doc.setFontSize(fontSize);
  doc.setTextColor(textColor[0], textColor[1], textColor[2]);

  doc.setFont(fontName, 'bold');
  const labelWidth = doc.getTextWidth(label);

  // Split full text to measure lines, but indent first line by labelWidth
  doc.setFont(fontName, 'normal');
  const words = value.trim().split(/\s+/);
  const lines: { text: string; isFirst: boolean }[] = [];

  let currentLine = '';
  let isFirstLine = true;
  const firstLineAvail = Math.max(10, maxWidth - labelWidth);

  for (const word of words) {
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    const availWidth = isFirstLine ? firstLineAvail : maxWidth;
    if (doc.getTextWidth(testLine) <= availWidth || !currentLine) {
      currentLine = testLine;
    } else {
      lines.push({ text: currentLine, isFirst: isFirstLine });
      currentLine = word;
      isFirstLine = false;
    }
  }
  if (currentLine) {
    lines.push({ text: currentLine, isFirst: isFirstLine });
  }

  let currY = y;
  for (const line of lines) {
    if (line.isFirst) {
      doc.setFont(fontName, 'bold');
      doc.text(label, x, currY);
      doc.setFont(fontName, 'normal');
      doc.text(line.text, x + labelWidth, currY);
    } else {
      doc.setFont(fontName, 'normal');
      doc.text(line.text, x, currY);
    }
    currY += lineHeight;
  }

  return currY;
}

/**
 * Measure how many lines drawLabeledParagraph will take without drawing
 */
function measureLabeledParagraphHeight(
  doc: jsPDF,
  fontName: string,
  fontSize: number,
  lineHeight: number,
  label: string,
  value: string,
  maxWidth: number
): number {
  doc.setFontSize(fontSize);
  doc.setFont(fontName, 'bold');
  const labelWidth = doc.getTextWidth(label);
  doc.setFont(fontName, 'normal');

  const words = value.trim().split(/\s+/);
  let lineCount = 0;
  let currentLine = '';
  let isFirstLine = true;
  const firstLineAvail = Math.max(10, maxWidth - labelWidth);

  for (const word of words) {
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    const availWidth = isFirstLine ? firstLineAvail : maxWidth;
    if (doc.getTextWidth(testLine) <= availWidth || !currentLine) {
      currentLine = testLine;
    } else {
      lineCount++;
      currentLine = word;
      isFirstLine = false;
    }
  }
  if (currentLine) {
    lineCount++;
  }

  return lineCount * lineHeight;
}

/**
 * Render a single herbarium exsiccata label inside a specified rectangular area on the PDF,
 * matching BotanicalLabel.tsx 100% visually.
 */
async function renderSpecimenLabelOnPdf(
  doc: jsPDF,
  specimen: Specimen,
  config: LabelConfig,
  x: number,
  y: number,
  width: number,
  height: number,
  sealBase64: string | null
) {
  const baseFont = 'times';

  // White card background + outer border (border-black)
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.3);
  doc.rect(x, y, width, height, 'FD');

  // Data preparation (identical to BotanicalLabel.tsx)
  const tombo = specimen.TOMBO || specimen.catalogNumber || '';
  const institution = 'Herbário José Ângelo Rizzo (JAR)';
  const subInstitution = capitalizeSentencesAndAfterColon(
    config.subHeader ||
      'Universidade Estadual de Goiás - Campus Sudoeste: Sede Quirinópolis'
  );
  const herbariumAcronym = 'JAR';
  const siglaTombo = formatSiglaTombo(herbariumAcronym, tombo);

  const taxonState = getTaxonIdentificationState(specimen);

  const sciGenus = taxonState.genusIdentified
    ? capitalizeSentencesAndAfterColon(taxonState.rawGenus)
    : '';
  const sciCf = specimen.CF ? `${specimen.CF} ` : '';
  const sciSp = taxonState.speciesIdentified ? taxonState.rawSpecies : '';
  const sciAuthor = taxonState.genusIdentified
    ? specimen.AUTHOR || specimen.scientificNameAuthorship || ''
    : '';
  const family = taxonState.familyIdentified ? taxonState.rawFamily.toUpperCase() : '';

  const collectionDate =
    specimen.DIA || specimen.MÊS || specimen.ANO
      ? formatBotanicalDateParts(specimen.DIA, specimen.MÊS, specimen.ANO)
      : formatBotanicalDate(
          specimen.eventDate || specimen.eventDateFormatted || specimen.DATA
        ) || 's.d.';

  const detDate =
    specimen.DIA_DET || specimen.MÊS_DET || specimen.ANO_DET
      ? formatBotanicalDateParts(
          specimen.DIA_DET,
          specimen.MÊS_DET,
          specimen.ANO_DET
        )
      : formatBotanicalDate(specimen.dateIdentified);

  const formattedCoords = formatCoordinatesFromSpecimen(specimen);

  const rawHabitStr = [
    specimen.HÁBITO,
    specimen.ALTURA ? `${specimen.ALTURA} ${specimen['UN ALT'] || 'm'} alt.` : '',
  ]
    .filter(Boolean)
    .join(', ');
  const habitStr = capitalizeSentencesAndAfterColon(rawHabitStr);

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

  const rawObs = String(specimen.OBS || specimen.plantDescription || '').trim();
  const combinedNotes = capitalizeSentencesAndAfterColon(
    [phenologyNotes ? `${phenologyNotes}.` : '', rawObs]
      .filter(Boolean)
      .join(' ')
  );

  const locLine1 = capitalizeSentencesAndAfterColon(
    [
      specimen['CAMPO ESPECIFICADO']
        ? String(specimen['CAMPO ESPECIFICADO']).trim()
        : '',
      specimen.CIDADE || specimen.municipality,
      specimen.ESTADO || specimen.stateProvince,
      specimen.PAÍS || specimen.country || 'Brasil',
    ]
      .filter(Boolean)
      .join(', ')
  );

  const hasCoordsRow = Boolean(
    formattedCoords || specimen.ALTITUDE || specimen.elevation
  );
  const locDetail = capitalizeSentencesAndAfterColon(
    String(specimen['DESCRIÇÃO LOCALIDADE'] || specimen.locality || '').trim()
  );
  const ucText = capitalizeSentencesAndAfterColon(formatUcDisplay(specimen.UC));
  const rawObsLoc = String(specimen['OBSERVAÇÃO LOCALIDADE'] || '').trim();
  const obsLoc = capitalizeSentencesAndAfterColon(rawObsLoc);
  const habitatText = capitalizeSentencesAndAfterColon(
    String(specimen.HABITAT || specimen.habitat || '').trim()
  );
  const vernacularDisplay = specimen.vernacularName
    ? capitalizeSentencesAndAfterColon(`N.V.: ${specimen.vernacularName}`)
    : '';
  const hasDet = Boolean(specimen.DETERMINAÇÃO || specimen.identifiedBy);
  const showDetRow = Boolean(hasDet || taxonState.needsHandwrittenDet);

  const collectorName = formatCollectorName(specimen.COLETOR || specimen.recordedBy).formatted;
  const collectorNum = specimen['Nº COLETA'] || specimen.recordNumber || 's.n.';
  const collectorLeftText = `Col.: ${collectorName} nº ${collectorNum}`;
  const collectorRightText = `Data: ${collectionDate}`;

  const detPerson = hasDet
    ? formatCollectorName(specimen.DETERMINAÇÃO || specimen.identifiedBy || '').formatted
    : '';
  const detRightText = detDate ? `Data Det.: ${detDate}` : '';

  // Combined coordinates string for clean wrapping if needed
  const coordsParts: string[] = [];
  if (formattedCoords) coordsParts.push(formattedCoords);
  if (specimen.datum) coordsParts.push(`(${specimen.datum})`);
  if (specimen.ALTITUDE || specimen.elevation) {
    coordsParts.push(`Alt.: ${specimen.ALTITUDE || specimen.elevation} ${specimen.UN || 'm'}`);
  }
  const coordsHasLabel = Boolean(formattedCoords);
  const coordsFullValue = coordsParts.join('  ');

  // Determine initial scale factor based on label dimensions (100x80 is reference = 1.0)
  const baseScale = height >= 96
    ? Math.min(1.16, Math.min(width / 100, height / 82))
    : Math.min(width / 100, height / 80);

  // Header stays proportional with a slightly larger logo and strictly 3 single lines
  const hs = Math.min(1.12, Math.max(0.76, baseScale));
  const padding = Math.max(2.0, 2.4 * Math.min(1, hs));
  const contentWidth = width - padding * 2;
  const headerHeight = 13.8 * hs;

  // Iteratively measure total vertical height required at scale `s` and reduce gently only if needed
  const computeRequiredHeight = (scale: number): number => {
    const infoScale = Math.min(1.0, scale);
    const infoFont = 10.0 * infoScale; // Standard 10pt, never larger
    const bodyFont = infoFont;
    const loc1Font = infoFont;
    const famFont = infoFont;
    const spFont = infoFont;
    const authFont = infoFont;
    const obsLocFont = infoFont;
    const lLineH = 3.75 * infoScale;
    const s4LineH = 3.7 * infoScale;
    const gapAfterLine = Math.max(3.0, 3.9 * infoScale);
    const gapBeforeLine = Math.max(1.2, 1.7 * infoScale);

    // Header + Line 1
    let totalH = padding * 2 + headerHeight + gapAfterLine;

    // Section 2: Family + Species + Author + Vernacular (or handwritten lines)
    let famPartH = 0;
    if (taxonState.needsHandwrittenFamily) {
      famPartH = 5.2 * scale;
    } else {
      doc.setFont(baseFont, 'bold');
      doc.setFontSize(famFont);
      const famLines = doc.splitTextToSize(family, contentWidth);
      famPartH = famLines.length * (4.1 * scale);
    }

    let spPartH = 0;
    if (taxonState.needsHandwrittenSpecies) {
      spPartH = 1.8 * scale;
    } else {
      doc.setFont(baseFont, 'bolditalic');
      doc.setFontSize(spFont);
      const gW = doc.getTextWidth(sciGenus);
      const spW = doc.getTextWidth(sciSp);
      doc.setFont(baseFont, 'normal');
      doc.setFontSize(authFont);
      const cfW = sciCf.trim() ? doc.getTextWidth(` ${sciCf.trim()} `) : doc.getTextWidth(' ');
      const authW = sciAuthor ? doc.getTextWidth(`  ${sciAuthor}`) : 0;
      const authWraps = Boolean(sciAuthor) && gW + cfW + spW + authW > contentWidth;
      spPartH = authWraps ? 4.3 * scale : 0;
    }

    const famSpH =
      famPartH +
      spPartH +
      (vernacularDisplay ? 3.5 * scale : 0) +
      gapBeforeLine +
      gapAfterLine;
    totalH += famSpH;

    // Section 3: Location
    doc.setFont(baseFont, 'bold');
    doc.setFontSize(loc1Font);
    const loc1Lines = doc.splitTextToSize(locLine1, contentWidth);
    let locH = loc1Lines.length * lLineH;

    if (hasCoordsRow) {
      if (coordsHasLabel) {
        locH += measureLabeledParagraphHeight(
          doc,
          baseFont,
          bodyFont,
          lLineH,
          'Coordenadas: ',
          coordsFullValue,
          contentWidth
        );
      } else {
        doc.setFont(baseFont, 'normal');
        doc.setFontSize(bodyFont);
        locH += doc.splitTextToSize(coordsFullValue, contentWidth).length * lLineH;
      }
    }
    if (locDetail) {
      locH += measureLabeledParagraphHeight(
        doc,
        baseFont,
        bodyFont,
        lLineH,
        'Descrição da Localidade: ',
        locDetail,
        contentWidth
      );
    }
    locH += measureLabeledParagraphHeight(
      doc,
      baseFont,
      bodyFont,
      lLineH,
      'É unidade de conservação: ',
      ucText,
      contentWidth
    );
    if (obsLoc) {
      doc.setFont(baseFont, 'italic');
      doc.setFontSize(obsLocFont);
      const obsLines = doc.splitTextToSize(
        capitalizeSentencesAndAfterColon(`Obs. loc.: ${obsLoc}`),
        contentWidth
      );
      locH += obsLines.length * (3.6 * scale);
    }
    locH += 0.6 * scale + gapAfterLine;
    totalH += locH;

    // Section 4: Habitat, Habit, Notes
    let sec4H = 0;
    if (habitatText) {
      sec4H += measureLabeledParagraphHeight(
        doc,
        baseFont,
        bodyFont,
        s4LineH,
        'Habitat: ',
        habitatText,
        contentWidth
      );
    }
    if (habitStr) {
      sec4H += measureLabeledParagraphHeight(
        doc,
        baseFont,
        bodyFont,
        s4LineH,
        'Hábito: ',
        `${habitStr}.`,
        contentWidth
      );
    }
    if (combinedNotes) {
      sec4H += measureLabeledParagraphHeight(
        doc,
        baseFont,
        bodyFont,
        s4LineH,
        'Notas: ',
        combinedNotes,
        contentWidth
      );
    }
    sec4H += 1.6 * scale;
    totalH += sec4H;

    // Section 5: Collector & Det
    const ftrH = (showDetRow ? (taxonState.needsHandwrittenDet ? 11.4 : 10.6) : 6.9) * scale;
    totalH += ftrH;

    return totalH;
  };

  let s = baseScale;
  while (computeRequiredHeight(s) > height && s > 0.52) {
    s *= 0.97;
  }

  const infoScale = Math.min(1.0, s);
  const gapAfterLine = Math.max(3.0, 3.9 * infoScale);
  const gapBeforeLine = Math.max(1.2, 1.7 * infoScale);
  let currentY = y + padding;

  // =========================================================================
  // 1. CABEÇALHO: LOGO + NOME DO HERBÁRIO + SUB-CABEÇALHO + REGISTRO (SEMPRE 3 LINHAS)
  // =========================================================================
  const sealHeight = 12.2 * hs;
  const sealWidth = 7.96 * hs; // Aspect ratio 2190 / 3355 = 0.6528

  if (config.showHerbariumSeal && sealBase64) {
    try {
      // Shared alias embeds the lossless PNG once across all labels on the sheet at full >= 600 DPI resolution
      doc.addImage(
        sealBase64,
        'PNG',
        x + padding,
        currentY,
        sealWidth,
        sealHeight,
        HERBARIUM_SEAL_ALIAS,
        'SLOW'
      );
    } catch {
      // Fallback if image fails
    }
  }

  const textStartX =
    config.showHerbariumSeal && sealBase64
      ? x + padding + sealWidth + 2.0 * hs
      : x + padding;
  const textWidth =
    config.showHerbariumSeal && sealBase64
      ? contentWidth - sealWidth - 2.0 * hs
      : contentWidth;
  const centerHeaderX = textStartX + textWidth / 2;

  // Linha 1: Nome do Herbário (sempre 1 linha)
  doc.setFont(baseFont, 'bold');
  let instFont = 11.2 * hs;
  doc.setFontSize(instFont);
  const instW = doc.getTextWidth(institution);
  if (instW > textWidth) {
    instFont = instFont * (textWidth / instW);
    doc.setFontSize(instFont);
  }
  doc.setTextColor(0, 0, 0);
  doc.text(institution, centerHeaderX, currentY + 3.6 * hs, {
    align: 'center',
  });

  // Linha 2: Sub-cabeçalho (sempre 1 linha — ajusta fonte se necessário)
  doc.setFont(baseFont, 'normal');
  let subFont = 8.2 * hs;
  doc.setFontSize(subFont);
  const subW = doc.getTextWidth(subInstitution);
  if (subW > textWidth) {
    subFont = subFont * (textWidth / subW);
    doc.setFontSize(subFont);
  }
  doc.setTextColor(0, 0, 0);
  doc.text(subInstitution, centerHeaderX, currentY + 7.2 * hs, {
    align: 'center',
  });

  // Linha 3: REGISTRO (sempre 1 linha)
  const regLabel = 'REGISTRO: ';
  const regVal = siglaTombo || 's.n.';
  let regLabelFont = 8.8 * hs;
  let regValFont = 10.4 * hs;
  doc.setFont(baseFont, 'bold');
  doc.setFontSize(regLabelFont);
  let regLabelW = doc.getTextWidth(regLabel);
  doc.setFontSize(regValFont);
  let regValW = doc.getTextWidth(regVal);
  let totalRegW = regLabelW + regValW;
  if (totalRegW > textWidth) {
    const regRatio = textWidth / totalRegW;
    regLabelFont *= regRatio;
    regValFont *= regRatio;
    doc.setFontSize(regLabelFont);
    regLabelW = doc.getTextWidth(regLabel);
    doc.setFontSize(regValFont);
    regValW = doc.getTextWidth(regVal);
    totalRegW = regLabelW + regValW;
  }
  const regStartX = centerHeaderX - totalRegW / 2;

  doc.setFont(baseFont, 'bold');
  doc.setFontSize(regLabelFont);
  doc.setTextColor(0, 0, 0);
  doc.text(regLabel, regStartX, currentY + 11.0 * hs);

  doc.setFont(baseFont, 'bold');
  doc.setFontSize(regValFont);
  doc.setTextColor(0, 0, 0);
  doc.text(regVal, regStartX + regLabelW, currentY + 11.1 * hs);

  currentY += headerHeight;
  // ---------- LINHA 1 (após Cabeçalho) ----------
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.3);
  doc.line(x + padding, currentY, x + width - padding, currentY);
  currentY += gapAfterLine;

  // =========================================================================
  // 2. FAMÍLIA + ESPÉCIE (GÊNERO + CF + ESPÉCIE + AUTOR + N.V. ou linhas manuais)
  // =========================================================================
  const infoFont = 10.0 * infoScale; // Padrão 10pt, nunca maior

  if (taxonState.needsHandwrittenFamily) {
    currentY += 0.8 * infoScale;
    doc.setFont(baseFont, 'bold');
    doc.setFontSize(infoFont);
    doc.setTextColor(0, 0, 0);
    const famLabel = 'FAMÍLIA:';
    doc.text(famLabel, x + padding, currentY);
    const famLabelW = doc.getTextWidth(famLabel);
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.25);
    doc.line(
      x + padding + famLabelW + 1.4 * infoScale,
      currentY + 0.3 * infoScale,
      x + padding + contentWidth,
      currentY + 0.3 * infoScale
    );
    currentY += 4.5 * infoScale;
  } else {
    doc.setFont(baseFont, 'bold');
    doc.setFontSize(infoFont);
    doc.setTextColor(0, 0, 0);
    const famLines = doc.splitTextToSize(family, contentWidth);
    for (const fl of famLines) {
      doc.text(fl, x + padding, currentY);
      currentY += 3.85 * infoScale;
    }
  }

  if (taxonState.needsHandwrittenSpecies) {
    currentY += 0.8 * infoScale;
    doc.setFont(baseFont, 'bold');
    doc.setFontSize(infoFont);
    doc.setTextColor(0, 0, 0);
    const spLabel = 'Espécie:';
    doc.text(spLabel, x + padding, currentY);
    const lineStartX = x + padding + doc.getTextWidth(spLabel) + 1.4 * infoScale;
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.25);
    doc.line(
      lineStartX,
      currentY + 0.3 * infoScale,
      x + padding + contentWidth,
      currentY + 0.3 * infoScale
    );
    currentY += 0.9 * infoScale;
  } else {
    let taxonX = x + padding;
    doc.setFont(baseFont, 'bolditalic');
    doc.setFontSize(infoFont);
    doc.setTextColor(0, 0, 0);
    doc.text(sciGenus, taxonX, currentY);
    taxonX += doc.getTextWidth(sciGenus);

    if (sciCf.trim()) {
      doc.setFont(baseFont, 'normal');
      doc.setFontSize(infoFont);
      doc.setTextColor(0, 0, 0);
      const cfText = ` ${sciCf.trim()}${sciSp ? ' ' : ''}`;
      doc.text(cfText, taxonX, currentY);
      taxonX += doc.getTextWidth(cfText);
    } else if (sciSp) {
      doc.setFont(baseFont, 'bolditalic');
      doc.setFontSize(infoFont);
      doc.text(' ', taxonX, currentY);
      taxonX += doc.getTextWidth(' ');
    }

    if (sciSp) {
      doc.setFont(baseFont, 'bolditalic');
      doc.setFontSize(infoFont);
      doc.setTextColor(0, 0, 0);
      doc.text(sciSp, taxonX, currentY);
      taxonX += doc.getTextWidth(sciSp);
    }

    if (sciAuthor) {
      doc.setFont(baseFont, 'normal');
      doc.setFontSize(infoFont);
      doc.setTextColor(0, 0, 0);
      const authStr = `  ${sciAuthor}`;
      if (taxonX + doc.getTextWidth(authStr) <= x + padding + contentWidth) {
        doc.text(authStr, taxonX, currentY);
      } else {
        currentY += 3.9 * infoScale;
        doc.text(sciAuthor, x + padding, currentY, { maxWidth: contentWidth });
      }
    }
  }

  if (vernacularDisplay) {
    currentY += 3.5 * infoScale;
    doc.setFont(baseFont, 'italic');
    doc.setFontSize(infoFont);
    doc.setTextColor(0, 0, 0);
    doc.text(vernacularDisplay, x + padding, currentY);
  }

  currentY += gapBeforeLine;
  // ---------- LINHA 2 (após Família / Espécie) ----------
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.3);
  doc.line(x + padding, currentY, x + width - padding, currentY);
  currentY += gapAfterLine;

  // =========================================================================
  // 3. INFORMAÇÕES DE LOCALIZAÇÃO
  // =========================================================================
  const bodyFont = infoFont;
  const locLineH = 3.75 * infoScale;
  const locX = x + padding;
  const locInnerW = contentWidth;

  // Linha 1: Campo especificado, Cidade, Estado, País (bold)
  doc.setFont(baseFont, 'bold');
  doc.setFontSize(infoFont);
  doc.setTextColor(0, 0, 0);
  const loc1Lines = doc.splitTextToSize(locLine1, locInnerW);
  for (const l1 of loc1Lines) {
    doc.text(l1, locX, currentY);
    currentY += locLineH;
  }

  // Linha 2: Coordenadas: Latitude, Longitude (datum) Alt.: ...
  if (hasCoordsRow) {
    if (coordsHasLabel) {
      currentY = drawLabeledParagraph(
        doc,
        baseFont,
        bodyFont,
        locLineH,
        'Coordenadas: ',
        coordsFullValue,
        locX,
        currentY,
        locInnerW,
        [0, 0, 0]
      );
    } else {
      doc.setFont(baseFont, 'normal');
      doc.setFontSize(bodyFont);
      doc.setTextColor(0, 0, 0);
      const cLines = doc.splitTextToSize(coordsFullValue, locInnerW);
      for (const cl of cLines) {
        doc.text(cl, locX, currentY);
        currentY += locLineH;
      }
    }
  }

  // Linha 3: Descrição da Localidade:
  if (locDetail) {
    currentY = drawLabeledParagraph(
      doc,
      baseFont,
      bodyFont,
      locLineH,
      'Descrição da Localidade: ',
      locDetail,
      locX,
      currentY,
      locInnerW,
      [0, 0, 0]
    );
  }

  // Linha 4: É unidade de conservação:
  currentY = drawLabeledParagraph(
    doc,
    baseFont,
    bodyFont,
    locLineH,
    'É unidade de conservação: ',
    ucText,
    locX,
    currentY,
    locInnerW,
    [0, 0, 0]
  );

  // Linha 5: Obs. loc.:
  if (obsLoc) {
    doc.setFont(baseFont, 'italic');
    doc.setFontSize(infoFont);
    doc.setTextColor(0, 0, 0);
    const obsLocLines = doc.splitTextToSize(
      capitalizeSentencesAndAfterColon(`Obs. loc.: ${obsLoc}`),
      locInnerW
    );
    for (const ol of obsLocLines) {
      doc.text(ol, locX, currentY);
      currentY += 3.8 * s;
    }
  }

  currentY += 0.6 * s;
  // ---------- LINHA 3 (após Informações de localização) ----------
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.3);
  doc.line(x + padding, currentY, x + width - padding, currentY);
  currentY += gapAfterLine;

  // =========================================================================
  // 4. HABITAT, HÁBITO, NOTAS (INCLUINDO FENOLOGIA)
  // =========================================================================
  const sec4LineH = 3.7 * infoScale;
  if (habitatText) {
    currentY = drawLabeledParagraph(
      doc,
      baseFont,
      bodyFont,
      sec4LineH,
      'Habitat: ',
      habitatText,
      x + padding,
      currentY,
      contentWidth,
      [0, 0, 0]
    );
  }

  if (habitStr) {
    currentY = drawLabeledParagraph(
      doc,
      baseFont,
      bodyFont,
      sec4LineH,
      'Hábito: ',
      `${habitStr}.`,
      x + padding,
      currentY,
      contentWidth,
      [0, 0, 0]
    );
  }

  if (combinedNotes) {
    currentY = drawLabeledParagraph(
      doc,
      baseFont,
      bodyFont,
      sec4LineH,
      'Notas: ',
      combinedNotes,
      x + padding,
      currentY,
      contentWidth,
      [0, 0, 0]
    );
  }

  // =========================================================================
  // 5. COLETOR & DET (---------- LINHA 4 antes de Coletor/Det ----------)
  // =========================================================================
  const footerHeight = (showDetRow ? (taxonState.needsHandwrittenDet ? 11.4 : 10.6) : 6.9) * s;
  const footerTopY = y + height - padding - footerHeight + 0.8 * s;

  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.3);
  doc.line(x + padding, footerTopY, x + padding + contentWidth, footerTopY);

  const row1Y = footerTopY + Math.max(3.1, 4.1 * s);
  doc.setFont(baseFont, 'bold');
  doc.setFontSize(infoFont);
  doc.setTextColor(0, 0, 0);
  doc.text(collectorLeftText, x + padding, row1Y);

  doc.setFont(baseFont, 'normal');
  doc.setFontSize(infoFont);
  doc.setTextColor(0, 0, 0);
  doc.text(collectorRightText, x + padding + contentWidth, row1Y, { align: 'right' });

  if (taxonState.needsHandwrittenDet) {
    const row2Y = row1Y + 4.4 * s;
    const dateBlockStartX = x + padding + contentWidth * 0.62;

    doc.setFont(baseFont, 'bold');
    doc.setFontSize(infoFont);
    doc.setTextColor(0, 0, 0);
    const detLabel = 'Det.:';
    doc.text(detLabel, x + padding, row2Y);
    const detLabelW = doc.getTextWidth(detLabel);

    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.25);
    doc.line(
      x + padding + detLabelW + 1.2 * s,
      row2Y + 0.3 * s,
      dateBlockStartX - 2.4 * s,
      row2Y + 0.3 * s
    );

    doc.setFont(baseFont, 'bold');
    doc.setFontSize(infoFont);
    doc.setTextColor(0, 0, 0);
    const dateLabel = 'Data Det.:';
    doc.text(dateLabel, dateBlockStartX, row2Y);
    const dateLabelW = doc.getTextWidth(dateLabel);

    doc.line(
      dateBlockStartX + dateLabelW + 1.2 * s,
      row2Y + 0.3 * s,
      x + padding + contentWidth,
      row2Y + 0.3 * s
    );
  } else if (hasDet) {
    const row2Y = row1Y + 3.9 * s;
    doc.setFont(baseFont, 'bold');
    doc.setFontSize(infoFont);
    doc.setTextColor(0, 0, 0);
    const detLabel = 'Det.: ';
    doc.text(detLabel, x + padding, row2Y);
    const detLabelW = doc.getTextWidth(detLabel);

    doc.setFont(baseFont, 'normal');
    doc.text(detPerson, x + padding + detLabelW, row2Y);

    if (detRightText) {
      doc.setFont(baseFont, 'normal');
      doc.setFontSize(infoFont);
      doc.setTextColor(0, 0, 0);
      doc.text(detRightText, x + padding + contentWidth, row2Y, { align: 'right' });
    }
  }
}

/**
 * Builds the jsPDF document for an A4 sheet of herbarium labels
 */
async function buildSpecimensPdfDoc(
  specimens: Specimen[],
  config: LabelConfig,
  expandDuplicates: boolean = true,
  autoPrint: boolean = false
): Promise<jsPDF> {
  const labelsToPrint = expandDuplicates
    ? expandSpecimensWithDuplicates(specimens, true)
    : specimens;

  // Label dimensions based on configuration (Default: 10cm largura x 8cm altura em folha A4 Retrato)
  let labelWidth = 100; // mm (10 cm de largura)
  let labelHeight = 80; // mm (8 cm de altura)
  const gapX = 0.5; // 0,5 mm de espaço horizontal entre etiquetas
  const gapY = 0.5; // 0,5 mm de espaço vertical entre etiquetas
  let cols = 2;
  let rows = 3;

  if (config.template === 'standard_120x100') {
    labelWidth = 120;
    labelHeight = 100;
    cols = 1;
    rows = 2;
  } else if (config.template === 'standard_100x120') {
    labelWidth = 100;
    labelHeight = 120;
    cols = 2;
    rows = 2;
  } else if (config.template === 'standard_105x75') {
    labelWidth = 98;
    labelHeight = 68;
    cols = 2;
    rows = 4;
  } else if (config.template === 'large_140x100') {
    labelWidth = 140;
    labelHeight = 100;
    cols = 1;
    rows = 2;
  } else if (config.template === 'compact_90x60') {
    labelWidth = 90;
    labelHeight = 60;
    cols = 2;
    rows = 4;
  }

  // Folha A4 sempre em formato Retrato (210 x 297 mm)
  const pageWidth = 210;
  const pageHeight = 297;
  const perPage = cols * rows;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4', // 210 x 297 mm (Retrato)
    precision: 16,
    floatPrecision: 16,
    compress: true,
    putOnlyUsedFonts: true,
  });

  doc.setProperties({
    title: 'Etiquetas Herbário José Ângelo Rizzo (JAR) - 600 DPI',
    subject: `Impressão vetorial de alta definição (${PRINT_DPI} DPI)`,
    creator: 'Gerenciador de Etiquetas JAR',
  });
  doc.viewerPreferences({
    PrintScaling: 'None',
    DisplayDocTitle: true,
  });

  const sealBase64 = await getBase64ImageFromUrl(HERBARIUM_SEAL_IMG);

  for (let i = 0; i < labelsToPrint.length; i++) {
    const pageIndex = Math.floor(i / perPage);
    const pageItemIndex = i % perPage;
    const itemsOnPage = Math.min(perPage, labelsToPrint.length - pageIndex * perPage);
    const pageCols = Math.min(cols, itemsOnPage);
    const pageRows = Math.ceil(itemsOnPage / cols);

    const totalGridW = pageCols * labelWidth + (pageCols - 1) * gapX;
    const totalGridH = pageRows * labelHeight + (pageRows - 1) * gapY;
    const startX = Math.max(2, (pageWidth - totalGridW) / 2);
    const startY = Math.max(2, (pageHeight - totalGridH) / 2);

    if (i > 0 && pageItemIndex === 0) {
      doc.addPage('a4', 'portrait');
    }

    const col = pageItemIndex % cols;
    const row = Math.floor(pageItemIndex / cols);

    const x = startX + col * (labelWidth + gapX);
    const y = startY + row * (labelHeight + gapY);

    await renderSpecimenLabelOnPdf(
      doc,
      labelsToPrint[i],
      config,
      x,
      y,
      labelWidth,
      labelHeight,
      sealBase64
    );

    if (config.showBorders !== false) {
      // Subtle crop marks only on outer edges of the active block so they never cross into neighboring labels
      const hasRightNeighbor = col < cols - 1 && pageItemIndex + 1 < itemsOnPage;
      const hasBottomNeighbor = pageItemIndex + cols < itemsOnPage;
      doc.setDrawColor(180, 180, 180);
      doc.setLineWidth(0.1);
      if (col === 0) {
        doc.line(x - 2, y, x, y);
        doc.line(x - 2, y + labelHeight, x, y + labelHeight);
      }
      if (!hasRightNeighbor) {
        doc.line(x + labelWidth, y, x + labelWidth + 2, y);
        doc.line(x + labelWidth, y + labelHeight, x + labelWidth + 2, y + labelHeight);
      }
      if (row === 0) {
        doc.line(x, y - 2, x, y);
        doc.line(x + labelWidth, y - 2, x + labelWidth, y);
      }
      if (!hasBottomNeighbor) {
        doc.line(x, y + labelHeight, x, y + labelHeight + 2);
        doc.line(x + labelWidth, y + labelHeight, x + labelWidth, y + labelHeight + 2);
      }
    }
  }

  if (autoPrint) {
    doc.autoPrint();
  }

  return doc;
}

/**
 * Generates a PDF Blob URL for printing (with autoPrint enabled) so it works both in standalone windows and inside sandboxed iframes
 */
export async function generateSpecimensPdfBlobUrl(
  specimens: Specimen[],
  config: LabelConfig,
  expandDuplicates: boolean = true,
  autoPrint: boolean = true
): Promise<{ blobUrl: string; filename: string }> {
  const doc = await buildSpecimensPdfDoc(specimens, config, expandDuplicates, autoPrint);
  const blob = doc.output('blob');
  const blobUrl = URL.createObjectURL(blob);
  const filename = `etiquetas_excicatas_10x8_${new Date().toISOString().slice(0, 10)}.pdf`;
  return { blobUrl, filename };
}

/**
 * Exports multiple specimens as an A4 printable sheet PDF
 * Automatically prints 1 original + N duplicate labels (QTDE DUPLICATA) per specimen when expandDuplicates is true
 */
export async function exportSpecimensToPdfSheet(
  specimens: Specimen[],
  config: LabelConfig,
  expandDuplicates: boolean = true
): Promise<void> {
  const doc = await buildSpecimensPdfDoc(specimens, config, expandDuplicates, false);
  doc.save(`etiquetas_excicatas_10x8_${new Date().toISOString().slice(0, 10)}.pdf`);
}

/**
 * Exports a single specimen's label(s) in its exact physical dimension (Default: 100mm x 80mm).
 * If the specimen has duplicates (QTDE DUPLICATA > 0), prints 1 + QTDE DUPLICATA labels.
 */
export async function exportSingleLabelPdf(
  specimen: Specimen,
  config: LabelConfig
): Promise<void> {
  let labelWidth = 100; // mm (10 cm de largura)
  let labelHeight = 80; // mm (8 cm de altura)

  if (config.template === 'standard_120x100') {
    labelWidth = 120;
    labelHeight = 100;
  } else if (config.template === 'standard_100x120') {
    labelWidth = 100;
    labelHeight = 120;
  } else if (config.template === 'standard_105x75') {
    labelWidth = 105;
    labelHeight = 75;
  } else if (config.template === 'large_140x100') {
    labelWidth = 140;
    labelHeight = 100;
  } else if (config.template === 'compact_90x60') {
    labelWidth = 90;
    labelHeight = 60;
  }

  const orientation = labelWidth > labelHeight ? 'landscape' : 'portrait';

  const doc = new jsPDF({
    orientation,
    unit: 'mm',
    format: [labelWidth, labelHeight],
    precision: 16,
    floatPrecision: 16,
    compress: true,
    putOnlyUsedFonts: true,
  });

  doc.setProperties({
    title: `Etiqueta JAR ${specimen.TOMBO || specimen.catalogNumber || ''} - ${PRINT_DPI} DPI`,
    subject: `Impressão vetorial de alta definição (${PRINT_DPI} DPI)`,
    creator: 'Gerenciador de Etiquetas JAR',
  });
  doc.viewerPreferences({
    PrintScaling: 'None',
    DisplayDocTitle: true,
  });

  const sealBase64 = await getBase64ImageFromUrl(HERBARIUM_SEAL_IMG);
  const totalCopies = 1 + getDuplicateCount(specimen);

  for (let i = 0; i < totalCopies; i++) {
    if (i > 0) {
      doc.addPage([labelWidth, labelHeight], orientation);
    }
    await renderSpecimenLabelOnPdf(
      doc,
      specimen,
      config,
      2,
      2,
      labelWidth - 4,
      labelHeight - 4,
      sealBase64
    );
  }

  const filename = `etiqueta_10x8_${specimen.catalogNumber || 'excicata'}_${specimen.scientificName?.replace(/\s+/g, '_') || 'botanica'}.pdf`;
  doc.save(filename);
}
