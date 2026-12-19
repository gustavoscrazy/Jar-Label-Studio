import express from 'express';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '100mb' }));
app.use(express.urlencoded({ limit: '100mb', extended: true }));

const FLORA_BRASIL_BASE_URL = 'https://servicos.jbrj.gov.br/v2/flora';

/**
 * Generates Latin botanical orthographic candidate spellings when a direct lookup returns empty
 * e.g. "Tabebuya chrysotrica" -> "Tabebuia chrysotricha"
 */
function generateOrthographicCandidates(genus: string, species: string): string[] {
  const candidates = new Set<string>();
  const gClean = genus.trim();
  const sClean = species.trim();

  const gVariants = new Set<string>([gClean]);
  if (/uya$/i.test(gClean)) gVariants.add(gClean.replace(/uya$/i, 'uia'));
  if (/y/i.test(gClean)) gVariants.add(gClean.replace(/y/gi, 'i'));
  if (/ph/i.test(gClean)) gVariants.add(gClean.replace(/ph/gi, 'f'));

  const sVariants = new Set<string>([sClean]);
  if (/trica$/i.test(sClean)) sVariants.add(sClean.replace(/trica$/i, 'tricha'));
  if (/tricus$/i.test(sClean)) sVariants.add(sClean.replace(/tricus$/i, 'trichus'));
  if (/tricum$/i.test(sClean)) sVariants.add(sClean.replace(/tricum$/i, 'trichum'));
  if (/stachia$/i.test(sClean)) sVariants.add(sClean.replace(/stachia$/i, 'stachya'));
  if (/phylla$/i.test(sClean)) sVariants.add(sClean.replace(/fila$/i, 'phylla'));
  if (/i$/i.test(sClean) && !/ii$/i.test(sClean)) sVariants.add(`${sClean}i`);
  if (/ii$/i.test(sClean)) sVariants.add(sClean.replace(/ii$/i, 'i'));

  for (const gv of gVariants) {
    for (const sv of sVariants) {
      const combined = `${gv} ${sv}`.trim();
      if (combined.toLowerCase() !== `${gClean} ${sClean}`.toLowerCase()) {
        candidates.add(combined);
      }
    }
  }

  return Array.from(candidates);
}

const jbrjTaxonCache = new Map<string, any[]>();
const gbifGenusAuthorCache = new Map<string, string[]>();

interface JbrjFetchResult {
  records: any[];
  timedOut: boolean;
}

/**
 * Fetches JSON array from JBRJ Flora e Funga do Brasil REST API for a given taxon name (with in-memory cache).
 * Handles slow responses and timeouts cleanly without throwing AbortError exceptions.
 */
