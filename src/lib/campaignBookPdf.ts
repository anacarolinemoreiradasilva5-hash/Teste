import { jsPDF } from 'jspdf';
import {
  Campaign,
  CampaignEvent,
  Character,
  Conversation,
  LoreEntry,
  Memory,
  Organization,
  PlayerProfile,
  Universe,
  UniverseLocation,
} from '../types/rpg';

export type BookThemeEdition = 'light' | 'obsidian';

export interface CampaignBookChapters {
  synopsis: boolean;
  characters: boolean;
  includeSecrets: boolean;
  world: boolean;
  lore: boolean;
  timeline: boolean;
  memories: boolean;
  sessions: boolean;
}

export interface CampaignBookPayload {
  universe: Universe;
  campaign: Campaign | null;
  playerProfile?: PlayerProfile;
  title: string;
  subtitle: string;
  edition: BookThemeEdition;
  chapters: CampaignBookChapters;
  characters: Character[];
  locations: UniverseLocation[];
  organizations: Organization[];
  loreEntries: LoreEntry[];
  events: CampaignEvent[];
  memories: Memory[];
  conversations: Conversation[];
}

function sanitizePdfText(raw?: string): string {
  if (!raw) return '';
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/[—–]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/…/g, '...')
    .replace(/[^\x09\x0A\x0D\x20-\xFF]/g, '')
    .trim();
}

interface Palette {
  pageBg: [number, number, number];
  panelBg: [number, number, number];
  title: [number, number, number];
  body: [number, number, number];
  muted: [number, number, number];
  accent: [number, number, number];
  rule: [number, number, number];
}

const PALETTES: Record<BookThemeEdition, Palette> = {
  light: {
    pageBg: [250, 248, 255],
    panelBg: [240, 235, 250],
    title: [28, 18, 52],
    body: [42, 36, 62],
    muted: [104, 94, 134],
    accent: [124, 58, 237],
    rule: [212, 200, 238],
  },
  obsidian: {
    pageBg: [13, 9, 25],
    panelBg: [24, 18, 44],
    title: [242, 236, 255],
    body: [218, 210, 238],
    muted: [158, 144, 194],
    accent: [180, 140, 255],
    rule: [64, 48, 102],
  },
};

