import { Specimen, AuditIssue, HerbariumDatabaseColumns } from '../types/botanical';

export const DATABASE_COLUMNS = [
  'TOMBO',
  'FAMÍLIA',
  'GÊNERO',
  'CF',
  'ESPÉCIE',
  'AUTHOR',
  'PAÍS',
  'ESTADO',
  'CIDADE',
  'CAMPO ESPECIFICADO',
  'UC',
  'LATITUDE',
  'LONGITUDE',
  'lat_grau',
  'lat_min',
  'lat_seg',
  'ns',
  'long_grau',
  'long_min',
  'long_seg',
  'ew',
  'ALTITUDE',
  'UN',
  'DESCRIÇÃO LOCALIDADE',
  'FLORES',
  'FRUTOS',
  'ALTURA',
  'UN ALT',
  'COLETOR',
  'Nº COLETA',
  'DIA',
  'MÊS',
  'ANO',
  'DETERMINAÇÃO',
  'DIA_DET',
  'MÊS_DET',
  'ANO_DET',
  'COLEÇÃO ORIGEM',
  'COLEÇÃO DESTINO',
  'QTDE DUPLICATA',
  'OBSERVAÇÃO LOCALIDADE',
  'projeto',
  'HABITAT',
  'HÁBITO',
  'OBS',
  'RESPONSÁVEL',
  'DATA'
] as const;

/**
 * Converts month (number 1-12 or Roman numeral I-XII) to 2-digit Arabic numeral (01-12)
 */
export function getArabicMonth(monthValue: number | string): string {
  if (monthValue === undefined || monthValue === null || monthValue === '') return '';
  const romanMonths = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
  const trimmed = String(monthValue).trim().toUpperCase();
  const romanIdx = romanMonths.indexOf(trimmed);
  if (romanIdx !== -1) {
    return String(romanIdx + 1).padStart(2, '0');
  }
  const num = typeof monthValue === 'number' ? monthValue : parseInt(trimmed, 10);
  if (!isNaN(num) && num >= 1 && num <= 12) {
    return String(num).padStart(2, '0');
  }
  return trimmed;
}

/**
 * Kept for backwards compatibility — returns 2-digit Arabic month (01-12)
 */
export function getRomanMonth(monthIndex: number | string): string {
  return getArabicMonth(monthIndex);
}

/**
 * Formats day, month, year into DD/MM/YYYY with Arabic numerals (e.g. 14/08/2023)
 */
export function formatBotanicalDateParts(
  day?: string | number,
  month?: string | number,
  year?: string | number
): string {
  if (!year && !month && !day) return '';
  const d = day !== undefined && day !== null && String(day).trim() !== ''
    ? String(parseInt(String(day), 10) || day).padStart(2, '0')
    : '';
  const m = month !== undefined && month !== null && String(month).trim() !== ''
    ? getArabicMonth(month)
    : '';
  const y = year !== undefined && year !== null && String(year).trim() !== ''
    ? String(year).trim()
    : '';
  return [d, m, y].filter(Boolean).join('/');
}

/**
 * Formats a generic date string into DD/MM/YYYY with Arabic numerals (e.g., "14/08/2023")
 */
export function formatBotanicalDate(dateStr?: string): string {
  if (!dateStr) return '';
  const trimmed = String(dateStr).trim();
  if (!trimmed) return '';

  // ISO YYYY-MM-DD
  if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(trimmed)) {
    const [year, month, day] = trimmed.split('-');
    return formatBotanicalDateParts(day, month, year);
  }

  // DD/MM/YYYY or D/M/YYYY
  if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(trimmed)) {
    const [day, month, year] = trimmed.split('/');
    return formatBotanicalDateParts(day, month, year);
  }

  // DD.MM.YYYY or DD.ROMAN.YYYY or ROMAN.YYYY
  if (trimmed.includes('.') || trimmed.includes('-') || trimmed.includes('/')) {
    const parts = trimmed.split(/[.\-/]/).filter(Boolean);
    if (parts.length === 3) {
      // Check if first part is 4-digit year
      if (/^\d{4}$/.test(parts[0])) {
        return formatBotanicalDateParts(parts[2], parts[1], parts[0]);
      }
      return formatBotanicalDateParts(parts[0], parts[1], parts[2]);
    }
    if (parts.length === 2) {
      if (/^\d{4}$/.test(parts[0])) {
        return formatBotanicalDateParts('', parts[1], parts[0]);
      }
      return formatBotanicalDateParts('', parts[0], parts[1]);
    }
  }

  return trimmed;
}

/**
 * Converts decimal degrees to Degrees Minutes Seconds (DMS)
 */
export function decimalToDms(deg: number, isLatitude: boolean): {
  deg: number;
  min: number;
  sec: number;
  dir: string;
  formatted: string;
} {
  if (isNaN(deg)) return { deg: 0, min: 0, sec: 0, dir: '', formatted: '' };
  const absolute = Math.abs(deg);
  const degrees = Math.floor(absolute);
  const minutesNotTruncated = (absolute - degrees) * 60;
  const minutes = Math.floor(minutesNotTruncated);
  const seconds = Math.round((minutesNotTruncated - minutes) * 60);

  const direction = isLatitude ? (deg >= 0 ? 'N' : 'S') : (deg >= 0 ? 'E' : 'W');
  const formatted = `${degrees}°${minutes.toString().padStart(2, '0')}'${seconds.toString().padStart(2, '0')}"${direction}`;

  return {
    deg: degrees,
    min: minutes,
    sec: seconds,
    dir: direction,
    formatted,
  };
}