async function fetchJbrjTaxon(taxonName: string, timeoutMs = 12000): Promise<JbrjFetchResult> {
  const cleaned = taxonName.trim();
  const key = cleaned.toLowerCase();
  if (!key) return { records: [], timedOut: false };
  if (jbrjTaxonCache.has(key)) {
    return { records: jbrjTaxonCache.get(key)!, timedOut: false };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const url = `${FLORA_BRASIL_BASE_URL}/taxon/${encodeURIComponent(cleaned)}`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) {
      return { records: [], timedOut: false };
    }
    const data = await res.json();
    const arr = Array.isArray(data) ? data : [];
    if (jbrjTaxonCache.size > 2000) {
      jbrjTaxonCache.clear();
    }
    jbrjTaxonCache.set(key, arr);
    return { records: arr, timedOut: false };
  } catch (err: any) {
    const isAbort =
      err?.name === 'AbortError' ||
      err?.code === 20 ||
      String(err?.message || '').toLowerCase().includes('aborted');
    return { records: [], timedOut: isAbort };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Resolves a genus-only name (e.g. "Borreria") to its canonical "Genus Author" string (e.g. "Borreria G.Mey.")
 * using GBIF Species Match API. Querying JBRJ with "Genus Author" returns the exact genus record in ~0.8s
 * instead of triggering a full-genus prefix scan that times out on large genera.
 */
async function resolveGenusWithAuthorViaGbif(genus: string): Promise<string[]> {
  const cleaned = genus.trim();
  const key = cleaned.toLowerCase();
  if (!key) return [];
  if (gbifGenusAuthorCache.has(key)) {
    return gbifGenusAuthorCache.get(key)!;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4500);
  try {
    const url = `https://api.gbif.org/v1/species/match?name=${encodeURIComponent(cleaned)}&rank=GENUS&kingdom=Plantae`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const data: any = await res.json();
    const candidates = new Set<string>();
    const sciName = String(data?.scientificName || '').trim();
    if (
      sciName &&
      sciName.toLowerCase().startsWith(`${key} `) &&
      sciName.length > cleaned.length + 1
    ) {
      candidates.add(sciName);
    }
    const list = Array.from(candidates);
    if (gbifGenusAuthorCache.size > 1000) {
      gbifGenusAuthorCache.clear();
    }
    gbifGenusAuthorCache.set(key, list);
    return list;
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Strips unidentified placeholder tokens (sp., spp., indet., etc.) from taxon parts
 */
function normalizeTaxonPart(value?: string): string {
  const cleaned = (value || '').trim();
  if (!cleaned) return '';
  const low = cleaned.toLowerCase().replace(/\.$/, '');
  if (
    [
      'sp',
      'spp',
      'sp1',
      'sp2',
      'sp3',
      'indet',
      'indeterminada',
      'indeterminado',
      'não identificada',
      'nao identificada',
      'sem identificação',
      'sem identificacao',
      'ni',
      '-',
      '—',
    ].includes(low) ||
    /^sp\.?\s*\d+$/i.test(cleaned)
  ) {
    return '';
  }
  return cleaned;
}

/**
 * Parses a full scientific name with authorship (e.g. "Paubrasilia echinata (Lam.) Gagnon, H.C.Lima & G.P.Lewis")
 * into { binomial, genus, species, author }
 */
function parseAcceptedNameUsageString(
  fullUsage: string,
  isGenusRank = false
): {
  binomial: string;
  genus: string;
  species: string;
  author: string;
} {
  const parts = fullUsage.trim().split(/\s+/);
  const genus = parts[0] || '';
  if (isGenusRank) {
    const author = parts.slice(1).join(' ').trim();
    return { binomial: genus, genus, species: '', author };
  }
  const species = parts[1] || '';
  const binomial = `${genus} ${species}`.trim();
  const author = parts.slice(2).join(' ').trim();
  return { binomial, genus, species, author };
}

/**
 * Queries the official Flora e Funga do Brasil (JBRJ / Reflora) API and compares against a specimen's fields
 */
async function verifyTaxonInFloraBrasil(input: {
  genus?: string;
  species?: string;
  scientificName?: string;
  author?: string;
  family?: string;
}) {
  let rawGenus = normalizeTaxonPart(input.genus);
  let rawSpecies = normalizeTaxonPart(input.species);

  if ((!rawGenus || !rawSpecies) && input.scientificName) {
    const cleanedSci = input.scientificName
      .replace(/\b(cf\.?|aff\.?)\s+/gi, '')
      .trim();
    const parts = cleanedSci.split(/\s+/);
    if (!rawGenus && parts[0]) rawGenus = normalizeTaxonPart(parts[0]);
    if (!rawSpecies && parts[1]) rawSpecies = normalizeTaxonPart(parts[1]);
  }

  const isGenusOnly = Boolean(rawGenus) && !rawSpecies;
  const queriedBinomial = `${rawGenus} ${rawSpecies}`.trim();
  if (!queriedBinomial) {
    return {
      found: false,
      queriedBinomial: '',
      wasSpellingCorrected: false,
      isExactMatch: false,
      hasSynonymUpdate: false,
      hasAuthorDiscrepancy: false,
      hasNameDiscrepancy: false,
      hasFamilyDiscrepancy: false,
      summaryMessage: 'Informe o Gênero e a Espécie para consultar o Flora e Funga do Brasil.',
      checkedAt: new Date().toISOString(),
    };
  }

  let records: any[] = [];
  let anyTimedOut = false;
  let wasSpellingCorrected = false;

  if (isGenusOnly) {
    // For genus-only queries (e.g. "Borreria"), JBRJ /taxon/<genus> scans all species in the genus and
    // frequently times out on large genera. Querying "Genus Author" targets the exact genus record in <1s.
    const genusQueries: string[] = [];
    const inputAuthorClean = (input.author || '').trim();
    if (inputAuthorClean) {
      genusQueries.push(`${rawGenus} ${inputAuthorClean}`);
    }

    const gbifGenusCandidates = await resolveGenusWithAuthorViaGbif(rawGenus);
    for (const cand of gbifGenusCandidates) {
      if (!genusQueries.some((q) => q.toLowerCase() === cand.toLowerCase())) {
        genusQueries.push(cand);
      }
    }

    for (const q of genusQueries) {
      const res = await fetchJbrjTaxon(q, 10000);
      if (res.timedOut) anyTimedOut = true;
      if (res.records.length > 0) {
        records = res.records;
        break;
      }
    }

    // Fallback to direct genus query (works fast for smaller/monotypic genera)
    if (records.length === 0) {
      const directRes = await fetchJbrjTaxon(rawGenus, 12000);
      if (directRes.timedOut) anyTimedOut = true;
      records = directRes.records;
    }
  } else {
    // 1. Direct query to JBRJ Flora e Funga do Brasil API
    const directRes = await fetchJbrjTaxon(queriedBinomial, 12000);
    if (directRes.timedOut) anyTimedOut = true;
    records = directRes.records;

    // 2. If empty (and didn't time out), try Latin orthographic candidates
    if (records.length === 0 && !directRes.timedOut && rawGenus && rawSpecies) {
      const candidates = generateOrthographicCandidates(rawGenus, rawSpecies);
      for (const candidate of candidates) {
        const candidateRes = await fetchJbrjTaxon(candidate, 10000);
        if (candidateRes.timedOut) anyTimedOut = true;
        if (candidateRes.records.length > 0) {
          records = candidateRes.records;
          wasSpellingCorrected = true;
          break;
        }
      }
    }
  }

  if (records.length === 0) {
    return {
      found: false,
      queriedBinomial,
      wasSpellingCorrected: false,
      isExactMatch: false,
      hasSynonymUpdate: false,
      hasAuthorDiscrepancy: false,
      hasNameDiscrepancy: false,
      hasFamilyDiscrepancy: false,
      summaryMessage: anyTimedOut
        ? `A API do Flora e Funga do Brasil (JBRJ) demorou para responder para "${queriedBinomial}". Tente novamente em instantes${
            isGenusOnly ? ' ou informe também o epíteto específico para uma consulta mais rápida' : ''
          }.`
        : `Táxon "${queriedBinomial}" não encontrado na base do Flora e Funga do Brasil (FFB / JBRJ). Verifique a grafia ou se é uma espécie exótica não naturalizada.`,
      checkedAt: new Date().toISOString(),
    };
  }

  // Pick the best matching record for genus-only vs species-level queries
  let primaryRecord: any;
  if (isGenusOnly) {
    const genusRecords = records.filter(
      (r) =>
        String(r?.taxon?.taxonrank || '').toUpperCase() === 'GENERO' ||
        !r?.taxon?.specificepithet
    );
    const pool = genusRecords.length > 0 ? genusRecords : records;
    primaryRecord =
      pool.find((r) => r?.taxon?.taxonomicstatus === 'NOME_ACEITO') || pool[0];
  } else {
    const speciesRecords = records.filter(
      (r) =>
        String(r?.taxon?.taxonrank || '').toUpperCase() === 'ESPECIE' &&
        !r?.taxon?.infraspecificepithet
    );
    const pool = speciesRecords.length > 0 ? speciesRecords : records;
    primaryRecord =
      pool.find((r) => r?.taxon?.taxonomicstatus === 'NOME_ACEITO') ||
      records.find((r) => r?.taxon?.taxonomicstatus === 'NOME_ACEITO') ||
      pool[0];
  }

  const taxon = primaryRecord.taxon || {};
  const profile = primaryRecord.specie_profile || {};
  const vernaculars = Array.isArray(primaryRecord.vernacular_name)
    ? primaryRecord.vernacular_name
        .filter((v: any) => v?.vernacularname)
        .map((v: any) => String(v.vernacularname))
    : [];

  const isMatchedGenusRank =
    isGenusOnly || String(taxon.taxonrank || '').toUpperCase() === 'GENERO';

  const matchedGenus = String(taxon.genus || rawGenus).trim();
  const matchedSpecies = isMatchedGenusRank
    ? ''
    : String(taxon.specificepithet || rawSpecies).trim();
  const matchedAuthor = String(taxon.scientificnameauthorship || '').trim();
  const matchedFamily = String(taxon.family || '').trim().toUpperCase();
  const taxonomicStatus = String(taxon.taxonomicstatus || '').trim();
  const nomenclaturalStatus = String(taxon.nomenclaturalstatus || '').trim();
  const taxonId = taxon.taxonid;

  let acceptedGenus = matchedGenus;
  let acceptedSpecies = matchedSpecies;
  let acceptedAuthor = matchedAuthor;
  let acceptedFamily = matchedFamily;
  let acceptedTaxonId = taxonId;
  let acceptedScientificName = `${matchedGenus} ${matchedSpecies}`.trim();

  const isSynonym = taxonomicStatus === 'SINONIMO' && Boolean(taxon.acceptednameusage);

  if (isSynonym && taxon.acceptednameusage) {
    const parsedAccepted = parseAcceptedNameUsageString(
      String(taxon.acceptednameusage),
      isMatchedGenusRank
    );
    acceptedGenus = parsedAccepted.genus;
    acceptedSpecies = parsedAccepted.species;
    acceptedAuthor = parsedAccepted.author;
    acceptedScientificName = parsedAccepted.binomial;
    if (taxon.acceptednameusageid) {
      acceptedTaxonId = Number(taxon.acceptednameusageid);
    }

    // Fetch the accepted taxon profile from JBRJ to guarantee exact authorship & family
    const acceptedLookupName = isMatchedGenusRank
      ? `${parsedAccepted.genus} ${parsedAccepted.author}`.trim()
      : parsedAccepted.binomial;
    if (acceptedLookupName) {
      const acceptedFetch = await fetchJbrjTaxon(acceptedLookupName, 10000);
      const acceptedRecords = acceptedFetch.records;
      const accRec =
        acceptedRecords.find((r) => r?.taxon?.taxonomicstatus === 'NOME_ACEITO') ||
        acceptedRecords[0];
      if (accRec?.taxon) {
        acceptedGenus = String(accRec.taxon.genus || acceptedGenus).trim();
        acceptedSpecies = isMatchedGenusRank
          ? ''
          : String(accRec.taxon.specificepithet || acceptedSpecies).trim();
        acceptedAuthor = String(accRec.taxon.scientificnameauthorship || acceptedAuthor).trim();
        acceptedFamily = String(accRec.taxon.family || acceptedFamily).trim().toUpperCase();
        acceptedTaxonId = accRec.taxon.taxonid || acceptedTaxonId;
        acceptedScientificName = `${acceptedGenus} ${acceptedSpecies}`.trim();
      }
    }
  }

  // Compare against the specimen's current values
  const inputFamily = (input.family || '').trim().toUpperCase();
  const inputAuthor = (input.author || '').trim();

  const hasNameDiscrepancy =
    wasSpellingCorrected ||
    isSynonym ||
    rawGenus.toLowerCase() !== acceptedGenus.toLowerCase() ||
    (!isMatchedGenusRank && rawSpecies.toLowerCase() !== acceptedSpecies.toLowerCase());

  const hasAuthorDiscrepancy =
    Boolean(acceptedAuthor) &&
    inputAuthor.replace(/\s+/g, '') !== acceptedAuthor.replace(/\s+/g, '');

  const hasFamilyDiscrepancy =
    Boolean(acceptedFamily) && inputFamily !== acceptedFamily;

  const isExactMatch =
    !hasNameDiscrepancy && !hasAuthorDiscrepancy && !hasFamilyDiscrepancy;

  const formattedAcceptedFull = [acceptedGenus, acceptedSpecies, acceptedAuthor]
    .filter(Boolean)
    .join(' ');
  const formattedMatchedName = [matchedGenus, matchedSpecies].filter(Boolean).join(' ');

  let summaryMessage = '';
  if (isExactMatch) {
    summaryMessage = `${
      isMatchedGenusRank ? 'Gênero aceito e autor confirmados' : 'Nome aceito e autor confirmados'
    } no Flora e Funga do Brasil (${formattedAcceptedFull}).`;
  } else if (isSynonym) {
    summaryMessage = `"${formattedMatchedName}" consta como SINÔNIMO no Flora e Funga do Brasil. Nome aceito atual: ${formattedAcceptedFull}.`;
  } else if (wasSpellingCorrected) {
    summaryMessage = `Grafia corrigida de "${queriedBinomial}" para "${formattedAcceptedFull}" segundo o Flora e Funga do Brasil.`;
  } else if (hasAuthorDiscrepancy || hasFamilyDiscrepancy) {
    summaryMessage = `${
      isMatchedGenusRank ? 'Gênero aceito' : 'Binômio aceito'
    }, mas há divergência de autor ou família em relação ao Flora e Funga do Brasil (${[
      acceptedAuthor,
      acceptedFamily,
    ]
      .filter(Boolean)
      .join(' — ')}).`;
  } else {
    summaryMessage = `Conferido no Flora e Funga do Brasil: ${formattedAcceptedFull}.`;
  }

  const refloraUrl = acceptedTaxonId
    ? `https://floradobrasil.jbrj.gov.br/FB${acceptedTaxonId}`
    : taxon.references || `https://floradobrasil.jbrj.gov.br/FB${taxonId}`;

  return {
    found: true,
    queriedBinomial,
    wasSpellingCorrected,
    taxonId,
    taxonomicStatus,
    nomenclaturalStatus,
    matchedScientificName: formattedMatchedName,
    matchedFamily,
    matchedGenus,
    matchedSpecies,
    matchedAuthor,
    acceptedScientificName,
    acceptedFamily,
    acceptedGenus,
    acceptedSpecies,
    acceptedAuthor,
    acceptedTaxonId,
    refloraUrl,
    lifeForm: Array.isArray(profile.lifeForm) ? profile.lifeForm : [],
    habitat: Array.isArray(profile.habitat) ? profile.habitat : [],
    vegetationType: Array.isArray(profile.vegetationType) ? profile.vegetationType : [],
    vernacularNames: Array.from(new Set(vernaculars)).slice(0, 6),
    isExactMatch,
    hasSynonymUpdate: isSynonym,
    hasAuthorDiscrepancy,
    hasNameDiscrepancy,
    hasFamilyDiscrepancy,
    summaryMessage,
    checkedAt: new Date().toISOString(),
  };
}

// API Route: Official Flora e Funga do Brasil Single Taxon Verification
app.post('/api/flora-brasil/verify-taxon', async (req, res) => {
  try {
    const { genus, species, scientificName, author, family } = req.body || {};
    const result = await verifyTaxonInFloraBrasil({
      genus,
      species,
      scientificName,
      author,
      family,
    });
    return res.json({ success: true, result });
  } catch (error: any) {
    console.error('Error verifying taxon in Flora e Funga do Brasil:', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'Erro ao consultar a API do Flora e Funga do Brasil',
    });
  }
});

// API Route: Official Flora e Funga do Brasil Batch Verification
app.post('/api/flora-brasil/verify-batch', async (req, res) => {
  try {
    const { specimens } = req.body || {};
    if (!Array.isArray(specimens)) {
      return res.status(400).json({ error: 'Lista de espécimes inválida' });
    }

    const resultsById: Record<string, any> = {};
    // Deduplicate by unique taxonomic signature so repeated species are verified only once
    const uniqueGroups = new Map<
      string,
      {
        input: {
          genus?: string;
          species?: string;
          scientificName?: string;
          author?: string;
          family?: string;
        };
        ids: string[];
      }
    >();

    for (const spec of specimens) {
      if (!spec || !spec.id) continue;
      const input = {
        genus: spec.GÊNERO,
        species: spec.ESPÉCIE,
        scientificName: spec.scientificName,
        author: spec.AUTHOR || spec.scientificNameAuthorship,
        family: spec.FAMÍLIA || spec.family,
      };
      const sig = `${(input.genus || '').trim().toLowerCase()}|${(input.species || '').trim().toLowerCase()}|${(input.scientificName || '').trim().toLowerCase()}|${(input.author || '').trim().toLowerCase()}|${(input.family || '').trim().toLowerCase()}`;
      const existing = uniqueGroups.get(sig);
      if (existing) {
        existing.ids.push(spec.id);
      } else {
        uniqueGroups.set(sig, { input, ids: [spec.id] });
      }
    }

    const entries = Array.from(uniqueGroups.values());
    // Process in small batches of 6 unique taxa to respect JBRJ API rate limits
    const chunkSize = 6;
    for (let i = 0; i < entries.length; i += chunkSize) {
      const chunk = entries.slice(i, i + chunkSize);
      await Promise.all(
        chunk.map(async (group) => {
          const check = await verifyTaxonInFloraBrasil(group.input);
          for (const id of group.ids) {
            resultsById[id] = check;
          }
        })
      );
    }

    return res.json({ success: true, resultsById });
  } catch (error: any) {
    console.error('Error in batch Flora e Funga do Brasil verification:', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'Erro na verificação em lote no Flora e Funga do Brasil',
    });
  }
});

// ============================================================================
// FREE REVERSE-GEOCODING COORDINATE VERIFICATION (OpenStreetMap Nominatim + BigDataCloud)
// ============================================================================

const BRAZIL_UF_MAP: Record<string, string> = {
  ac: 'acre',
  al: 'alagoas',
  ap: 'amapa',
  am: 'amazonas',
  ba: 'bahia',
  ce: 'ceara',
  df: 'distrito federal',
  es: 'espirito santo',
  go: 'goias',
  ma: 'maranhao',
  mt: 'mato grosso',
  ms: 'mato grosso do sul',
  mg: 'minas gerais',
  pa: 'para',
  pb: 'paraiba',
  pr: 'parana',
  pe: 'pernambuco',
  pi: 'piaui',
  rj: 'rio de janeiro',
  rn: 'rio grande do norte',
  rs: 'rio grande do sul',
  ro: 'rondonia',
  rr: 'roraima',
  sc: 'santa catarina',
  sp: 'sao paulo',
  se: 'sergipe',
  to: 'tocantins',
};

function normalizeGeoString(val?: string): string {
  return String(val || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function statesMatch(expectedRaw?: string, detectedRaw?: string, detectedCodeRaw?: string): boolean {
  const exp = normalizeGeoString(expectedRaw);
  if (!exp) return true; // If state wasn't provided in specimen, don't fail on state
  const det = normalizeGeoString(detectedRaw);
  const detCode = normalizeGeoString(detectedCodeRaw).replace(/^br\s*/, '');

  if (!det && !detCode) return false;
  if (exp === det || exp === detCode) return true;

  const expFull = BRAZIL_UF_MAP[exp] || exp;
  const detFull = BRAZIL_UF_MAP[det] || BRAZIL_UF_MAP[detCode] || det;

  return expFull === detFull || detFull.includes(expFull) || expFull.includes(detFull);
}

function citiesMatch(expectedRaw?: string, detectedRaw?: string, displayNameRaw?: string): boolean {
  const exp = normalizeGeoString(expectedRaw);
  if (!exp) return true; // If city wasn't provided in specimen, don't fail on city
  const det = normalizeGeoString(detectedRaw);
  const disp = normalizeGeoString(displayNameRaw);

  if (det && (exp === det || det.includes(exp) || exp.includes(det))) {
    return true;
  }
  if (disp && disp.includes(exp)) {
    return true;
  }
  return false;
}

function countriesMatch(expectedRaw?: string, detectedRaw?: string): boolean {
  const exp = normalizeGeoString(expectedRaw || 'Brasil');
  const det = normalizeGeoString(detectedRaw);
  if (!det) return false;
  if (
    (exp === 'brasil' || exp === 'brazil') &&
    (det.includes('brasil') || det.includes('brazil'))
  ) {
    return true;
  }
  return exp === det || det.includes(exp) || exp.includes(det);
}

interface ReverseGeocodeData {
  provider: 'OpenStreetMap Nominatim' | 'BigDataCloud';
  city: string;
  state: string;
  stateCode: string;
  country: string;
  displayName: string;
}

const reverseGeocodeCache = new Map<string, ReverseGeocodeData | null>();

async function reverseGeocodePoint(lat: number, lon: number): Promise<ReverseGeocodeData | null> {
  if (isNaN(lat) || isNaN(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    return null;
  }
  const cacheKey = `${lat.toFixed(4)},${lon.toFixed(4)}`;
  if (reverseGeocodeCache.has(cacheKey)) {
    return reverseGeocodeCache.get(cacheKey)!;
  }

  // 1. Try OpenStreetMap Nominatim Free Reverse Geocoding API
  {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 7500);
    try {
      const nomUrl = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
        String(lat)
      )}&lon=${encodeURIComponent(String(lon))}&accept-language=pt-BR&zoom=10`;

      const res = await fetch(nomUrl, {
        headers: {
          'User-Agent': 'HerbariumLabelStudio-JAR/1.0 (Curadoria Botanica UEG)',
          Accept: 'application/json',
        },
        signal: controller.signal,
      });

      if (res.ok) {
        const data: any = await res.json();
        if (data && !data.error && data.address) {
          const addr = data.address;
          const city =
            addr.city ||
            addr.town ||
            addr.municipality ||
            addr.village ||
            addr.county ||
            addr.city_district ||
            '';
          const state = addr.state || addr.region || '';
          const stateCode = addr['ISO3166-2-lvl4'] || '';
          const country = addr.country || '';
          const displayName = data.display_name || [city, state, country].filter(Boolean).join(', ');

          if (city || state || country) {
            const result: ReverseGeocodeData = {
              provider: 'OpenStreetMap Nominatim',
              city: String(city).trim(),
              state: String(state).trim(),
              stateCode: String(stateCode).trim(),
              country: String(country).trim(),
              displayName: String(displayName).trim(),
            };
            if (reverseGeocodeCache.size > 2000) reverseGeocodeCache.clear();
            reverseGeocodeCache.set(cacheKey, result);
            return result;
          }
        }
      }
    } catch {
      // Fall through cleanly to BigDataCloud fallback
    } finally {
      clearTimeout(timeout);
    }
  }

  // 2. Fallback to BigDataCloud Free Client Reverse Geocode API (no API key required)
  {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 7500);
    try {
      const bdcUrl = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(
        String(lat)
      )}&longitude=${encodeURIComponent(String(lon))}&localityLanguage=pt`;

      const res = await fetch(bdcUrl, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });

      if (res.ok) {
        const data: any = await res.json();
        const city = data.city || data.locality || '';
        const state = data.principalSubdivision || '';
        const stateCode = data.principalSubdivisionCode || '';
        const country = data.countryName || '';
        const displayName = [city, state, country].filter(Boolean).join(', ');

        if (city || state || country) {
          const result: ReverseGeocodeData = {
            provider: 'BigDataCloud',
            city: String(city).trim(),
            state: String(state).trim(),
            stateCode: String(stateCode).trim(),
            country: String(country).trim(),
            displayName: String(displayName).trim(),
          };
          if (reverseGeocodeCache.size > 2000) reverseGeocodeCache.clear();
          reverseGeocodeCache.set(cacheKey, result);
          return result;
        }
      }
    } catch {
      // Return null cleanly when both geocoding services are unreachable/timed out
    } finally {
      clearTimeout(timeout);
    }
  }

  return null;
}

