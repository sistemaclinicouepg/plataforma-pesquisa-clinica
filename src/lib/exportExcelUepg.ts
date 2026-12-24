/**
 * Gerador de Planilha Excel (.XLSX) Fiel ao Modelo do Grupo de Pesquisa UEPG
 * 6 Abas Separadas e Formatadas com Fórmulas Reais do Excel:
 *   1. Geral
 *   2. SGU (VITA Classical + VITA Bleachedguide 3D)
 *   3. WID FINAL (Easyshade CIELAB + WID + ΔEab + ΔE00 CIEDE2000)
 *   4. SD VAS (Sensibilidade Dentária — Grupos lado a lado)
 *   5. IG VAS (Irritação Gengival — Grupos lado a lado)
 *   6. EEO (Escala Estética Orofacial — 8 Questões)
 */

import type ExcelJS from 'exceljs';
import {
  ExportDatasetParticipant,
  ExportTemplateForm,
  UepgTemplateCSVOptions,
  calculateDeltaE2000,
  calculateDeltaEab,
  calculateWID,
  getVitaSGU,
} from './exportGenerators';
import { parseColorAssessmentData } from './unlockProtocol';
import { ChartSeries, getChartColor, renderChartToBase64Png } from './exportExcelCharts';

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
};

const HEADER_FILL_NAVY: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FF1E3A5F' },
};

const HEADER_FILL_BLUE: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FF2563EB' },
};

const HEADER_FILL_TEAL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FF0F766E' },
};

const SUBHEADER_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFE2E8F0' },
};

const SUMMARY_FILL_MEAN: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFFEF3C7' },
};

const SUMMARY_FILL_SD: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFF1F5F9' },
};

const ZEBRA_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFF8FAFC' },
};