/**
 * Parses a single coordinate value (which may be a decimal number, a decimal string with '.' or ',',
 * or a GMS/DMS string like `17°47'29.4"S`, `50°55'41"W`, `17 47 29 S`, etc.) into decimal degrees.
 */
export function parseCoordinateValueToDecimal(
  rawVal: unknown,
  isLatitude: boolean,
  fallbackDir?: string
): number {
  if (rawVal === undefined || rawVal === null || rawVal === '') return NaN;
  if (typeof rawVal === 'number') return rawVal;

  const str = String(rawVal).trim();
  if (!str) return NaN;

  // Detect hemisphere letter (N, S, E, L, W, O) or explicit negative sign
  const hasSouthOrWest =
    /[SWO]/i.test(str) ||
    str.startsWith('-') ||
    (!/[NEL]/i.test(str) &&
      fallbackDir &&
      /^[SWO]$/i.test(fallbackDir.trim()));
  const hasNorthOrEast =
    /[NEL]/i.test(str) ||
    (!/[SWO]/i.test(str) &&
      fallbackDir &&
      /^[NEL]$/i.test(fallbackDir.trim()));

  // Check if it is a simple decimal number (optional sign, digits, optional '.' or ',', optional ° and N/S/E/W)
  const simpleDecMatch = str.match(
    /^([+-]?\d+(?:[.,]\d+)?)\s*[°º]?\s*([NSEWLO])?$/i
  );
  if (simpleDecMatch) {
    const val = parseFloat(simpleDecMatch[1].replace(',', '.'));
    if (isNaN(val)) return NaN;
    if (val < 0) return val;
    if (hasSouthOrWest && !hasNorthOrEast) return -Math.abs(val);
    return val;
  }

  // Otherwise parse as GMS / DMS (e.g. 17°47'29.4"S, S 17° 47' 29,4", 17 47 29 S)
  const numTokens = str.match(/\d+(?:[.,]\d+)?/g);
  if (!numTokens || numTokens.length === 0) return NaN;

  const deg = parseFloat(numTokens[0].replace(',', '.')) || 0;
  const min = numTokens[1] ? parseFloat(numTokens[1].replace(',', '.')) || 0 : 0;
  const sec = numTokens[2] ? parseFloat(numTokens[2].replace(',', '.')) || 0 : 0;

  const absDec = deg + min / 60 + sec / 3600;
  const maxAllowed = isLatitude ? 90 : 180;
  if (absDec > maxAllowed) return NaN;

  // Default to South/West in Brazil if GMS has no hemisphere letter and no '+' sign
  const sign =
    hasNorthOrEast && !hasSouthOrWest
      ? 1
      : hasSouthOrWest || !str.startsWith('+')
      ? -1
      : 1;

  return sign * absDec;
}

/**
 * Extracts decimal coordinates { lat, lon } from either LATITUDE/LONGITUDE columns (supporting both Decimal and GMS)
 * or dedicated DMS columns (lat_grau, lat_min, lat_seg, ns, long_grau, long_min, long_seg, ew).
 */
export function extractDecimalCoordinates(
  specimen: Partial<Specimen>
): { lat: number; lon: number } | null {
  let lat = parseCoordinateValueToDecimal(
    specimen.LATITUDE ?? specimen.latitude,
    true,
    specimen.ns
  );
  let lon = parseCoordinateValueToDecimal(
    specimen.LONGITUDE ?? specimen.longitude,
    false,
    specimen.ew
  );

  // If LATITUDE/LONGITUDE columns are empty, try dedicated GMS columns (lat_grau, long_grau)
  if (isNaN(lat) && specimen.lat_grau !== undefined && String(specimen.lat_grau).trim() !== '') {
    const deg = Math.abs(parseFloat(String(specimen.lat_grau).replace(',', '.')));
    const min = Math.abs(parseFloat(String(specimen.lat_min || 0).replace(',', '.')) || 0);
    const seg = Math.abs(parseFloat(String(specimen.lat_seg || 0).replace(',', '.')) || 0);
    if (!isNaN(deg)) {
      const dir = String(specimen.ns || 'S').trim().toUpperCase();
      const sign = dir === 'N' ? 1 : -1;
      lat = sign * (deg + min / 60 + seg / 3600);
    }
  }

  if (isNaN(lon) && specimen.long_grau !== undefined && String(specimen.long_grau).trim() !== '') {
    const deg = Math.abs(parseFloat(String(specimen.long_grau).replace(',', '.')));
    const min = Math.abs(parseFloat(String(specimen.long_min || 0).replace(',', '.')) || 0);
    const seg = Math.abs(parseFloat(String(specimen.long_seg || 0).replace(',', '.')) || 0);
    if (!isNaN(deg)) {
      const dir = String(specimen.ew || 'W').trim().toUpperCase();
      const sign = dir === 'E' || dir === 'L' ? 1 : -1;
      lon = sign * (deg + min / 60 + seg / 3600);
    }
  }

  if (isNaN(lat) || isNaN(lon) || (lat === 0 && lon === 0)) {
    return null;
  }

  return {
    lat: Number(lat.toFixed(6)),
    lon: Number(lon.toFixed(6)),
  };
}

/**
 * Ensures the text always starts with an uppercase letter at the beginning of a sentence
 * (start of string, or after '.', '!', '?') and immediately after a colon (':').
 */