function parseCoordValueServer(
  rawVal: any,
  isLatitude: boolean,
  fallbackDir?: string
): number {
  if (rawVal === undefined || rawVal === null || rawVal === '') return NaN;
  if (typeof rawVal === 'number') return rawVal;

  const str = String(rawVal).trim();
  if (!str) return NaN;

  const hasSouthOrWest =
    /[SWO]/i.test(str) ||
    str.startsWith('-') ||
    (!/[NEL]/i.test(str) &&
      fallbackDir &&
      /^[SWO]$/i.test(String(fallbackDir).trim()));
  const hasNorthOrEast =
    /[NEL]/i.test(str) ||
    (!/[SWO]/i.test(str) &&
      fallbackDir &&
      /^[NEL]$/i.test(String(fallbackDir).trim()));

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

  const numTokens = str.match(/\d+(?:[.,]\d+)?/g);
  if (!numTokens || numTokens.length === 0) return NaN;

  const deg = parseFloat(numTokens[0].replace(',', '.')) || 0;
  const min = numTokens[1] ? parseFloat(numTokens[1].replace(',', '.')) || 0 : 0;
  const sec = numTokens[2] ? parseFloat(numTokens[2].replace(',', '.')) || 0 : 0;

  const absDec = deg + min / 60 + sec / 3600;
  const maxAllowed = isLatitude ? 90 : 180;
  if (absDec > maxAllowed) return NaN;

  const sign =
    hasNorthOrEast && !hasSouthOrWest
      ? 1
      : hasSouthOrWest || !str.startsWith('+')
      ? -1
      : 1;

  return sign * absDec;
}

