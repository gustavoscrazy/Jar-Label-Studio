import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  RotateCcw,
  Compass,
  Calendar,
  Layers,
  MapPin,
  Tag,
  BookOpen,
  Info,
  ExternalLink,
  Check,
  RefreshCw,
  FileText,
} from 'lucide-react';
import {
  Specimen,
  FloraBrasilValidationResult,
  GeoCoordinateValidationResult,
} from '../types/botanical';
import {
  decimalToDms,
  formatCollectorName,
  formatCoordinatesWithCheck,
} from '../utils/botanicalFormatter';

interface SpecimenEditorProps {
  specimen: Specimen;
  onChange: (updated: Specimen) => void;
}

const INPUT_CLASS =
  'w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-md focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:border-emerald-500 transition-colors';

const LABEL_CLASS =
  'block text-[11px] font-semibold text-slate-600 dark:text-slate-400 tracking-tight';

export const SpecimenEditor: React.FC<SpecimenEditorProps> = ({
  specimen,
  onChange,
}) => {
  const updateField = (field: string, value: any) => {
    const updated: any = {
      ...specimen,
      [field]: value,
    };

    // Keep convenience aliases synced
    if (field === 'TOMBO') updated.catalogNumber = value;
    if (field === 'FAMÍLIA') updated.family = value;
    if (field === 'AUTHOR') updated.scientificNameAuthorship = value;
    if (field === 'PAÍS') updated.country = value;
    if (field === 'ESTADO') updated.stateProvince = value;
    if (field === 'CIDADE') updated.municipality = value;
    if (field === 'LATITUDE') updated.latitude = value;
    if (field === 'LONGITUDE') updated.longitude = value;
    if (field === 'ALTITUDE') updated.elevation = value;
    if (field === 'COLETOR') updated.recordedBy = value;
    if (field === 'Nº COLETA') updated.recordNumber = value;
    if (field === 'DETERMINAÇÃO') updated.identifiedBy = value;
    if (field === 'HABITAT') updated.habitat = value;
    if (field === 'OBS') updated.plantDescription = value;
    if (field === 'DESCRIÇÃO LOCALIDADE') updated.locality = value;

    if (field === 'GÊNERO' || field === 'ESPÉCIE' || field === 'CF') {
      const g = field === 'GÊNERO' ? value : specimen.GÊNERO || '';
      const cf = field === 'CF' ? value : specimen.CF || '';
      const sp = field === 'ESPÉCIE' ? value : specimen.ESPÉCIE || '';
      updated.scientificName = `${g} ${cf ? cf + ' ' : ''}${sp}`.trim();
    }

    if (field === 'DIA' || field === 'MÊS' || field === 'ANO') {
      const d = field === 'DIA' ? value : specimen.DIA;
      const m = field === 'MÊS' ? value : specimen.MÊS;
      const y = field === 'ANO' ? value : specimen.ANO;
      if (y && m && d) {
        updated.eventDate = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      }
      updated.eventDateFormatted = [
        d ? String(d).padStart(2, '0') : '',
        m ? String(m).padStart(2, '0') : '',
        y ? String(y) : '',
      ]
        .filter(Boolean)
        .join('/');
    }

    if (field === 'DIA_DET' || field === 'MÊS_DET' || field === 'ANO_DET') {
      const dDet = field === 'DIA_DET' ? value : specimen.DIA_DET;
      const mDet = field === 'MÊS_DET' ? value : specimen.MÊS_DET;
      const yDet = field === 'ANO_DET' ? value : specimen.ANO_DET;
      updated.dateIdentified = [
        dDet ? String(dDet).padStart(2, '0') : '',
        mDet ? String(mDet).padStart(2, '0') : '',
        yDet ? String(yDet) : '',
      ]
        .filter(Boolean)
        .join('/');
    }

    onChange(updated);
  };

  const [isCheckingFloraBrasil, setIsCheckingFloraBrasil] = useState(false);
  const [isCheckingCoordinates, setIsCheckingCoordinates] = useState(false);

  const handleCheckFloraBrasil = async () => {
    setIsCheckingFloraBrasil(true);
    try {
      const res = await fetch('/api/flora-brasil/verify-taxon', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          genus: specimen.GÊNERO,
          species: specimen.ESPÉCIE,
          scientificName: specimen.scientificName,
          author: specimen.AUTHOR || specimen.scientificNameAuthorship,
          family: specimen.FAMÍLIA || specimen.family,
        }),
      });
      const data = await res.json();
      if (data.success && data.result) {
        onChange({
          ...specimen,
          floraBrasilResult: data.result,
        });
      }
    } catch (err) {
      console.error('Erro ao consultar Flora e Funga do Brasil:', err);
    } finally {
      setIsCheckingFloraBrasil(false);
    }
  };

  const handleCheckCoordinates = async () => {
    setIsCheckingCoordinates(true);
    try {
      const res = await fetch('/api/geo/verify-coordinates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ specimen }),
      });
      const data = await res.json();
      if (data.success && data.result) {
        onChange({
          ...specimen,
          geoValidationResult: data.result,
        });
      }
    } catch (err) {
      console.error('Erro ao verificar coordenadas:', err);
    } finally {
      setIsCheckingCoordinates(false);
    }
  };

  const handleApplyGeoSuggestedCoordinates = (geo: GeoCoordinateValidationResult) => {
    if (geo.suggestedLat === undefined || geo.suggestedLon === undefined) return;
    const dmsLat = decimalToDms(geo.suggestedLat, true);
    const dmsLng = decimalToDms(geo.suggestedLon, false);

    onChange({
      ...specimen,
      LATITUDE: geo.suggestedLat,
      LONGITUDE: geo.suggestedLon,
      latitude: geo.suggestedLat,
      longitude: geo.suggestedLon,
      lat_grau: dmsLat.deg,
      lat_min: dmsLat.min,
      lat_seg: dmsLat.sec,
      ns: dmsLat.dir,
      long_grau: dmsLng.deg,
      long_min: dmsLng.min,
      long_seg: dmsLng.sec,
      ew: dmsLng.dir,
      geoValidationResult: {
        ...geo,
        isValid: true,
        status: 'match',
        queriedLat: geo.suggestedLat,
        queriedLon: geo.suggestedLon,
        cityMatches: true,
        stateMatches: true,
        countryMatches: true,
        suggestedFix: 'none',
        summaryMessage: `Coordenadas corrigidas e confirmadas para ${specimen.CIDADE || geo.detectedCity || ''}, ${specimen.ESTADO || geo.detectedState || ''}.`,
      },
    });
  };

  const handleApplyGeoDetectedLocality = (geo: GeoCoordinateValidationResult) => {
    if (!geo.detectedCity && !geo.detectedState) return;
    const newCity = geo.detectedCity || specimen.CIDADE || specimen.municipality || '';
    const newState = geo.detectedState || specimen.ESTADO || specimen.stateProvince || '';
    const newCountry = geo.detectedCountry || specimen.PAÍS || specimen.country || 'Brasil';

    onChange({
      ...specimen,
      CIDADE: newCity,
      municipality: newCity,
      ESTADO: newState,
      stateProvince: newState,
      PAÍS: newCountry,
      country: newCountry,
      geoValidationResult: {
        ...geo,
        isValid: true,
        status: 'match',
        expectedCity: newCity,
        expectedState: newState,
        expectedCountry: newCountry,
        cityMatches: true,
        stateMatches: true,
        countryMatches: true,
        suggestedFix: 'none',
        summaryMessage: `Município e Estado atualizados conforme as coordenadas (${newCity}, ${newState}).`,
      },
    });
  };

  const handleApplyFloraAccepted = (flora: FloraBrasilValidationResult) => {
    if (!flora.acceptedGenus) return;
    const acceptedSpecies = (flora.acceptedSpecies || '').trim();
    const cf = specimen.CF && acceptedSpecies ? `${specimen.CF} ` : '';
    const newSciName = acceptedSpecies
      ? `${flora.acceptedGenus} ${cf}${acceptedSpecies}`.trim()
      : flora.acceptedGenus.trim();
    const newFamily = (flora.acceptedFamily || specimen.FAMÍLIA || specimen.family || '').toUpperCase();
    const newAuthor = flora.acceptedAuthor || specimen.AUTHOR || '';
    const summaryLabel = [flora.acceptedGenus, acceptedSpecies, newAuthor].filter(Boolean).join(' ');

    const updatedFlora: FloraBrasilValidationResult = {
      ...flora,
      isExactMatch: true,
      hasSynonymUpdate: false,
      hasAuthorDiscrepancy: false,
      hasNameDiscrepancy: false,
      hasFamilyDiscrepancy: false,
      summaryMessage: `Nome aceito e autor oficial aplicados conforme Flora e Funga do Brasil (${summaryLabel}).`,
    };

    onChange({
      ...specimen,
      FAMÍLIA: newFamily,
      family: newFamily,
      GÊNERO: flora.acceptedGenus,
      ESPÉCIE: acceptedSpecies,
      AUTHOR: newAuthor,
      scientificName: newSciName,
      scientificNameAuthorship: newAuthor,
      floraBrasilResult: updatedFlora,
    });
  };

  const handleApplyFloraMatchedOriginal = (flora: FloraBrasilValidationResult) => {
    if (!flora.matchedGenus) return;
    const matchedSpecies = (flora.matchedSpecies || '').trim();
    const cf = specimen.CF && matchedSpecies ? `${specimen.CF} ` : '';
    const newSciName = matchedSpecies
      ? `${flora.matchedGenus} ${cf}${matchedSpecies}`.trim()
      : flora.matchedGenus.trim();
    const newFamily = (flora.matchedFamily || specimen.FAMÍLIA || specimen.family || '').toUpperCase();
    const newAuthor = flora.matchedAuthor || specimen.AUTHOR || '';

    onChange({
      ...specimen,
      FAMÍLIA: newFamily,
      family: newFamily,
      GÊNERO: flora.matchedGenus,
      ESPÉCIE: matchedSpecies,
      AUTHOR: newAuthor,
      scientificName: newSciName,
      scientificNameAuthorship: newAuthor,
    });
  };

  const floraCheck = specimen.floraBrasilResult;
  const geoCheck = specimen.geoValidationResult;
  const colCheck = formatCollectorName(specimen.COLETOR || specimen.recordedBy);
  const coordCheck = formatCoordinatesWithCheck(specimen);

  // Swap latitude and longitude
  const handleSwapCoordinates = () => {
    const lat = specimen.LATITUDE;
    const lng = specimen.LONGITUDE;
    onChange({
      ...specimen,
      LATITUDE: lng,
      LONGITUDE: lat,
      latitude: lng,
      longitude: lat,
    });
  };

  // Ensure negative sign for Western longitude in Brazil
  const handleFixNegativeLongitude = () => {
    const num = parseFloat(String(specimen.LONGITUDE));
    if (!isNaN(num) && num > 0) {
      updateField('LONGITUDE', -num);
      updateField('ew', 'W');
    }
  };

  // Sync DMS from decimal coordinates
  const handleSyncDmsFromDecimal = () => {
    const lat = parseFloat(String(specimen.LATITUDE));
    const lng = parseFloat(String(specimen.LONGITUDE));

    if (!isNaN(lat) && !isNaN(lng)) {
      const dmsLat = decimalToDms(lat, true);
      const dmsLng = decimalToDms(lng, false);

      onChange({
        ...specimen,
        lat_grau: dmsLat.deg,
        lat_min: dmsLat.min,
        lat_seg: dmsLat.sec,
        ns: dmsLat.dir,
        long_grau: dmsLng.deg,
        long_min: dmsLng.min,
        long_seg: dmsLng.sec,
        ew: dmsLng.dir,
      });
    }
  };

  return (
    <div className="p-4 sm:p-5 space-y-5">
        {/* ============================================================ */}
        {/* BLOCO 1 DA ETIQUETA: CABEÇALHO & REGISTRO                    */}
        {/* ============================================================ */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5" />
              <span>1. Cabeçalho e Registro</span>
            </h3>
            <span className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
              Herbário José Ângelo Rizzo (JAR)
            </span>
          </div>

          <div className="grid grid-cols-12 gap-2.5">
            <div className="col-span-3 space-y-1">
              <label className={LABEL_CLASS}>SIGLA</label>
              <input
                type="text"
                value="JAR"
                readOnly
                className="w-full px-2.5 py-1.5 text-xs font-mono font-bold uppercase bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-300 dark:border-slate-700 rounded-md cursor-not-allowed text-center"
              />
            </div>

            <div className="col-span-9 space-y-1">
              <label className={LABEL_CLASS}>REGISTRO / TOMBO (Nº)</label>
              <input
                type="text"
                value={specimen.TOMBO || specimen.catalogNumber || ''}
                onChange={(e) => updateField('TOMBO', e.target.value)}
                placeholder="ex: 048291 ou JAR048291"
                className={`${INPUT_CLASS} font-mono font-bold`}
              />
            </div>
          </div>
        </div>

        {/* ============================================================ */}
        {/* BLOCO 2 DA ETIQUETA: FAMÍLIA & ESPÉCIE                       */}
        {/* ============================================================ */}
        <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5" />
              <span>2. Família e Espécie</span>
            </h3>

            <button
              type="button"
              onClick={handleCheckFloraBrasil}
              disabled={isCheckingFloraBrasil}
              className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 text-[11px] font-semibold rounded-md transition-colors flex items-center gap-1.5 shadow-2xs disabled:opacity-50"
              title="Consulta em tempo real a API oficial do Jardim Botânico do Rio de Janeiro (Flora e Funga do Brasil)"
            >
              <RefreshCw
                className={`w-3 h-3 text-emerald-600 ${isCheckingFloraBrasil ? 'animate-spin' : ''}`}
              />
              <span>
                {isCheckingFloraBrasil ? 'Consultando FFB...' : 'Conferir no Flora e Funga (FFB)'}
              </span>
            </button>
          </div>

          {/* FLORA E FUNGA DO BRASIL VERIFICATION RESULT CARD */}
          {floraCheck && (
            <div
              className={`p-3 rounded-lg border text-xs space-y-2 ${
                !floraCheck.found
                  ? 'bg-slate-50 dark:bg-slate-950 border-slate-300 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                  : floraCheck.isExactMatch
                  ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 text-slate-800 dark:text-slate-200'
                  : 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800 text-slate-800 dark:text-slate-200'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="font-bold uppercase tracking-wider text-[10px] px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-emerald-700 dark:text-emerald-400">
                    FFB · JBRJ
                  </span>

                  {floraCheck.found ? (
                    floraCheck.isExactMatch ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Nome Aceito e Autor Confirmados
                      </span>
                    ) : floraCheck.hasSynonymUpdate ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Sinônimo Detectado
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Divergência de Autor, Grafia ou Família
                      </span>
                    )
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                      <Info className="w-3.5 h-3.5" />
                      Não localizado na base nacional
                    </span>
                  )}
                </div>

                {floraCheck.refloraUrl && (
                  <a
                    href={floraCheck.refloraUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[10.5px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline shrink-0"
                  >
                    <span>Reflora (FB{floraCheck.acceptedTaxonId || floraCheck.taxonId})</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>

              <p className="text-[11px] leading-relaxed text-slate-700 dark:text-slate-300">
                {floraCheck.summaryMessage}
              </p>

              {floraCheck.found && (
                <div className="space-y-1.5 pt-0.5">
                  <div className="p-2 rounded bg-white/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800">
                    <span className="text-[9.5px] font-mono uppercase font-bold text-slate-400 block">
                      Atual na Etiqueta
                    </span>
                    <div className="text-[11.5px]">
                      <span className="font-bold uppercase font-mono text-[10.5px] text-slate-600 dark:text-slate-400 mr-1">
                        [{specimen.FAMÍLIA || specimen.family || '—'}]
                      </span>
                      <span className="italic font-semibold text-slate-900 dark:text-slate-100">
                        {specimen.GÊNERO} {specimen.ESPÉCIE}
                      </span>{' '}
                      <span className="text-slate-700 dark:text-slate-300">
                        {specimen.AUTHOR || specimen.scientificNameAuthorship || '(sem autor)'}
                      </span>
                    </div>
                  </div>

                  <div className="p-2 rounded bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900/70">
                    <span className="text-[9.5px] font-mono uppercase font-bold text-emerald-700 dark:text-emerald-400 block">
                      Oficial FFB (Nome Aceito)
                    </span>
                    <div className="text-[11.5px]">
                      <span className="font-bold uppercase font-mono text-[10.5px] text-emerald-700 dark:text-emerald-400 mr-1">
                        [{floraCheck.acceptedFamily || '—'}]
                      </span>
                      <span className="italic font-bold text-slate-900 dark:text-slate-100">
                        {floraCheck.acceptedGenus} {floraCheck.acceptedSpecies}
                      </span>{' '}
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {floraCheck.acceptedAuthor}
                      </span>
                    </div>
                    {floraCheck.hasSynonymUpdate && (
                      <div className="text-[10.5px] text-slate-500 pt-0.5">
                        Sinônimo consultado:{' '}
                        <em className="font-medium">
                          {floraCheck.matchedGenus} {floraCheck.matchedSpecies}
                        </em>{' '}
                        {floraCheck.matchedAuthor}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {floraCheck.found && !floraCheck.isExactMatch && (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => handleApplyFloraAccepted(floraCheck)}
                    className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold rounded-md transition-colors flex items-center gap-1 shadow-2xs"
                  >
                    <Check className="w-3 h-3" />
                    <span>Aplicar Nome Aceito e Autor</span>
                  </button>

                  {floraCheck.hasSynonymUpdate && (
                    <button
                      type="button"
                      onClick={() => handleApplyFloraMatchedOriginal(floraCheck)}
                      className="px-2 py-1 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 text-[11px] font-medium rounded-md transition-colors"
                    >
                      Manter Sinônimo e Usar Autor
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Ordem exata da etiqueta: Família -> Gênero / CF / Espécie -> Autor -> Nome Vulgar */}
          <div className="space-y-2.5">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className={LABEL_CLASS}>FAMÍLIA (-ACEAE)</label>
                <button
                  type="button"
                  onClick={() =>
                    updateField('FAMÍLIA', (specimen.FAMÍLIA || specimen.family || '').toUpperCase())
                  }
                  className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                >
                  MAIÚSCULAS
                </button>
              </div>
              <input
                type="text"
                value={specimen.FAMÍLIA || specimen.family || ''}
                onChange={(e) => updateField('FAMÍLIA', e.target.value)}
                placeholder="ex: BIGNONIACEAE"
                className={`${INPUT_CLASS} font-bold uppercase`}
              />
            </div>

            <div className="grid grid-cols-12 gap-2.5">
              <div className="col-span-5 space-y-1">
                <label className={LABEL_CLASS}>GÊNERO</label>
                <input
                  type="text"
                  value={specimen.GÊNERO || ''}
                  onChange={(e) => updateField('GÊNERO', e.target.value)}
                  placeholder="ex: Handroanthus"
                  className={`${INPUT_CLASS} italic font-semibold`}
                />
              </div>

              <div className="col-span-2 space-y-1">
                <label className={LABEL_CLASS}>CF</label>
                <input
                  type="text"
                  value={specimen.CF || ''}
                  onChange={(e) => updateField('CF', e.target.value)}
                  placeholder="cf."
                  className={`${INPUT_CLASS} font-mono`}
                />
              </div>

              <div className="col-span-5 space-y-1">
                <label className={LABEL_CLASS}>ESPÉCIE</label>
                <input
                  type="text"
                  value={specimen.ESPÉCIE || ''}
                  onChange={(e) => updateField('ESPÉCIE', e.target.value)}
                  placeholder="ex: chrysotrichus"
                  className={`${INPUT_CLASS} italic font-medium`}
                />
              </div>
            </div>

            <div className="grid grid-cols-12 gap-2.5">
              <div className="col-span-7 space-y-1">
                <label className={LABEL_CLASS}>AUTOR (AUTHOR)</label>
                <input
                  type="text"
                  value={specimen.AUTHOR || specimen.scientificNameAuthorship || ''}
                  onChange={(e) => updateField('AUTHOR', e.target.value)}
                  placeholder="ex: (Mart. ex DC.) Mattos"
                  className={INPUT_CLASS}
                />
              </div>

              <div className="col-span-5 space-y-1">
                <label className={LABEL_CLASS}>NOME VULGAR (N.V.)</label>
                <input
                  type="text"
                  value={specimen.vernacularName || ''}
                  onChange={(e) => updateField('vernacularName', e.target.value)}
                  placeholder="ex: Ipê-amarelo"
                  className={`${INPUT_CLASS} italic`}
                />
              </div>
            </div>
          </div>
        </div>

        {/* ============================================================ */}
        {/* BLOCO 3 DA ETIQUETA: LOCALIZAÇÃO & COORDENADAS               */}
        {/* Ordem na etiqueta:                                           */}
        {/*   Linha 1: Campo especificado, Cidade, Estado, País          */}
        {/*   Linha 2: Coordenadas (Lat, Long), Altitude (UN)            */}
        {/*   Linha 3: Descrição da Localidade                           */}
        {/*   Linha 4: É unidade de conservação (UC)                     */}
        {/*   Linha 5: Obs. loc. (Observação Localidade)                 */}
        {/* ============================================================ */}
        <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5" />
              <span>3. Localização e Coordenadas</span>
            </h3>

            <button
              type="button"
              onClick={handleCheckCoordinates}
              disabled={isCheckingCoordinates}
              className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 text-indigo-800 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-800 text-[11px] font-semibold rounded-md transition-colors flex items-center gap-1.5 shadow-2xs disabled:opacity-50"
              title="Verifica gratuitamente via OpenStreetMap Nominatim / BigDataCloud se as coordenadas batem com a Cidade, Estado e País informados"
            >
              <MapPin
                className={`w-3 h-3 text-indigo-600 dark:text-indigo-400 ${
                  isCheckingCoordinates ? 'animate-bounce' : ''
                }`}
              />
              <span>
                {isCheckingCoordinates ? 'Verificando...' : 'Verificar Coordenadas (Local)'}
              </span>
            </button>
          </div>

          {/* REVERSE-GEOCODING COORDINATE VERIFICATION CARD */}
          {geoCheck && (
            <div
              className={`p-3 rounded-lg border text-xs space-y-2 ${
                !geoCheck.hasCoordinates
                  ? 'bg-slate-50 dark:bg-slate-950 border-slate-300 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                  : geoCheck.isValid
                  ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 text-slate-800 dark:text-slate-200'
                  : 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800 text-slate-800 dark:text-slate-200'
              }`}
            >
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-bold uppercase tracking-wider text-[10px] px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-indigo-700 dark:text-indigo-400">
                  {geoCheck.provider || 'OpenStreetMap'}
                </span>

                {geoCheck.hasCoordinates ? (
                  geoCheck.isValid ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Coordenadas Confirmadas
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Divergência com o Local
                    </span>
                  )
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    <Info className="w-3.5 h-3.5" />
                    Coordenadas ausentes
                  </span>
                )}
              </div>

              <p className="text-[11px] leading-relaxed text-slate-700 dark:text-slate-300">
                {geoCheck.summaryMessage}
              </p>

              {geoCheck.hasCoordinates && (
                <div className="space-y-1.5 pt-0.5">
                  <div className="p-2 rounded bg-white/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800">
                    <span className="text-[9.5px] font-mono uppercase font-bold text-slate-400 block">
                      Local Informado na Etiqueta
                    </span>
                    <div className="text-[11.5px] font-semibold text-slate-900 dark:text-slate-100">
                      {[
                        geoCheck.expectedCity || '—',
                        geoCheck.expectedState || '—',
                        geoCheck.expectedCountry || 'Brasil',
                      ].join(', ')}
                    </div>
                  </div>

                  <div className="p-2 rounded bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-900/70">
                    <span className="text-[9.5px] font-mono uppercase font-bold text-indigo-700 dark:text-indigo-400 block">
                      Local das Coordenadas ({geoCheck.queriedLat?.toFixed(4)},{' '}
                      {geoCheck.queriedLon?.toFixed(4)})
                    </span>
                    <div className="text-[11.5px] font-bold text-slate-900 dark:text-slate-100">
                      {[
                        geoCheck.detectedCity || 'Não identificado',
                        geoCheck.detectedState,
                        geoCheck.detectedCountry,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </div>
                  </div>
                </div>
              )}

              {geoCheck.hasCoordinates && !geoCheck.isValid && (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  {(geoCheck.suggestedFix === 'fix_negative_lon' ||
                    geoCheck.suggestedFix === 'swap_lat_lon') &&
                    geoCheck.suggestedLat !== undefined &&
                    geoCheck.suggestedLon !== undefined && (
                      <button
                        type="button"
                        onClick={() => handleApplyGeoSuggestedCoordinates(geoCheck)}
                        className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold rounded-md transition-colors flex items-center gap-1 shadow-2xs"
                      >
                        <Check className="w-3 h-3" />
                        <span>
                          {geoCheck.suggestedFix === 'fix_negative_lon'
                            ? `Corrigir Longitude (-)`
                            : `Inverter Lat/Long`}
                        </span>
                      </button>
                    )}

                  {geoCheck.detectedCity && (
                    <button
                      type="button"
                      onClick={() => handleApplyGeoDetectedLocality(geoCheck)}
                      className="px-2 py-1 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 text-[11px] font-medium rounded-md transition-colors"
                    >
                      Usar {[geoCheck.detectedCity, geoCheck.detectedState].filter(Boolean).join(' - ')}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Linha 1 da etiqueta: Campo especificado, Cidade, Estado, País */}
          <div className="space-y-2.5">
            <div className="space-y-1">
              <label className={LABEL_CLASS}>CAMPO ESPECIFICADO (Área / Fazenda / Local)</label>
              <input
                type="text"
                value={specimen['CAMPO ESPECIFICADO'] || ''}
                onChange={(e) => updateField('CAMPO ESPECIFICADO', e.target.value)}
                placeholder="ex: Serra do Cipó / Fazenda Santa Rita"
                className={INPUT_CLASS}
              />
            </div>

            <div className="grid grid-cols-12 gap-2.5">
              <div className="col-span-5 space-y-1">
                <label className={LABEL_CLASS}>CIDADE</label>
                <input
                  type="text"
                  value={specimen.CIDADE || specimen.municipality || ''}
                  onChange={(e) => updateField('CIDADE', e.target.value)}
                  placeholder="ex: Quirinópolis"
                  className={INPUT_CLASS}
                />
              </div>

              <div className="col-span-4 space-y-1">
                <label className={LABEL_CLASS}>ESTADO</label>
                <input
                  type="text"
                  value={specimen.ESTADO || specimen.stateProvince || ''}
                  onChange={(e) => updateField('ESTADO', e.target.value)}
                  placeholder="ex: Goiás"
                  className={INPUT_CLASS}
                />
              </div>

              <div className="col-span-3 space-y-1">
                <label className={LABEL_CLASS}>PAÍS</label>
                <input
                  type="text"
                  value={specimen.PAÍS || specimen.country || 'Brasil'}
                  onChange={(e) => updateField('PAÍS', e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            {/* Linha 2 da etiqueta: Coordenadas (Latitude, Longitude) + Altitude */}
            <div className="p-3 rounded-lg bg-slate-50/90 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  Coordenadas e Altitude
                </span>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleSyncDmsFromDecimal}
                    className="text-[10.5px] font-medium text-slate-600 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 flex items-center gap-1"
                    title="Calcula lat_grau, min, seg a partir de LATITUDE e LONGITUDE"
                  >
                    <Compass className="w-3 h-3" />
                    <span>Sinc. GMS</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSwapCoordinates}
                    className="text-[10.5px] font-medium text-slate-600 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 flex items-center gap-1"
                    title="Troca os valores de latitude e longitude"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Inverter</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleFixNegativeLongitude}
                    className="text-[10.5px] font-medium text-slate-600 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 flex items-center gap-1"
                    title="Aplica sinal negativo na longitude ocidental"
                  >
                    <span>Long. (-)</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className={LABEL_CLASS}>LATITUDE (Decimal ou GMS)</label>
                  <input
                    type="text"
                    value={specimen.LATITUDE ?? ''}
                    onChange={(e) => updateField('LATITUDE', e.target.value)}
                    placeholder={'-17.7915 ou 17°47\'29"S'}
                    className={`${INPUT_CLASS} font-mono bg-white dark:bg-slate-900 ${
                      coordCheck.latHadNegative
                        ? 'border-amber-400 dark:border-amber-600 focus:ring-amber-500'
                        : ''
                    }`}
                  />
                </div>

                <div className="space-y-1">
                  <label className={LABEL_CLASS}>LONGITUDE (Decimal ou GMS)</label>
                  <input
                    type="text"
                    value={specimen.LONGITUDE ?? ''}
                    onChange={(e) => updateField('LONGITUDE', e.target.value)}
                    placeholder={'-50.9281 ou 50°55\'41"W'}
                    className={`${INPUT_CLASS} font-mono bg-white dark:bg-slate-900 ${
                      coordCheck.lonHadNegative
                        ? 'border-amber-400 dark:border-amber-600 focus:ring-amber-500'
                        : ''
                    }`}
                  />
                </div>
              </div>

              {/* Campos GMS separados */}
              <div className="space-y-1.5 pt-1 border-t border-slate-200/80 dark:border-slate-800">
                <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 block">
                  Colunas GMS separadas (opcional):
                </span>
                <div className="grid grid-cols-4 gap-1.5">
                  <div>
                    <label className="text-[9.5px] font-mono text-slate-500">lat_grau</label>
                    <input
                      type="text"
                      value={specimen.lat_grau ?? ''}
                      onChange={(e) => updateField('lat_grau', e.target.value)}
                      className="w-full px-2 py-1 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                    />
                  </div>
                  <div>
                    <label className="text-[9.5px] font-mono text-slate-500">lat_min</label>
                    <input
                      type="text"
                      value={specimen.lat_min ?? ''}
                      onChange={(e) => updateField('lat_min', e.target.value)}
                      className="w-full px-2 py-1 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                    />
                  </div>
                  <div>
                    <label className="text-[9.5px] font-mono text-slate-500">lat_seg</label>
                    <input
                      type="text"
                      value={specimen.lat_seg ?? ''}
                      onChange={(e) => updateField('lat_seg', e.target.value)}
                      className="w-full px-2 py-1 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                    />
                  </div>
                  <div>
                    <label className="text-[9.5px] font-mono text-slate-500">N/S</label>
                    <input
                      type="text"
                      value={specimen.ns || 'S'}
                      onChange={(e) => updateField('ns', e.target.value)}
                      className="w-full px-2 py-1 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                    />
                  </div>
                  <div>
                    <label className="text-[9.5px] font-mono text-slate-500">long_grau</label>
                    <input
                      type="text"
                      value={specimen.long_grau ?? ''}
                      onChange={(e) => updateField('long_grau', e.target.value)}
                      className="w-full px-2 py-1 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                    />
                  </div>
                  <div>
                    <label className="text-[9.5px] font-mono text-slate-500">long_min</label>
                    <input
                      type="text"
                      value={specimen.long_min ?? ''}
                      onChange={(e) => updateField('long_min', e.target.value)}
                      className="w-full px-2 py-1 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                    />
                  </div>
                  <div>
                    <label className="text-[9.5px] font-mono text-slate-500">long_seg</label>
                    <input
                      type="text"
                      value={specimen.long_seg ?? ''}
                      onChange={(e) => updateField('long_seg', e.target.value)}
                      className="w-full px-2 py-1 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                    />
                  </div>
                  <div>
                    <label className="text-[9.5px] font-mono text-slate-500">E/W</label>
                    <input
                      type="text"
                      value={specimen.ew || 'W'}
                      onChange={(e) => updateField('ew', e.target.value)}
                      className="w-full px-2 py-1 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-12 gap-2.5 pt-1 border-t border-slate-200/80 dark:border-slate-800">
                <div className="col-span-9 space-y-1">
                  <label className={LABEL_CLASS}>ALTITUDE</label>
                  <input
                    type="text"
                    value={specimen.ALTITUDE || specimen.elevation || ''}
                    onChange={(e) => updateField('ALTITUDE', e.target.value)}
                    placeholder="ex: 1180"
                    className={`${INPUT_CLASS} font-mono bg-white dark:bg-slate-900`}
                  />
                </div>
                <div className="col-span-3 space-y-1">
                  <label className={LABEL_CLASS}>UN</label>
                  <input
                    type="text"
                    value={specimen.UN || 'm'}
                    onChange={(e) => updateField('UN', e.target.value)}
                    placeholder="m"
                    className={`${INPUT_CLASS} font-mono bg-white dark:bg-slate-900`}
                  />
                </div>
              </div>
            </div>

            {/* Linha 3 da etiqueta: Descrição da Localidade */}
            <div className="space-y-1">
              <label className={LABEL_CLASS}>DESCRIÇÃO DA LOCALIDADE</label>
              <textarea
                rows={2}
                value={specimen['DESCRIÇÃO LOCALIDADE'] || specimen.locality || ''}
                onChange={(e) => updateField('DESCRIÇÃO LOCALIDADE', e.target.value)}
                placeholder="ex: km 112 da rodovia MG-010, encosta rochosa"
                className={INPUT_CLASS}
              />
            </div>

            {/* Linha 4 da etiqueta: É unidade de conservação */}
            <div className="space-y-1">
              <label className={LABEL_CLASS}>
                É UNIDADE DE CONSERVAÇÃO (UC){' '}
                <span className="font-normal text-slate-400">(X = Sim · vazio = Não · ou nome)</span>
              </label>
              <input
                type="text"
                value={specimen.UC || ''}
                onChange={(e) => updateField('UC', e.target.value)}
                placeholder="X (para Sim), vazio (Não) ou nome da UC"
                className={INPUT_CLASS}
              />
            </div>

            {/* Linha 5 da etiqueta: Obs. loc. */}
            <div className="space-y-1">
              <label className={LABEL_CLASS}>OBSERVAÇÃO DA LOCALIDADE (Obs. loc.)</label>
              <input
                type="text"
                value={specimen['OBSERVAÇÃO LOCALIDADE'] || ''}
                onChange={(e) => updateField('OBSERVAÇÃO LOCALIDADE', e.target.value)}
                placeholder="ex: Bacia do Rio Paranaíba, microclima úmido"
                className={INPUT_CLASS}
              />
            </div>
          </div>
        </div>

        {/* ============================================================ */}
        {/* BLOCO 4 DA ETIQUETA: HABITAT, HÁBITO & NOTAS                 */}
        {/* Ordem na etiqueta:                                           */}
        {/*   Linha 1: Habitat                                           */}
        {/*   Linha 2: Hábito (+ Altura + UN ALT)                        */}
        {/*   Linha 3: Notas (Flores + Frutos + Obs)                     */}
        {/* ============================================================ */}
        <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
            <Tag className="w-3.5 h-3.5" />
            <span>4. Habitat, Hábito e Notas</span>
          </h3>

          <div className="space-y-2.5">
            {/* Linha 1: Habitat */}
            <div className="space-y-1">
              <label className={LABEL_CLASS}>HABITAT</label>
              <input
                type="text"
                value={specimen.HABITAT || specimen.habitat || ''}
                onChange={(e) => updateField('HABITAT', e.target.value)}
                placeholder="ex: Cerrado sentido restrito / Mata de galeria"
                className={INPUT_CLASS}
              />
            </div>

            {/* Linha 2: Hábito, Altura e Unidade */}
            <div className="grid grid-cols-12 gap-2.5">
              <div className="col-span-6 space-y-1">
                <label className={LABEL_CLASS}>HÁBITO</label>
                <input
                  type="text"
                  value={specimen.HÁBITO || ''}
                  onChange={(e) => updateField('HÁBITO', e.target.value)}
                  placeholder="ex: Árvore / Arbusto / Erva"
                  className={INPUT_CLASS}
                />
              </div>

              <div className="col-span-4 space-y-1">
                <label className={LABEL_CLASS}>ALTURA</label>
                <input
                  type="text"
                  value={specimen.ALTURA ?? ''}
                  onChange={(e) => updateField('ALTURA', e.target.value)}
                  placeholder="ex: 6"
                  className={`${INPUT_CLASS} font-mono`}
                />
              </div>

              <div className="col-span-2 space-y-1">
                <label className={LABEL_CLASS}>UN</label>
                <input
                  type="text"
                  value={specimen['UN ALT'] || 'm'}
                  onChange={(e) => updateField('UN ALT', e.target.value)}
                  placeholder="m"
                  className={`${INPUT_CLASS} font-mono`}
                />
              </div>
            </div>

            {/* Linha 3: Notas (Flores, Frutos e OBS) */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className={LABEL_CLASS}>
                  FLORES <span className="font-normal text-slate-400">(X ou desc.)</span>
                </label>
                <input
                  type="text"
                  value={specimen.FLORES || ''}
                  onChange={(e) => updateField('FLORES', e.target.value)}
                  placeholder="X ou amarelas vistosas"
                  className={INPUT_CLASS}
                />
              </div>

              <div className="space-y-1">
                <label className={LABEL_CLASS}>
                  FRUTOS <span className="font-normal text-slate-400">(X ou desc.)</span>
                </label>
                <input
                  type="text"
                  value={specimen.FRUTOS || ''}
                  onChange={(e) => updateField('FRUTOS', e.target.value)}
                  placeholder="X ou cápsulas verdes"
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className={LABEL_CLASS}>NOTAS / OBSERVAÇÕES DE CAMPO (OBS)</label>
              <textarea
                value={specimen.OBS || specimen.plantDescription || ''}
                onChange={(e) => updateField('OBS', e.target.value)}
                rows={2}
                placeholder="ex: Casca grossa e suberosa. Floração plena."
                className={INPUT_CLASS}
              />
            </div>
          </div>
        </div>

        {/* ============================================================ */}
        {/* BLOCO 5 DA ETIQUETA: COLETOR & DETERMINAÇÃO                  */}
        {/* Ordem na etiqueta:                                           */}
        {/*   Linha 1: Col.: COLETOR nº Nº COLETA | Data: DIA/MÊS/ANO    */}
        {/*   Linha 2: Det.: DETERMINAÇÃO | Data Det.: DIA/MÊS/ANO       */}
        {/* ============================================================ */}
        <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5" />
            <span>5. Coletor e Determinação</span>
          </h3>

          <div className="space-y-3">
            {/* Coletor + Nº Coleta + Data da Coleta */}
            <div className="p-3 rounded-lg bg-slate-50/90 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="grid grid-cols-12 gap-2.5">
                <div className="col-span-8 space-y-1">
                  <label className={LABEL_CLASS}>COLETOR (Col.)</label>
                  <input
                    type="text"
                    value={specimen.COLETOR || specimen.recordedBy || ''}
                    onChange={(e) => updateField('COLETOR', e.target.value)}
                    placeholder="ex: MORAIS, I.L."
                    className={`${INPUT_CLASS} bg-white dark:bg-slate-900 ${
                      colCheck.wasCorrected
                        ? 'border-amber-400 dark:border-amber-600 focus:ring-amber-500'
                        : ''
                    }`}
                  />
                </div>

                <div className="col-span-4 space-y-1">
                  <label className={LABEL_CLASS}>Nº COLETA</label>
                  <input
                    type="text"
                    value={specimen['Nº COLETA'] || specimen.recordNumber || ''}
                    onChange={(e) => updateField('Nº COLETA', e.target.value)}
                    placeholder="ex: 1420"
                    className={`${INPUT_CLASS} font-mono bg-white dark:bg-slate-900`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1">
                  <label className={LABEL_CLASS}>DIA (Coleta)</label>
                  <input
                    type="number"
                    value={specimen.DIA || ''}
                    onChange={(e) => updateField('DIA', e.target.value)}
                    placeholder="14"
                    className={`${INPUT_CLASS} font-mono bg-white dark:bg-slate-900`}
                  />
                </div>
                <div className="space-y-1">
                  <label className={LABEL_CLASS}>MÊS (Coleta)</label>
                  <input
                    type="number"
                    value={specimen.MÊS || ''}
                    onChange={(e) => updateField('MÊS', e.target.value)}
                    placeholder="8"
                    className={`${INPUT_CLASS} font-mono bg-white dark:bg-slate-900`}
                  />
                </div>
                <div className="space-y-1">
                  <label className={LABEL_CLASS}>ANO (Coleta)</label>
                  <input
                    type="number"
                    value={specimen.ANO || ''}
                    onChange={(e) => updateField('ANO', e.target.value)}
                    placeholder="2023"
                    className={`${INPUT_CLASS} font-mono bg-white dark:bg-slate-900`}
                  />
                </div>
              </div>
            </div>

            {/* Determinação + Data Det. */}
            <div className="p-3 rounded-lg bg-slate-50/90 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="space-y-1">
                <label className={LABEL_CLASS}>
                  DETERMINAÇÃO (Det.){' '}
                  <span className="font-normal text-slate-400">(SOBRENOME, INICIAIS)</span>
                </label>
                <input
                  type="text"
                  value={specimen.DETERMINAÇÃO || specimen.identifiedBy || ''}
                  onChange={(e) => updateField('DETERMINAÇÃO', e.target.value)}
                  placeholder="ex: RIZZO, J.Â."
                  className={`${INPUT_CLASS} bg-white dark:bg-slate-900`}
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1">
                  <label className={LABEL_CLASS}>DIA (Det.)</label>
                  <input
                    type="number"
                    value={specimen.DIA_DET || ''}
                    onChange={(e) => updateField('DIA_DET', e.target.value)}
                    placeholder="15"
                    className={`${INPUT_CLASS} font-mono bg-white dark:bg-slate-900`}
                  />
                </div>
                <div className="space-y-1">
                  <label className={LABEL_CLASS}>MÊS (Det.)</label>
                  <input
                    type="number"
                    value={specimen.MÊS_DET || ''}
                    onChange={(e) => updateField('MÊS_DET', e.target.value)}
                    placeholder="9"
                    className={`${INPUT_CLASS} font-mono bg-white dark:bg-slate-900`}
                  />
                </div>
                <div className="space-y-1">
                  <label className={LABEL_CLASS}>ANO (Det.)</label>
                  <input
                    type="number"
                    value={specimen.ANO_DET || ''}
                    onChange={(e) => updateField('ANO_DET', e.target.value)}
                    placeholder="2023"
                    className={`${INPUT_CLASS} font-mono bg-white dark:bg-slate-900`}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ============================================================ */}
        {/* BLOCO 6: CONTROLE DE ACERVO & DUPLICATAS (EXTRA)             */}
        {/* ============================================================ */}
        <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5" />
              <span>6. Controle de Acervo e Duplicatas</span>
            </h3>
            <span className="text-[10px] text-slate-400">Não exibido na etiqueta</span>
          </div>

          <div className="grid grid-cols-12 gap-2.5">
            <div className="col-span-4 space-y-1">
              <label className={LABEL_CLASS}>QTDE DUPLICATA</label>
              <input
                type="number"
                value={specimen['QTDE DUPLICATA'] || ''}
                onChange={(e) => updateField('QTDE DUPLICATA', e.target.value)}
                placeholder="ex: 4"
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>

            <div className="col-span-8 space-y-1">
              <label className={LABEL_CLASS}>COLEÇÃO DESTINO</label>
              <input
                type="text"
                value={specimen['COLEÇÃO DESTINO'] || specimen.duplicates || ''}
                onChange={(e) => updateField('COLEÇÃO DESTINO', e.target.value)}
                placeholder="ex: RB, SPF, UB, NY"
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>

            <div className="col-span-12 space-y-1">
              <label className={LABEL_CLASS}>RESPONSÁVEL</label>
              <input
                type="text"
                value={specimen.RESPONSÁVEL || ''}
                onChange={(e) => updateField('RESPONSÁVEL', e.target.value)}
                placeholder="Nome do digitador"
                className={INPUT_CLASS}
              />
            </div>
          </div>
        </div>
      </div>
  );
};
