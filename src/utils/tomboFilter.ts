import { Specimen } from '../types/botanical';

export interface TomboRange {
  type: 'range';
  raw: string;
  start: string;
  end: string;
  startNum?: number;
  endNum?: number;
}

export interface TomboSingle {
  type: 'single';
  raw: string;
  value: string;
  fieldPrefix?: string;
  num?: number;
}

export type TomboClause = TomboRange | TomboSingle;

/**
 * Removes accents/diacritics and converts to lowercase for accent-insensitive comparison
 */
function normalizeText(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Extracts pure consecutive digits and converts to integer.
 * e.g. "HBR-048291" -> 48291, "48291" -> 48291
 */
export function extractDigitsAsNumber(str: string): number | null {
  const match = str.match(/\d+/g);
  if (!match) return null;
  // Use the longest or last sequence of digits (usually the tombo number)
  const lastDigits = match[match.length - 1];
  const num = parseInt(lastDigits, 10);
  return isNaN(num) ? null : num;
}

/**
 * Normalizes string for loose matching (lowercase, no extra spaces or punctuation)
 */
export function normalizeTombo(str: string): string {
  return str.toLowerCase().replace(/[\s\-_.:/]/g, '');
}

/**
 * Parses user input containing individual tombos, ranges, free-text terms, or field:value filters separated by ';'
 */
export function parseTomboQuery(query: string): TomboClause[] {
  if (!query || !query.trim()) return [];

  const rawClauses = query
    .split(';')
    .map((c) => c.trim())
    .filter(Boolean);

  const clauses: TomboClause[] = [];

  for (const raw of rawClauses) {
    // Check if there is a field prefix like "familia:Fabaceae" or "tombo:048291-048294"
    let fieldPrefix: string | undefined;
    let effectiveRaw = raw;
    const prefixMatch = raw.match(/^([a-zA-ZÀ-ÿ_]+)\s*:\s*(.+)$/);
    if (prefixMatch) {
      fieldPrefix = normalizeText(prefixMatch[1]);
      effectiveRaw = prefixMatch[2].trim();
    }

    // 1. Check for range separators with spaces or words: " - ", " – ", " — ", " .. ", " a ", " até "
    const wordRangeMatch = effectiveRaw.match(
      /^(.*?)\s+(?:-|–|—|\.\.|\ba\b|\baté\b)\s+(.*?)$/i
    );

    // 2. Check for numeric range without spaces: e.g. "48291-48294" or "048291..048294"
    const numericRangeMatch = !wordRangeMatch
      ? effectiveRaw.match(/^([A-Za-z0-9_-]+?)(?:\.\.|-)([A-Za-z0-9_-]+)$/)
      : null;

    // Verify if it's really a range (both sides must contain digits, e.g. 48291-48294 or JAR048291 - JAR048294)
    let rangeMatch: RegExpMatchArray | null = null;
    const candidateMatch = wordRangeMatch || numericRangeMatch;
    if (candidateMatch && (!fieldPrefix || fieldPrefix === 'tombo' || fieldPrefix === 'registro')) {
      const p1 = candidateMatch[1].trim();
      const p2 = candidateMatch[2].trim();
      if (/\d/.test(p1) && /\d/.test(p2)) {
        rangeMatch = candidateMatch;
      }
    }

    if (rangeMatch) {
      const start = rangeMatch[1].trim();
      const end = rangeMatch[2].trim();
      const startNum = extractDigitsAsNumber(start);
      const endNum = extractDigitsAsNumber(end);

      clauses.push({
        type: 'range',
        raw,
        start,
        end,
        startNum: startNum ?? undefined,
        endNum: endNum ?? undefined,
      });
    } else {
      const num = extractDigitsAsNumber(effectiveRaw);
      clauses.push({
        type: 'single',
        raw,
        value: effectiveRaw,
        fieldPrefix,
        num: num ?? undefined,
      });
    }
  }

  return clauses;
}

/**
 * Checks if a specimen matches a single clause (tombo, range, prefixed field, or unified botanical search)
 */
export function matchesTomboClause(specimen: Specimen, clause: TomboClause): boolean {
  const specTomboRaw = (specimen.TOMBO || specimen.catalogNumber || '').trim();
  const specNorm = normalizeTombo(specTomboRaw);
  const specNum = extractDigitsAsNumber(specTomboRaw);

  if (clause.type === 'single') {
    const clauseNorm = normalizeTombo(clause.value);
    const qNorm = normalizeText(clause.value);

    // If user specified a field prefix (e.g., familia:Fabaceae, cidade:Quirinopolis, area:Serra, etc.)
    if (clause.fieldPrefix) {
      const p = clause.fieldPrefix;
      const matchFieldList = (fields: Array<string | number | undefined | null>) =>
        fields.some((f) => f !== undefined && f !== null && normalizeText(String(f)).includes(qNorm));

      if (p === 'tombo' || p === 'registro' || p === 'catalogo') {
        if (specNorm && specNorm === clauseNorm) return true;
        if (clause.num !== undefined && specNum !== null && clause.num === specNum) return true;
        return specNorm.includes(clauseNorm);
      }
      if (p === 'familia' || p === 'fam') {
        return matchFieldList([specimen.FAMÍLIA, specimen.family]);
      }
      if (p === 'genero' || p === 'gen') {
        const genFromSci = specimen.scientificName ? specimen.scientificName.split(' ')[0] : '';
        return matchFieldList([specimen.GÊNERO, genFromSci]);
      }
      if (p === 'especie' || p === 'sp' || p === 'taxon' || p === 'cientifico' || p === 'nome') {
        return matchFieldList([specimen.ESPÉCIE, specimen.scientificName, specimen.GÊNERO, specimen.vernacularName]);
      }
      if (p === 'autor' || p === 'autoria') {
        return matchFieldList([specimen.AUTHOR, specimen.scientificNameAuthorship]);
      }
      if (p === 'coletor' || p === 'col') {
        return matchFieldList([specimen.COLETOR, specimen.recordedBy, specimen['Nº COLETA'], specimen.recordNumber]);
      }
      if (p === 'coleta' || p === 'ncoleta' || p === 'numero') {
        return matchFieldList([specimen['Nº COLETA'], specimen.recordNumber]);
      }
      if (p === 'determinador' || p === 'det') {
        return matchFieldList([specimen.DETERMINAÇÃO, specimen.identifiedBy]);
      }
      if (p === 'area' || p === 'local' || p === 'localidade' || p === 'campo') {
        return matchFieldList([
          specimen['CAMPO ESPECIFICADO'],
          specimen['DESCRIÇÃO LOCALIDADE'],
          specimen['OBSERVAÇÃO LOCALIDADE'],
          specimen.locality,
          specimen.UC,
        ]);
      }
      if (p === 'uc' || p === 'conservacao') {
        const ucRaw = String(specimen.UC ?? '').trim();
        const isSim = ucRaw.toUpperCase() === 'X' || ucRaw.toLowerCase() === 'sim' || ucRaw.length > 1;
        const ucFormatted = isSim ? `sim ${ucRaw}` : 'nao';
        return matchFieldList([ucFormatted, specimen.UC]);
      }
      if (p === 'cidade' || p === 'municipio' || p === 'mun') {
        return matchFieldList([specimen.CIDADE, specimen.municipality]);
      }
      if (p === 'estado' || p === 'uf') {
        return matchFieldList([specimen.ESTADO, specimen.stateProvince]);
      }
      if (p === 'pais') {
        return matchFieldList([specimen.PAÍS, specimen.country]);
      }
      if (p === 'habitat' || p === 'ambiente' || p === 'fitofisionomia') {
        return matchFieldList([specimen.HABITAT, specimen.habitat]);
      }
      if (p === 'habito' || p === 'porte' || p === 'forma') {
        return matchFieldList([specimen.HÁBITO, specimen.plantDescription]);
      }
      if (p === 'fenologia' || p === 'flores' || p === 'frutos') {
        return matchFieldList([specimen.FLORES, specimen.FRUTOS, specimen.phenology]);
      }
      if (p === 'ano' || p === 'data') {
        return matchFieldList([specimen.ANO, specimen.eventDateFormatted, specimen.eventDate, specimen.DATA]);
      }
      if (p === 'projeto' || p === 'proj') {
        return matchFieldList([specimen.projeto, specimen.project]);
      }
      if (p === 'notas' || p === 'obs' || p === 'observacao') {
        return matchFieldList([specimen.OBS, specimen.plantDescription]);
      }
    }

    // Exact string match on tombo (ignoring case, spaces and hyphens)
    if (specNorm && specNorm === clauseNorm) return true;

    // Numeric match on tombo: if both have extractable numbers and they match
    if (clause.num !== undefined && specNum !== null && clause.num === specNum) {
      return true;
    }

    // Direct substring if user typed part of tombo
    if (clauseNorm.length >= 2 && specNorm.includes(clauseNorm)) {
      return true;
    }

    // Unified search across all important botanical & collection fields (accent-insensitive)
    if (qNorm) {
      const searchableFields = [
        specimen.scientificName,
        specimen.family,
        specimen.FAMÍLIA,
        specimen.GÊNERO,
        specimen.ESPÉCIE,
        specimen.CF,
        specimen.AUTHOR,
        specimen.scientificNameAuthorship,
        specimen.vernacularName,
        specimen.catalogNumber,
        specimen.TOMBO,
        specimen['CAMPO ESPECIFICADO'],
        specimen['DESCRIÇÃO LOCALIDADE'],
        specimen['OBSERVAÇÃO LOCALIDADE'],
        specimen.locality,
        specimen.UC,
        specimen.municipality,
        specimen.CIDADE,
        specimen.stateProvince,
        specimen.ESTADO,
        specimen.PAÍS,
        specimen.country,
        specimen.recordedBy,
        specimen.COLETOR,
        specimen.recordNumber,
        specimen['Nº COLETA'],
        specimen.identifiedBy,
        specimen.DETERMINAÇÃO,
        specimen.HABITAT,
        specimen.habitat,
        specimen.HÁBITO,
        specimen.plantDescription,
        specimen.FLORES,
        specimen.FRUTOS,
        specimen.phenology,
        specimen.OBS,
        specimen.projeto,
        specimen.project,
        specimen.ANO,
        specimen.eventDateFormatted,
        specimen.eventDate,
        specimen['COLEÇÃO DESTINO'],
        specimen.duplicates,
      ];
      if (searchableFields.some((f) => f !== undefined && f !== null && normalizeText(String(f)).includes(qNorm))) {
        return true;
      }
    }

    return false;
  }

  // RANGE MATCH
  if (clause.type === 'range') {
    // 1. Numeric Range: if both start and end have valid numbers
    if (clause.startNum !== undefined && clause.endNum !== undefined && specNum !== null) {
      const min = Math.min(clause.startNum, clause.endNum);
      const max = Math.max(clause.startNum, clause.endNum);

      if (specNum >= min && specNum <= max) {
        return true;
      }
    }

    // 2. String comparison fallback
    const startNorm = normalizeTombo(clause.start);
    const endNorm = normalizeTombo(clause.end);
    if (startNorm && endNorm) {
      const minStr = startNorm.localeCompare(endNorm) <= 0 ? startNorm : endNorm;
      const maxStr = startNorm.localeCompare(endNorm) <= 0 ? endNorm : startNorm;
      if (specNorm.localeCompare(minStr) >= 0 && specNorm.localeCompare(maxStr) <= 0) {
        return true;
      }
    }

    return false;
  }

  return false;
}

/**
 * Evaluates whether a specimen matches the semicolon-separated query
 */
export function isSpecimenMatchingTomboQuery(specimen: Specimen, query: string): boolean {
  const clauses = parseTomboQuery(query);
  if (clauses.length === 0) return true; // Empty query means no filter

  // OR relationship: specimen matches if it matches ANY clause
  return clauses.some((clause) => matchesTomboClause(specimen, clause));
}

/**
 * Filters a list of specimens by tombo query string
 */
export function filterSpecimensByTomboQuery(specimens: Specimen[], query: string): Specimen[] {
  if (!query || !query.trim()) return specimens;
  const clauses = parseTomboQuery(query);
  if (clauses.length === 0) return specimens;

  return specimens.filter((s) => clauses.some((c) => matchesTomboClause(s, c)));
}

/**
 * Returns detailed analysis of the unified query:
 * - matched specimens
 * - total count
 * - parsed clauses
 */
export function getTomboFilterResult(specimens: Specimen[], query: string) {
  const clauses = parseTomboQuery(query);
  const isQueryActive = clauses.length > 0;

  let matched: Specimen[] = specimens;
  if (isQueryActive) {
    if (clauses.length === 1) {
      matched = specimens.filter((s) => matchesTomboClause(s, clauses[0]));
    } else {
      // Check if all clauses are tombo ranges or numbers (union OR) vs combined attribute filters (AND with OR fallback)
      const allTomboOrRange = clauses.every(
        (c) =>
          c.type === 'range' ||
          (c.type === 'single' &&
            (!c.fieldPrefix || c.fieldPrefix === 'tombo' || c.fieldPrefix === 'registro') &&
            c.num !== undefined)
      );

      if (allTomboOrRange) {
        matched = specimens.filter((s) => clauses.some((c) => matchesTomboClause(s, c)));
      } else {
        const andMatched = specimens.filter((s) => clauses.every((c) => matchesTomboClause(s, c)));
        matched =
          andMatched.length > 0
            ? andMatched
            : specimens.filter((s) => clauses.some((c) => matchesTomboClause(s, c)));
      }
    }
  }

  const matchedIds = new Set(matched.map((s) => s.id));

  return {
    isQueryActive,
    clauses,
    matchedCount: matched.length,
    totalCount: specimens.length,
    matchedSpecimens: matched,
    matchedIds,
  };
}