function parseSpecimenDecimalCoords(spec: any): { lat: number; lon: number } | null {
  let lat = parseCoordValueServer(spec.LATITUDE ?? spec.latitude, true, spec.ns);
  let lon = parseCoordValueServer(spec.LONGITUDE ?? spec.longitude, false, spec.ew);

  if (isNaN(lat) && spec.lat_grau !== undefined && String(spec.lat_grau).trim() !== '') {
    const deg = Math.abs(parseFloat(String(spec.lat_grau).replace(',', '.')) || 0);
    const min = Math.abs(parseFloat(String(spec.lat_min || 0).replace(',', '.')) || 0);
    const sec = Math.abs(parseFloat(String(spec.lat_seg || 0).replace(',', '.')) || 0);
    const dir = String(spec.ns || 'S').trim().toUpperCase();
    lat = deg + min / 60 + sec / 3600;
    if (dir === 'S') lat = -lat;
  }

  if (isNaN(lon) && spec.long_grau !== undefined && String(spec.long_grau).trim() !== '') {
    const deg = Math.abs(parseFloat(String(spec.long_grau).replace(',', '.')) || 0);
    const min = Math.abs(parseFloat(String(spec.long_min || 0).replace(',', '.')) || 0);
    const sec = Math.abs(parseFloat(String(spec.long_seg || 0).replace(',', '.')) || 0);
    const dir = String(spec.ew || 'W').trim().toUpperCase();
    lon = deg + min / 60 + sec / 3600;
    if (dir === 'W' || dir === 'O') lon = -lon;
  }

  if (isNaN(lat) || isNaN(lon)) return null;
  return { lat, lon };
}

