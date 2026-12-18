import JSZip from 'jszip';
import { jsPDF } from 'jspdf';
import { extractDocumentWithGemini } from './geminiClient';

export type ExportFormat = 'json' | 'txt' | 'md' | 'pdf' | 'docx';

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export async function exportContent(params: {
  baseFilename: string;
  title: string;
  format: ExportFormat;
  jsonPayload: unknown;
  markdownText: string;
}): Promise<void> {
  const safeBase = params.baseFilename.replace(/[^a-zA-Z0-9_-]+/g, '_').toLowerCase();

  if (params.format === 'json') {
    const json = JSON.stringify(params.jsonPayload, null, 2);
    triggerBlobDownload(new Blob([json], { type: 'application/json;charset=utf-8' }), `${safeBase}.json`);
    return;
  }

  if (params.format === 'md') {
    triggerBlobDownload(
      new Blob([params.markdownText], { type: 'text/markdown;charset=utf-8' }),
      `${safeBase}.md`
    );
    return;
  }

  if (params.format === 'txt') {
    const plain = params.markdownText.replace(/^#{1,6}\s+/gm, '').replace(/\*\*(.*?)\*\*/g, '$1');
    triggerBlobDownload(new Blob([plain], { type: 'text/plain;charset=utf-8' }), `${safeBase}.txt`);
    return;
  }

  if (params.format === 'pdf') {
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const margin = 48;
    const pageWidth = doc.internal.pageSize.getWidth() - margin * 2;
    const pageHeight = doc.internal.pageSize.getHeight();
    let y = 56;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text(params.title, margin, y);
    y += 24;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.5);
    const lines = doc.splitTextToSize(
      params.markdownText.replace(/^#{1,6}\s+/gm, ''),
      pageWidth
    ) as string[];

    for (const line of lines) {
      if (y > pageHeight - 54) {
        doc.addPage();
        y = 54;
      }
      doc.text(line, margin, y);
      y += 15;
    }

    doc.save(`${safeBase}.pdf`);
    return;
  }

  if (params.format === 'docx') {
    const zip = new JSZip();
    zip.file(
      '[Content_Types].xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`
    );

    zip.file(
      '_rels/.rels',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
    );

    const paragraphs = params.markdownText
      .split('\n')
      .map(
        (line) =>
          `<w:p><w:r><w:t xml:space="preserve">${escapeXml(line)}</w:t></w:r></w:p>`
      )
      .join('');

    zip.file(
      'word/document.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:rPr><w:b/><w:sz w:val="32"/></w:rPr><w:t>${escapeXml(params.title)}</w:t></w:r></w:p>
    ${paragraphs}
    <w:sectPr/>
  </w:body>
</w:document>`
    );

    const blob = await zip.generateAsync({
      type: 'blob',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
    triggerBlobDownload(blob, `${safeBase}.docx`);
  }
}

export async function parseImportedFile(file: File): Promise<{
  title: string;
  fileType: string;
  extractedContent: string;
  imageDataUrl?: string;
}> {
  const name = file.name;
  const ext = name.split('.').pop()?.toLowerCase() || 'txt';

  if (file.type.startsWith('image/')) {
    const dataUrl = await compressImageToDataUrl(file, 960, 0.8);
    return {
      title: name,
      fileType: ext,
      extractedContent: `[Imagem de referência anexada: ${name}]`,
      imageDataUrl: dataUrl,
    };
  }

  if (ext === 'txt' || ext === 'md' || ext === 'markdown' || ext === 'json' || ext === 'csv') {
    const text = await file.text();
    return {
      title: name,
      fileType: ext,
      extractedContent: text.slice(0, 78000),
    };
  }

  if (ext === 'docx') {
    const buffer = await file.arrayBuffer();
    const zip = await JSZip.loadAsync(buffer);
    const docXml = await zip.file('word/document.xml')?.async('string');
    if (!docXml) {
      throw new Error('Não foi possível ler o conteúdo interno do arquivo DOCX.');
    }
    const parser = new DOMParser();
    const xml = parser.parseFromString(docXml, 'application/xml');
    const paragraphs = Array.from(xml.getElementsByTagName('w:p')).map((p) =>
      Array.from(p.getElementsByTagName('w:t'))
        .map((t) => t.textContent || '')
        .join('')
    );
    const content = paragraphs.filter(Boolean).join('\n\n').slice(0, 78000);
    return {
      title: name,
      fileType: 'docx',
      extractedContent: content || 'Documento DOCX sem texto legível.',
    };
  }

  if (ext === 'pdf') {
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    const base64Data = btoa(binary);
    const res = await extractDocumentWithGemini({
      base64Data,
      mimeType: 'application/pdf',
      fileName: name,
    });
    return {
      title: name,
      fileType: 'pdf',
      extractedContent: res.text.slice(0, 78000),
    };
  }

  const fallbackText = await file.text();
  return {
    title: name,
    fileType: ext,
    extractedContent: fallbackText.slice(0, 78000),
  };
}

export async function compressImageToDataUrl(
  file: File,
  maxDimension = 900,
  quality = 0.8
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Falha ao ler imagem.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Imagem inválida.'));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas indisponível.'));
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