export function capitalizeSentencesAndAfterColon(text?: string | number): string {
  const raw = String(text ?? '').trim();
  if (!raw) return '';

  // 1. Capitalize the very first letter of the string
  let result = raw.replace(
    /^(\s*[(["'«“‘]*)([a-zà-öø-ÿ])/u,
    (_match, prefix, ch) => `${prefix}${ch.toUpperCase()}`
  );

  // 2. Capitalize the first letter after any colon ':'
  result = result.replace(
    /(:\s*[(["'«“‘]*)([a-zà-öø-ÿ])/gu,
    (_match, prefix, ch) => `${prefix}${ch.toUpperCase()}`
  );

  // 3. Capitalize the first letter after sentence-ending punctuation (., !, ?),
  // skipping common botanical/metric abbreviations like alt., cf., aff., sp., s.n., s.d., obs., loc.
  result = result.replace(
    /(^|[\s(])([A-Za-zÀ-ÿ]*)([.!?])(\s+[(["'«“‘]*)([a-zà-öø-ÿ])/gu,
    (fullMatch, lead, wordBeforeDot, punct, spaceAfter, nextChar) => {
      if (punct === '.') {
        const abbr = String(wordBeforeDot || '').toLowerCase();
        const skipAbbrs = new Set([
          'cf',
          'aff',
          'sp',
          'spp',
          'ssp',
          'subsp',
          'var',
          'f',
          'alt',
          'ca',
          'aprox',
          'approx',
          'obs',
          'loc',
          'dr',
          'dra',
          'prof',
          'st',
          'sto',
          'sta',
          's',
          'n',
          'd',
        ]);
        if (skipAbbrs.has(abbr)) {
          return fullMatch;
        }
      }
      return `${lead}${wordBeforeDot}${punct}${spaceAfter}${nextChar.toUpperCase()}`;
    }
  );

  return result;
}

export interface CoordinateFormatResult {
  original: string;
  formatted: string;
  hadNegativeSign: boolean;
  latHadNegative: boolean;
  lonHadNegative: boolean;
  latGrauHadNegative: boolean;
  longGrauHadNegative: boolean;
  cleanedLat: string;
  cleanedLon: string;
  cleanedLatGrau: string;
  cleanedLongGrau: string;
}

/**
 * Strips an erroneous leading minus sign from a GMS / cardinal coordinate
 * (e.g. "-18º34'54.724" -> "18º34'54.724", "-18º37'11.46\"S" -> "18º37'11.46\"S"),
 * while leaving valid negative decimal degrees (e.g. "-18.24073") untouched.
 */
function stripNegativeFromDmsCoord(raw: string): { value: string; stripped: boolean } {
  const trimmed = raw.trim();
  if (!trimmed) return { value: '', stripped: false };

  const hasLeadingMinus = /^[-−–]\s*/.test(trimmed);
  const isDmsOrCardinal = /[°º'"′″]|[NSEWO]\s*$/i.test(trimmed);

  if (hasLeadingMinus && isDmsOrCardinal) {
    return {
      value: trimmed.replace(/^[-−–]\s*/, ''),
      stripped: true,
    };
  }

  return { value: trimmed, stripped: false };
}

/**
 * Formats coordinates from a specimen and detects if a leading minus sign (-)
 * had to be removed from GMS / cardinal coordinates so the UI can warn the user to update the DB.
 */
export function formatCoordinatesWithCheck(
  specimen: Partial<Specimen>
): CoordinateFormatResult {
  const rawLat = String(specimen.LATITUDE ?? specimen.latitude ?? '').trim();
  const rawLon = String(specimen.LONGITUDE ?? specimen.longitude ?? '').trim();

  if (rawLat || rawLon) {
    const latRes = stripNegativeFromDmsCoord(rawLat);
    const lonRes = stripNegativeFromDmsCoord(rawLon);

    const original = [rawLat, rawLon].filter(Boolean).join(', ');
    const formatted = [latRes.value, lonRes.value].filter(Boolean).join(', ');

    return {
      original,
      formatted,
      hadNegativeSign: latRes.stripped || lonRes.stripped,
      latHadNegative: latRes.stripped,
      lonHadNegative: lonRes.stripped,
      latGrauHadNegative: false,
      longGrauHadNegative: false,
      cleanedLat: latRes.value,
      cleanedLon: lonRes.value,
      cleanedLatGrau: String(specimen.lat_grau ?? '').trim(),
      cleanedLongGrau: String(specimen.long_grau ?? '').trim(),
    };
  }

  // Fallback to dedicated GMS columns if LATITUDE and LONGITUDE are blank
  const rawLatGrau =
    specimen.lat_grau !== undefined ? String(specimen.lat_grau).trim() : '';
  const rawLongGrau =
    specimen.long_grau !== undefined ? String(specimen.long_grau).trim() : '';
  const hasLatGms = rawLatGrau !== '';
  const hasLonGms = rawLongGrau !== '';

  if (hasLatGms || hasLonGms) {
    const latGrauNeg = /^[-−–]\s*/.test(rawLatGrau);
    const longGrauNeg = /^[-−–]\s*/.test(rawLongGrau);
    const cleanLatGrau = latGrauNeg ? rawLatGrau.replace(/^[-−–]\s*/, '') : rawLatGrau;
    const cleanLongGrau = longGrauNeg ? rawLongGrau.replace(/^[-−–]\s*/, '') : rawLongGrau;

    const buildDms = (
      grau: string,
      minVal: string | number | undefined,
      segVal: string | number | undefined,
      dirVal: string | undefined
    ) => {
      if (!grau) return '';
      const minStr =
        minVal !== undefined && String(minVal).trim() !== ''
          ? `${String(minVal).trim()}'`
          : '';
      const segStr =
        segVal !== undefined && String(segVal).trim() !== ''
          ? `${String(segVal).trim()}"`
          : '';
      const dirStr = dirVal ? String(dirVal).trim() : '';
      return `${grau}°${minStr}${segStr}${dirStr}`;
    };

    const origLatStr = buildDms(rawLatGrau, specimen.lat_min, specimen.lat_seg, specimen.ns);
    const origLonStr = buildDms(rawLongGrau, specimen.long_min, specimen.long_seg, specimen.ew);
    const cleanLatStr = buildDms(cleanLatGrau, specimen.lat_min, specimen.lat_seg, specimen.ns);
    const cleanLonStr = buildDms(cleanLongGrau, specimen.long_min, specimen.long_seg, specimen.ew);

    return {
      original: [origLatStr, origLonStr].filter(Boolean).join(', '),
      formatted: [cleanLatStr, cleanLonStr].filter(Boolean).join(', '),
      hadNegativeSign: latGrauNeg || longGrauNeg,
      latHadNegative: false,
      lonHadNegative: false,
      latGrauHadNegative: latGrauNeg,
      longGrauHadNegative: longGrauNeg,
      cleanedLat: '',
      cleanedLon: '',
      cleanedLatGrau: cleanLatGrau,
      cleanedLongGrau: cleanLongGrau,
    };
  }

  return {
    original: '',
    formatted: '',
    hadNegativeSign: false,
    latHadNegative: false,
    lonHadNegative: false,
    latGrauHadNegative: false,
    longGrauHadNegative: false,
    cleanedLat: '',
    cleanedLon: '',
    cleanedLatGrau: '',
    cleanedLongGrau: '',
  };
}

/**
 * Returns the specimen's formatted coordinates for labels & PDFs:
 * - Removes any erroneous leading "-" sign from GMS/cardinal coordinates.
 * - Preserves valid negative decimal coordinates.
 */
export function formatCoordinatesFromSpecimen(specimen: Partial<Specimen>): string {
  return formatCoordinatesWithCheck(specimen).formatted;
}

/**
 * Standard coordinate string helper (preserves raw values)
 */
export function formatCoordinates(lat: string | number, lng: string | number): string {
  const rawLat = String(lat ?? '').trim();
  const rawLng = String(lng ?? '').trim();
  return [rawLat, rawLng].filter(Boolean).join(', ');
}

/**
 * Formats the Herbarium Acronym + Catalog Number (Sigla do Herbário + TOMBO)
 * e.g. "JAR048291" (removes hyphens and spaces between acronym and number)
 */
export function formatSiglaTombo(sigla?: string, tombo?: string): string {
  const cleanSigla = (sigla || '').trim();
  const cleanTombo = (tombo || '').trim();
  if (!cleanTombo) return cleanSigla;
  if (!cleanSigla) return cleanTombo.replace(/[-_\s]+/g, '');
  if (cleanTombo.toUpperCase().startsWith(cleanSigla.toUpperCase())) {
    const rest = cleanTombo.slice(cleanSigla.length).replace(/^[-_\s]+/, '');
    return `${cleanSigla}${rest}`;
  }
  return `${cleanSigla}${cleanTombo.replace(/^[-_\s]+/, '')}`;
}

/**
 * Formats UC (Unidade de Conservação) field:
 * - "Sim" if marked with "X" or "x"
 * - "Não" if blank/empty
 * - Otherwise returns the exact text written in the field (capitalized at start and after ':')
 */
export function formatUcDisplay(uc?: string | number): string {
  const raw = String(uc ?? '').trim();
  if (!raw) return 'Não';
  if (raw.toUpperCase() === 'X') return 'Sim';
  return capitalizeSentencesAndAfterColon(raw);
}

export interface CollectorFormatResult {
  original: string;
  formatted: string;
  /**
   * True ONLY when the initials/given names appeared before the surname (e.g. "I.L. Morais"),
   * so we don't warn when the database already has "Morais, I.L." (surname first).
   */
  wasCorrected: boolean;
}

/**
 * Converts a sequence of given-name or initial tokens into compact UPPERCASE initials.
 * Examples:
 * - ["I.L."] -> "I.L."
 * - ["I.", "L."] -> "I.L."
 * - ["Isa", "Lúcia"] -> "I.L."
 * - ["Carlos", "F."] -> "C.F."
 */
function tokensToUppercaseInitials(tokens: string[]): string {
  const prepositions = new Set(['de', 'da', 'do', 'dos', 'das', 'e']);
  const initials: string[] = [];

  for (const rawTok of tokens) {
    const tok = rawTok.trim();
    if (!tok || prepositions.has(tok.toLowerCase())) continue;

    // If token contains dots (e.g. "I.L." or "I.L" or "J.") or is all-uppercase short initials (e.g. "IL")
    if (tok.includes('.')) {
      const parts = tok
        .split('.')
        .map((p) => p.trim())
        .filter(Boolean);
      for (const p of parts) {
        if (prepositions.has(p.toLowerCase())) continue;
        initials.push(`${p[0].toUpperCase()}.`);
      }
    } else if (/^[A-ZÀ-Ý]{1,3}$/.test(tok)) {
      for (const ch of tok) {
        initials.push(`${ch.toUpperCase()}.`);
      }
    } else {
      initials.push(`${tok[0].toUpperCase()}.`);
    }
  }

  return initials.join('');
}

function isInitialsOnlyToken(tok: string): boolean {
  const t = tok.trim();
  if (!t) return false;
  return /^[A-Za-zÀ-ÿ](?:\.[A-Za-zÀ-ÿ])*\.?$/.test(t);
}

/**
 * Formats a single person name (Collector or Determiner) into UPPERCASE "SOBRENOME, INICIAIS".
 * Also detects whether the initials/given name appeared before the surname (`hadInitialsFirst`).
 * Examples:
 * - "I.L. Morais" -> { formatted: "MORAIS, I.L.", hadInitialsFirst: true }
 * - "Morais, I.L." -> { formatted: "MORAIS, I.L.", hadInitialsFirst: false }
 * - "MORAIS, I.L." -> { formatted: "MORAIS, I.L.", hadInitialsFirst: false }
 */
function formatSingleCollectorName(rawPart: string): {
  formatted: string;
  hadInitialsFirst: boolean;
} {
  const trimmed = rawPart.trim();
  if (!trimmed) return { formatted: '', hadInitialsFirst: false };
  if (/^(?:s\.?\s*n\.?|coletor\s+s\.?\s*n\.?)$/i.test(trimmed)) {
    return { formatted: 's.n.', hadInitialsFirst: false };
  }

  // Preserve "et al." at the end if present
  let hasEtAl = false;
  let core = trimmed;
  if (/\bet\.?\s*al\.?$/i.test(core)) {
    hasEtAl = true;
    core = core.replace(/\s*\bet\.?\s*al\.?$/i, '').trim();
  }

  // Case 1: Already has a comma (e.g. "Morais, I.L." or "MORAIS, I.L.")
  if (core.includes(',')) {
    const [beforeComma, ...afterParts] = core.split(',');
    const firstSegment = beforeComma.trim();
    const restRaw = afterParts.join(',').trim();

    // Check if someone accidentally wrote "I.L., Morais" (initials before comma)
    const firstTokens = firstSegment.split(/\s+/).filter(Boolean);
    if (firstTokens.length > 0 && firstTokens.every(isInitialsOnlyToken) && restRaw) {
      const surname = restRaw.toUpperCase();
      const initials = tokensToUppercaseInitials(firstTokens);
      return {
        formatted: `${surname}, ${initials}${hasEtAl ? ' et al.' : ''}`,
        hadInitialsFirst: true,
      };
    }

    const surname = firstSegment.toUpperCase();
    if (!restRaw) {
      return {
        formatted: `${surname}${hasEtAl ? ' et al.' : ''}`,
        hadInitialsFirst: false,
      };
    }
    const restTokens = restRaw.split(/\s+/).filter(Boolean);
    const formattedInitials = tokensToUppercaseInitials(restTokens);
    return {
      formatted: `${surname}, ${formattedInitials}${hasEtAl ? ' et al.' : ''}`,
      hadInitialsFirst: false, // Surname was already first (e.g. "Morais, I.L."), no need to warn!
    };
  }

  // Case 2: Attached initials without space before surname, e.g. "I.L.Morais"
  const attachedMatch = core.match(/^((?:[A-Za-zÀ-ÿ]\.)+)([A-Za-zÀ-ÿ]{2,})$/);
  if (attachedMatch) {
    const initials = tokensToUppercaseInitials([attachedMatch[1]]);
    const surname = attachedMatch[2].toUpperCase();
    return {
      formatted: `${surname}, ${initials}${hasEtAl ? ' et al.' : ''}`,
      hadInitialsFirst: true,
    };
  }

  // Case 3: Space-separated tokens without comma, e.g. "I.L. Morais" or "I. L. Morais"
  const tokens = core.split(/\s+/).filter(Boolean);
  if (tokens.length === 1) {
    return {
      formatted: `${tokens[0].toUpperCase()}${hasEtAl ? ' et al.' : ''}`,
      hadInitialsFirst: false,
    };
  }

  // Check if surname is already first and remaining tokens are initials (e.g. "Morais I.L.")
  if (
    !isInitialsOnlyToken(tokens[0]) &&
    tokens.slice(1).every(isInitialsOnlyToken)
  ) {
    const surname = tokens[0].toUpperCase();
    const initials = tokensToUppercaseInitials(tokens.slice(1));
    return {
      formatted: `${surname}, ${initials}${hasEtAl ? ' et al.' : ''}`,
      hadInitialsFirst: false,
    };
  }

  const suffixes = new Set(['FILHO', 'NETO', 'JUNIOR', 'JÚNIOR', 'SOBRINHO']);
  let surnameTokens: string[];
  let givenTokens: string[];

  if (tokens.length >= 3 && suffixes.has(tokens[tokens.length - 1].toUpperCase())) {
    surnameTokens = tokens.slice(-2);
    givenTokens = tokens.slice(0, -2);
  } else {
    surnameTokens = tokens.slice(-1);
    givenTokens = tokens.slice(0, -1);
  }

  // Strip trailing prepositions (de, da, do, dos, das) from givenTokens
  while (
    givenTokens.length > 1 &&
    /^(?:de|da|do|dos|das)$/i.test(givenTokens[givenTokens.length - 1])
  ) {
    givenTokens.pop();
  }

  const surname = surnameTokens.join(' ').toUpperCase();
  const formattedInitials = tokensToUppercaseInitials(givenTokens);

  return {
    formatted: formattedInitials
      ? `${surname}, ${formattedInitials}${hasEtAl ? ' et al.' : ''}`
      : `${surname}${hasEtAl ? ' et al.' : ''}`,
    hadInitialsFirst: true,
  };
}

/**
 * Formats a collector or determiner string (supporting single or multiple people separated by ';', '&', or ' e ')
 * so it is ALWAYS in UPPERCASE "SOBRENOME, INICIAIS" (e.g. "I.L. Morais" or "Morais, I.L." -> "MORAIS, I.L.").
 * Returns `wasCorrected: true` ONLY when the initials/given names appeared first (e.g. "I.L. Morais"),
 * and `wasCorrected: false` when the surname was already first (e.g. "Morais, I.L.").
 */
export function formatCollectorName(rawCollector?: string): CollectorFormatResult {
  const original = String(rawCollector ?? '').trim();
  if (!original) {
    return { original: '', formatted: 's.n.', wasCorrected: false };
  }
  if (/^(?:s\.?\s*n\.?|coletor\s+s\.?\s*n\.?)$/i.test(original)) {
    return { original, formatted: 's.n.', wasCorrected: false };
  }

  // Split multiple people while keeping separators (';', '&', ' e ')
  const parts = original.split(/(\s*;\s*|\s+&\s+|\s+e\s+)/i);
  let anyHadInitialsFirst = false;

  const formattedParts = parts.map((segment, idx) => {
    // Odd indices are the matched separators
    if (idx % 2 === 1) return /^\s*(?:&|e)\s*$/i.test(segment) ? ' e ' : segment;
    const res = formatSingleCollectorName(segment);
    if (res.hadInitialsFirst) {
      anyHadInitialsFirst = true;
    }
    return res.formatted;
  });

  const formatted = formattedParts.join('').trim();

  return {
    original,
    formatted,
    wasCorrected: anyHadInitialsFirst,
  };
}

/**
 * Formats FLORES field:
 * - If marked with "X" or "x", returns "Flor presente"
 * - Otherwise removes repeated leading words ("Flores", "Flor") and capitalizes after ':'
 */
export function formatFloresValue(flores?: string): string {
  if (!flores) return '';
  let cleaned = String(flores).trim();
  if (!cleaned) return '';

  if (cleaned.toUpperCase() === 'X') {
    return 'Flor presente';
  }

  while (/^(?:flores|flor)\b/i.test(cleaned)) {
    cleaned = cleaned.replace(/^(?:flores|flor)\b[\s:,-]*/i, '').trim();
  }
  cleaned = cleaned.replace(/\.+$/, '').trim();

  if (cleaned.toUpperCase() === 'X') {
    return 'Flor presente';
  }

  return cleaned
    ? capitalizeSentencesAndAfterColon(`Flores: ${cleaned}`)
    : 'Flores';
}

/**
 * Formats FRUTOS field:
 * - If marked with "X" or "x", returns "Fruto presente"
 * - Otherwise removes repeated leading words ("Frutos", "Fruto") and capitalizes after ':'
 */
export function formatFrutosValue(frutos?: string): string {
  if (!frutos) return '';
  let cleaned = String(frutos).trim();
  if (!cleaned) return '';

  if (cleaned.toUpperCase() === 'X') {
    return 'Fruto presente';
  }

  while (/^(?:frutos|fruto)\b/i.test(cleaned)) {
    cleaned = cleaned.replace(/^(?:frutos|fruto)\b[\s:,-]*/i, '').trim();
  }
  cleaned = cleaned.replace(/\.+$/, '').trim();

  if (cleaned.toUpperCase() === 'X') {
    return 'Fruto presente';
  }

  return cleaned
    ? capitalizeSentencesAndAfterColon(`Frutos: ${cleaned}`)
    : 'Frutos';
}

/**
 * Cleans free-text phenology strings from repeated prefixes and capitalizes sentences/after ':'
 */
export function cleanPhenologyText(text?: string): string {
  if (!text) return '';
  const cleaned = String(text)
    .trim()
    .replace(/^fenologia\b[\s:,-]*/i, '')
    .replace(/\bFlores\s*:\s*(?:flores|flor)\b[\s:,-]*/gi, 'Flores: ')
    .replace(/\bFrutos\s*:\s*(?:frutos|fruto)\b[\s:,-]*/gi, 'Frutos: ')
    .replace(/\.+$/, '')
    .trim();
  return capitalizeSentencesAndAfterColon(cleaned);
}

/**
 * Returns the number of duplicate specimens (QTDE DUPLICATA) as a non-negative integer
 */
export function getDuplicateCount(specimen: Partial<Specimen>): number {
  const raw = specimen['QTDE DUPLICATA'];
  if (raw === undefined || raw === null || raw === '') return 0;
  const parsed = parseInt(String(raw).trim(), 10);
  return isNaN(parsed) || parsed < 0 ? 0 : parsed;
}

/**
 * Expands a list of specimens so each specimen with duplicates generates
 * 1 main label + N additional labels (where N = QTDE DUPLICATA).
 */
export function expandSpecimensWithDuplicates(
  specimens: Specimen[],
  includeDuplicates: boolean = true
): Specimen[] {
  if (!includeDuplicates) return specimens;
  const expanded: Specimen[] = [];
  for (const spec of specimens) {
    const dupCount = getDuplicateCount(spec);
    const totalCopies = 1 + dupCount;
    for (let i = 0; i < totalCopies; i++) {
      expanded.push(spec);
    }
  }
  return expanded;
}


/**
 * Composes standard botanical binomial name:
 * Genero + (cf se houver, caso contrário pule) espécie
 * e.g. "Handroanthus chrysotrichus" ou "Handroanthus cf. chrysotrichus"
 */
export function composeScientificName(specimen: Partial<Specimen>): string {
  const genus = (specimen.GÊNERO || '').trim();
  let cf = (specimen.CF || '').trim();
  if (cf && !cf.endsWith('.') && (cf.toLowerCase() === 'cf' || cf.toLowerCase() === 'aff')) {
    cf = `${cf}.`;
  }
  const sp = (specimen.ESPÉCIE || '').trim();

  if (genus && sp) {
    return cf ? `${genus} ${cf} ${sp}` : `${genus} ${sp}`;
  }
  if (genus) return genus;
  if (sp) return sp;
  const fallback = (specimen.scientificName || '').trim();
  if (fallback && !isGenericUnidentifiedToken(normalizeTaxonToken(fallback))) {
    return fallback;
  }
  return '';
}

/**
 * Maps a field identifier to the exact database column name
 */
export function mapFieldToDatabaseColumn(field: string): string {
  const normalized = field.toUpperCase().trim();
  if (normalized === 'SCIENTIFICNAME' || normalized === 'ESPECIE') return 'ESPÉCIE';
  if (normalized === 'FAMILY' || normalized === 'FAMILIA') return 'FAMÍLIA';
  if (normalized === 'GENUS' || normalized === 'GENERO') return 'GÊNERO';
  if (normalized === 'AUTHORS' || normalized === 'SCIENTIFICNAMEAUTHORSHIP') return 'AUTHOR';
  if (normalized === 'STATEPROVINCE' || normalized === 'STATE') return 'ESTADO';
  if (normalized === 'MUNICIPALITY' || normalized === 'CITY') return 'CIDADE';
  if (normalized === 'COUNTRY') return 'PAÍS';
  if (normalized === 'LOCALITY') return 'DESCRIÇÃO LOCALIDADE';
  if (normalized === 'ELEVATION') return 'ALTITUDE';
  if (normalized === 'RECORDEDBY' || normalized === 'COLLECTOR') return 'COLETOR';
  if (normalized === 'RECORDNUMBER') return 'Nº COLETA';
  if (normalized === 'PROJECT') return 'projeto';
  if (normalized === 'HABIT') return 'HÁBITO';
  if (normalized === 'HABITAT') return 'HABITAT';
  if (normalized === 'NOTES') return 'OBS';
  if (normalized === 'CATALOGNUMBER') return 'TOMBO';
  return field;
}

/**
 * Generates an SQL and CSV correction changelog to send to the database administrator
 * so errors identified by the AI can be updated directly in the external database.
 */
export function generateDatabaseCorrectionReport(specimen: Specimen, issues: AuditIssue[]): {
  sqlScript: string;
  csvData: string;
  markdownSummary: string;
} {
  const tombo = specimen.TOMBO || specimen.catalogNumber || specimen.id;
  
  // SQL update statements targeting the user's exact database table and columns
  const sqlUpdates = issues
    .filter(i => i.suggestedValue && i.suggestedValue !== i.originalValue)
    .map(i => {
      const colName = mapFieldToDatabaseColumn(i.field);
      const valueEscaped = i.suggestedValue.replace(/'/g, "''");
      return `UPDATE herbarium_database SET "${colName}" = '${valueEscaped}' WHERE "TOMBO" = '${tombo}'; -- [${i.severity.toUpperCase()}] ${i.reason.replace(/'/g, "''")}`;
    });

  const sqlScript = sqlUpdates.length > 0
    ? `-- ====================================================================\n-- Script de Atualização para o Banco de Dados do Herbário\n-- Registro TOMBO: ${tombo}\n-- Táxon: ${composeScientificName(specimen)} (${specimen.FAMÍLIA || specimen.family})\n-- Data da Auditoria: ${new Date().toLocaleString('pt-BR')}\n-- ====================================================================\n\nBEGIN;\n${sqlUpdates.join('\n')}\nCOMMIT;\n`
    : '-- Nenhuma inconsistência pendente de correção no banco de dados.';

  // CSV format with the user's exact columns
  const csvRows = [
    'TOMBO,COLUNA_BANCO,VALOR_ORIGINAL_BANCO,VALOR_CORRIGIDO_IA,SEVERIDADE,CATEGORIA,JUSTIFICATIVA_CIENTIFICA',
    ...issues.map(i => 
      `"${tombo}","${mapFieldToDatabaseColumn(i.field)}","${(i.originalValue || '').replace(/"/g, '""')}","${(i.suggestedValue || '').replace(/"/g, '""')}","${i.severity}","${i.category}","${(i.reason || '').replace(/"/g, '""')}"`
    )
  ];

  // Markdown format for curatorial review
  const mdSummary = `# Relatório de Correções de Dados Botânicos
**TOMBO:** \`${tombo}\`
**Espécime:** *${composeScientificName(specimen)}* (${specimen.FAMÍLIA || specimen.family})
**Localidade:** ${specimen.CIDADE || specimen.municipality}, ${specimen.ESTADO || specimen.stateProvince}
**Data da Auditoria:** ${new Date().toLocaleDateString('pt-BR')}

### Inconsistências Identificadas para Correção no Banco de Dados:
${issues.map((i, idx) => `
${idx + 1}. **Coluna do Banco:** \`${mapFieldToDatabaseColumn(i.field)}\` (${i.severity.toUpperCase()})
   - **Valor atual no Banco:** \`${i.originalValue || '[Vazio]'}\`
   - **Valor sugerido pela IA:** \`${i.suggestedValue}\`
   - **Justificativa Botânica:** ${i.reason}
`).join('\n')}
`;

  return {
    sqlScript,
    csvData: csvRows.join('\n'),
    markdownSummary: mdSummary,
  };
}

/**
 * Exports all specimens into a CSV/TSV table matching the exact 47 columns requested
 */
export function exportDatabaseTable(specimens: Specimen[], format: 'csv' | 'tsv' = 'csv'): string {
  const delimiter = format === 'tsv' ? '\t' : ',';
  const headers = DATABASE_COLUMNS.join(delimiter);

  const rows = specimens.map((spec) => {
    return DATABASE_COLUMNS.map((col) => {
      let val = (spec as any)[col];
      if (val === undefined || val === null) val = '';
      const str = String(val);
      if (format === 'tsv') {
        return str.replace(/\t/g, ' ').replace(/\n/g, ' ');
      }
      return `"${str.replace(/"/g, '""')}"`;
    }).join(delimiter);
  });

  return [headers, ...rows].join('\n');
}

function normalizeTaxonToken(raw?: string): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[()[\]{}.,;:_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isGenericUnidentifiedToken(norm: string): boolean {
  if (!norm) return true;
  if (/^[-–—/?*0\s]+$/.test(norm)) return true;
  // Ind., Indet., Indeterm., Indeterminado(a), Indeterminata (with optional numbering or "sp")
  if (/^IND(?:\s*\d+[A-Z]?)?$/.test(norm)) return true;
  if (/^INDET(?:ERM(?:INAD[OA]S?|INATA)?)?(?:\b|\d)/.test(norm)) return true;
  // Não identificado(a), Não determinado(a), Espécie/Gênero/Família não identificado(a), Sem identificação, A identificar/determinar
  if (
    /^(?:(?:ESPECIE|GENERO|FAMILIA|TAXON)\s+)?(?:NAO\s+(?:IDENTIFICAD|DETERMINAD)|INDET(?:ERM(?:INAD[OA]S?|INATA)?)?|SEM\s+(?:IDENTIFICAC|FAMILIA|GENERO|ESPECIE|NOME|DETERMINAC)|A\s+(?:IDENTIFICAR|DETERMINAR))/.test(
      norm
    )
  ) {
    return true;
  }
  if (norm === 'ESPECIE' || norm === 'GENERO' || norm === 'FAMILIA') return true;
  // Desconhecido(a), Ignorado(a), Incertae sedis, Morfoespécie, Morfotipo
  if (/^(?:DESCONHECID|IGNORAD|INCERT|MORFO)/.test(norm)) return true;
  // Abbreviations: NI, N/I, N.I., SI, S/I, ND, N/D, SD, S/D, SN, S/N
  if (/^(?:N\s*\/?\s*I|S\s*\/?\s*I|N\s*\/?\s*D|S\s*\/?\s*D|S\s*\/?\s*N)$/.test(norm)) return true;
  return false;
}

export function isUnidentifiedFamily(rawFamily?: string): boolean {
  const norm = normalizeTaxonToken(rawFamily);
  return isGenericUnidentifiedToken(norm);
}

export function isUnidentifiedGenus(rawGenus?: string, rawFamily?: string): boolean {
  const norm = normalizeTaxonToken(rawGenus);
  if (isGenericUnidentifiedToken(norm)) return true;
  if (/^SP(?:P)?(?:\s*\d+[A-Z]?|\s+NOV)?$/.test(norm)) return true;
  if (rawFamily) {
    const normFam = normalizeTaxonToken(rawFamily);
    if (normFam && norm === normFam) return true;
  }
  // A botanical family name (-aceae) accidentally entered in the genus column
  if (/^[A-Z]+ACEAE(?:\s+(?:INDET|SP|SPP).*)?$/.test(norm)) return true;
  return false;
}

export function isUnidentifiedSpecies(rawSpecies?: string): boolean {
  const norm = normalizeTaxonToken(rawSpecies);
  if (isGenericUnidentifiedToken(norm)) return true;
  if (/^SP(?:P)?(?:\s*\d+[A-Z]?|\s+NOV)?$/.test(norm)) return true;
  return false;
}

export interface TaxonIdentificationState {
  familyIdentified: boolean;
  genusIdentified: boolean;
  speciesIdentified: boolean;
  needsHandwrittenFamily: boolean;
  needsHandwrittenSpecies: boolean;
  needsHandwrittenDet: boolean;
  rawFamily: string;
  rawGenus: string;
  rawSpecies: string;
}

/**
 * Evaluates whether a specimen's family, genus, and species are identified,
 * determining which handwritten lines should be printed on the herbarium label.
 */
export function getTaxonIdentificationState(specimen: Specimen): TaxonIdentificationState {
  const rawFamily = String(specimen.FAMÍLIA || specimen.family || '').trim();
  const explicitGenus = String(specimen.GÊNERO || '').trim();
  const explicitSpecies = String(specimen.ESPÉCIE || '').trim();

  let rawGenus = explicitGenus;
  let rawSpecies = explicitSpecies;

  if (!explicitGenus && !explicitSpecies && specimen.scientificName) {
    const rawSci = String(specimen.scientificName).trim();
    if (!isGenericUnidentifiedToken(normalizeTaxonToken(rawSci))) {
      const parts = rawSci.split(/\s+/);
      rawGenus = parts[0] || '';
      rawSpecies = parts.slice(1).join(' ');
    }
  }

  const familyIdentified = !isUnidentifiedFamily(rawFamily);
  const genusIdentified = !isUnidentifiedGenus(rawGenus, rawFamily);
  const speciesIdentified = genusIdentified && !isUnidentifiedSpecies(rawSpecies);

  return {
    familyIdentified,
    genusIdentified,
    speciesIdentified,
    needsHandwrittenFamily: !familyIdentified,
    needsHandwrittenSpecies: !genusIdentified && !speciesIdentified,
    needsHandwrittenDet: !speciesIdentified,
    rawFamily,
    rawGenus,
    rawSpecies,
  };
}