async function verifyCoordinatesWithFreeApi(specimen: any) {
  const expectedCity = String(specimen.CIDADE || specimen.municipality || '').trim();
  const expectedState = String(specimen.ESTADO || specimen.stateProvince || '').trim();
  const expectedCountry = String(specimen.PAÍS || specimen.country || 'Brasil').trim();

  const coords = parseSpecimenDecimalCoords(specimen);
  if (!coords) {
    return {
      hasCoordinates: false,
      isValid: false,
      status: 'no_coordinates',
      expectedCity,
      expectedState,
      expectedCountry,
      cityMatches: false,
      stateMatches: false,
      countryMatches: false,
      summaryMessage: 'Espécime não possui coordenadas preenchidas (Decimais ou GMS) para verificar.',
      checkedAt: new Date().toISOString(),
    };
  }

  const { lat, lon } = coords;
  const geo = await reverseGeocodePoint(lat, lon);

  const countryMatches = geo ? countriesMatch(expectedCountry, geo.country) : false;
  const stateMatches = geo ? statesMatch(expectedState, geo.state, geo.stateCode) : false;
  const cityMatches = geo ? citiesMatch(expectedCity, geo.city, geo.displayName) : false;

  if (geo && countryMatches && stateMatches && cityMatches) {
    return {
      hasCoordinates: true,
      isValid: true,
      status: 'match',
      provider: geo.provider,
      queriedLat: lat,
      queriedLon: lon,
      detectedCity: geo.city,
      detectedState: geo.state,
      detectedCountry: geo.country,
      detectedDisplayName: geo.displayName,
      expectedCity,
      expectedState,
      expectedCountry,
      cityMatches: true,
      stateMatches: true,
      countryMatches: true,
      suggestedFix: 'none',
      summaryMessage: `Coordenadas confirmadas! Localizam-se em ${geo.city || expectedCity}, ${geo.state || expectedState}, ${geo.country || expectedCountry} (${geo.provider}).`,
      checkedAt: new Date().toISOString(),
    };
  }

  // Check if missing negative sign on longitude (e.g., lon > 0 when it should be -lon in Brazil)
  if (lon > 0) {
    const negLonGeo = await reverseGeocodePoint(lat, -Math.abs(lon));
    if (
      negLonGeo &&
      countriesMatch(expectedCountry, negLonGeo.country) &&
      (statesMatch(expectedState, negLonGeo.state, negLonGeo.stateCode) ||
        citiesMatch(expectedCity, negLonGeo.city, negLonGeo.displayName))
    ) {
      return {
        hasCoordinates: true,
        isValid: false,
        status: 'mismatch',
        provider: negLonGeo.provider,
        queriedLat: lat,
        queriedLon: lon,
        detectedCity: geo?.city || 'Oceano / Fora do Brasil',
        detectedState: geo?.state || '',
        detectedCountry: geo?.country || '',
        detectedDisplayName: geo?.displayName || 'Coordenada a Leste de Greenwich',
        expectedCity,
        expectedState,
        expectedCountry,
        cityMatches: false,
        stateMatches: false,
        countryMatches: false,
        suggestedLat: lat,
        suggestedLon: -Math.abs(lon),
        suggestedFix: 'fix_negative_lon',
        summaryMessage: `A Longitude está positiva (${lon}), caindo fora do Brasil. Ao aplicar sinal negativo (${-Math.abs(lon)}), a coordenada bate com ${negLonGeo.city || 'o município'}, ${negLonGeo.state} (${negLonGeo.provider}).`,
        checkedAt: new Date().toISOString(),
      };
    }
  }

  // Check if Latitude and Longitude were swapped
  if (Math.abs(lon) <= 90) {
    const swappedGeo = await reverseGeocodePoint(lon, lat);
    if (
      swappedGeo &&
      countriesMatch(expectedCountry, swappedGeo.country) &&
      (statesMatch(expectedState, swappedGeo.state, swappedGeo.stateCode) ||
        citiesMatch(expectedCity, swappedGeo.city, swappedGeo.displayName))
    ) {
      return {
        hasCoordinates: true,
        isValid: false,
        status: 'mismatch',
        provider: swappedGeo.provider,
        queriedLat: lat,
        queriedLon: lon,
        detectedCity: geo?.city || 'Local divergente',
        detectedState: geo?.state || '',
        detectedCountry: geo?.country || '',
        detectedDisplayName: geo?.displayName || '',
        expectedCity,
        expectedState,
        expectedCountry,
        cityMatches: false,
        stateMatches: false,
        countryMatches: false,
        suggestedLat: lon,
        suggestedLon: lat,
        suggestedFix: 'swap_lat_lon',
        summaryMessage: `Latitude e Longitude parecem invertidas! Ao inverter para (${lon}, ${lat}), a coordenada bate com ${swappedGeo.city}, ${swappedGeo.state} (${swappedGeo.provider}).`,
        checkedAt: new Date().toISOString(),
      };
    }
  }

  if (geo && countryMatches && stateMatches && !cityMatches) {
    return {
      hasCoordinates: true,
      isValid: false,
      status: 'state_only_match',
      provider: geo.provider,
      queriedLat: lat,
      queriedLon: lon,
      detectedCity: geo.city,
      detectedState: geo.state,
      detectedCountry: geo.country,
      detectedDisplayName: geo.displayName,
      expectedCity,
      expectedState,
      expectedCountry,
      cityMatches: false,
      stateMatches: true,
      countryMatches: true,
      suggestedFix: 'update_locality',
      summaryMessage: `As coordenadas ficam no estado correto (${geo.state}), porém no município de "${geo.city || 'N/D'}" em vez de "${expectedCity}" (${geo.provider}).`,
      checkedAt: new Date().toISOString(),
    };
  }

  return {
    hasCoordinates: true,
    isValid: false,
    status: geo ? 'mismatch' : 'error',
    provider: geo?.provider || 'OpenStreetMap Nominatim',
    queriedLat: lat,
    queriedLon: lon,
    detectedCity: geo?.city || '',
    detectedState: geo?.state || '',
    detectedCountry: geo?.country || '',
    detectedDisplayName: geo?.displayName || 'Coordenada no oceano ou não mapeada',
    expectedCity,
    expectedState,
    expectedCountry,
    cityMatches,
    stateMatches,
    countryMatches,
    suggestedFix: geo?.city ? 'update_locality' : 'none',
    summaryMessage: geo
      ? `Divergência geográfica: as coordenadas (${lat.toFixed(4)}, ${lon.toFixed(4)}) apontam para "${[geo.city, geo.state, geo.country].filter(Boolean).join(', ')}", diferente do local informado ("${[expectedCity, expectedState, expectedCountry].filter(Boolean).join(', ')}").`
      : `As coordenadas (${lat.toFixed(4)}, ${lon.toFixed(4)}) não correspondem a um território continental válido (possível ponto no oceano ou coordenada incorreta).`,
    checkedAt: new Date().toISOString(),
  };
}

