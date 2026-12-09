/**
 * Renderizador de Gráficos Científicos em Alta Resolução (Canvas 2x DPI -> PNG Base64)
 * Para embutir automaticamente nas abas SGU e GRÁFICOS do Excel (.xlsx)
 */

export interface ChartSeries {
  name: string;
  color: string;
  values: Array<number | null>;
}

export interface ChartConfig {
  type: 'line' | 'bar';
  title: string;
  subtitle?: string;
  yAxisLabel?: string;
  categories: string[];
  series: ChartSeries[];
  width?: number;
  height?: number;
}

const PALETTE = [
  '#2563EB', // Azul (Grupo A Classical / Principal)
  '#DC2626', // Vermelho (Grupo B Classical / Controle)
  '#0D9488', // Teal (Grupo A 3D)
  '#D97706', // Âmbar (Grupo B 3D)
  '#7C3AED', // Roxo
  '#059669', // Esmeralda
];

export function getChartColor(idx: number): string {
  return PALETTE[idx % PALETTE.length];
}

/**
 * Renderiza um gráfico de linhas ou barras agrupadas em PNG Base64 (compatível com ExcelJS).
 * Retorna null se não estiver em ambiente browser com Canvas disponível.
 */
export function renderChartToBase64Png(config: ChartConfig): string | null {
  if (typeof document === 'undefined') return null;

  const width = config.width ?? 640;
  const height = config.height ?? 360;
  const scale = 2; // HiDPI para nitidez no Excel e na impressão

  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.scale(scale, scale);

  // Fundo branco com borda sutil
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, width - 1, height - 1);

  // Título e subtítulo
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 14px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(config.title, width / 2, 24);

  if (config.subtitle) {
    ctx.fillStyle = '#64748B';
    ctx.font = '11px "Segoe UI", Arial, sans-serif';
    ctx.fillText(config.subtitle, width / 2, 40);
  }

  // Área de plotagem
  const padLeft = 56;
  const padRight = 24;
  const padTop = config.subtitle ? 56 : 44;
  const legendRows = Math.ceil(config.series.length / 2);
  const padBottom = 42 + legendRows * 18;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  // Coletar min/max
  const allVals = config.series
    .flatMap((s) => s.values)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

  if (allVals.length === 0) {
    ctx.fillStyle = '#94A3B8';
    ctx.font = 'italic 12px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Sem dados numéricos registrados para este gráfico', width / 2, height / 2);
    return canvas.toDataURL('image/png');
  }

  const rawMin = Math.min(...allVals);
  const rawMax = Math.max(...allVals);
  const yMin = rawMin >= 0 ? 0 : Math.floor(rawMin * 1.15);
  const yMaxRaw = rawMax === yMin ? yMin + 1 : rawMax * 1.15;
  const yMax = Math.ceil(yMaxRaw * 10) / 10;
  const ySpan = yMax - yMin || 1;

  const yToPx = (val: number) => padTop + plotH - ((val - yMin) / ySpan) * plotH;

  // Linhas de grade horizontais (5 divisões)
  const ticks = 5;
  ctx.font = '10px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'right';
  for (let i = 0; i <= ticks; i++) {
    const v = yMin + (ySpan * i) / ticks;
    const py = yToPx(v);
    ctx.strokeStyle = i === 0 ? '#94A3B8' : '#E2E8F0';
    ctx.lineWidth = i === 0 ? 1.2 : 1;
    ctx.beginPath();
    ctx.moveTo(padLeft, py);
    ctx.lineTo(padLeft + plotW, py);
    ctx.stroke();

    ctx.fillStyle = '#475569';
    const label = Math.abs(v) >= 10 ? v.toFixed(0) : v.toFixed(1).replace('.', ',');
    ctx.fillText(label, padLeft - 8, py + 3);
  }

  // Rótulo do eixo Y
  if (config.yAxisLabel) {
    ctx.save();
    ctx.translate(16, padTop + plotH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = '#475569';
    ctx.font = 'bold 10px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(config.yAxisLabel, 0, 0);
    ctx.restore();
  }

  const catCount = config.categories.length;
  const slotW = plotW / Math.max(1, catCount);

  // Rótulos do eixo X
  ctx.fillStyle = '#334155';
  ctx.font = 'bold 10px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  config.categories.forEach((cat, i) => {
    const cx = padLeft + slotW * i + slotW / 2;
    ctx.fillText(cat, cx, padTop + plotH + 16);
  });

  if (config.type === 'bar') {
    const seriesCount = config.series.length;
    const groupW = Math.min(slotW * 0.76, seriesCount * 28);
    const barW = Math.max(6, groupW / Math.max(1, seriesCount) - 3);
    const totalW = seriesCount * (barW + 3) - 3;

    config.series.forEach((s, sIdx) => {
      ctx.fillStyle = s.color;
      s.values.forEach((val, cIdx) => {
        if (val === null || !Number.isFinite(val)) return;
        const slotCenter = padLeft + slotW * cIdx + slotW / 2;
        const bx = slotCenter - totalW / 2 + sIdx * (barW + 3);
        const y0 = yToPx(Math.max(0, yMin));
        const yv = yToPx(val);
        const top = Math.min(y0, yv);
        const h = Math.max(1, Math.abs(y0 - yv));
        ctx.fillRect(bx, top, barW, h);

        // Valor acima da barra
        ctx.fillStyle = '#1E293B';
        ctx.font = '9px "Segoe UI", Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(val.toFixed(1).replace('.', ','), bx + barW / 2, top - 4);
        ctx.fillStyle = s.color;
      });
    });
  } else {
    // Gráfico de Linhas com marcadores e valores
    config.series.forEach((s, sIdx) => {
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      let started = false;
      const pts: Array<{ x: number; y: number; val: number }> = [];

      s.values.forEach((val, cIdx) => {
        if (val === null || !Number.isFinite(val)) {
          started = false;
          return;
        }
        const px = padLeft + slotW * cIdx + slotW / 2;
        const py = yToPx(val);
        pts.push({ x: px, y: py, val });
        if (!started) {
          ctx.moveTo(px, py);
          started = true;
        } else {
          ctx.lineTo(px, py);
        }
      });
      ctx.stroke();

      // Pontos e rótulos
      pts.forEach((pt) => {
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = s.color;
        ctx.font = 'bold 9px "Segoe UI", Arial, sans-serif';
        ctx.textAlign = 'center';
        const offsetY = sIdx % 2 === 0 ? -8 : 13;
        ctx.fillText(pt.val.toFixed(1).replace('.', ','), pt.x, pt.y + offsetY);
      });
    });
  }

  // Legenda na parte inferior (2 colunas)
  const legendStartY = padTop + plotH + 34;
  const colW = (width - padLeft - padRight) / 2;
  config.series.forEach((s, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const lx = padLeft + col * colW;
    const ly = legendStartY + row * 18;

    ctx.fillStyle = s.color;
    if (config.type === 'bar') {
      ctx.fillRect(lx, ly - 8, 12, 9);
    } else {
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(lx, ly - 3);
      ctx.lineTo(lx + 14, ly - 3);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(lx + 7, ly - 3, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#334155';
    ctx.font = '10px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'left';
    const labelText = s.name.length > 36 ? s.name.slice(0, 35) + '…' : s.name;
    ctx.fillText(labelText, lx + 18, ly);
  });

  return canvas.toDataURL('image/png');
}