function colLetter(colIdx: number): string {
  let letter = '';
  let n = colIdx;
  while (n > 0) {
    const rem = (n - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    n = Math.floor((n - 1) / 26);
  }
  return letter;
}

function getAgeYears(dateOfBirth?: string | null): number | null {
  if (!dateOfBirth) return null;
  const d = new Date(dateOfBirth);
  if (Number.isNaN(d.getTime())) return null;
  const diff = Date.now() - d.getTime();
  return Math.floor(diff / (1000 * 60 * 60 * 24 * 365.25));
}

function getSexShort(biologicalSex?: string | null): string {
  const s = (biologicalSex || '').trim().toLowerCase();
  if (s.startsWith('m')) return 'M';
  if (s.startsWith('f')) return 'F';
  return biologicalSex || '';
}

function getNumericGingivalScore(val?: string | null): number | null {
  if (!val) return null;
  const trimmed = val.trim();
  const parsed = Number(trimmed.replace(',', '.'));
  if (!Number.isNaN(parsed) && trimmed !== '') return parsed;
  const lower = trimmed.toLowerCase();
  if (lower.includes('ausente') || lower === 'nenhuma' || lower === 'não' || lower === 'nao') return 0;
  if (lower.includes('leve')) return 1;
  if (lower.includes('moderad')) return 2;
  if (lower.includes('sever') || lower.includes('intens')) return 3;
  return null;
}

function getParticipantLabel(p: ExportDatasetParticipant, includeName: boolean): string {
  if (includeName && p.fullName) {
    return `${p.fullName} (${p.researchCode})`;
  }
  return p.researchCode;
}

function getShortGroupCode(groupName: string, groupIdx: number): string {
  const m = groupName.match(/grupo\s+([a-z0-9]+)/i);
  if (m) return m[1].toUpperCase();
  if (groupName === 'Não Alocado') return '-';
  return String.fromCharCode(65 + (groupIdx % 26));
}

function extractTimepointSessions(p: ExportDatasetParticipant) {
  const sessions = [...(p.sessions || [])].sort((a, b) => a.sessionNumber - b.sessionNumber);
  const byNum = (n: number) => sessions.find((s) => s.sessionNumber === n);
  const hasBaseline0 = Boolean(byNum(0));
  return {
    inicial: hasBaseline0 ? byNum(0) : byNum(1),
    sessao1: hasBaseline0 ? byNum(1) : byNum(2),
    sessao2: hasBaseline0 ? byNum(2) : byNum(3),
    mes1: hasBaseline0 ? (byNum(4) || byNum(3)) : byNum(4),
    s1Raw: byNum(1),
    s2Raw: byNum(2),
  };
}

function extractVitaClassicalSGU(
  session?: NonNullable<ExportDatasetParticipant['sessions']>[number],
  side: 'RIGHT' | 'LEFT' | 'AUTO' = 'AUTO'
): number | null {
  if (!session) return null;
  const color = parseColorAssessmentData(session.notes);
  if (side === 'LEFT') {
    if (session.shadeLeft) {
      const v = getVitaSGU(session.shadeLeft);
      if (v > 0) return v;
    }
    const sguL = color?.vitaClassical?.sguLeft;
    return typeof sguL === 'number' && sguL > 0 ? sguL : null;
  }
  if (side === 'RIGHT') {
    if (session.shadeRight) {
      const v = getVitaSGU(session.shadeRight);
      if (v > 0) return v;
    }
    const sguR = color?.vitaClassical?.sguRight;
    return typeof sguR === 'number' && sguR > 0 ? sguR : null;
  }
  if (session.shadeRight) {
    const v = getVitaSGU(session.shadeRight);
    if (v > 0) return v;
  }
  if (session.shadeLeft) {
    const v = getVitaSGU(session.shadeLeft);
    if (v > 0) return v;
  }
  const sgu = color?.vitaClassical?.sguRight ?? color?.vitaClassical?.sguLeft;
  return typeof sgu === 'number' && sgu > 0 ? sgu : null;
}

function extractVita3DSGU(
  session?: NonNullable<ExportDatasetParticipant['sessions']>[number],
  side: 'RIGHT' | 'LEFT' | 'AUTO' = 'AUTO'
): number | null {
  if (!session) return null;
  const color = parseColorAssessmentData(session.notes);
  if (side === 'LEFT') {
    const sguL = color?.vita3D?.sguLeft;
    return typeof sguL === 'number' && sguL > 0 ? sguL : null;
  }
  if (side === 'RIGHT') {
    const sguR = color?.vita3D?.sguRight;
    return typeof sguR === 'number' && sguR > 0 ? sguR : null;
  }
  const sgu = color?.vita3D?.sguRight ?? color?.vita3D?.sguLeft;
  return typeof sgu === 'number' && sgu > 0 ? sgu : null;
}

function extractEasyshadeLAB(
  session?: NonNullable<ExportDatasetParticipant['sessions']>[number],
  side: 'RIGHT' | 'LEFT' | 'AUTO' = 'AUTO'
): { L: number; a: number; b: number } | null {
  if (!session) return null;
  const color = parseColorAssessmentData(session.notes);
  const e = color?.easyshade;
  if (!e) return null;
  const hasRight =
    e.rightL !== null && e.rightL !== undefined && e.rightA !== null && e.rightA !== undefined && e.rightB !== null && e.rightB !== undefined;
  const hasLeft =
    e.leftL !== null && e.leftL !== undefined && e.leftA !== null && e.leftA !== undefined && e.leftB !== null && e.leftB !== undefined;
  if (side === 'LEFT') {
    return hasLeft ? { L: Number(e.leftL), a: Number(e.leftA), b: Number(e.leftB) } : null;
  }
  if (side === 'RIGHT') {
    return hasRight ? { L: Number(e.rightL), a: Number(e.rightA), b: Number(e.rightB) } : null;
  }
  if (hasRight) return { L: Number(e.rightL), a: Number(e.rightA), b: Number(e.rightB) };
  if (hasLeft) return { L: Number(e.leftL), a: Number(e.leftA), b: Number(e.leftB) };
  return null;
}

function extractEEOScores(
  p: ExportDatasetParticipant,
  forms: ExportTemplateForm[]
): { inicial: Array<number | null>; final: Array<number | null> } {
  const empty = { inicial: Array(8).fill(null), final: Array(8).fill(null) };
  const eeoFormIds = new Set(
    forms
      .filter((f) => /eeo|oes|est[eé]tic|satisfa[cç]/i.test(f.title))
      .map((f) => f.id)
  );
  if (eeoFormIds.size === 0 || !p.responses || p.responses.length === 0) return empty;

  const matching = p.responses
    .filter((r) => eeoFormIds.has(r.formId))
    .sort((a, b) => new Date(a.submittedAt || 0).getTime() - new Date(b.submittedAt || 0).getTime());

  if (matching.length === 0) return empty;

  const parseNumericAnswers = (answersJson: string): Array<number | null> => {
    try {
      const parsed = JSON.parse(answersJson || '{}');
      const vals: Array<number | null> = [];
      for (const v of Object.values(parsed)) {
        if (typeof v === 'number' && Number.isFinite(v)) {
          vals.push(v);
        } else if (typeof v === 'string' && v.trim() !== '') {
          const n = Number(v.trim().replace(',', '.'));
          if (!Number.isNaN(n)) vals.push(n);
        }
      }
      const padded = vals.slice(0, 8);
      while (padded.length < 8) padded.push(null);
      return padded;
    } catch {
      return Array(8).fill(null);
    }
  };

  const inicial = parseNumericAnswers(matching[0].answersJson);
  const final = matching.length > 1 ? parseNumericAnswers(matching[matching.length - 1].answersJson) : Array(8).fill(null);
  return { inicial, final };
}

function styleBanner(cell: ExcelJS.Cell, fill: ExcelJS.Fill) {
  cell.fill = fill;
  cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
  cell.alignment = { horizontal: 'center', vertical: 'middle' };
  cell.border = THIN_BORDER;
}

function styleSubHeader(row: ExcelJS.Row, startCol: number, endCol: number) {
  row.height = 22;
  for (let c = startCol; c <= endCol; c++) {
    const cell = row.getCell(c);
    cell.fill = SUBHEADER_FILL;
    cell.font = { bold: true, color: { argb: 'FF0F172A' }, size: 10 };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = THIN_BORDER;
  }
}

function styleDataRow(row: ExcelJS.Row, startCol: number, endCol: number, isEven: boolean, leftAlignCols: number[] = [1]) {
  row.height = 20;
  for (let c = startCol; c <= endCol; c++) {
    const cell = row.getCell(c);
    if (isEven) cell.fill = ZEBRA_FILL;
    cell.font = { size: 10, color: { argb: 'FF1E293B' } };
    cell.alignment = { horizontal: leftAlignCols.includes(c) ? 'left' : 'center', vertical: 'middle' };
    cell.border = THIN_BORDER;
  }
}

function styleSummaryRow(row: ExcelJS.Row, startCol: number, endCol: number, isMean: boolean) {
  row.height = 21;
  for (let c = startCol; c <= endCol; c++) {
    const cell = row.getCell(c);
    cell.fill = isMean ? SUMMARY_FILL_MEAN : SUMMARY_FILL_SD;
    cell.font = { bold: true, size: 10, color: { argb: 'FF0F172A' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = THIN_BORDER;
  }
}

function meanFormula(col: string, startRow: number, endRow: number): ExcelJS.CellFormulaValue {
  if (endRow < startRow) return { formula: '""' };
  return { formula: `IF(COUNT(${col}${startRow}:${col}${endRow})=0,"",AVERAGE(${col}${startRow}:${col}${endRow}))` };
}

function sdFormula(col: string, startRow: number, endRow: number): ExcelJS.CellFormulaValue {
  if (endRow <= startRow) return { formula: '""' };
  return { formula: `IF(COUNT(${col}${startRow}:${col}${endRow})<2,"",STDEV(${col}${startRow}:${col}${endRow}))` };
}

function calcNumericMean(values: Array<number | null | undefined>): number | null {
  const nums = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (nums.length === 0) return null;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

/**
 * Gera o buffer binário (.xlsx) fiel ao modelo da Planilha do Grupo UEPG (6 abas).
 */
export async function buildUepgExcelWorkbookBuffer(
  projectName: string,
  participants: ExportDatasetParticipant[],
  options: UepgTemplateCSVOptions = {}
): Promise<ArrayBuffer> {
  const ExcelJSModule = await import('exceljs');
  const Excel = ExcelJSModule.default || ExcelJSModule;
  const wb = new Excel.Workbook();
  wb.creator = 'Plataforma de Pesquisa Clínica UEPG';
  wb.created = new Date();
  wb.title = projectName;

  const includeName = Boolean(options.includeParticipantName);
  const forms = options.forms || [];

  // Agrupar participantes por tratamento (com expansão automática de Hemi-arcos em estudos Split-Mouth / Boca Dividida)
  type ParticipantEntry = ExportDatasetParticipant & { __side?: 'RIGHT' | 'LEFT' | 'AUTO' };
  const groupMap = new Map<string, ParticipantEntry[]>();
  for (const p of participants) {
    const rawGroup = (p.group || 'Não Alocado').trim();
    const splitMatch = rawGroup.match(/direit[oa]\s*:\s*([^|/]+)[|/]\s*esquerd[oa]\s*:\s*(.+)/i);
    if (splitMatch) {
      const rightTreatment = splitMatch[1].trim();
      const leftTreatment = splitMatch[2].trim();
      if (!groupMap.has(rightTreatment)) groupMap.set(rightTreatment, []);
      if (!groupMap.has(leftTreatment)) groupMap.set(leftTreatment, []);
      groupMap.get(rightTreatment)!.push({
        ...p,
        researchCode: `${p.researchCode}-DIR`,
        fullName: p.fullName ? `${p.fullName} (Dir)` : null,
        __side: 'RIGHT',
      });
      groupMap.get(leftTreatment)!.push({
        ...p,
        researchCode: `${p.researchCode}-ESQ`,
        fullName: p.fullName ? `${p.fullName} (Esq)` : null,
        __side: 'LEFT',
      });
    } else {
      if (!groupMap.has(rawGroup)) groupMap.set(rawGroup, []);
      groupMap.get(rawGroup)!.push({ ...p, __side: 'AUTO' });
    }
  }
  const sortedGroups = Array.from(groupMap.entries()).sort(([a], [b]) => {
    if (a === 'Não Alocado') return 1;
    if (b === 'Não Alocado') return -1;
    return a.localeCompare(b, 'pt-BR');
  });
  const groupsToRender: Array<[string, ParticipantEntry[]]> =
    sortedGroups.length > 0 ? sortedGroups : [['Grupo A', []]];

  // ==========================================================================
  // ABA 1: Geral
  // ==========================================================================
  const wsGeral = wb.addWorksheet('Geral', { views: [{ state: 'frozen', ySplit: 1 }] });
  const geralHeaders = includeName
    ? ['Número', 'Nome', 'Código', 'Idade', 'Gênero', 'Randomização', 'Status']
    : ['Número', 'Código', 'Idade', 'Gênero', 'Randomização', 'Status'];

  const gHeaderRow = wsGeral.addRow(geralHeaders);
  gHeaderRow.height = 24;
  for (let c = 1; c <= geralHeaders.length; c++) {
    styleBanner(gHeaderRow.getCell(c), HEADER_FILL_NAVY);
  }

  // Bloco de contagem por grupo à direita (como na planilha da Roberta: H1, I1...)
  const summaryStartCol = geralHeaders.length + 2;
  wsGeral.getCell(1, summaryStartCol).value = 'Resumo por Grupo';
  styleBanner(wsGeral.getCell(1, summaryStartCol), HEADER_FILL_BLUE);
  wsGeral.getCell(1, summaryStartCol + 1).value = 'N';
  styleBanner(wsGeral.getCell(1, summaryStartCol + 1), HEADER_FILL_BLUE);

  const gStartRow = 2;
  participants.forEach((p, idx) => {
    const age = getAgeYears(p.dateOfBirth);
    const groupIdx = groupsToRender.findIndex(([g]) => g === (p.group || 'Não Alocado').trim());
    const randCode = getShortGroupCode(p.group || 'Não Alocado', Math.max(0, groupIdx));
    const vals = includeName
      ? [idx + 1, p.fullName || '', p.researchCode, age, getSexShort(p.biologicalSex), `${randCode} (${p.group || 'Não Alocado'})`, p.status]
      : [idx + 1, p.researchCode, age, getSexShort(p.biologicalSex), `${randCode} (${p.group || 'Não Alocado'})`, p.status];
    const r = wsGeral.addRow(vals);
    styleDataRow(r, 1, geralHeaders.length, idx % 2 === 1, includeName ? [2, 6] : [5]);
  });
  const gEndRow = gStartRow + participants.length - 1;

  // Contagem por grupo à direita
  groupsToRender.forEach(([gName, list], idx) => {
    const rIdx = 2 + idx;
    const cLabel = wsGeral.getCell(rIdx, summaryStartCol);
    const cCount = wsGeral.getCell(rIdx, summaryStartCol + 1);
    cLabel.value = `${getShortGroupCode(gName, idx)} — ${gName}`;
    cCount.value = list.length;
    cLabel.border = THIN_BORDER;
    cCount.border = THIN_BORDER;
    cLabel.font = { bold: true, size: 10 };
    cCount.font = { bold: true, size: 10 };
    cCount.alignment = { horizontal: 'center' };
  });

  // Média e DP da Idade
  const ageColIdx = includeName ? 4 : 3;
  const ageColLetter = colLetter(ageColIdx);
  const gMeanRow = wsGeral.addRow([]);
  gMeanRow.getCell(ageColIdx - 1).value = 'Média';
  gMeanRow.getCell(ageColIdx).value = meanFormula(ageColLetter, gStartRow, gEndRow);
  gMeanRow.getCell(ageColIdx).numFmt = '0.0';
  styleSummaryRow(gMeanRow, 1, geralHeaders.length, true);

  const gSdRow = wsGeral.addRow([]);
  gSdRow.getCell(ageColIdx - 1).value = 'DP';
  gSdRow.getCell(ageColIdx).value = sdFormula(ageColLetter, gStartRow, gEndRow);
  gSdRow.getCell(ageColIdx).numFmt = '0.0';
  styleSummaryRow(gSdRow, 1, geralHeaders.length, false);

  wsGeral.columns = (includeName
    ? [10, 28, 14, 10, 10, 28, 14, 4, 28, 10]
    : [10, 16, 10, 10, 28, 14, 4, 28, 10]
  ).map((width) => ({ width }));

  // ==========================================================================
  // ABA 2: SGU (VITA CLASSICAL + VITA BLEACHEDGUIDE 3D-MASTER + TABELA RESUMO + GRÁFICOS)
  // ==========================================================================
  const wsSgu = wb.addWorksheet('SGU');
  let sguRow = 1;
  const sguMeanRefs: Array<{
    groupName: string;
    meanRowNum: number;
    classicalMeans: Array<number | null>;
    vita3dMeans: Array<number | null>;
  }> = [];

  groupsToRender.forEach(([groupName, groupParticipants], gIdx) => {
    const shortCode = getShortGroupCode(groupName, gIdx);
    const bannerRow = wsSgu.getRow(sguRow);
    bannerRow.height = 24;
    wsSgu.mergeCells(sguRow, 1, sguRow, 10);
    wsSgu.mergeCells(sguRow, 11, sguRow, 19);
    bannerRow.getCell(1).value = `ESCALA VITA CLASSICAL — ${groupName}`;
    bannerRow.getCell(11).value = `ESCALA VITA BLEACHEDGUIDE 3D — ${groupName}`;
    styleBanner(bannerRow.getCell(1), gIdx % 2 === 0 ? HEADER_FILL_NAVY : HEADER_FILL_TEAL);
    styleBanner(bannerRow.getCell(11), gIdx % 2 === 0 ? HEADER_FILL_BLUE : HEADER_FILL_NAVY);
    sguRow++;

    const headRow = wsSgu.getRow(sguRow);
    const sguCols = [
      'PARTICIPANTES', 'NÚMERO', 'TRATAMENTO', 'INICIAL', '1° SESSÃO', 'ΔSGU1', '2° SESSÃO', 'ΔSGU2', '1 MÊS', 'ΔSGU3',
      'NÚMERO', 'TRATAMENTO', 'INICIAL', '1° SESSÃO', 'ΔSGU1', '2° SESSÃO', 'ΔSGU2', '1 MÊS', 'ΔSGU3',
    ];
    sguCols.forEach((h, i) => {
      headRow.getCell(i + 1).value = h;
    });
    styleSubHeader(headRow, 1, 19);
    sguRow++;

    const dataStart = sguRow;
    const vcCols: Array<Array<number | null>> = [[], [], [], []];
    const v3Cols: Array<Array<number | null>> = [[], [], [], []];

    groupParticipants.forEach((p, idx) => {
      const side = p.__side || 'AUTO';
      const tp = extractTimepointSessions(p);
      const c0 = extractVitaClassicalSGU(tp.inicial, side);
      const c1 = extractVitaClassicalSGU(tp.sessao1, side);
      const c2 = extractVitaClassicalSGU(tp.sessao2, side);
      const c3 = extractVitaClassicalSGU(tp.mes1, side);
      vcCols[0].push(c0); vcCols[1].push(c1); vcCols[2].push(c2); vcCols[3].push(c3);

      const v0 = extractVita3DSGU(tp.inicial, side);
      const v1 = extractVita3DSGU(tp.sessao1, side);
      const v2 = extractVita3DSGU(tp.sessao2, side);
      const v3 = extractVita3DSGU(tp.mes1, side);
      v3Cols[0].push(v0); v3Cols[1].push(v1); v3Cols[2].push(v2); v3Cols[3].push(v3);

      const r = wsSgu.getRow(sguRow);
      r.getCell(1).value = getParticipantLabel(p, includeName);
      r.getCell(2).value = idx + 1;
      r.getCell(3).value = shortCode;
      r.getCell(4).value = c0;
      r.getCell(5).value = c1;
      r.getCell(6).value = { formula: `IF(AND(D${sguRow}<>"",E${sguRow}<>""),D${sguRow}-E${sguRow},"")` };
      r.getCell(7).value = c2;
      r.getCell(8).value = { formula: `IF(AND(D${sguRow}<>"",G${sguRow}<>""),D${sguRow}-G${sguRow},"")` };
      r.getCell(9).value = c3;
      r.getCell(10).value = { formula: `IF(AND(D${sguRow}<>"",I${sguRow}<>""),D${sguRow}-I${sguRow},"")` };

      r.getCell(11).value = idx + 1;
      r.getCell(12).value = shortCode;
      r.getCell(13).value = v0;
      r.getCell(14).value = v1;
      r.getCell(15).value = { formula: `IF(AND(M${sguRow}<>"",N${sguRow}<>""),M${sguRow}-N${sguRow},"")` };
      r.getCell(16).value = v2;
      r.getCell(17).value = { formula: `IF(AND(M${sguRow}<>"",P${sguRow}<>""),M${sguRow}-P${sguRow},"")` };
      r.getCell(18).value = v3;
      r.getCell(19).value = { formula: `IF(AND(M${sguRow}<>"",R${sguRow}<>""),M${sguRow}-R${sguRow},"")` };

      styleDataRow(r, 1, 19, idx % 2 === 1, [1]);
      sguRow++;
    });
    const dataEnd = sguRow - 1;

    const meanRowNum = sguRow;
    const meanR = wsSgu.getRow(sguRow);
    meanR.getCell(1).value = 'Média';
    for (const cIdx of [4, 5, 6, 7, 8, 9, 10, 13, 14, 15, 16, 17, 18, 19]) {
      const cell = meanR.getCell(cIdx);
      cell.value = meanFormula(colLetter(cIdx), dataStart, dataEnd);
      cell.numFmt = '0.00';
    }
    styleSummaryRow(meanR, 1, 19, true);
    sguRow++;

    sguMeanRefs.push({
      groupName,
      meanRowNum,
      classicalMeans: vcCols.map(calcNumericMean),
      vita3dMeans: v3Cols.map(calcNumericMean),
    });

    const sdR = wsSgu.getRow(sguRow);
    sdR.getCell(1).value = 'DP';
    for (const cIdx of [4, 5, 6, 7, 8, 9, 10, 13, 14, 15, 16, 17, 18, 19]) {
      const cell = sdR.getCell(cIdx);
      cell.value = sdFormula(colLetter(cIdx), dataStart, dataEnd);
      cell.numFmt = '0.00';
    }
    styleSummaryRow(sdR, 1, 19, false);
    sguRow += 2;
  });

  // Tabela-Resumo Dinâmica na lateral direita da aba SGU (Colunas V..Z)
  wsSgu.mergeCells(1, 22, 1, 26);
  wsSgu.getCell(1, 22).value = 'RESUMO DE MÉDIAS — SGU (PARA GRÁFICOS)';
  styleBanner(wsSgu.getCell(1, 22), HEADER_FILL_NAVY);
  const sguSumHead = wsSgu.getRow(2);
  ['Escala / Grupo', 'Inicial', '1ª Sessão', '2ª Sessão', '1 Mês'].forEach((h, i) => {
    sguSumHead.getCell(22 + i).value = h;
  });
  styleSubHeader(sguSumHead, 22, 26);

  let sumRow = 3;
  sguMeanRefs.forEach((ref) => {
    const rVC = wsSgu.getRow(sumRow);
    rVC.getCell(22).value = `Vita Classical — ${ref.groupName}`;
    rVC.getCell(23).value = { formula: `D${ref.meanRowNum}` };
    rVC.getCell(24).value = { formula: `E${ref.meanRowNum}` };
    rVC.getCell(25).value = { formula: `G${ref.meanRowNum}` };
    rVC.getCell(26).value = { formula: `I${ref.meanRowNum}` };
    for (let c = 23; c <= 26; c++) rVC.getCell(c).numFmt = '0.0';
    styleDataRow(rVC, 22, 26, sumRow % 2 === 0, [22]);
    sumRow++;
  });
  sguMeanRefs.forEach((ref) => {
    const r3D = wsSgu.getRow(sumRow);
    r3D.getCell(22).value = `Vita Bleachedguide 3D — ${ref.groupName}`;
    r3D.getCell(23).value = { formula: `M${ref.meanRowNum}` };
    r3D.getCell(24).value = { formula: `N${ref.meanRowNum}` };
    r3D.getCell(25).value = { formula: `P${ref.meanRowNum}` };
    r3D.getCell(26).value = { formula: `R${ref.meanRowNum}` };
    for (let c = 23; c <= 26; c++) r3D.getCell(c).numFmt = '0.0';
    styleDataRow(r3D, 22, 26, sumRow % 2 === 0, [22]);
    sumRow++;
  });

  // Gerar e embutir Gráficos (Linha + Barras) na própria aba SGU abaixo da tabela-resumo
  const sguChartSeries: ChartSeries[] = [
    ...sguMeanRefs.map((ref, idx) => ({
      name: `Classical — ${ref.groupName}`,
      color: getChartColor(idx),
      values: ref.classicalMeans,
    })),
    ...sguMeanRefs.map((ref, idx) => ({
      name: `Bleachedguide 3D — ${ref.groupName}`,
      color: getChartColor(idx + 2),
      values: ref.vita3dMeans,
    })),
  ];

  const sguLinePng = renderChartToBase64Png({
    type: 'line',
    title: 'Evolução de Cor (SGU) — Comparação entre Grupos',
    subtitle: 'VITA Classical (1–16) e VITA Bleachedguide 3D-MASTER (1–29)',
    yAxisLabel: 'Média SGU',
    categories: ['Inicial', '1ª Sessão', '2ª Sessão', '1 Mês'],
    series: sguChartSeries,
    width: 620,
    height: 340,
  });

  const sguBarPng = renderChartToBase64Png({
    type: 'bar',
    title: 'Comparação de Cor (SGU) — Barras por Tempo',
    subtitle: 'VITA Classical e VITA Bleachedguide 3D-MASTER',
    yAxisLabel: 'Média SGU',
    categories: ['Inicial', '1ª Sessão', '2ª Sessão', '1 Mês'],
    series: sguChartSeries,
    width: 620,
    height: 340,
  });

  if (sguLinePng) {
    const imgId = wb.addImage({ base64: sguLinePng, extension: 'png' });
    wsSgu.addImage(imgId, {
      tl: { col: 21, row: sumRow + 1 },
      ext: { width: 580, height: 320 },
    });
  }
  if (sguBarPng) {
    const imgId = wb.addImage({ base64: sguBarPng, extension: 'png' });
    wsSgu.addImage(imgId, {
      tl: { col: 21, row: sumRow + 19 },
      ext: { width: 580, height: 320 },
    });
  }

  wsSgu.columns = [
    26, 9, 13, 10, 11, 9, 11, 9, 10, 9, 9, 13, 10, 11, 9, 11, 9, 10, 9,
    3, 3, 34, 11, 11, 11, 11,
  ].map((width) => ({ width }));

  // ==========================================================================
  // ABA 3: WID FINAL (ESPECTROFOTOMETRIA VITA EASYSHADE)
  // ==========================================================================
  const wsWid = wb.addWorksheet('WID FINAL');
  let widRow = 1;

  groupsToRender.forEach(([groupName, groupParticipants], gIdx) => {
    const shortCode = getShortGroupCode(groupName, gIdx);
    const topRow = wsWid.getRow(widRow);
    topRow.height = 24;

    wsWid.mergeCells(widRow, 1, widRow, 3);
    wsWid.mergeCells(widRow, 4, widRow, 6);
    wsWid.mergeCells(widRow, 7, widRow, 10);
    wsWid.mergeCells(widRow, 11, widRow, 16);
    wsWid.mergeCells(widRow, 17, widRow, 22);
    wsWid.mergeCells(widRow, 23, widRow, 28);

    topRow.getCell(1).value = `GRUPO: ${groupName}`;
    topRow.getCell(4).value = 'VALORES FIXOS WID';
    topRow.getCell(7).value = 'INICIAL';
    topRow.getCell(11).value = '1° SESSÃO';
    topRow.getCell(17).value = '2° SESSÃO';
    topRow.getCell(23).value = '1 MÊS';

    styleBanner(topRow.getCell(1), gIdx % 2 === 0 ? HEADER_FILL_NAVY : HEADER_FILL_TEAL);
    styleBanner(topRow.getCell(4), HEADER_FILL_NAVY);
    styleBanner(topRow.getCell(7), HEADER_FILL_BLUE);
    styleBanner(topRow.getCell(11), HEADER_FILL_NAVY);
    styleBanner(topRow.getCell(17), HEADER_FILL_BLUE);
    styleBanner(topRow.getCell(23), HEADER_FILL_TEAL);
    widRow++;

    const subRow = wsWid.getRow(widRow);
    const widHeaders = [
      'Pacientes', 'Número', 'Trat.', 'kL', 'ka', 'kb',
      'L', 'a', 'b', 'WID',
      'L', 'a', 'b', 'WID', 'ΔEab', 'ΔE00',
      'L', 'a', 'b', 'WID', 'ΔEab', 'ΔE00',
      'L', 'a', 'b', 'WID', 'ΔEab', 'ΔE00',
    ];
    widHeaders.forEach((h, i) => {
      subRow.getCell(i + 1).value = h;
    });
    styleSubHeader(subRow, 1, 28);
    widRow++;

    const dataStart = widRow;
    groupParticipants.forEach((p, idx) => {
      const side = p.__side || 'AUTO';
      const tp = extractTimepointSessions(p);
      const lab0 = extractEasyshadeLAB(tp.inicial, side);
      const lab1 = extractEasyshadeLAB(tp.sessao1, side);
      const lab2 = extractEasyshadeLAB(tp.sessao2, side);
      const lab3 = extractEasyshadeLAB(tp.mes1, side);

      const r = wsWid.getRow(widRow);
      r.getCell(1).value = getParticipantLabel(p, includeName);
      r.getCell(2).value = idx + 1;
      r.getCell(3).value = shortCode;
      r.getCell(4).value = 0.511;
      r.getCell(5).value = 2.324;
      r.getCell(6).value = 1.1;

      // Inicial (G,H,I -> WID em J)
      r.getCell(7).value = lab0?.L ?? null;
      r.getCell(8).value = lab0?.a ?? null;
      r.getCell(9).value = lab0?.b ?? null;
      r.getCell(10).value = {
        formula: `IF(AND(G${widRow}<>"",H${widRow}<>"",I${widRow}<>""),(D${widRow}*G${widRow})-(E${widRow}*H${widRow})-(F${widRow}*I${widRow}),"")`,
        result: lab0 ? Number(calculateWID(lab0.L, lab0.a, lab0.b).toFixed(2)) : undefined,
      };

      // 1° Sessão (K,L,M -> WID em N, ΔEab em O, ΔE00 em P)
      r.getCell(11).value = lab1?.L ?? null;
      r.getCell(12).value = lab1?.a ?? null;
      r.getCell(13).value = lab1?.b ?? null;
      r.getCell(14).value = {
        formula: `IF(AND(K${widRow}<>"",L${widRow}<>"",M${widRow}<>""),(D${widRow}*K${widRow})-(E${widRow}*L${widRow})-(F${widRow}*M${widRow}),"")`,
        result: lab1 ? Number(calculateWID(lab1.L, lab1.a, lab1.b).toFixed(2)) : undefined,
      };
      r.getCell(15).value = {
        formula: `IF(AND(G${widRow}<>"",K${widRow}<>""),SQRT((K${widRow}-G${widRow})^2+(L${widRow}-H${widRow})^2+(M${widRow}-I${widRow})^2),"")`,
        result: lab0 && lab1 ? Number(calculateDeltaEab(lab0.L, lab0.a, lab0.b, lab1.L, lab1.a, lab1.b).toFixed(2)) : undefined,
      };
      r.getCell(16).value = lab0 && lab1 ? Number(calculateDeltaE2000(lab0.L, lab0.a, lab0.b, lab1.L, lab1.a, lab1.b).toFixed(2)) : null;

      // 2° Sessão (Q,R,S -> WID em T, ΔEab em U, ΔE00 em V)
      r.getCell(17).value = lab2?.L ?? null;
      r.getCell(18).value = lab2?.a ?? null;
      r.getCell(19).value = lab2?.b ?? null;
      r.getCell(20).value = {
        formula: `IF(AND(Q${widRow}<>"",R${widRow}<>"",S${widRow}<>""),(D${widRow}*Q${widRow})-(E${widRow}*R${widRow})-(F${widRow}*S${widRow}),"")`,
        result: lab2 ? Number(calculateWID(lab2.L, lab2.a, lab2.b).toFixed(2)) : undefined,
      };
      r.getCell(21).value = {
        formula: `IF(AND(G${widRow}<>"",Q${widRow}<>""),SQRT((Q${widRow}-G${widRow})^2+(R${widRow}-H${widRow})^2+(S${widRow}-I${widRow})^2),"")`,
        result: lab0 && lab2 ? Number(calculateDeltaEab(lab0.L, lab0.a, lab0.b, lab2.L, lab2.a, lab2.b).toFixed(2)) : undefined,
      };
      r.getCell(22).value = lab0 && lab2 ? Number(calculateDeltaE2000(lab0.L, lab0.a, lab0.b, lab2.L, lab2.a, lab2.b).toFixed(2)) : null;

      // 1 Mês (W,X,Y -> WID em Z, ΔEab em AA, ΔE00 em AB)
      r.getCell(23).value = lab3?.L ?? null;
      r.getCell(24).value = lab3?.a ?? null;
      r.getCell(25).value = lab3?.b ?? null;
      r.getCell(26).value = {
        formula: `IF(AND(W${widRow}<>"",X${widRow}<>"",Y${widRow}<>""),(D${widRow}*W${widRow})-(E${widRow}*X${widRow})-(F${widRow}*Y${widRow}),"")`,
        result: lab3 ? Number(calculateWID(lab3.L, lab3.a, lab3.b).toFixed(2)) : undefined,
      };
      r.getCell(27).value = {
        formula: `IF(AND(G${widRow}<>"",W${widRow}<>""),SQRT((W${widRow}-G${widRow})^2+(X${widRow}-H${widRow})^2+(Y${widRow}-I${widRow})^2),"")`,
        result: lab0 && lab3 ? Number(calculateDeltaEab(lab0.L, lab0.a, lab0.b, lab3.L, lab3.a, lab3.b).toFixed(2)) : undefined,
      };
      r.getCell(28).value = lab0 && lab3 ? Number(calculateDeltaE2000(lab0.L, lab0.a, lab0.b, lab3.L, lab3.a, lab3.b).toFixed(2)) : null;

      for (let c = 7; c <= 28; c++) {
        r.getCell(c).numFmt = '0.00';
      }
      styleDataRow(r, 1, 28, idx % 2 === 1, [1]);
      widRow++;
    });
    const dataEnd = widRow - 1;

    const meanR = wsWid.getRow(widRow);
    meanR.getCell(1).value = 'Média';
    for (let c = 7; c <= 28; c++) {
      meanR.getCell(c).value = meanFormula(colLetter(c), dataStart, dataEnd);
      meanR.getCell(c).numFmt = '0.00';
    }
    styleSummaryRow(meanR, 1, 28, true);
    widRow++;

    const sdR = wsWid.getRow(widRow);
    sdR.getCell(1).value = 'DP';
    for (let c = 7; c <= 28; c++) {
      sdR.getCell(c).value = sdFormula(colLetter(c), dataStart, dataEnd);
      sdR.getCell(c).numFmt = '0.00';
    }
    styleSummaryRow(sdR, 1, 28, false);
    widRow += 2;
  });

  wsWid.columns = [26, 8, 7, 7, 7, 7, ...Array(22).fill(9)].map((width) => ({ width }));

  // ==========================================================================
  // ABAS 4 E 5: SD VAS & IG VAS (LADO A LADO COMO NA PLANILHA DA ROBERTA)
  // ==========================================================================
  const buildVasSheet = (
    sheetName: string,
    mode: 'SD' | 'IG'
  ) => {
    const ws = wb.addWorksheet(sheetName);
    // Renderizar em pares lado a lado (Grupo 0 à esquerda cols 1..13, Grupo 1 à direita cols 15..27)
    let baseRow = 1;

    for (let pairIdx = 0; pairIdx < groupsToRender.length; pairIdx += 2) {
      const leftPair = groupsToRender[pairIdx];
      const rightPair = groupsToRender[pairIdx + 1];
      const pairList: Array<{ startCol: number; group: [string, ParticipantEntry[]]; gIdx: number }> = [
        { startCol: 1, group: leftPair, gIdx: pairIdx },
      ];
      if (rightPair) {
        pairList.push({ startCol: 15, group: rightPair, gIdx: pairIdx + 1 });
      }

      const maxParticipants = Math.max(
        leftPair[1].length,
        rightPair ? rightPair[1].length : 0
      );

      for (const item of pairList) {
        const sc = item.startCol;
        const [gName, gList] = item.group;
        const shortCode = getShortGroupCode(gName, item.gIdx);

        // Linha 1: Nome do grupo (13 colunas: sc .. sc+12)
        const r1 = ws.getRow(baseRow);
        r1.height = 24;
        ws.mergeCells(baseRow, sc, baseRow, sc + 12);
        r1.getCell(sc).value = gName;
        styleBanner(r1.getCell(sc), item.gIdx % 2 === 0 ? HEADER_FILL_NAVY : HEADER_FILL_TEAL);

        // Linha 2: 1ª Sessão (4 cols: 0h, 1h, 24h, 48h) / 2ª Sessão (4 cols) / Desfecho (2 cols)
        const r2 = ws.getRow(baseRow + 1);
        r2.height = 20;
        ws.mergeCells(baseRow + 1, sc, baseRow + 1, sc + 2);
        ws.mergeCells(baseRow + 1, sc + 3, baseRow + 1, sc + 6);
        ws.mergeCells(baseRow + 1, sc + 7, baseRow + 1, sc + 10);
        ws.mergeCells(baseRow + 1, sc + 11, baseRow + 1, sc + 12);
        r2.getCell(sc).value = 'Identificação';
        r2.getCell(sc + 3).value = '1ª Sessão';
        r2.getCell(sc + 7).value = '2ª Sessão';
        r2.getCell(sc + 11).value = 'Desfecho';
        styleBanner(r2.getCell(sc), HEADER_FILL_BLUE);
        styleBanner(r2.getCell(sc + 3), HEADER_FILL_BLUE);
        styleBanner(r2.getCell(sc + 7), HEADER_FILL_BLUE);
        styleBanner(r2.getCell(sc + 11), HEADER_FILL_NAVY);

        // Linha 3: Cabeçalhos
        const r3 = ws.getRow(baseRow + 2);
        const headers = [
          'Pacientes', 'Número', 'Tratamento',
          'Imediato', '1h', '24h', '48h',
          'Imediato', '1h', '24h', '48h',
          'MAIOR ESCORE', 'Risco',
        ];
        headers.forEach((h, i) => {
          r3.getCell(sc + i).value = h;
        });
        styleSubHeader(r3, sc, sc + 12);

        const dataStart = baseRow + 3;
        gList.forEach((p, idx) => {
          const rowNum = dataStart + idx;
          const r = ws.getRow(rowNum);
          const { s1Raw, s2Raw } = extractTimepointSessions(p);

          r.getCell(sc).value = getParticipantLabel(p, includeName);
          r.getCell(sc + 1).value = idx + 1;
          r.getCell(sc + 2).value = shortCode;

          if (mode === 'SD') {
            r.getCell(sc + 3).value = s1Raw?.painScore0h ?? null;
            r.getCell(sc + 4).value = s1Raw?.painScore1h ?? null;
            r.getCell(sc + 5).value = s1Raw?.painScore24h ?? null;
            r.getCell(sc + 6).value = s1Raw?.painScore48h ?? null;
            r.getCell(sc + 7).value = s2Raw?.painScore0h ?? null;
            r.getCell(sc + 8).value = s2Raw?.painScore1h ?? null;
            r.getCell(sc + 9).value = s2Raw?.painScore24h ?? null;
            r.getCell(sc + 10).value = s2Raw?.painScore48h ?? null;
          } else {
            r.getCell(sc + 3).value = getNumericGingivalScore(s1Raw?.gingivalIrritation);
            r.getCell(sc + 4).value = null;
            r.getCell(sc + 5).value = null;
            r.getCell(sc + 6).value = null;
            r.getCell(sc + 7).value = getNumericGingivalScore(s2Raw?.gingivalIrritation);
            r.getCell(sc + 8).value = null;
            r.getCell(sc + 9).value = null;
            r.getCell(sc + 10).value = null;
          }

          const cStart = colLetter(sc + 3);
          const cEnd = colLetter(sc + 10);
          const cMax = colLetter(sc + 11);
          r.getCell(sc + 11).value = {
            formula: `IF(COUNT(${cStart}${rowNum}:${cEnd}${rowNum})=0,"",MAX(${cStart}${rowNum}:${cEnd}${rowNum}))`,
          };
          r.getCell(sc + 12).value = {
            formula: `IF(${cMax}${rowNum}="","",IF(${cMax}${rowNum}>0,1,0))`,
          };

          for (let c = sc + 3; c <= sc + 11; c++) {
            r.getCell(c).numFmt = '0.0';
          }
          styleDataRow(r, sc, sc + 12, idx % 2 === 1, [sc]);
        });

        const dataEnd = dataStart + gList.length - 1;
        const summaryRowStart = dataStart + maxParticipants;

        // Média
        const rMean = ws.getRow(summaryRowStart);
        rMean.getCell(sc).value = 'Média';
        for (let c = sc + 3; c <= sc + 11; c++) {
          rMean.getCell(c).value = meanFormula(colLetter(c), dataStart, dataEnd);
          rMean.getCell(c).numFmt = '0.00';
        }
        const riskCol = colLetter(sc + 12);
        rMean.getCell(sc + 12).value =
          dataEnd >= dataStart
            ? { formula: `IF(COUNT(${riskCol}${dataStart}:${riskCol}${dataEnd})=0,"",SUM(${riskCol}${dataStart}:${riskCol}${dataEnd})/COUNT(${riskCol}${dataStart}:${riskCol}${dataEnd}))` }
            : '';
        rMean.getCell(sc + 12).numFmt = '0.0%';
        styleSummaryRow(rMean, sc, sc + 12, true);

        // DP
        const rSd = ws.getRow(summaryRowStart + 1);
        rSd.getCell(sc).value = 'DP';
        for (let c = sc + 3; c <= sc + 11; c++) {
          rSd.getCell(c).value = sdFormula(colLetter(c), dataStart, dataEnd);
          rSd.getCell(c).numFmt = '0.00';
        }
        styleSummaryRow(rSd, sc, sc + 12, false);
      }

      baseRow += 3 + maxParticipants + 4;
    }

    ws.columns = [
      24, 9, 12, 10, 7, 8, 8, 10, 7, 8, 8, 14, 10,
      3,
      24, 9, 12, 10, 7, 8, 8, 10, 7, 8, 8, 14, 10,
    ].map((width) => ({ width }));
  };

  buildVasSheet('SD VAS', 'SD');
  buildVasSheet('IG VAS', 'IG');

  // ==========================================================================
  // ABA 6: EEO (ESCALA ESTÉTICA OROFACIAL - 8 ITENS)
  // ==========================================================================
  const wsEeo = wb.addWorksheet('EEO');
  let eeoRow = 1;

  groupsToRender.forEach(([groupName, groupParticipants], gIdx) => {
    const shortCode = getShortGroupCode(groupName, gIdx);
    const rTop = wsEeo.getRow(eeoRow);
    rTop.height = 24;

    wsEeo.mergeCells(eeoRow, 1, eeoRow, 3);
    rTop.getCell(1).value = `EEO / OES — ${groupName}`;
    styleBanner(rTop.getCell(1), gIdx % 2 === 0 ? HEADER_FILL_NAVY : HEADER_FILL_TEAL);

    for (let q = 1; q <= 8; q++) {
      const cStart = 4 + (q - 1) * 3;
      wsEeo.mergeCells(eeoRow, cStart, eeoRow, cStart + 2);
      rTop.getCell(cStart).value = `Questão ${q}`;
      styleBanner(rTop.getCell(cStart), q % 2 === 1 ? HEADER_FILL_BLUE : HEADER_FILL_NAVY);
    }
    wsEeo.mergeCells(eeoRow, 28, eeoRow, 30);
    rTop.getCell(28).value = 'TOTAL';
    styleBanner(rTop.getCell(28), HEADER_FILL_TEAL);
    eeoRow++;

    const rSub = wsEeo.getRow(eeoRow);
    rSub.getCell(1).value = 'PACIENTES';
    rSub.getCell(2).value = 'NÚMERO';
    rSub.getCell(3).value = 'TRATAMENTO';
    for (let q = 0; q < 9; q++) {
      const cStart = 4 + q * 3;
      rSub.getCell(cStart).value = 'INICIAL';
      rSub.getCell(cStart + 1).value = 'FINAL';
      rSub.getCell(cStart + 2).value = 'Δ';
    }
    styleSubHeader(rSub, 1, 30);
    eeoRow++;

    const dataStart = eeoRow;
    groupParticipants.forEach((p, idx) => {
      const { inicial, final } = extractEEOScores(p, forms);
      const r = wsEeo.getRow(eeoRow);
      r.getCell(1).value = getParticipantLabel(p, includeName);
      r.getCell(2).value = idx + 1;
      r.getCell(3).value = shortCode;

      const initCols: string[] = [];
      const finalCols: string[] = [];
      for (let q = 0; q < 8; q++) {
        const cStart = 4 + q * 3;
        const cI = colLetter(cStart);
        const cF = colLetter(cStart + 1);
        initCols.push(`${cI}${eeoRow}`);
        finalCols.push(`${cF}${eeoRow}`);
        r.getCell(cStart).value = inicial[q];
        r.getCell(cStart + 1).value = final[q];
        r.getCell(cStart + 2).value = {
          formula: `IF(AND(${cI}${eeoRow}<>"",${cF}${eeoRow}<>""),${cF}${eeoRow}-${cI}${eeoRow},"")`,
        };
      }

      // Total Inicial, Final e Delta
      r.getCell(28).value = { formula: `IF(COUNT(${initCols.join(',')})=0,"",SUM(${initCols.join(',')}))` };
      r.getCell(29).value = { formula: `IF(COUNT(${finalCols.join(',')})=0,"",SUM(${finalCols.join(',')}))` };
      r.getCell(30).value = { formula: `IF(AND(AB${eeoRow}<>"",AC${eeoRow}<>""),AC${eeoRow}-AB${eeoRow},"")` };

      styleDataRow(r, 1, 30, idx % 2 === 1, [1]);
      eeoRow++;
    });
    const dataEnd = eeoRow - 1;

    const rMean = wsEeo.getRow(eeoRow);
    rMean.getCell(1).value = 'Média';
    for (let c = 4; c <= 30; c++) {
      rMean.getCell(c).value = meanFormula(colLetter(c), dataStart, dataEnd);
      rMean.getCell(c).numFmt = '0.00';
    }
    styleSummaryRow(rMean, 1, 30, true);
    eeoRow++;

    const rSd = wsEeo.getRow(eeoRow);
    rSd.getCell(1).value = 'DP';
    for (let c = 4; c <= 30; c++) {
      rSd.getCell(c).value = sdFormula(colLetter(c), dataStart, dataEnd);
      rSd.getCell(c).numFmt = '0.00';
    }
    styleSummaryRow(rSd, 1, 30, false);
    eeoRow += 2;
  });

  wsEeo.columns = [26, 9, 13, ...Array(27).fill(9)].map((width) => ({ width }));

  // ==========================================================================
  // ABA 7: GRÁFICOS (PAINEL COMPLETO COM OS 6 GRÁFICOS DO MODELO UEPG)
  // ==========================================================================
  const wsCharts = wb.addWorksheet('GRÁFICOS');
  wsCharts.mergeCells(1, 1, 1, 18);
  wsCharts.getCell(1, 1).value = `PAINEL DE GRÁFICOS CLÍNICOS — ${projectName}`;
  styleBanner(wsCharts.getCell(1, 1), HEADER_FILL_NAVY);
  wsCharts.getRow(1).height = 26;

  // Coletar médias para gráficos WID, SD VAS, IG VAS e EEO
  const widSeries: ChartSeries[] = groupsToRender.map(([gName, gList], gIdx) => {
    const w0: Array<number | null> = [];
    const w1: Array<number | null> = [];
    const w2: Array<number | null> = [];
    const w3: Array<number | null> = [];
    gList.forEach((p) => {
      const side = p.__side || 'AUTO';
      const tp = extractTimepointSessions(p);
      const l0 = extractEasyshadeLAB(tp.inicial, side);
      const l1 = extractEasyshadeLAB(tp.sessao1, side);
      const l2 = extractEasyshadeLAB(tp.sessao2, side);
      const l3 = extractEasyshadeLAB(tp.mes1, side);
      w0.push(l0 ? calculateWID(l0.L, l0.a, l0.b) : null);
      w1.push(l1 ? calculateWID(l1.L, l1.a, l1.b) : null);
      w2.push(l2 ? calculateWID(l2.L, l2.a, l2.b) : null);
      w3.push(l3 ? calculateWID(l3.L, l3.a, l3.b) : null);
    });
    return {
      name: gName,
      color: getChartColor(gIdx),
      values: [calcNumericMean(w0), calcNumericMean(w1), calcNumericMean(w2), calcNumericMean(w3)],
    };
  });

  const sdSeries: ChartSeries[] = groupsToRender.map(([gName, gList], gIdx) => {
    const cols: Array<Array<number | null>> = [[], [], [], [], [], [], [], []];
    gList.forEach((p) => {
      const { s1Raw, s2Raw } = extractTimepointSessions(p);
      cols[0].push(s1Raw?.painScore0h ?? null);
      cols[1].push(s1Raw?.painScore1h ?? null);
      cols[2].push(s1Raw?.painScore24h ?? null);
      cols[3].push(s1Raw?.painScore48h ?? null);
      cols[4].push(s2Raw?.painScore0h ?? null);
      cols[5].push(s2Raw?.painScore1h ?? null);
      cols[6].push(s2Raw?.painScore24h ?? null);
      cols[7].push(s2Raw?.painScore48h ?? null);
    });
    return {
      name: gName,
      color: getChartColor(gIdx),
      values: cols.map(calcNumericMean),
    };
  });

  const igSeries: ChartSeries[] = groupsToRender.map(([gName, gList], gIdx) => {
    const s1Vals: Array<number | null> = [];
    const s2Vals: Array<number | null> = [];
    gList.forEach((p) => {
      const { s1Raw, s2Raw } = extractTimepointSessions(p);
      s1Vals.push(getNumericGingivalScore(s1Raw?.gingivalIrritation));
      s2Vals.push(getNumericGingivalScore(s2Raw?.gingivalIrritation));
    });
    return {
      name: gName,
      color: getChartColor(gIdx),
      values: [calcNumericMean(s1Vals), calcNumericMean(s2Vals)],
    };
  });

  const eeoSeries: ChartSeries[] = [];
  groupsToRender.forEach(([gName, gList], gIdx) => {
    const initCols: Array<Array<number | null>> = Array.from({ length: 8 }, () => []);
    const finalCols: Array<Array<number | null>> = Array.from({ length: 8 }, () => []);
    gList.forEach((p) => {
      const { inicial, final } = extractEEOScores(p, forms);
      for (let q = 0; q < 8; q++) {
        initCols[q].push(inicial[q]);
        finalCols[q].push(final[q]);
      }
    });
    eeoSeries.push({
      name: `${gName} — Inicial`,
      color: getChartColor(gIdx * 2),
      values: initCols.map(calcNumericMean),
    });
    eeoSeries.push({
      name: `${gName} — Final`,
      color: getChartColor(gIdx * 2 + 1),
      values: finalCols.map(calcNumericMean),
    });
  });

  const widLinePng = renderChartToBase64Png({
    type: 'line',
    title: 'Índice de Clareamento (WID) — Evolução por Grupo',
    subtitle: 'Espectrofotometria VITA Easyshade (WID = 0,511L − 2,324a − 1,100b)',
    yAxisLabel: 'Média WID',
    categories: ['Inicial', '1ª Sessão', '2ª Sessão', '1 Mês'],
    series: widSeries,
    width: 620,
    height: 340,
  });

  const sdBarPng = renderChartToBase64Png({
    type: 'bar',
    title: 'Sensibilidade Dentária (SD VAS 0–10)',
    subtitle: 'Média de intensidade dolorosa por sessão e tempo',
    yAxisLabel: 'EVA (0–10)',
    categories: ['1ª 0h', '1ª 1h', '1ª 24h', '1ª 48h', '2ª 0h', '2ª 1h', '2ª 24h', '2ª 48h'],
    series: sdSeries,
    width: 620,
    height: 340,
  });

  const igBarPng = renderChartToBase64Png({
    type: 'bar',
    title: 'Irritação Gengival (IG VAS / Grau Clínico)',
    subtitle: 'Média de escore por sessão',
    yAxisLabel: 'Escore Médio',
    categories: ['1ª Sessão', '2ª Sessão'],
    series: igSeries,
    width: 620,
    height: 340,
  });

  const eeoBarPng = renderChartToBase64Png({
    type: 'bar',
    title: 'Escala Estética Orofacial (EEO / OES)',
    subtitle: 'Comparação Inicial vs Final por Questão (Q1 a Q8)',
    yAxisLabel: 'Escore (0–10)',
    categories: ['Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6', 'Q7', 'Q8'],
    series: eeoSeries,
    width: 620,
    height: 340,
  });

  const chartGrid: Array<{ png: string | null; col: number; row: number }> = [
    { png: sguLinePng, col: 0, row: 2 },
    { png: sguBarPng, col: 9, row: 2 },
    { png: widLinePng, col: 0, row: 20 },
    { png: sdBarPng, col: 9, row: 20 },
    { png: igBarPng, col: 0, row: 38 },
    { png: eeoBarPng, col: 9, row: 38 },
  ];

  for (const item of chartGrid) {
    if (!item.png) continue;
    const imgId = wb.addImage({ base64: item.png, extension: 'png' });
    wsCharts.addImage(imgId, {
      tl: { col: item.col, row: item.row },
      ext: { width: 580, height: 320 },
    });
  }

  return wb.xlsx.writeBuffer();
}