// API Route: Free Reverse-Geocoding Coordinate Verification against Specimen Locality
app.post('/api/geo/verify-coordinates', async (req, res) => {
  try {
    const specimen = req.body?.specimen || req.body || {};
    const result = await verifyCoordinatesWithFreeApi(specimen);
    return res.json({ success: true, result });
  } catch (error: any) {
    console.error('Error verifying coordinates:', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'Erro ao verificar coordenadas geográficas',
    });
  }
});

// API Route: GBIF External Database Query Proxy
app.post('/api/external/query-gbif', async (req, res) => {
  try {
    const { scientificName, country, limit = 10 } = req.body;
    const params = new URLSearchParams();
    if (scientificName) params.append('scientificName', scientificName);
    if (country) params.append('country', country);
    params.append('hasCoordinate', 'true');
    params.append('limit', String(limit));

    const gbifUrl = `https://api.gbif.org/v1/occurrence/search?${params.toString()}`;
    const gbifRes = await fetch(gbifUrl);
    if (!gbifRes.ok) {
      throw new Error(`GBIF API responded with status ${gbifRes.status}`);
    }
    const data = await gbifRes.json();
    return res.json({ success: true, count: data.count, results: data.results || [] });
  } catch (error: any) {
    console.error('Error querying GBIF:', error);
    return res.status(500).json({ error: error.message || 'Falha ao consultar base GBIF' });
  }
});