export function generateCampaignBookPdf(payload: CampaignBookPayload): { pageCount: number; filename: string } {
  const { universe, campaign, playerProfile, edition, chapters } = payload;
  const pal = PALETTES[edition];
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const marginX = 50;
  const contentW = pageW - marginX * 2;
  const topY = 66;
  const bottomY = pageH - 54;

  let y = topY;

  const paintBackground = () => {
    doc.setFillColor(...pal.pageBg);
    doc.rect(0, 0, pageW, pageH, 'F');
  };

  const addContentPage = () => {
    doc.addPage();
    paintBackground();
    y = topY;
  };

  const ensureSpace = (needed: number) => {
    if (y + needed > bottomY) {
      addContentPage();
    }
  };

  const writeWrapped = (
    text: string,
    opts?: {
      size?: number;
      bold?: boolean;
      italic?: boolean;
      color?: [number, number, number];
      indent?: number;
      lineHeight?: number;
      spaceAfter?: number;
    }
  ) => {
    const clean = sanitizePdfText(text);
    if (!clean) return;
    const size = opts?.size ?? 10.5;
    const lineHeight = opts?.lineHeight ?? size * 1.48;
    const indent = opts?.indent ?? 0;
    doc.setFont('helvetica', opts?.bold ? (opts?.italic ? 'bolditalic' : 'bold') : opts?.italic ? 'italic' : 'normal');
    doc.setFontSize(size);
    doc.setTextColor(...(opts?.color ?? pal.body));
    const lines = doc.splitTextToSize(clean, contentW - indent) as string[];
    for (const line of lines) {
      ensureSpace(lineHeight + 4);
      doc.text(line, marginX + indent, y);
      y += lineHeight;
    }
    if (opts?.spaceAfter) y += opts.spaceAfter;
  };

  const writeChapterHeading = (numberLabel: string, title: string) => {
    ensureSpace(64);
    if (y > topY + 12) y += 10;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...pal.accent);
    doc.text(sanitizePdfText(numberLabel.toUpperCase()), marginX, y);
    y += 18;
    doc.setFontSize(18);
    doc.setTextColor(...pal.title);
    doc.text(sanitizePdfText(title), marginX, y);
    y += 8;
    doc.setDrawColor(...pal.accent);
    doc.setLineWidth(1.2);
    doc.line(marginX, y, marginX + 72, y);
    doc.setDrawColor(...pal.rule);
    doc.setLineWidth(0.5);
    doc.line(marginX + 72, y, pageW - marginX, y);
    y += 20;
  };

  const writeCardStart = (title: string, meta?: string) => {
    ensureSpace(48);
    doc.setDrawColor(...pal.rule);
    doc.setFillColor(...pal.panelBg);
    doc.setLineWidth(0.6);
    doc.roundedRect(marginX, y - 12, contentW, 24, 5, 5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...pal.title);
    doc.text(sanitizePdfText(title).slice(0, 68), marginX + 10, y + 4);
    if (meta) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(...pal.accent);
      const mText = sanitizePdfText(meta).slice(0, 42);
      const mWidth = doc.getTextWidth(mText);
      doc.text(mText, pageW - marginX - 10 - mWidth, y + 4);
    }
    y += 24;
  };

  // === COVER PAGE ===
  paintBackground();
  doc.setDrawColor(...pal.accent);
  doc.setLineWidth(2);
  doc.rect(28, 28, pageW - 56, pageH - 56);
  doc.setDrawColor(...pal.rule);
  doc.setLineWidth(0.6);
  doc.rect(36, 36, pageW - 72, pageH - 72);

  // Decorative emblem circle
  const cx = pageW / 2;
  doc.setFillColor(...pal.panelBg);
  doc.setDrawColor(...pal.accent);
  doc.setLineWidth(1.4);
  doc.circle(cx, 178, 36, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(...pal.accent);
  const monogram = sanitizePdfText((payload.title || 'N').charAt(0).toUpperCase()) || 'N';
  const monoW = doc.getTextWidth(monogram);
  doc.text(monogram, cx - monoW / 2, 185);

  doc.setFontSize(10);
  doc.setTextColor(...pal.accent);
  const eyebrow = sanitizePdfText(`CRÔNICA DE ${universe.name.toUpperCase()}`);
  doc.text(eyebrow, cx - doc.getTextWidth(eyebrow) / 2, 260);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(28);
  doc.setTextColor(...pal.title);
  const titleLines = doc.splitTextToSize(sanitizePdfText(payload.title || universe.name), pageW - 140) as string[];
  let ty = 308;
  for (const tl of titleLines.slice(0, 3)) {
    doc.text(tl, cx - doc.getTextWidth(tl) / 2, ty);
    ty += 34;
  }

  doc.setDrawColor(...pal.accent);
  doc.setLineWidth(1.2);
  doc.line(cx - 56, ty + 4, cx + 56, ty + 4);

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(12);
  doc.setTextColor(...pal.muted);
  const subLines = doc.splitTextToSize(
    sanitizePdfText(payload.subtitle || universe.description || 'Compêndio narrativo compilado no Nyxis Chronicles.'),
    pageW - 160
  ) as string[];
  let sy = ty + 34;
  for (const sl of subLines.slice(0, 4)) {
    doc.text(sl, cx - doc.getTextWidth(sl) / 2, sy);
    sy += 18;
  }

  // Cover metadata footer box
  const metaY = pageH - 160;
  doc.setFillColor(...pal.panelBg);
  doc.setDrawColor(...pal.rule);
  doc.roundedRect(marginX + 24, metaY, contentW - 48, 86, 8, 8, 'FD');

  const metaRows = [
    `Universo: ${universe.name} (${universe.genre})`,
    campaign
      ? `Campanha: ${campaign.name} | ${campaign.currentState.fictionalDate} - ${campaign.currentState.currentLocation}`
      : `Edição completa do universo`,
    playerProfile ? `Perfil do Jogador: ${playerProfile.name}` : `Compilado em: ${new Date().toLocaleDateString('pt-BR')}`,
  ];
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(...pal.body);
  metaRows.forEach((row, i) => {
    const cleanRow = sanitizePdfText(row).slice(0, 88);
    doc.text(cleanRow, cx - doc.getTextWidth(cleanRow) / 2, metaY + 28 + i * 20);
  });

  // === SUMÁRIO ===
  const tocItems: Array<{ label: string; count: string }> = [];
  if (chapters.synopsis) tocItems.push({ label: 'Sinopse, Estado Atual & Perfil do Jogador', count: campaign ? '1 campanha' : 'Universo' });
  if (chapters.characters) tocItems.push({ label: 'Elenco & Fichas de Personagens', count: `${payload.characters.length} registros` });
  if (chapters.world) tocItems.push({ label: 'Locais & Organizações', count: `${payload.locations.length + payload.organizations.length} registros` });
  if (chapters.lore) tocItems.push({ label: 'Enciclopédia & Cânone', count: `${payload.loreEntries.length} verbetes` });
  if (chapters.timeline) tocItems.push({ label: 'Cronologia & Acontecimentos', count: `${payload.events.length} eventos` });
  if (chapters.memories) tocItems.push({ label: 'Memórias Canônicas Aprovadas', count: `${payload.memories.length} memórias` });
  if (chapters.sessions) tocItems.push({ label: 'Resumo das Sessões', count: `${payload.conversations.length} sessões` });

  addContentPage();
  writeChapterHeading('Índice', 'Sumário do Livro');
  tocItems.forEach((item, idx) => {
    ensureSpace(26);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...pal.accent);
    doc.text(`${idx + 1}.`, marginX, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...pal.title);
    doc.text(sanitizePdfText(item.label), marginX + 22, y);
    doc.setFontSize(9.5);
    doc.setTextColor(...pal.muted);
    const cw = doc.getTextWidth(item.count);
    doc.text(item.count, pageW - marginX - cw, y);
    doc.setDrawColor(...pal.rule);
    doc.setLineWidth(0.4);
    doc.line(marginX, y + 6, pageW - marginX, y + 6);
    y += 24;
  });

  let chapterNum = 1;

  // === CAPÍTULO: SINOPSE & PERFIL ===
  if (chapters.synopsis) {
    addContentPage();
    writeChapterHeading(`Capítulo ${chapterNum++}`, 'Sinopse & Perfil do Jogador');
    writeWrapped(universe.description || 'Sem descrição cadastrada para o universo.', { spaceAfter: 10 });

    if (campaign) {
      writeCardStart(campaign.name, `Status: ${campaign.status}`);
      writeWrapped(campaign.description, { spaceAfter: 6 });
      writeWrapped(
        `Momento ficcional: ${campaign.currentState.fictionalDate} (${campaign.currentState.fictionalTime}) | Local atual: ${campaign.currentState.currentLocation}`,
        { size: 9.5, color: pal.muted, spaceAfter: 8 }
      );
      if (campaign.objectives?.length) {
        writeWrapped('Objetivos Ativos:', { bold: true, color: pal.accent, size: 10, spaceAfter: 3 });
        campaign.objectives.forEach((obj) => writeWrapped(`• ${obj}`, { indent: 12, spaceAfter: 2 }));
        y += 6;
      }
      if (campaign.currentState.openMysteries?.length) {
        writeWrapped('Mistérios em Aberto:', { bold: true, color: pal.accent, size: 10, spaceAfter: 3 });
        campaign.currentState.openMysteries.forEach((m) => writeWrapped(`• ${m}`, { indent: 12, spaceAfter: 2 }));
        y += 6;
      }
      if (campaign.particularRules) {
        writeWrapped('Regras Particulares da Campanha:', { bold: true, color: pal.accent, size: 10, spaceAfter: 3 });
        writeWrapped(campaign.particularRules, { indent: 8, spaceAfter: 8 });
      }
    }

    if (playerProfile) {
      y += 6;
      writeCardStart(
        `Perfil do Jogador: ${playerProfile.name}`,
        playerProfile.playerAlias || playerProfile.playStyle || 'Jogador'
      );
      if (playerProfile.bio) writeWrapped(playerProfile.bio, { spaceAfter: 4 });
      if (playerProfile.preferences) writeWrapped(`Preferências: ${playerProfile.preferences}`, { size: 9.5, color: pal.muted, spaceAfter: 4 });
    }
  }

  // === CAPÍTULO: PERSONAGENS ===
  if (chapters.characters) {
    addContentPage();
    writeChapterHeading(`Capítulo ${chapterNum++}`, 'Elenco & Personagens');
    if (payload.characters.length === 0) {
      writeWrapped('Nenhum personagem registrado neste universo.', { italic: true, color: pal.muted });
    } else {
      payload.characters.forEach((ch) => {
        writeCardStart(
          ch.displayName || ch.name,
          ch.identification.occupation || ch.controlType.toUpperCase()
        );
        if (ch.history.biography) writeWrapped(ch.history.biography, { spaceAfter: 5 });
        if (ch.personality.dominantTraits) {
          writeWrapped(`Traços: ${ch.personality.dominantTraits}`, {
            size: 9.5,
            color: pal.muted,
            spaceAfter: 4,
          });
        }
        if (ch.personality.motivations) {
          writeWrapped(`Motivações: ${ch.personality.motivations}`, { size: 9.5, spaceAfter: 4 });
        }
        if (chapters.includeSecrets && ch.history.secrets) {
          writeWrapped(`[Segredo do Mestre] ${ch.history.secrets}`, {
            size: 9.5,
            italic: true,
            color: pal.accent,
            spaceAfter: 4,
          });
        }
        y += 8;
      });
    }
  }

  // === CAPÍTULO: LOCAIS & ORGANIZAÇÕES ===
  if (chapters.world) {
    addContentPage();
    writeChapterHeading(`Capítulo ${chapterNum++}`, 'Locais & Organizações');
    if (payload.locations.length === 0 && payload.organizations.length === 0) {
      writeWrapped('Nenhum local ou organização registrado.', { italic: true, color: pal.muted });
    } else {
      payload.locations.forEach((loc) => {
        writeCardStart(loc.name, loc.kind || 'Local');
        writeWrapped(loc.description, { spaceAfter: 8 });
      });
      payload.organizations.forEach((org) => {
        writeCardStart(org.name, org.kind || 'Organização');
        writeWrapped(org.description, { spaceAfter: 8 });
      });
    }
  }

  // === CAPÍTULO: ENCICLOPÉDIA / LORE ===
  if (chapters.lore) {
    addContentPage();
    writeChapterHeading(`Capítulo ${chapterNum++}`, 'Enciclopédia & Cânone');
    if (payload.loreEntries.length === 0) {
      writeWrapped('Nenhum verbete de enciclopédia registrado.', { italic: true, color: pal.muted });
    } else {
      payload.loreEntries.forEach((entry) => {
        writeCardStart(entry.title, entry.category || 'Lore');
        if (entry.summary) writeWrapped(entry.summary, { italic: true, color: pal.muted, spaceAfter: 4 });
        if (entry.content) writeWrapped(entry.content, { spaceAfter: 8 });
      });
    }
  }

  // === CAPÍTULO: CRONOLOGIA ===
  if (chapters.timeline) {
    addContentPage();
    writeChapterHeading(`Capítulo ${chapterNum++}`, 'Cronologia & Eventos');
    const orderedEvents = [...payload.events].sort((a, b) => a.orderIndex - b.orderIndex);
    if (orderedEvents.length === 0) {
      writeWrapped('Nenhum evento registrado na linha do tempo.', { italic: true, color: pal.muted });
    } else {
      orderedEvents.forEach((evt) => {
        const meta = [evt.fictionalDate, evt.fictionalTime, evt.locationName].filter(Boolean).join(' · ');
        writeCardStart(evt.title, meta || evt.eventType);
        writeWrapped(evt.description, { spaceAfter: 8 });
      });
    }
  }

  // === CAPÍTULO: MEMÓRIAS ===
  if (chapters.memories) {
    addContentPage();
    writeChapterHeading(`Capítulo ${chapterNum++}`, 'Memórias Canônicas');
    const approved = payload.memories.filter((m) => m.status === 'approved' || m.pinned);
    const list = approved.length > 0 ? approved : payload.memories;
    if (list.length === 0) {
      writeWrapped('Nenhuma memória registrada neste universo.', { italic: true, color: pal.muted });
    } else {
      list.forEach((mem) => {
        writeCardStart(mem.title, mem.fictionalDate || mem.memoryType);
        writeWrapped(mem.content, { spaceAfter: mem.consequences ? 3 : 8 });
        if (mem.consequences) {
          writeWrapped(`Consequências: ${mem.consequences}`, {
            size: 9.5,
            italic: true,
            color: pal.muted,
            spaceAfter: 8,
          });
        }
      });
    }
  }

  // === CAPÍTULO: SESSÕES ===
  if (chapters.sessions) {
    addContentPage();
    writeChapterHeading(`Capítulo ${chapterNum++}`, 'Resumo das Sessões');
    if (payload.conversations.length === 0) {
      writeWrapped('Nenhuma sessão narrativa registrada.', { italic: true, color: pal.muted });
    } else {
      payload.conversations.forEach((conv) => {
        writeCardStart(conv.title, conv.narrativeMode.replace('_', ' '));
        writeWrapped(
          conv.sessionSummary || 'Sessão sem resumo gerado. Abra a conversa no app para gerar o resumo estruturado.',
          { italic: !conv.sessionSummary, color: conv.sessionSummary ? pal.body : pal.muted, spaceAfter: 8 }
        );
      });
    }
  }

  // === RUNNING HEADERS & FOOTERS (skip cover page 1) ===
  const totalPages = doc.getNumberOfPages();
  for (let p = 2; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...pal.muted);
    doc.setDrawColor(...pal.rule);
    doc.setLineWidth(0.4);
    doc.line(marginX, 42, pageW - marginX, 42);
    doc.text(sanitizePdfText(payload.title || universe.name).slice(0, 62), marginX, 34);
    const rightHead = sanitizePdfText(universe.name).slice(0, 28);
    doc.text(rightHead, pageW - marginX - doc.getTextWidth(rightHead), 34);

    doc.line(marginX, pageH - 38, pageW - marginX, pageH - 38);
    doc.text('Nyxis Chronicles', marginX, pageH - 24);
    const pageLabel = `Página ${p} de ${totalPages}`;
    doc.text(pageLabel, pageW - marginX - doc.getTextWidth(pageLabel), pageH - 24);
  }

  const safeSlug = (payload.title || universe.name)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  const filename = `${safeSlug || 'livro_campanha'}.pdf`;
  doc.save(filename);
  return { pageCount: totalPages, filename };
}
