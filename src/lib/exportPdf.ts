import { jsPDF } from 'jspdf';
import type { BeadProject } from '../core/types';
import { countMaterials, formatNumber, physicalSize } from './materials';
import { contrastText, hexToRgb } from './color';
import { renderGridCanvas } from './thumbnail';
import { DEFAULT_PDF, splitTiles, type PdfOptions } from './pdfLayout';

const PAGE_W = 210;
const PAGE_H = 297;
const M = 12; // margem

function header(doc: jsPDF, project: BeadProject, subtitle: string) {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(20, 20, 40);
  doc.text(project.name, M, M + 4);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(90, 90, 110);
  doc.text(subtitle, M, M + 9);
  doc.text('Bead Pixel Studio', PAGE_W - M, M + 4, { align: 'right' });
  doc.setDrawColor(139, 92, 246);
  doc.setLineWidth(0.5);
  doc.line(M, M + 11, PAGE_W - M, M + 11);
}

function footer(doc: jsPDF) {
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(130, 130, 150);
    doc.text(`Página ${i} de ${n}`, PAGE_W / 2, PAGE_H - 6, { align: 'center' });
  }
}

export function generatePdf(project: BeadProject, opts: PdfOptions = DEFAULT_PDF): jsPDF {
  const grid = project.grid;
  if (!grid) throw new Error('O projeto ainda não tem uma grade convertida.');
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const mats = countMaterials(grid);
  const size = physicalSize(grid, project.beadSize);
  let first = true;
  const newPage = () => {
    if (!first) doc.addPage();
    first = false;
  };

  // ---- Capa ----
  if (opts.cover) {
    newPage();
    header(doc, project, `Molde gerado em ${new Date().toLocaleDateString('pt-BR')}`);
    const img = renderGridCanvas(grid, Math.max(2, Math.floor(800 / Math.max(grid.width, grid.height))), { background: '#FFFFFF' });
    const maxW = PAGE_W - 2 * M;
    const maxH = 150;
    const k = Math.min(maxW / img.width, maxH / img.height);
    const iw = img.width * k;
    const ih = img.height * k;
    doc.addImage(img.toDataURL('image/png'), 'PNG', (PAGE_W - iw) / 2, M + 16, iw, ih, undefined, 'NONE');
    let y = M + 16 + ih + 10;
    doc.setFontSize(11);
    doc.setTextColor(20, 20, 40);
    const rows: Array<[string, string]> = [
      ['Grade', `${grid.width} × ${grid.height} miçangas`],
      ['Total de miçangas', formatNumber(mats.total, 0)],
      ['Cores', String(mats.rows.length)],
      ['Tamanho da miçanga', `${formatNumber(project.beadSize.mm)} mm`],
      ['Dimensões aproximadas', `${formatNumber(size.widthCm)} × ${formatNumber(size.heightCm)} cm`],
    ];
    for (const [k1, v] of rows) {
      doc.setFont('helvetica', 'bold');
      doc.text(`${k1}:`, M, y);
      doc.setFont('helvetica', 'normal');
      doc.text(v, M + 52, y);
      y += 6.5;
    }
    doc.setFontSize(8);
    doc.setTextColor(110, 110, 130);
    doc.text(
      'Medidas aproximadas: podem variar entre fabricantes e conforme o espaçamento entre as miçangas.',
      M,
      y + 2,
    );
  }

  // ---- Legenda / lista de materiais ----
  if (opts.legend) {
    newPage();
    header(doc, project, `Legenda de cores e lista de materiais — ${formatNumber(mats.total, 0)} miçangas`);
    let y = M + 20;
    const cols = [M, M + 12, M + 24, M + 90, M + 120, M + 150];
    const head = () => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(60, 60, 80);
      ['Nº', 'Cor', 'Nome', 'Código', 'HEX', 'Qtd. (%)'].forEach((t, i) => doc.text(t, cols[i], y));
      y += 2;
      doc.setDrawColor(200, 200, 215);
      doc.line(M, y, PAGE_W - M, y);
      y += 5;
      doc.setFont('helvetica', 'normal');
    };
    head();
    for (const r of mats.rows) {
      if (y > PAGE_H - 20) {
        doc.addPage();
        header(doc, project, 'Legenda de cores (continuação)');
        y = M + 20;
        head();
      }
      const { r: cr, g, b } = hexToRgb(r.color.hex);
      doc.setTextColor(20, 20, 40);
      doc.setFontSize(9);
      doc.text(String(r.index + 1), cols[0], y);
      doc.setFillColor(cr, g, b);
      doc.setDrawColor(80, 80, 90);
      doc.rect(cols[1], y - 3.6, 8, 4.6, 'FD');
      doc.text(r.color.name, cols[2], y);
      doc.text(r.color.code, cols[3], y);
      doc.text(r.color.hex, cols[4], y);
      doc.text(`${r.count} (${formatNumber(r.percent, 1)}%)`, cols[5], y);
      y += 7;
    }
    doc.setFont('helvetica', 'bold');
    doc.line(M, y - 4, PAGE_W - M, y - 4);
    doc.text('Total', cols[2], y + 1);
    doc.text(`${mats.total} miçangas`, cols[5], y + 1);
  }

  // ---- Molde (grade numerada, dividida em páginas) ----
  if (opts.pattern) {
    const top = M + 22;
    const left = M + 8;
    const usableW = PAGE_W - left - M;
    const usableH = PAGE_H - top - M - 6;
    let cell: number;
    let maxCols: number;
    let maxRows: number;
    if (opts.realSize) {
      cell = project.beadSize.mm;
      maxCols = Math.max(1, Math.floor(usableW / cell));
      maxRows = Math.max(1, Math.floor(usableH / cell));
    } else {
      maxCols = Math.min(opts.maxCols, grid.width);
      maxRows = Math.min(opts.maxRows, grid.height);
      const tiles0 = splitTiles(grid.width, grid.height, maxCols, maxRows);
      const tw = Math.max(...tiles0.map((t) => t.x1 - t.x0));
      const th = Math.max(...tiles0.map((t) => t.y1 - t.y0));
      cell = Math.min(usableW / tw, usableH / th, 9);
    }
    const tiles = splitTiles(grid.width, grid.height, maxCols, maxRows);
    const nx = Math.ceil(grid.width / (tiles[0].x1 - tiles[0].x0));
    tiles.forEach((t, ti) => {
      newPage();
      const part = tiles.length > 1 ? `Parte ${ti + 1} de ${tiles.length} (linha ${Math.floor(ti / nx) + 1}, coluna ${(ti % nx) + 1}) — ` : '';
      header(
        doc,
        project,
        `${part}Colunas ${t.x0 + 1}–${t.x1}, linhas ${t.y0 + 1}–${t.y1}${opts.realSize ? ` · tamanho real (${formatNumber(cell)} mm por miçanga)` : ''}`,
      );
      // Mapa das partes.
      if (tiles.length > 1) {
        const mw = 26;
        const mh = (mw * grid.height) / grid.width;
        const mx = PAGE_W - M - mw;
        const my = M + 13;
        if (mh < 12) {
          doc.setDrawColor(150, 150, 170);
          doc.setLineWidth(0.2);
          doc.rect(mx, my, mw, mh);
          doc.setFillColor(139, 92, 246);
          doc.rect(mx + (t.x0 / grid.width) * mw, my + (t.y0 / grid.height) * mh, ((t.x1 - t.x0) / grid.width) * mw, ((t.y1 - t.y0) / grid.height) * mh, 'F');
        }
      }
      const fs = Math.max(3.5, Math.min(8, cell * 1.5));
      doc.setFontSize(fs);
      for (let y = t.y0; y < t.y1; y++) {
        for (let x = t.x0; x < t.x1; x++) {
          const ci = grid.cells[y * grid.width + x];
          const px = left + (x - t.x0) * cell;
          const py = top + (y - t.y0) * cell;
          if (ci < 0) continue;
          const c = grid.colors[ci];
          const { r, g, b } = hexToRgb(c.hex);
          doc.setFillColor(r, g, b);
          doc.rect(px, py, cell, cell, 'F');
          if (cell >= 3.2) {
            const tc = contrastText(c.hex) === '#000000' ? 0 : 255;
            doc.setTextColor(tc, tc, tc);
            doc.text(String(ci + 1), px + cell / 2, py + cell / 2 + fs * 0.12, { align: 'center' });
          }
        }
      }
      // Linhas da grade.
      const cols = t.x1 - t.x0;
      const rowsN = t.y1 - t.y0;
      for (let i = 0; i <= cols; i++) {
        const gx = t.x0 + i;
        const major = gx % 10 === 0;
        doc.setDrawColor(major ? 90 : 170, major ? 60 : 170, major ? 160 : 185);
        doc.setLineWidth(major ? 0.45 : 0.12);
        doc.line(left + i * cell, top, left + i * cell, top + rowsN * cell);
      }
      for (let j = 0; j <= rowsN; j++) {
        const gy = t.y0 + j;
        const major = gy % 10 === 0;
        doc.setDrawColor(major ? 90 : 170, major ? 60 : 170, major ? 160 : 185);
        doc.setLineWidth(major ? 0.45 : 0.12);
        doc.line(left, top + j * cell, left + cols * cell, top + j * cell);
      }
      // Coordenadas numeradas.
      doc.setTextColor(70, 70, 100);
      const lfs = Math.max(4, Math.min(7, cell * 1.3));
      doc.setFontSize(lfs);
      const step = cell >= 4 ? 1 : cell >= 2.5 ? 2 : 5;
      for (let i = 0; i < cols; i++) {
        const gx = t.x0 + i + 1;
        if (gx % step === 0 || i === 0) doc.text(String(gx), left + i * cell + cell / 2, top - 1.2, { align: 'center' });
      }
      for (let j = 0; j < rowsN; j++) {
        const gy = t.y0 + j + 1;
        if (gy % step === 0 || j === 0) doc.text(String(gy), left - 1.2, top + j * cell + cell / 2 + lfs * 0.12, { align: 'right' });
      }
    });
  }

  if (first) {
    doc.text('Nenhuma seção selecionada.', M, M + 10);
  }
  footer(doc);
  return doc;
}