// API Route: Google Sheets Spreadsheet Proxy
app.post('/api/external/fetch-google-sheet', async (req, res) => {
  try {
    const { url } = req.body;
    if (!url || typeof url !== 'string') {
      return res.status(400).json({ error: 'URL do Google Sheets é obrigatória' });
    }

    const rawUrl = url.trim();
    const candidateUrls: string[] = [];

    if (rawUrl.includes('/export?') || rawUrl.includes('/pub?') || rawUrl.includes('/gviz/tq')) {
      candidateUrls.push(rawUrl.startsWith('http') ? rawUrl : `https://${rawUrl}`);
    } else {
      const match = rawUrl.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
      if (!match) {
        return res.status(400).json({
          error: 'Link do Google Sheets inválido. Certifique-se de colar o link completo da planilha.',
        });
      }
      const sheetId = match[1];
      const gidMatch = rawUrl.match(/[#&?]gid=([0-9]+)/);
      if (gidMatch) {
        const gid = gidMatch[1];
        candidateUrls.push(
          `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&gid=${gid}&range=A:AZ`,
          `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&gid=${gid}`,
          `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&gid=${gid}`
        );
      } else {
        candidateUrls.push(
          `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&range=A:AZ`,
          `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv`,
          `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv`
        );
      }
    }

    let lastStatus = 0;
    let sawLoginHtml = false;

    for (const candidateUrl of candidateUrls) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 25000);
      try {
        const sheetRes = await fetch(candidateUrl, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko)',
          },
          redirect: 'follow',
          signal: controller.signal,
        });

        lastStatus = sheetRes.status;
        if (!sheetRes.ok) {
          continue;
        }

        const csvText = await sheetRes.text();
        const trimmed = csvText.trim();
        if (!trimmed) {
          continue;
        }

        if (trimmed.startsWith('<!DOCTYPE html') || trimmed.startsWith('<html')) {
          sawLoginHtml = true;
          continue;
        }

        return res.json({ success: true, csvText });
      } catch (fetchErr: any) {
        if (fetchErr?.name !== 'AbortError') {
          console.warn('Google Sheet candidate fetch failed:', candidateUrl, fetchErr?.message);
        }
      } finally {
        clearTimeout(timeout);
      }
    }

    if (lastStatus === 401 || lastStatus === 403) {
      return res.status(403).json({
        error: 'Acesso negado à planilha. Por favor, certifique-se de que a planilha está compartilhada como "Qualquer pessoa com o link pode ler/ver".',
      });
    }

    if (sawLoginHtml) {
      return res.status(400).json({
        error: 'A planilha retornou uma página de login do Google. Por favor, verifique se a planilha está com o compartilhamento público ativado ("Qualquer pessoa com o link pode ver").',
      });
    }

    return res.status(502).json({
      error: lastStatus
        ? `Google Sheets retornou status HTTP ${lastStatus}`
        : 'Não foi possível carregar a planilha do Google Sheets.',
    });
  } catch (error: any) {
    console.error('Error fetching Google Sheet:', error);
    return res.status(500).json({ error: error.message || 'Falha ao buscar planilha do Google Sheets' });
  }
});

// Ensure any body-parser or API error returns valid JSON instead of HTML
app.use('/api', (err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('API Error:', err);
  const status = err?.status || err?.statusCode || 500;
  res.status(status).json({
    success: false,
    error: err?.message || 'Erro interno no servidor',
  });
});

// Setup Vite middleware in dev or static files in production
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const staticDir = fs.existsSync(path.join(__dirname, 'index.html'))
      ? __dirname
      : path.join(__dirname, 'dist');
    app.use(express.static(staticDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(staticDir, 'index.html'));
    });
  }

  const host = process.env.HOST || '0.0.0.0';
  app.listen(Number(PORT), host, () => {
    console.log(`Gerenciador de Etiquetas JAR server running on http://localhost:${PORT}`);
  });
}

startServer();
