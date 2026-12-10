import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { ArchiveRecord, SelectedStudent } from '../types.ts';
import { formatPhoneDisplay } from './phoneUtils.ts';
import {
  extractBaseProblem,
  getSuggestedNextProcedure
} from '../components/ProceduresModal.tsx';

// Strict HEX-only palette (100% isolated from Tailwind oklch/oklab)
const HEX = {
  bg: '#ffffff',
  surface: '#f8fafc',
  tint: '#f0fbfc',
  tintGreen: '#f0fdf4',
  tintRed: '#fef2f2',
  tintRedHeader: '#fee2e2',
  text: '#0f172a',
  textMuted: '#475569',
  textLight: '#64748b',
  header: '#008c95',
  accent: '#16a085',
  green: '#27ae60',
  blue: '#2980b9',
  red: '#b91c1c',
  border: '#e2e8f0',
  borderStrong: '#cbd5e1'
} as const;

function esc(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function ltr(text: string | number): string {
  return `<span dir="ltr" style="display: inline-block; unicode-bidi: isolate;">${esc(
    text
  )}</span>`;
}

export function showPdfToast(
  message: string,
  variant: 'success' | 'error' = 'success'
): void {
  const existing = document.getElementById('pdf-status-toast');
  if (existing) existing.remove();

  const toast = document.createElement('div');
  toast.id = 'pdf-status-toast';
  toast.setAttribute('dir', 'rtl');
  toast.style.position = 'fixed';
  toast.style.bottom = '24px';
  toast.style.left = '50%';
  toast.style.transform = 'translateX(-50%)';
  toast.style.backgroundColor = variant === 'error' ? '#b91c1c' : '#008c95';
  toast.style.color = '#ffffff';
  toast.style.padding = '12px 20px';
  toast.style.borderRadius = '14px';
  toast.style.fontFamily = "'Tajawal', Tahoma, Arial, sans-serif";
  toast.style.fontSize = '13.5px';
  toast.style.fontWeight = '700';
  toast.style.boxShadow = '0 10px 25px rgba(0, 0, 0, 0.25)';
  toast.style.zIndex = '10003';
  toast.style.maxWidth = '92vw';
  toast.style.textAlign = 'center';
  toast.textContent = `${variant === 'error' ? '⚠️' : '✅'} ${message}`;

  document.body.appendChild(toast);
  setTimeout(() => {
    if (toast.parentNode) toast.parentNode.removeChild(toast);
  }, 4000);
}

function triggerBlobDownload(pdfUrl: string, fileName: string): void {
  const a = document.createElement('a');
  a.href = pdfUrl;
  a.download = fileName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/**
 * Native page-level printing via #print-area directly inside document.body (outside #root).
 */
export function printHtmlDocument(innerHtml: string): void {
  const existing = document.getElementById('print-area');
  if (existing) existing.remove();

  const printArea = document.createElement('div');
  printArea.id = 'print-area';
  printArea.setAttribute('dir', 'rtl');
  printArea.setAttribute('lang', 'ar');
  printArea.style.fontFamily = "'Tajawal', Tahoma, Arial, sans-serif";
  printArea.style.backgroundColor = HEX.bg;
  printArea.style.color = HEX.text;
  printArea.style.direction = 'rtl';
  printArea.innerHTML = innerHtml;

  document.body.appendChild(printArea);

  const cleanup = () => {
    const node = document.getElementById('print-area');
    if (node) node.remove();
    window.removeEventListener('afterprint', cleanup);
  };

  window.addEventListener('afterprint', cleanup);

  setTimeout(() => {
    window.print();
    setTimeout(cleanup, 60_000);
  }, 150);
}

/**
 * Stage 2 Modal: Opens immediately after PDF is generated with 0ms synchronous share trigger.
 */
function openPdfReadyModal(params: {
  pdfFile: File;
  pdfUrl: string;
  title: string;
  rawHtmlForPrint?: string;
}): void {
  const { pdfFile, pdfUrl, title, rawHtmlForPrint } = params;

  const existing = document.getElementById('pdf-ready-modal-overlay');
  if (existing) existing.remove();

  const fileSizeKb = Math.max(1, Math.round(pdfFile.size / 1024));

  const overlay = document.createElement('div');
  overlay.id = 'pdf-ready-modal-overlay';
  overlay.setAttribute('dir', 'rtl');
  overlay.style.position = 'fixed';
  overlay.style.inset = '0';
  overlay.style.backgroundColor = 'rgba(15, 23, 42, 0.65)';
  overlay.style.zIndex = '10002';
  overlay.style.display = 'flex';
  overlay.style.alignItems = 'center';
  overlay.style.justifyContent = 'center';
  overlay.style.padding = '16px';
  overlay.style.overflowY = 'auto';
  overlay.style.fontFamily = "'Tajawal', Tahoma, Arial, sans-serif";

  const card = document.createElement('div');
  card.style.backgroundColor = '#ffffff';
  card.style.borderRadius = '20px';
  card.style.padding = '22px 20px';
  card.style.maxWidth = '400px';
  card.style.width = '100%';
  card.style.margin = 'auto';
  card.style.textAlign = 'center';
  card.style.boxShadow = '0 24px 48px rgba(0, 0, 0, 0.25)';
  card.style.borderTop = '4px solid #008c95';

  const iconBadge = document.createElement('div');
  iconBadge.style.width = '52px';
  iconBadge.style.height = '52px';
  iconBadge.style.margin = '0 auto 12px';
  iconBadge.style.borderRadius = '16px';
  iconBadge.style.backgroundColor = '#f0fbfc';
  iconBadge.style.color = '#008c95';
  iconBadge.style.display = 'flex';
  iconBadge.style.alignItems = 'center';
  iconBadge.style.justifyContent = 'center';
  iconBadge.style.fontSize = '24px';
  iconBadge.textContent = '📄';

  const heading = document.createElement('h3');
  heading.style.margin = '0 0 6px';
  heading.style.fontSize = '18px';
  heading.style.fontWeight = '900';
  heading.style.color = '#008c95';
  heading.textContent = 'ملف PDF جاهز';

  const subtitle = document.createElement('p');
  subtitle.style.margin = '0 0 16px';
  subtitle.style.fontSize = '12.5px';
  subtitle.style.color = '#475569';
  subtitle.style.fontWeight = '600';
  subtitle.style.wordBreak = 'break-word';
  subtitle.textContent = `${pdfFile.name} (${fileSizeKb} KB)`;

  const actionsWrap = document.createElement('div');
  actionsWrap.style.display = 'flex';
  actionsWrap.style.flexDirection = 'column';
  actionsWrap.style.gap = '10px';

  const shareBtn = document.createElement('button');
  shareBtn.type = 'button';
  shareBtn.style.width = '100%';
  shareBtn.style.minHeight = '48px';
  shareBtn.style.backgroundColor = '#25d366';
  shareBtn.style.color = '#ffffff';
  shareBtn.style.border = 'none';
  shareBtn.style.borderRadius = '14px';
  shareBtn.style.padding = '12px 16px';
  shareBtn.style.fontWeight = '800';
  shareBtn.style.fontSize = '15px';
  shareBtn.style.fontFamily = 'inherit';
  shareBtn.style.cursor = 'pointer';
  shareBtn.style.boxShadow = '0 4px 14px rgba(37, 211, 102, 0.35)';
  shareBtn.textContent = '📤 مشاركة عبر واتساب الآن';

  const openBtn = document.createElement('button');
  openBtn.type = 'button';
  openBtn.style.width = '100%';
  openBtn.style.minHeight = '44px';
  openBtn.style.backgroundColor = '#008c95';
  openBtn.style.color = '#ffffff';
  openBtn.style.border = 'none';
  openBtn.style.borderRadius = '14px';
  openBtn.style.padding = '11px 16px';
  openBtn.style.fontWeight = '700';
  openBtn.style.fontSize = '14px';
  openBtn.style.fontFamily = 'inherit';
  openBtn.style.cursor = 'pointer';
  openBtn.textContent = '📂 فتح الملف';

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.style.width = '100%';
  closeBtn.style.minHeight = '40px';
  closeBtn.style.backgroundColor = '#f1f5f9';
  closeBtn.style.color = '#475569';
  closeBtn.style.border = 'none';
  closeBtn.style.borderRadius = '12px';
  closeBtn.style.padding = '9px 14px';
  closeBtn.style.fontWeight = '700';
  closeBtn.style.fontSize = '13px';
  closeBtn.style.fontFamily = 'inherit';
  closeBtn.style.cursor = 'pointer';
  closeBtn.textContent = 'إغلاق';

  const cleanupModal = () => {
    if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
    setTimeout(() => {
      try {
        URL.revokeObjectURL(pdfUrl);
      } catch {
        // ignore
      }
    }, 60_000);
  };

  shareBtn.onclick = () => {
    const canShareFiles =
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      (typeof navigator.canShare !== 'function' ||
        navigator.canShare({ files: [pdfFile] }));

    if (canShareFiles) {
      navigator
        .share({
          files: [pdfFile],
          title
        })
        .then(() => {
          cleanupModal();
        })
        .catch((err) => {
          const name = (err as { name?: string })?.name || '';
          if (name === 'AbortError') return;
          const opened = window.open(pdfUrl, '_blank');
          if (!opened) {
            triggerBlobDownload(pdfUrl, pdfFile.name);
          }
          showPdfToast(
            'تم فتح ملف PDF في المتصفح — يمكنك مشاركته عبر زر المشاركة المدمج'
          );
        });
      return;
    }

    const opened = window.open(pdfUrl, '_blank');
    triggerBlobDownload(pdfUrl, pdfFile.name);
    showPdfToast(
      opened
        ? 'تم فتح وحفظ ملف PDF جاهز للإرسال'
        : 'تم حفظ ملف PDF جاهز للإرسال'
    );
    cleanupModal();
  };

  openBtn.onclick = () => {
    const opened = window.open(pdfUrl, '_blank');
    if (opened) {
      showPdfToast('تم فتح ملف PDF في المتصفح');
      cleanupModal();
    } else if (rawHtmlForPrint) {
      cleanupModal();
      printHtmlDocument(rawHtmlForPrint);
    } else {
      triggerBlobDownload(pdfUrl, pdfFile.name);
      showPdfToast('تم حفظ ملف PDF جاهز للفتح');
      cleanupModal();
    }
  };

  closeBtn.onclick = cleanupModal;
  overlay.onclick = (e) => {
    if (e.target === overlay) cleanupModal();
  };

  actionsWrap.appendChild(shareBtn);
  actionsWrap.appendChild(openBtn);
  actionsWrap.appendChild(closeBtn);

  card.appendChild(iconBadge);
  card.appendChild(heading);
  card.appendChild(subtitle);
  card.appendChild(actionsWrap);
  overlay.appendChild(card);
  document.body.appendChild(overlay);
}

/**
 * Generates a Single-Page Fit A4 RTL PDF (strictly 794px capture width & windowWidth: 794)
 * from a pure-HEX Tailwind-free HTML string, guaranteeing 1 single A4 page with zero oklch errors.
 */
export async function generatePdfFromCleanHtml(options: {
  html: string;
  fileName: string;
  title: string;
  allowMultiPage?: boolean;
}): Promise<void> {
  const { html, fileName, title, allowMultiPage = false } = options;
  const safeFileName = fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`;

  if (document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // continue
    }
  }

  const loadingVeil = document.createElement('div');
  loadingVeil.id = 'pdf-capture-veil';
  loadingVeil.setAttribute('dir', 'rtl');
  loadingVeil.style.position = 'fixed';
  loadingVeil.style.inset = '0';
  loadingVeil.style.backgroundColor = '#ffffff';
  loadingVeil.style.zIndex = '10001';
  loadingVeil.style.display = 'flex';
  loadingVeil.style.flexDirection = 'column';
  loadingVeil.style.alignItems = 'center';
  loadingVeil.style.justifyContent = 'center';
  loadingVeil.style.gap = '12px';
  loadingVeil.style.fontFamily = "'Tajawal', Tahoma, Arial, sans-serif";
  loadingVeil.innerHTML = `
    <div style="width: 42px; height: 42px; border: 4px solid #e2e8f0; border-top-color: #008c95; border-radius: 50%; animation: spin 0.8s linear infinite;"></div>
    <div style="font-size: 15px; font-weight: 800; color: #008c95;">جاري تجهيز ملف PDF...</div>
  `;

  // Fixed A4 width (794px), dir="rtl", lang="ar", visible behind the white veil
  const stage = document.createElement('div');
  stage.id = 'pdf-clean-capture-stage';
  stage.setAttribute('dir', 'rtl');
  stage.setAttribute('lang', 'ar');
  stage.style.position = 'absolute';
  stage.style.top = '0';
  stage.style.left = '0';
  stage.style.width = '794px';
  stage.style.minWidth = '794px';
  stage.style.maxWidth = '794px';
  stage.style.backgroundColor = '#ffffff';
  stage.style.color = '#0f172a';
  stage.style.padding = '16px 22px';
  stage.style.boxSizing = 'border-box';
  stage.style.fontFamily = "'Tajawal', Tahoma, Arial, sans-serif";
  stage.style.direction = 'rtl';
  stage.style.letterSpacing = 'normal';
  stage.style.wordSpacing = 'normal';
  stage.style.display = 'block';
  stage.style.visibility = 'visible';
  stage.style.opacity = '1';
  stage.style.zIndex = '10000';
  stage.innerHTML = html;

  document.body.appendChild(stage);
  document.body.appendChild(loadingVeil);

  try {
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
    );

    const captureHeight = Math.max(stage.scrollHeight, stage.offsetHeight, 360);

    const canvas = await html2canvas(stage, {
      scale: 2,
      useCORS: true,
      backgroundColor: '#ffffff',
      logging: false,
      width: 794,
      height: captureHeight,
      windowWidth: 794,
      scrollX: 0,
      scrollY: 0,
      onclone: (clonedDoc) => {
        clonedDoc
          .querySelectorAll('link[rel="stylesheet"]')
          .forEach((linkEl) => {
            const href = linkEl.getAttribute('href') || '';
            if (!href.includes('fonts.googleapis.com')) {
              linkEl.remove();
            }
          });
        clonedDoc.querySelectorAll('style').forEach((s) => s.remove());

        const clonedVeil = clonedDoc.getElementById('pdf-capture-veil');
        if (clonedVeil) clonedVeil.remove();
        const clonedRoot = clonedDoc.getElementById('root');
        if (clonedRoot) clonedRoot.remove();

        const safeCss = clonedDoc.createElement('style');
        safeCss.textContent = `
          *, *::before, *::after {
            box-sizing: border-box !important;
            font-family: 'Tajawal', Tahoma, Arial, sans-serif;
            letter-spacing: normal !important;
            word-spacing: normal !important;
          }
          html, body {
            margin: 0;
            padding: 0;
            width: 794px;
            background: #ffffff !important;
            color: #0f172a !important;
            direction: rtl;
          }
          table.pdf-data-table {
            border-collapse: collapse !important;
            width: 100% !important;
            table-layout: fixed !important;
          }
          table.pdf-data-table td,
          table.pdf-data-table th {
            vertical-align: middle !important;
            padding: 10px 14px !important;
            line-height: 1.5 !important;
            box-sizing: border-box !important;
            letter-spacing: normal !important;
            word-spacing: normal !important;
            word-wrap: break-word !important;
            overflow-wrap: break-word !important;
          }
          td, th {
            vertical-align: middle !important;
            padding: 10px 14px !important;
            line-height: 1.5 !important;
            box-sizing: border-box !important;
            letter-spacing: normal !important;
            word-spacing: normal !important;
          }
          table.pdf-layout-table td,
          table.pdf-layout-table th {
            padding: 4px 6px !important;
          }
          table.pdf-mini-table td,
          table.pdf-mini-table th {
            padding: 2px 0 !important;
          }
          td.pdf-card-cell {
            vertical-align: top !important;
            padding: 12px !important;
          }
        `;
        clonedDoc.head.appendChild(safeCss);

        const clonedView = clonedDoc.defaultView;
        clonedDoc.querySelectorAll<HTMLElement>('*').forEach((el) => {
          const inlineStyle = el.getAttribute('style') || '';
          if (
            inlineStyle.includes('oklch') ||
            inlineStyle.includes('oklab') ||
            inlineStyle.includes('color-mix')
          ) {
            el.setAttribute(
              'style',
              inlineStyle.replace(
                /(?:oklch|oklab|color-mix)\([^)]*\)/g,
                '#0f172a'
              )
            );
          }

          if (clonedView) {
            const cs = clonedView.getComputedStyle(el);
            if (cs.color && cs.color.includes('oklch')) {
              el.style.color = '#0f172a';
            }
            if (cs.backgroundColor && cs.backgroundColor.includes('oklch')) {
              el.style.backgroundColor = '#ffffff';
            }
            if (cs.borderColor && cs.borderColor.includes('oklch')) {
              el.style.borderColor = '#e2e8f0';
            }
          }
        });
      }
    });

    if (!canvas || canvas.width === 0 || canvas.height === 0) {
      throw new Error('تعذر التقاط محتوى المستند لتوليد ملف PDF.');
    }

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true
    });

    const pageWidthMm = 210;
    const pageHeightMm = 297;
    const marginMm = 7;
    const maxWidthMm = pageWidthMm - marginMm * 2; // 196mm
    const maxHeightMm = pageHeightMm - marginMm * 2; // 283mm

    const totalImgHeightMm = (canvas.height * maxWidthMm) / canvas.width;

    if (allowMultiPage && totalImgHeightMm > maxHeightMm + 2) {
      // Multi-page A4 slicing for large student statistics rosters
      const pxPerMm = canvas.width / maxWidthMm;
      const sliceHeightPx = Math.floor(maxHeightMm * pxPerMm);
      let offsetY = 0;
      let pageIndex = 0;

      while (offsetY < canvas.height) {
        const currentSlicePx = Math.min(sliceHeightPx, canvas.height - offsetY);
        const sliceCanvas = document.createElement('canvas');
        sliceCanvas.width = canvas.width;
        sliceCanvas.height = currentSlicePx;
        const sCtx = sliceCanvas.getContext('2d');
        if (sCtx) {
          sCtx.fillStyle = '#ffffff';
          sCtx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
          sCtx.drawImage(
            canvas,
            0,
            offsetY,
            canvas.width,
            currentSlicePx,
            0,
            0,
            canvas.width,
            currentSlicePx
          );
        }

        if (pageIndex > 0) {
          pdf.addPage('a4', 'portrait');
        }
        const sliceHeightMm = currentSlicePx / pxPerMm;
        const sliceData = sliceCanvas.toDataURL('image/jpeg', 0.95);
        pdf.addImage(
          sliceData,
          'JPEG',
          marginMm,
          marginMm,
          maxWidthMm,
          sliceHeightMm
        );

        offsetY += currentSlicePx;
        pageIndex += 1;
      }
    } else {
      // Strict Single-Page A4 Fit for individual reports & official forms
      const aspectRatio = canvas.height / canvas.width;
      let renderWidthMm = maxWidthMm;
      let renderHeightMm = renderWidthMm * aspectRatio;

      if (renderHeightMm > maxHeightMm) {
        renderHeightMm = maxHeightMm;
        renderWidthMm = renderHeightMm / aspectRatio;
      }

      const offsetX = (pageWidthMm - renderWidthMm) / 2;
      const offsetY = marginMm;
      const imgData = canvas.toDataURL('image/jpeg', 0.95);

      pdf.addImage(
        imgData,
        'JPEG',
        offsetX,
        offsetY,
        renderWidthMm,
        renderHeightMm
      );
    }

    const pdfBlob = pdf.output('blob');
    const pdfFile = new File([pdfBlob], safeFileName, {
      type: 'application/pdf'
    });
    const pdfUrl = URL.createObjectURL(pdfBlob);

    if (stage.parentNode) stage.parentNode.removeChild(stage);
    if (loadingVeil.parentNode) loadingVeil.parentNode.removeChild(loadingVeil);

    openPdfReadyModal({
      pdfFile,
      pdfUrl,
      title,
      rawHtmlForPrint: html
    });
  } catch (err) {
    console.error('PDF generation failed:', err);
    const errMsg =
      err instanceof Error && err.message
        ? err.message
        : 'حدث خطأ غير متوقع أثناء إنشاء ملف PDF.';
    showPdfToast(`تعذر إنشاء ملف PDF: ${errMsg}`, 'error');
    throw err;
  } finally {
    if (stage.parentNode) stage.parentNode.removeChild(stage);
    if (loadingVeil.parentNode) loadingVeil.parentNode.removeChild(loadingVeil);
  }
}

/* ============================================================================
 * PURE HEX HTML DOCUMENT BUILDERS (3-Column Table Header, Single-Page A4 Fit)
 * ============================================================================ */

function buildOfficialHeaderHtml(
  docTitle: string,
  subTitle: string,
  leftMeta: Array<{ label: string; value: string }>
): string {
  return `
    <table class="pdf-layout-table" style="width: 100%; border-collapse: collapse; table-layout: fixed; border-bottom: 2px solid ${HEX.header}; margin-bottom: 12px;">
      <tbody>
        <tr>
          <td style="width: 34%; vertical-align: middle; text-align: right; padding: 0 0 10px 6px; font-size: 11px; font-weight: 700; color: ${HEX.text}; line-height: 1.55;">
            <div>المملكة العربية السعودية</div>
            <div>وزارة التعليم</div>
            <div style="color: ${HEX.header}; font-weight: 800;">الإدارة العامة للتعليم بمحافظة الأحساء</div>
            <div>مدرسة الجشة المتوسطة — التوجيه الطلابي</div>
          </td>
          <td style="width: 40%; vertical-align: middle; text-align: center; padding: 0 6px 10px 6px;">
            <div style="display: inline-block; width: 28px; height: 28px; line-height: 28px; border-radius: 8px; background: ${HEX.header}; color: #ffffff; font-size: 14px; font-weight: 900; margin-bottom: 4px;">
              ★
            </div>
            <div style="background: ${HEX.tint}; border: 1.5px solid ${HEX.header}; color: ${HEX.header}; padding: 5px 12px; border-radius: 8px; font-weight: 900; font-size: 13.5px; line-height: 1.35;">
              ${esc(docTitle)}
            </div>
            <div style="font-size: 10.5px; color: ${HEX.textLight}; font-weight: 600; margin-top: 3px;">
              ${esc(subTitle)}
            </div>
          </td>
          <td style="width: 26%; vertical-align: middle; text-align: left; padding: 0 6px 10px 0; font-size: 11px; font-weight: 700; color: ${HEX.textMuted}; line-height: 1.7;">
            ${leftMeta
              .map(
                (m) =>
                  `<div><span>${esc(m.label)}: </span>${ltr(m.value)}</div>`
              )
              .join('')}
          </td>
        </tr>
      </tbody>
    </table>
  `;
}

function buildOfficialFooterHtml(): string {
  return `
    <div style="margin-top: 14px; padding-top: 8px; border-top: 1px solid ${HEX.borderStrong}; text-align: center; font-size: 11px; font-weight: 700; color: ${HEX.textMuted};">
      مدرسة الجشة المتوسطة — إعداد الموجه الطلابي: عبدالهادي المحسن
    </div>
  `;
}

/** 1. Individual Archive Violation Report HTML (Single-Page A4 Fit, No Semester Charts) */
export function buildArchiveRecordHtml(
  record: ArchiveRecord,
  resolvedPhone?: string
): string {
  const phoneDisplay = formatPhoneDisplay(resolvedPhone || record.phone || '');
  const procs =
    record.procedures && record.procedures.length > 0
      ? record.procedures
      : ['توجيه الطالب تربوياً وتوثيق الحالة وفق قواعد السلوك والمواظبة.'];

  const procsRowsHtml = procs
    .map(
      (p, idx) => `
      <tr style="background-color: ${idx % 2 === 0 ? HEX.tintGreen : HEX.bg};">
        <td style="width: 10%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: center; font-weight: 800; color: ${HEX.header}; font-size: 13px; line-height: 1.5; box-sizing: border-box;">☑</td>
        <td style="width: 15%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: center; font-weight: 700; color: ${HEX.header}; font-size: 11.5px; line-height: 1.5; box-sizing: border-box;">الإجراء ${
          idx + 1
        }</td>
        <td style="width: 75%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: right; color: ${HEX.text}; font-size: 11.5px; line-height: 1.5; box-sizing: border-box;">${esc(
          p
        )}</td>
      </tr>`
    )
    .join('');

  return `
    <div dir="rtl" lang="ar" style="background: ${HEX.bg}; color: ${HEX.text}; font-family: 'Tajawal', Tahoma, Arial, sans-serif; line-height: 1.5;">
      ${buildOfficialHeaderHtml(
        'تقرير مخالفة سلوكية فردي',
        'وفق قواعد السلوك والمواظبة المعتمدة',
        [
          { label: 'تاريخ المخالفة', value: record.date },
          { label: 'رقم التكرار', value: `(${record.count || 1})` }
        ]
      )}

      <table class="pdf-data-table" style="width: 100%; border-collapse: collapse; table-layout: fixed; margin-bottom: 12px; font-size: 11.5px;">
        <tbody>
          <tr>
            <th style="width: 20%; border: 1px solid ${HEX.borderStrong}; background: ${HEX.tint}; color: ${HEX.header}; padding: 10px 14px; vertical-align: middle; text-align: right; font-weight: 800; line-height: 1.5; box-sizing: border-box;">اسم الطالب</th>
            <td style="width: 38%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: right; font-weight: 800; color: ${HEX.text}; line-height: 1.5; box-sizing: border-box;">${esc(
              record.name
            )}</td>
            <th style="width: 18%; border: 1px solid ${HEX.borderStrong}; background: ${HEX.tint}; color: ${HEX.header}; padding: 10px 14px; vertical-align: middle; text-align: right; font-weight: 800; line-height: 1.5; box-sizing: border-box;">الصف</th>
            <td style="width: 24%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: right; font-weight: 700; color: ${HEX.text}; line-height: 1.5; box-sizing: border-box;">${esc(
              record.cls
            )}</td>
          </tr>
          <tr>
            <th style="width: 20%; border: 1px solid ${HEX.borderStrong}; background: ${HEX.tint}; color: ${HEX.header}; padding: 10px 14px; vertical-align: middle; text-align: right; font-weight: 800; line-height: 1.5; box-sizing: border-box;">جوال ولي الأمر</th>
            <td style="width: 38%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: right; font-family: monospace; font-weight: 700; line-height: 1.5; box-sizing: border-box;">${ltr(
              phoneDisplay
            )}</td>
            <th style="width: 18%; border: 1px solid ${HEX.borderStrong}; background: ${HEX.tintRedHeader}; color: ${HEX.red}; padding: 10px 14px; vertical-align: middle; text-align: right; font-weight: 800; line-height: 1.5; box-sizing: border-box;">الدرجة</th>
            <td style="width: 24%; border: 1px solid ${HEX.borderStrong}; background: ${HEX.tintRed}; color: ${HEX.red}; padding: 10px 14px; vertical-align: middle; text-align: center; font-weight: 900; line-height: 1.5; box-sizing: border-box;">${esc(
              record.degree
            )}</td>
          </tr>
          <tr>
            <th style="width: 20%; border: 1px solid ${HEX.borderStrong}; background: ${HEX.tint}; color: ${HEX.header}; padding: 10px 14px; vertical-align: middle; text-align: right; font-weight: 800; line-height: 1.5; box-sizing: border-box;">المشكلة السلوكية</th>
            <td colspan="3" style="width: 80%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: right; white-space: pre-line; color: ${HEX.text}; font-weight: 600; line-height: 1.5; box-sizing: border-box;">${esc(
              record.problem
            )}</td>
          </tr>
        </tbody>
      </table>

      <div style="font-size: 13px; font-weight: 800; color: ${HEX.header}; border-bottom: 1px dashed ${HEX.borderStrong}; padding-bottom: 4px; margin-bottom: 8px;">
        الإجراءات التربوية والنظامية المعتمدة حيال المشكلة:
      </div>

      <table class="pdf-data-table" style="width: 100%; border-collapse: collapse; table-layout: fixed; margin-bottom: 16px;">
        <thead>
          <tr style="background: ${HEX.surface}; color: ${HEX.header}; font-size: 11.5px;">
            <th style="width: 10%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: center; font-weight: 800; line-height: 1.5; box-sizing: border-box;">المنفذ</th>
            <th style="width: 15%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: center; font-weight: 800; line-height: 1.5; box-sizing: border-box;">الإجراء</th>
            <th style="width: 75%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: right; font-weight: 800; line-height: 1.5; box-sizing: border-box;">وصف الإجراء التفصيلي</th>
          </tr>
        </thead>
        <tbody>${procsRowsHtml}</tbody>
      </table>

      <table class="pdf-layout-table" style="width: 100%; border-collapse: collapse; table-layout: fixed; text-align: center; margin-top: 16px; font-size: 11.5px; font-weight: 700; color: ${HEX.text};">
        <tbody>
          <tr>
            <td style="width: 33%; padding: 6px 10px; vertical-align: bottom;">
              <div style="color: ${HEX.header}; margin-bottom: 4px;">الموجه الطلابي</div>
              <div style="margin-bottom: 14px;">عبدالهادي بن محمد المحسن</div>
              <div style="border-bottom: 2px dotted #94a3b8; width: 100%; margin-top: 8px;"></div>
            </td>
            <td style="width: 33%; padding: 6px 10px; vertical-align: bottom;">
              <div style="color: ${HEX.header}; margin-bottom: 4px;">وكيل شؤون الطلاب</div>
              <div style="margin-bottom: 14px;">سلمان علي المشاري</div>
              <div style="border-bottom: 2px dotted #94a3b8; width: 100%; margin-top: 8px;"></div>
            </td>
            <td style="width: 34%; padding: 6px 10px; vertical-align: bottom;">
              <div style="color: ${HEX.header}; margin-bottom: 4px;">مدير المدرسة</div>
              <div style="margin-bottom: 14px;">&nbsp;</div>
              <div style="border-bottom: 2px dotted #94a3b8; width: 100%; margin-top: 8px;"></div>
            </td>
          </tr>
        </tbody>
      </table>

      ${buildOfficialFooterHtml()}
    </div>
  `;
}

export async function exportOrShareArchiveRecordAsPdf(
  record: ArchiveRecord,
  resolvedPhone?: string
): Promise<void> {
  const html = buildArchiveRecordHtml(record, resolvedPhone);
  const cleanName = record.name.trim().replace(/\s+/g, '_');
  return generatePdfFromCleanHtml({
    html,
    fileName: `تقرير_مخالفة_${cleanName}.pdf`,
    title: `تقرير مخالفة سلوكية — ${record.name}`
  });
}

/** 2. Official Forms HTML Builder (Pledge / Summons / Referral — Single-Page A4 Fit) */
export function buildOfficialFormHtml(params: {
  record: ArchiveRecord;
  formType: 'pledge' | 'summons' | 'referral';
  totalCount: number;
  meetingDay?: string;
  meetingDate?: string;
  meetingTime?: string;
  referralReasonNote?: string;
}): string {
  const {
    record,
    formType,
    totalCount,
    meetingDay = 'الأحد',
    meetingDate = '',
    meetingTime = '09:00 صباحاً',
    referralReasonNote = ''
  } = params;

  const todayStr = new Date().toLocaleDateString('ar-SA');
  const cleanProblem = extractBaseProblem(record.problem) || record.problem;
  const suggested = getSuggestedNextProcedure(
    record.degree,
    record.count || 1,
    record.procedures
  );
  const primaryProcedure =
    suggested.procedureText ||
    (record.procedures && record.procedures[0]) ||
    'توجيه الطالب تربوياً وأخذ تعهد خطي بعدم التكرار.';

  const formTitleMap = {
    pledge: 'نموذج تعهد خطي للطالب',
    summons: 'خطاب إشعار واستدعاء ولي أمر طالب',
    referral: 'نموذج إحالة طالب إلى لجنة التوجيه الطلابي'
  };

  let bodySection = '';

  if (formType === 'pledge') {
    bodySection = `
      <div style="border: 1px solid ${HEX.borderStrong}; border-radius: 10px; padding: 12px 14px; background: ${HEX.surface}; margin-bottom: 12px; font-size: 12px; line-height: 1.85;">
        <div style="font-weight: 900; color: ${HEX.header}; margin-bottom: 6px; font-size: 13px;">نص الإقرار والتعهد الخطي:</div>
        <p style="margin: 0 0 6px; color: ${HEX.text}; text-align: justify;">
          نعم، أنا الطالب / <strong>${esc(record.name)}</strong> المقيّد بالصف (<strong>${esc(
      record.cls
    )}</strong>) بمدرسة الجشة المتوسطة، أُقرّ بأنني أُشعرتُ بالملاحظة السلوكية الصادرة مني بتاريخ ${ltr(
      `(${record.date})`
    )} وهي: <strong>«${esc(cleanProblem)}»</strong> والمصنفة ضمن مخالفات (<strong style="color: ${
      HEX.red
    };">${esc(record.degree)}</strong>)، وقد اطلعتُ على الإجراء التربوي والنظامي المعتمد بشأنها.
        </p>
        <p style="margin: 0; color: ${HEX.text}; text-align: justify;">
          وعليه أتعهد خطياً أمام إدارة المدرسة ومكتب التوجيه الطلابي بعدم تكرار هذه المخالفة أو أي سلوك يتعارض مع قواعد السلوك والمواظبة المعتمدة، والالتزام التام بالانضباط المدرسي واحترام الأنظمة والتعليمات، وفي حال تكرار المخالفة أتحمل كافة الإجراءات النظامية المترتبة على ذلك. وعلى هذا جرى التوقيع.
        </p>
      </div>

      <div style="border: 1px solid ${HEX.borderStrong}; border-radius: 10px; padding: 10px 12px; margin-bottom: 14px; font-size: 11.5px;">
        <div style="font-weight: 800; color: ${HEX.header}; margin-bottom: 4px;">ملاحظات وتوجيهات الموجه الطلابي:</div>
        <div style="color: ${HEX.textMuted}; margin-bottom: 10px;">تمت جلسة التوجيه الفردي مع الطالب وتبصيره بأثر السلوك الإيجابي وتوثيق الحالة في سجله السلوكي.</div>
        <div style="border-bottom: 1px dotted ${HEX.borderStrong}; height: 12px;"></div>
      </div>

      <table class="pdf-layout-table" style="width: 100%; border-collapse: separate; border-spacing: 8px 0; text-align: center; font-size: 11.5px; font-weight: 700;">
        <tbody>
          <tr>
            <td style="width: 33%; border: 1px solid ${HEX.border}; border-radius: 10px; padding: 10px; vertical-align: bottom;">
              <div style="color: ${HEX.header}; margin-bottom: 6px;">إقرار وتوقيع الطالب</div>
              <div style="color: ${HEX.text}; margin-bottom: 16px;">${esc(record.name)}</div>
              <div style="border-bottom: 2px dotted #94a3b8; width: 100%; margin-top: 8px;"></div>
            </td>
            <td style="width: 33%; border: 1px solid ${HEX.border}; border-radius: 10px; padding: 10px; vertical-align: bottom;">
              <div style="color: ${HEX.header}; margin-bottom: 6px;">علم وتوقيع ولي الأمر</div>
              <div style="color: ${HEX.text}; font-family: monospace; margin-bottom: 16px;">${ltr(
      formatPhoneDisplay(record.phone)
    )}</div>
              <div style="border-bottom: 2px dotted #94a3b8; width: 100%; margin-top: 8px;"></div>
            </td>
            <td style="width: 34%; border: 1px solid ${HEX.border}; border-radius: 10px; padding: 10px; vertical-align: bottom;">
              <div style="color: ${HEX.header}; margin-bottom: 6px;">الموجه الطلابي</div>
              <div style="color: ${HEX.text}; margin-bottom: 16px;">عبدالهادي بن محمد المحسن</div>
              <div style="border-bottom: 2px dotted #94a3b8; width: 100%; margin-top: 8px;"></div>
            </td>
          </tr>
        </tbody>
      </table>
    `;
  } else if (formType === 'summons') {
    bodySection = `
      <div style="border: 1px solid ${HEX.borderStrong}; border-radius: 10px; padding: 12px 14px; margin-bottom: 14px; font-size: 12px; line-height: 1.8;">
        <div style="font-weight: 900; color: ${HEX.text}; margin-bottom: 4px; font-size: 13px;">المكرم ولي أمر الطالب / ${esc(
      record.name
    )} (${esc(record.cls)}) — وفقه الله</div>
        <div style="font-weight: 700; color: ${HEX.textMuted}; margin-bottom: 6px;">السلام عليكم ورحمة الله وبركاته،، وبعد:</div>
        <p style="margin: 0 0 6px; text-align: justify;">
          انطلاقاً من مبدأ الشراكة التربوية البناءة بين الأسرة والمدرسة، وحرصاً من مدرسة الجشة المتوسطة على متابعة أبنائها الطلاب سلوكياً وتربوياً، نُشعركم بأنه قد رُصدت على ابنكم الملاحظة السلوكية الموضحة بياناتها أعلاه (<strong>${esc(
            cleanProblem
          )}</strong> — <strong>${esc(record.degree)}</strong>) بتاريخ <strong>${ltr(
      record.date
    )}</strong>.
        </p>
        <p style="margin: 0 0 10px; text-align: justify;">
          ونظراً لأهمية التكامل بين البيت والمدرسة لمعالجة الموقف تربوياً ودعم انضباط الطالب، نأمل من سعادتكم التكرم بحضوركم لمكتب التوجيه الطلابي بالمدرسة في الموعد المحدد أدناه:
        </p>
        <table class="pdf-data-table" style="width: 100%; border-collapse: collapse; table-layout: fixed; background: ${HEX.tint}; border: 1px solid ${HEX.header}; margin-bottom: 10px; font-size: 11.5px; font-weight: 800; color: ${HEX.header}; text-align: center;">
          <tbody>
            <tr>
              <td style="width: 33%; border: 1px solid ${HEX.header}; padding: 10px 14px; vertical-align: middle; text-align: center; line-height: 1.5; box-sizing: border-box;">اليوم: ${
                meetingDay
                  ? esc(meetingDay)
                  : '<span style="display:inline-block;width:65px;border-bottom:2px dotted #94a3b8;"></span>'
              }</td>
              <td style="width: 34%; border: 1px solid ${HEX.header}; padding: 10px 14px; vertical-align: middle; text-align: center; line-height: 1.5; box-sizing: border-box;">الموافق: ${
                meetingDate
                  ? ltr(meetingDate)
                  : '<span style="display:inline-block;width:28px;border-bottom:2px dotted #94a3b8;"></span> / <span style="display:inline-block;width:28px;border-bottom:2px dotted #94a3b8;"></span> / 144هـ'
              }</td>
              <td style="width: 33%; border: 1px solid ${HEX.header}; padding: 10px 14px; vertical-align: middle; text-align: center; line-height: 1.5; box-sizing: border-box;">الساعة: ${esc(meetingTime || '09:00 صباحاً')}</td>
            </tr>
          </tbody>
        </table>
        <div style="text-align: center; font-weight: 700; color: ${HEX.textMuted};">
          شاكرين ومقدرين كريم اهتمامكم وتعاونكم الدائم لما فيه مصلحة ابنكم ومستقبله الدراسي.
        </div>
      </div>

      <table class="pdf-layout-table" style="width: 100%; border-collapse: collapse; table-layout: fixed; text-align: center; font-size: 11.5px; font-weight: 700; margin-bottom: 14px;">
        <tbody>
          <tr>
            <td style="width: 50%; padding: 6px 18px; vertical-align: bottom;">
              <div style="color: ${HEX.header}; margin-bottom: 3px;">الموجه الطلابي</div>
              <div style="margin-bottom: 14px;">عبدالهادي بن محمد المحسن</div>
              <div style="border-bottom: 2px dotted #94a3b8; width: 100%; margin-top: 8px;"></div>
            </td>
            <td style="width: 50%; padding: 6px 18px; vertical-align: bottom;">
              <div style="color: ${HEX.header}; margin-bottom: 3px;">مدير المدرسة</div>
              <div style="margin-bottom: 14px; color: ${HEX.textLight}; font-size: 10.5px;">الختم والتوقيع</div>
              <div style="border-bottom: 2px dotted #94a3b8; width: 100%; margin-top: 8px;"></div>
            </td>
          </tr>
        </tbody>
      </table>

      <div style="border-top: 2px dashed #94a3b8; padding-top: 10px; font-size: 11.5px;">
        <div style="font-weight: 800; color: ${HEX.header}; margin-bottom: 4px;">✂ إيصال علم واستلام ولي الأمر (يُعاد لمكتب التوجيه الطلابي):</div>
        <div style="line-height: 1.7; margin-bottom: 10px;">
          أقر أنا ولي أمر الطالب / <strong>${esc(record.name)}</strong> بالصف (<strong>${esc(
      record.cls
    )}</strong>) باستلام خطاب الإشعار/الاستدعاء الصادر بتاريخ ${ltr(
      `(${todayStr})`
    )}، وسأقوم بمراجعة مكتب التوجيه الطلابي في الموعد المحدد بإذن الله.
        </div>
        <table class="pdf-layout-table" style="width: 100%; border-collapse: collapse; table-layout: fixed; font-weight: 700; color: ${HEX.textMuted}; font-size: 11px; text-align: center;">
          <tbody>
            <tr>
              <td style="width: 36%; padding: 4px 10px; vertical-align: bottom;">
                <div style="margin-bottom: 14px;">اسم ولي الأمر</div>
                <div style="border-bottom: 2px dotted #94a3b8; width: 100%;"></div>
              </td>
              <td style="width: 32%; padding: 4px 10px; vertical-align: bottom;">
                <div style="margin-bottom: 14px;">التوقيع</div>
                <div style="border-bottom: 2px dotted #94a3b8; width: 100%;"></div>
              </td>
              <td style="width: 32%; padding: 4px 10px; vertical-align: bottom;">
                <div style="margin-bottom: 14px;">التاريخ</div>
                <div style="border-bottom: 2px dotted #94a3b8; width: 100%;"></div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    `;
  } else {
    const reasonText =
      referralReasonNote.trim() ||
      (totalCount >= 2
        ? `تكرار المخالفات السلوكية من الطالب (${totalCount} مرات) واستنفاد الإجراءات الأولية.`
        : `طبيعة المخالفة المصنفة ضمن (${record.degree}) وما تستوجبه من قرار لجنة التوجيه الطلابي.`);

    const prevProcs = (
      record.procedures && record.procedures.length > 0
        ? record.procedures.slice(0, 4)
        : [primaryProcedure]
    )
      .map((p) => `<li style="margin-bottom: 3px;">${esc(p)}</li>`)
      .join('');

    bodySection = `
      <div style="border: 1px solid ${HEX.borderStrong}; border-radius: 10px; padding: 12px; margin-bottom: 10px; font-size: 12px; line-height: 1.7;">
        <div style="font-weight: 900; color: ${HEX.text}; margin-bottom: 4px; font-size: 13px;">المكرمون رئيس وأعضاء لجنة التوجيه الطلابي بمدرسة الجشة المتوسطة — حفظهم الله</div>
        <p style="margin: 0 0 8px; text-align: justify;">
          استناداً إلى الدليل الإجرائي لقواعد السلوك والمواظبة، نُحيل إليكم ملف الحالة السلوكية للطالب / <strong>${esc(
            record.name
          )}</strong> بالصف (<strong>${esc(
      record.cls
    )}</strong>)، وذلك للنظر في حالته واتخاذ القرار التربوي والنظامي المناسب حيالها، وفق البيانات التالية:
        </p>
        <table class="pdf-data-table" style="width: 100%; border-collapse: collapse; table-layout: fixed; background: ${HEX.surface}; border: 1px solid ${HEX.borderStrong}; font-size: 11.5px;">
          <tbody>
            <tr>
              <td style="width: 50%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: right; line-height: 1.5; box-sizing: border-box;"><strong style="color: ${HEX.header};">إجمالي المخالفات:</strong> <strong style="color: ${HEX.red};">${ltr(`(${totalCount})`)} مخالفات</strong></td>
              <td style="width: 50%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: right; line-height: 1.5; box-sizing: border-box;"><strong style="color: ${HEX.header};">جوال ولي الأمر:</strong> <span style="font-family: monospace; font-weight: 700;">${ltr(
                formatPhoneDisplay(record.phone)
              )}</span></td>
            </tr>
            <tr>
              <td colspan="2" style="width: 100%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: right; line-height: 1.5; box-sizing: border-box;"><strong style="color: ${HEX.header};">مبررات الإحالة للجنة:</strong> ${esc(
      reasonText
    )}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div style="border: 1px solid ${HEX.borderStrong}; border-radius: 10px; padding: 10px 12px; margin-bottom: 10px; font-size: 11.5px;">
        <div style="font-weight: 800; color: ${HEX.header}; margin-bottom: 4px;">أبرز الإجراءات التربوية والعلاجية المتخذة مسبقاً:</div>
        <ul style="margin: 0; padding-right: 18px; color: ${HEX.text};">${prevProcs}</ul>
      </div>

      <div style="border: 1px solid ${HEX.borderStrong}; border-radius: 10px; padding: 10px 12px; margin-bottom: 14px; font-size: 11.5px;">
        <div style="font-weight: 800; color: ${HEX.header}; margin-bottom: 8px;">توصيات وقرار لجنة التوجيه الطلابي بالمدرسة:</div>
        <div style="border-bottom: 1px dotted ${HEX.borderStrong}; height: 16px; margin-bottom: 8px;"></div>
        <div style="border-bottom: 1px dotted ${HEX.borderStrong}; height: 16px; margin-bottom: 8px;"></div>
        <div style="border-bottom: 1px dotted ${HEX.borderStrong}; height: 16px;"></div>
      </div>

      <table class="pdf-layout-table" style="width: 100%; border-collapse: collapse; table-layout: fixed; text-align: center; font-size: 11.5px; font-weight: 700;">
        <tbody>
          <tr>
            <td style="width: 33%; padding: 6px 10px; vertical-align: bottom;">
              <div style="color: ${HEX.header}; margin-bottom: 3px;">الموجه الطلابي</div>
              <div style="margin-bottom: 14px;">عبدالهادي بن محمد المحسن</div>
              <div style="border-bottom: 2px dotted #94a3b8; width: 100%; margin-top: 8px;"></div>
            </td>
            <td style="width: 33%; padding: 6px 10px; vertical-align: bottom;">
              <div style="color: ${HEX.header}; margin-bottom: 3px;">وكيل شؤون الطلاب</div>
              <div style="margin-bottom: 14px;">سلمان علي المشاري</div>
              <div style="border-bottom: 2px dotted #94a3b8; width: 100%; margin-top: 8px;"></div>
            </td>
            <td style="width: 34%; padding: 6px 10px; vertical-align: bottom;">
              <div style="color: ${HEX.header}; margin-bottom: 3px;">مدير المدرسة / رئيس اللجنة</div>
              <div style="margin-bottom: 14px;">&nbsp;</div>
              <div style="border-bottom: 2px dotted #94a3b8; width: 100%; margin-top: 8px;"></div>
            </td>
          </tr>
        </tbody>
      </table>
    `;
  }

  return `
    <div dir="rtl" lang="ar" style="background: ${HEX.bg}; color: ${HEX.text}; font-family: 'Tajawal', Tahoma, Arial, sans-serif; line-height: 1.5;">
      ${buildOfficialHeaderHtml(
        formTitleMap[formType],
        'وفق الدليل الإجرائي لقواعد السلوك والمواظبة',
        [
          { label: 'تاريخ الإصدار', value: todayStr },
          { label: 'تاريخ الرصد', value: record.date }
        ]
      )}

      <table class="pdf-data-table" style="width: 100%; border-collapse: collapse; table-layout: fixed; margin-bottom: 12px; font-size: 11.5px;">
        <tbody>
          <tr>
            <th style="width: 20%; border: 1px solid ${HEX.borderStrong}; background: ${HEX.tint}; color: ${HEX.header}; padding: 10px 14px; vertical-align: middle; text-align: right; font-weight: 800; line-height: 1.5; box-sizing: border-box;">اسم الطالب</th>
            <td style="width: 38%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: right; font-weight: 800; line-height: 1.5; box-sizing: border-box;">${esc(
              record.name
            )}</td>
            <th style="width: 18%; border: 1px solid ${HEX.borderStrong}; background: ${HEX.tint}; color: ${HEX.header}; padding: 10px 14px; vertical-align: middle; text-align: right; font-weight: 800; line-height: 1.5; box-sizing: border-box;">الصف</th>
            <td style="width: 24%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: right; font-weight: 700; line-height: 1.5; box-sizing: border-box;">${esc(
              record.cls
            )}</td>
          </tr>
          <tr>
            <th style="width: 20%; border: 1px solid ${HEX.borderStrong}; background: ${HEX.tint}; color: ${HEX.header}; padding: 10px 14px; vertical-align: middle; text-align: right; font-weight: 800; line-height: 1.5; box-sizing: border-box;">نوع المخالفة</th>
            <td style="width: 38%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: right; font-weight: 600; white-space: pre-line; line-height: 1.5; box-sizing: border-box;">${esc(
              record.problem
            )}</td>
            <th style="width: 18%; border: 1px solid ${HEX.borderStrong}; background: ${HEX.tintRedHeader}; color: ${HEX.red}; padding: 10px 14px; vertical-align: middle; text-align: right; font-weight: 800; line-height: 1.5; box-sizing: border-box;">الدرجة / التكرار</th>
            <td style="width: 24%; border: 1px solid ${HEX.borderStrong}; background: ${HEX.tintRed}; color: ${HEX.red}; padding: 10px 14px; vertical-align: middle; text-align: center; font-weight: 900; line-height: 1.5; box-sizing: border-box;">${esc(
              record.degree
            )} ${ltr(`(${record.count || 1})`)}</td>
          </tr>
          <tr>
            <th style="width: 20%; border: 1px solid ${HEX.borderStrong}; background: ${HEX.tint}; color: ${HEX.header}; padding: 10px 14px; vertical-align: middle; text-align: right; font-weight: 800; line-height: 1.5; box-sizing: border-box;">الإجراء المتخذ</th>
            <td colspan="3" style="width: 80%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: right; font-weight: 600; line-height: 1.5; box-sizing: border-box;">${esc(
              primaryProcedure
            )}</td>
          </tr>
        </tbody>
      </table>

      ${bodySection}
      ${buildOfficialFooterHtml()}
    </div>
  `;
}

/** 3. Cumulative Student Case Report HTML Builder (Single-Page A4 Fit) */
export function buildStudentCaseReportHtml(params: {
  name: string;
  cls: string;
  phone: string;
  chronologicalRecords: ArchiveRecord[];
}): string {
  const { name, cls, phone, chronologicalRecords } = params;
  const todayStr = new Date().toLocaleDateString('ar-SA');

  const rowsHtml =
    chronologicalRecords.length > 0
      ? `
      <table class="pdf-data-table" style="width: 100%; border-collapse: collapse; table-layout: fixed; margin-bottom: 14px; font-size: 11px;">
        <thead>
          <tr style="background: ${HEX.tint}; color: ${HEX.header};">
            <th style="width: 7%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: center; font-weight: 800; line-height: 1.5; box-sizing: border-box;">م</th>
            <th style="width: 14%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: center; font-weight: 800; line-height: 1.5; box-sizing: border-box;">التاريخ</th>
            <th style="width: 35%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: right; font-weight: 800; line-height: 1.5; box-sizing: border-box;">المشكلة السلوكية المرصودة</th>
            <th style="width: 14%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: center; font-weight: 800; line-height: 1.5; box-sizing: border-box;">الدرجة</th>
            <th style="width: 30%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: right; font-weight: 800; line-height: 1.5; box-sizing: border-box;">الإجراء النظامي المتخذ</th>
          </tr>
        </thead>
        <tbody>
          ${chronologicalRecords
            .map((rec, idx) => {
              const suggested = getSuggestedNextProcedure(
                rec.degree,
                idx + 1,
                rec.procedures
              );
              const procText =
                rec.procedures && rec.procedures.length > 0
                  ? rec.procedures.slice(0, 2).join(' — ')
                  : suggested.procedureText;
              return `
                <tr style="background: ${idx % 2 === 0 ? HEX.bg : HEX.surface};">
                  <td style="width: 7%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: center; font-weight: 800; line-height: 1.5; box-sizing: border-box;">${
                    idx + 1
                  }</td>
                  <td style="width: 14%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: center; font-family: monospace; line-height: 1.5; box-sizing: border-box;">${ltr(
                    rec.date
                  )}</td>
                  <td style="width: 35%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: right; white-space: pre-line; line-height: 1.5; box-sizing: border-box;">${esc(
                    rec.problem
                  )}</td>
                  <td style="width: 14%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: center; font-weight: 800; color: ${HEX.red}; line-height: 1.5; box-sizing: border-box;">${esc(
                    rec.degree
                  )}</td>
                  <td style="width: 30%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: right; line-height: 1.5; box-sizing: border-box;">${esc(
                    procText
                  )}</td>
                </tr>
              `;
            })
            .join('')}
        </tbody>
      </table>`
      : `
      <div style="border: 1px solid ${HEX.borderStrong}; border-radius: 10px; padding: 16px; text-align: center; font-size: 12.5px; font-weight: 800; color: ${HEX.accent}; margin-bottom: 14px;">
        لم تُسجل على الطالب المذكور أي مخالفات سلوكية في أرشيف المدرسة حتى تاريخه.
      </div>`;

  return `
    <div dir="rtl" lang="ar" style="background: ${HEX.bg}; color: ${HEX.text}; font-family: 'Tajawal', Tahoma, Arial, sans-serif; line-height: 1.5;">
      ${buildOfficialHeaderHtml(
        'تقرير حالة طالب (الملف السلوكي)',
        'وفق قواعد السلوك والمواظبة المعتمدة',
        [
          { label: 'تاريخ التقرير', value: todayStr },
          { label: 'عدد السجلات', value: `(${chronologicalRecords.length})` }
        ]
      )}

      <table class="pdf-data-table" style="width: 100%; border-collapse: collapse; table-layout: fixed; margin-bottom: 12px; font-size: 11.5px;">
        <tbody>
          <tr>
            <th style="width: 20%; border: 1px solid ${HEX.borderStrong}; background: ${HEX.tint}; color: ${HEX.header}; padding: 10px 14px; vertical-align: middle; text-align: right; font-weight: 800; line-height: 1.5; box-sizing: border-box;">اسم الطالب</th>
            <td style="width: 38%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: right; font-weight: 800; line-height: 1.5; box-sizing: border-box;">${esc(
              name
            )}</td>
            <th style="width: 18%; border: 1px solid ${HEX.borderStrong}; background: ${HEX.tint}; color: ${HEX.header}; padding: 10px 14px; vertical-align: middle; text-align: right; font-weight: 800; line-height: 1.5; box-sizing: border-box;">الصف</th>
            <td style="width: 24%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: right; font-weight: 700; line-height: 1.5; box-sizing: border-box;">${esc(
              cls
            )}</td>
          </tr>
          <tr>
            <th style="width: 20%; border: 1px solid ${HEX.borderStrong}; background: ${HEX.tint}; color: ${HEX.header}; padding: 10px 14px; vertical-align: middle; text-align: right; font-weight: 800; line-height: 1.5; box-sizing: border-box;">جوال ولي الأمر</th>
            <td style="width: 38%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: right; font-family: monospace; font-weight: 700; line-height: 1.5; box-sizing: border-box;">${ltr(
              formatPhoneDisplay(phone)
            )}</td>
            <th style="width: 18%; border: 1px solid ${HEX.borderStrong}; background: ${HEX.tintRedHeader}; color: ${HEX.red}; padding: 10px 14px; vertical-align: middle; text-align: right; font-weight: 800; line-height: 1.5; box-sizing: border-box;">إجمالي المخالفات</th>
            <td style="width: 24%; border: 1px solid ${HEX.borderStrong}; background: ${HEX.tintRed}; color: ${HEX.red}; padding: 10px 14px; vertical-align: middle; text-align: center; font-weight: 900; line-height: 1.5; box-sizing: border-box;">${ltr(
              chronologicalRecords.length
            )} مخالفة</td>
          </tr>
        </tbody>
      </table>

      <div style="font-size: 13px; font-weight: 800; color: ${HEX.header}; border-bottom: 1px dashed ${HEX.borderStrong}; padding-bottom: 4px; margin-bottom: 8px;">
        سجل المخالفات السلوكية والإجراءات التربوية المتخذة (مرتبة زمنياً):
      </div>

      ${rowsHtml}

      <div style="border: 1px solid ${HEX.borderStrong}; border-radius: 10px; padding: 10px 12px; margin-bottom: 14px; font-size: 11.5px;">
        <div style="font-weight: 800; color: ${HEX.header}; margin-bottom: 8px;">توصيات ومرئيات الموجه الطلابي:</div>
        <div style="border-bottom: 1px dotted ${HEX.borderStrong}; height: 15px; margin-bottom: 8px;"></div>
        <div style="border-bottom: 1px dotted ${HEX.borderStrong}; height: 15px;"></div>
      </div>

      <table class="pdf-layout-table" style="width: 100%; border-collapse: collapse; table-layout: fixed; text-align: center; font-size: 11.5px; font-weight: 700;">
        <tbody>
          <tr>
            <td style="width: 33%; padding: 6px 10px; vertical-align: bottom;">
              <div style="color: ${HEX.header}; margin-bottom: 3px;">الموجه الطلابي</div>
              <div style="margin-bottom: 14px;">عبدالهادي بن محمد المحسن</div>
              <div style="border-bottom: 2px dotted #94a3b8; width: 100%; margin-top: 8px;"></div>
            </td>
            <td style="width: 33%; padding: 6px 10px; vertical-align: bottom;">
              <div style="color: ${HEX.header}; margin-bottom: 3px;">وكيل شؤون الطلاب</div>
              <div style="margin-bottom: 14px;">سلمان علي المشاري</div>
              <div style="border-bottom: 2px dotted #94a3b8; width: 100%; margin-top: 8px;"></div>
            </td>
            <td style="width: 34%; padding: 6px 10px; vertical-align: bottom;">
              <div style="color: ${HEX.header}; margin-bottom: 3px;">مدير المدرسة</div>
              <div style="margin-bottom: 14px;">&nbsp;</div>
              <div style="border-bottom: 2px dotted #94a3b8; width: 100%; margin-top: 8px;"></div>
            </td>
          </tr>
        </tbody>
      </table>

      ${buildOfficialFooterHtml()}
    </div>
  `;
}

/** 4. Main Incident Report (NO Charts!) OR Semester Statistical Report (Simple HTML/CSS RTL Progress Bars!) */
export function buildMainReportHtml(params: {
  students: SelectedStudent[];
  degree: string;
  problem: string;
  procedures: string[];
  checkedProcs: boolean[];
  isSemesterSummaryOnly: boolean;
  analytics: {
    total: number;
    grades: Array<{ label: string; color: string; count: number; pct: number }>;
    degrees: Array<{ key: string; label: string; color: string; count: number; pct: number }>;
    topViolations: Array<{ title: string; count: number; pct: number }>;
    maxTopCount: number;
  };
}): string {
  const {
    students,
    degree,
    problem,
    procedures,
    checkedProcs,
    isSemesterSummaryOnly,
    analytics
  } = params;

  const todayStr = new Date().toLocaleDateString('ar-SA');
  const distinctClasses = Array.from(new Set(students.map((s) => s.cls))).join(
    ' ، '
  );

  // Semester Statistical Report ONLY (Pure HTML/CSS RTL progress bars — NO complex SVG, NO flipped parentheses!)
  if (isSemesterSummaryOnly) {
    const gradesHtml = analytics.grades
      .map(
        (g) => `
        <div style="margin-bottom: 10px; font-size: 11.5px;">
          <table class="pdf-mini-table" style="width: 100%; border-collapse: collapse; table-layout: fixed; margin-bottom: 4px;">
            <tbody>
              <tr>
                <td style="text-align: right; font-weight: 800; color: ${HEX.text};">${esc(
                  g.label
                )}</td>
                <td style="text-align: left; font-weight: 700; color: ${HEX.textMuted};">
                  ${ltr(g.count)} مخالفة ${ltr(`(${g.pct}%)`)}
                </td>
              </tr>
            </tbody>
          </table>
          <div dir="rtl" style="width: 100%; height: 10px; background-color: ${HEX.border}; border-radius: 999px; overflow: hidden;">
            <div style="width: ${g.count > 0 ? Math.max(4, g.pct) : 0}%; height: 100%; background-color: ${
              g.color
            }; border-radius: 999px;"></div>
          </div>
        </div>`
      )
      .join('');

    const degreesHtml = analytics.degrees
      .map(
        (d) => `
        <div style="margin-bottom: 7px; font-size: 11px;">
          <table class="pdf-mini-table" style="width: 100%; border-collapse: collapse; table-layout: fixed; margin-bottom: 3px;">
            <tbody>
              <tr>
                <td style="text-align: right; font-weight: 700; color: ${HEX.text};">الدرجة ${esc(
                  d.label
                )}</td>
                <td style="text-align: left; font-weight: 800; color: ${d.color};">
                  ${ltr(d.count)} ${ltr(`(${d.pct}%)`)}
                </td>
              </tr>
            </tbody>
          </table>
          <div dir="rtl" style="width: 100%; height: 8px; background-color: ${HEX.border}; border-radius: 999px; overflow: hidden;">
            <div style="width: ${d.count > 0 ? Math.max(4, d.pct) : 0}%; height: 100%; background-color: ${
              d.color
            }; border-radius: 999px;"></div>
          </div>
        </div>`
      )
      .join('');

    const topViolationsHtml =
      analytics.topViolations.length > 0
        ? analytics.topViolations
            .map((v, idx) => {
              const widthPct = Math.max(
                6,
                Math.round((v.count / Math.max(1, analytics.maxTopCount)) * 100)
              );
              const barColor = idx === 0 ? HEX.header : HEX.blue;
              return `
                <div style="margin-bottom: 10px; font-size: 11.5px;">
                  <table class="pdf-mini-table" style="width: 100%; border-collapse: collapse; table-layout: fixed; margin-bottom: 4px;">
                    <tbody>
                      <tr>
                        <td style="text-align: right; font-weight: 700; color: ${HEX.text};">${ltr(
                `${idx + 1}.`
              )} ${esc(v.title)}</td>
                        <td style="text-align: left; font-weight: 800; color: ${barColor}; white-space: nowrap; padding-right: 8px;">
                          ${ltr(v.count)} مرة ${ltr(`(${v.pct}%)`)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                  <div dir="rtl" style="width: 100%; height: 9px; background-color: ${HEX.border}; border-radius: 999px; overflow: hidden;">
                    <div style="width: ${widthPct}%; height: 100%; background-color: ${barColor}; border-radius: 999px;"></div>
                  </div>
                </div>`;
            })
            .join('')
        : `<div style="padding: 20px 0; text-align: center; color: ${HEX.textLight}; font-size: 12px;">لا توجد مخالفات مسجلة في الأرشيف بعد.</div>`;

    return `
      <div dir="rtl" lang="ar" style="background: ${HEX.bg}; color: ${HEX.text}; font-family: 'Tajawal', Tahoma, Arial, sans-serif; line-height: 1.5;">
        ${buildOfficialHeaderHtml(
          'التقرير الإحصائي الفصلي للمشكلات السلوكية',
          'مرفوع لمدير المدرسة وفق قواعد السلوك والمواظبة المعتمدة',
          [
            { label: 'التاريخ', value: todayStr },
            { label: 'إجمالي المرصود', value: `(${analytics.total})` }
          ]
        )}

        <table class="pdf-layout-table" style="width: 100%; border-collapse: separate; border-spacing: 8px 0; table-layout: fixed; margin-bottom: 12px;">
          <tbody>
            <tr>
              <td class="pdf-card-cell" style="width: 50%; vertical-align: top; background: ${HEX.surface}; border: 1px solid ${HEX.borderStrong}; border-radius: 10px; padding: 12px;">
                <div style="font-size: 13px; font-weight: 900; color: ${HEX.header}; margin-bottom: 10px; border-bottom: 1px solid ${HEX.border}; padding-bottom: 5px;">
                  أ) توزيع المخالفات حسب الصفوف الدراسية
                </div>
                ${gradesHtml}
              </td>
              <td class="pdf-card-cell" style="width: 50%; vertical-align: top; background: ${HEX.surface}; border: 1px solid ${HEX.borderStrong}; border-radius: 10px; padding: 12px;">
                <div style="font-size: 13px; font-weight: 900; color: ${HEX.header}; margin-bottom: 10px; border-bottom: 1px solid ${HEX.border}; padding-bottom: 5px;">
                  ب) توزيع المخالفات حسب الدرجة
                </div>
                ${degreesHtml}
              </td>
            </tr>
          </tbody>
        </table>

        <div style="background: ${HEX.surface}; border: 1px solid ${HEX.borderStrong}; border-radius: 10px; padding: 12px 14px; margin-bottom: 18px;">
          <div style="font-size: 13px; font-weight: 900; color: ${HEX.header}; margin-bottom: 10px; border-bottom: 1px solid ${HEX.border}; padding-bottom: 5px;">
            ج) أكثر 5 مخالفات سلوكية تكراراً بالمدرسة
          </div>
          ${topViolationsHtml}
        </div>

        <table class="pdf-layout-table" style="width: 100%; border-collapse: collapse; table-layout: fixed; text-align: center; margin-top: 18px; font-size: 11.5px; font-weight: 700;">
          <tbody>
            <tr>
              <td style="width: 33%; padding: 6px 10px; vertical-align: bottom;">
                <div style="color: ${HEX.header}; margin-bottom: 3px;">الموجه الطلابي</div>
                <div style="margin-bottom: 14px;">عبدالهادي بن محمد المحسن</div>
                <div style="border-bottom: 2px dotted #94a3b8; width: 100%; margin-top: 8px;"></div>
              </td>
              <td style="width: 33%; padding: 6px 10px; vertical-align: bottom;">
                <div style="color: ${HEX.header}; margin-bottom: 3px;">وكيل شؤون الطلاب</div>
                <div style="margin-bottom: 14px;">سلمان علي المشاري</div>
                <div style="border-bottom: 2px dotted #94a3b8; width: 100%; margin-top: 8px;"></div>
              </td>
              <td style="width: 34%; padding: 6px 10px; vertical-align: bottom;">
                <div style="color: ${HEX.header}; margin-bottom: 3px;">يُعتمد / مدير المدرسة</div>
                <div style="margin-bottom: 14px;">&nbsp;</div>
                <div style="border-bottom: 2px dotted #94a3b8; width: 100%; margin-top: 8px;"></div>
              </td>
            </tr>
          </tbody>
        </table>

        ${buildOfficialFooterHtml()}
      </div>
    `;
  }

  // Individual / Group Incident Report (Strictly NO Semester Charts, Single-Page A4 Fit!)
  return `
    <div dir="rtl" lang="ar" style="background: ${HEX.bg}; color: ${HEX.text}; font-family: 'Tajawal', Tahoma, Arial, sans-serif; line-height: 1.5;">
      ${buildOfficialHeaderHtml(
        'تقرير معالجة مشكلة سلوكية',
        'وفق قواعد السلوك والمواظبة المعتمدة',
        [
          { label: 'تاريخ التقرير', value: todayStr },
          { label: 'عدد الطلاب', value: `(${students.length})` }
        ]
      )}

      <table class="pdf-data-table" style="width: 100%; border-collapse: collapse; table-layout: fixed; margin-bottom: 12px; font-size: 11.5px;">
        <tbody>
          <tr>
            <th style="width: 22%; border: 1px solid ${HEX.borderStrong}; background: ${HEX.tint}; color: ${HEX.header}; padding: 10px 14px; vertical-align: middle; text-align: right; font-weight: 800; line-height: 1.5; box-sizing: border-box;">بيانات الطلاب</th>
            <td style="width: 78%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: right; line-height: 1.5; box-sizing: border-box;">
              ${students
                .map(
                  (s) => `
                  <table class="pdf-layout-table" style="width: 100%; border-collapse: collapse; table-layout: fixed; background: ${HEX.surface}; border: 1px solid ${HEX.border}; margin-bottom: 4px;">
                    <tbody>
                      <tr>
                        <td style="width: 70%; padding: 6px 10px; vertical-align: middle; text-align: right; font-weight: 800; color: ${HEX.text}; line-height: 1.5; box-sizing: border-box;">${esc(
                    s.name
                  )} <span style="background: ${HEX.tint}; color: ${HEX.header}; padding: 1px 6px; border-radius: 4px; font-size: 10.5px; margin-right: 4px;">${esc(
                    s.cls
                  )}</span></td>
                        <td style="width: 30%; padding: 6px 10px; vertical-align: middle; text-align: left; font-family: monospace; font-weight: 700; color: ${HEX.textMuted}; white-space: nowrap; line-height: 1.5; box-sizing: border-box;">${ltr(
                    formatPhoneDisplay(s.phone)
                  )}</td>
                      </tr>
                    </tbody>
                  </table>`
                )
                .join('')}
            </td>
          </tr>
          <tr>
            <th style="width: 22%; border: 1px solid ${HEX.borderStrong}; background: ${HEX.tint}; color: ${HEX.header}; padding: 10px 14px; vertical-align: middle; text-align: right; font-weight: 800; line-height: 1.5; box-sizing: border-box;">الصف الدراسي</th>
            <td style="width: 78%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: right; font-weight: 700; line-height: 1.5; box-sizing: border-box;">${esc(
              distinctClasses
            )}</td>
          </tr>
          <tr>
            <th style="width: 22%; border: 1px solid ${HEX.borderStrong}; background: ${HEX.tint}; color: ${HEX.header}; padding: 10px 14px; vertical-align: middle; text-align: right; font-weight: 800; line-height: 1.5; box-sizing: border-box;">وصف المشكلة</th>
            <td style="width: 78%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: right; white-space: pre-line; font-weight: 600; line-height: 1.5; box-sizing: border-box;">${esc(
              problem
            )}</td>
          </tr>
          <tr>
            <th style="width: 22%; border: 1px solid ${HEX.borderStrong}; background: ${HEX.tintRedHeader}; color: ${HEX.red}; padding: 10px 14px; vertical-align: middle; text-align: right; font-weight: 800; line-height: 1.5; box-sizing: border-box;">درجة المخالفة</th>
            <td style="width: 78%; border: 1px solid ${HEX.borderStrong}; background: ${HEX.tintRed}; color: ${HEX.red}; padding: 10px 14px; vertical-align: middle; text-align: right; font-weight: 900; line-height: 1.5; box-sizing: border-box;">${esc(
              degree
            )}</td>
          </tr>
        </tbody>
      </table>

      <div style="font-size: 13px; font-weight: 800; color: ${HEX.header}; border-bottom: 1px dashed ${HEX.borderStrong}; padding-bottom: 4px; margin-bottom: 8px;">
        الإجراءات التربوية والعلاجية المحددة:
      </div>

      <table class="pdf-data-table" style="width: 100%; border-collapse: collapse; table-layout: fixed; margin-bottom: 16px; font-size: 11.5px;">
        <thead>
          <tr style="background: ${HEX.surface}; color: ${HEX.header};">
            <th style="width: 10%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: center; font-weight: 800; line-height: 1.5; box-sizing: border-box;">المنفذ</th>
            <th style="width: 15%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: center; font-weight: 800; line-height: 1.5; box-sizing: border-box;">الإجراء</th>
            <th style="width: 75%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: right; font-weight: 800; line-height: 1.5; box-sizing: border-box;">وصف الإجراء التفصيلي</th>
          </tr>
        </thead>
        <tbody>
          ${procedures
            .map((proc, idx) => {
              const checked = checkedProcs[idx];
              return `
                <tr style="background: ${checked ? HEX.tintGreen : HEX.bg};">
                  <td style="width: 10%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: center; font-weight: 800; color: ${
                checked ? HEX.header : '#94a3b8'
              }; font-size: 13px; line-height: 1.5; box-sizing: border-box;">${
                checked ? '☑' : '☐'
              }</td>
                  <td style="width: 15%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: center; font-weight: 700; color: ${HEX.header}; line-height: 1.5; box-sizing: border-box;">الإجراء ${
                idx + 1
              }</td>
                  <td style="width: 75%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: right; font-weight: ${
                checked ? '700' : '500'
              }; line-height: 1.5; box-sizing: border-box;">${esc(proc)}</td>
                </tr>
              `;
            })
            .join('')}
        </tbody>
      </table>

      <table class="pdf-layout-table" style="width: 100%; border-collapse: collapse; table-layout: fixed; text-align: center; margin-top: 16px; font-size: 11.5px; font-weight: 700;">
        <tbody>
          <tr>
            <td style="width: 33%; padding: 6px 10px; vertical-align: bottom;">
              <div style="color: ${HEX.header}; margin-bottom: 18px;">توقيع الطلاب المعنيين</div>
              <div style="border-bottom: 2px dotted #94a3b8; width: 100%; margin-top: 8px;"></div>
            </td>
            <td style="width: 33%; padding: 6px 10px; vertical-align: bottom;">
              <div style="color: ${HEX.header}; margin-bottom: 18px;">توقيع وكيل المدرسة</div>
              <div style="border-bottom: 2px dotted #94a3b8; width: 100%; margin-top: 8px;"></div>
            </td>
            <td style="width: 34%; padding: 6px 10px; vertical-align: bottom;">
              <div style="color: ${HEX.header}; margin-bottom: 18px;">توقيع مدير المدرسة</div>
              <div style="border-bottom: 2px dotted #94a3b8; width: 100%; margin-top: 8px;"></div>
            </td>
          </tr>
        </tbody>
      </table>

      ${buildOfficialFooterHtml()}
    </div>
  `;
}

export interface StudentStatPrintRow {
  rank: number;
  name: string;
  cls: string;
  totalViolations: number;
  degreeBreakdownText: string;
  lastDate: string;
}

/** 5. Cumulative Student Violations Statistics Roster HTML Builder (A4 RTL) */
export function buildStudentStatsReportHtml(params: {
  rows: StudentStatPrintRow[];
  gradeLabel: string;
  includeCleanRecords: boolean;
  totalViolationsCount: number;
}): string {
  const { rows, gradeLabel, includeCleanRecords, totalViolationsCount } =
    params;
  const todayStr = new Date().toLocaleDateString('ar-SA');

  const tableRowsHtml =
    rows.length > 0
      ? rows
          .map((r, idx) => {
            const countColor =
              r.totalViolations >= 2
                ? HEX.red
                : r.totalViolations === 1
                ? '#b45309'
                : HEX.green;
            const countBg =
              r.totalViolations >= 2
                ? HEX.tintRed
                : r.totalViolations === 1
                ? '#fffbeb'
                : HEX.tintGreen;
            return `
              <tr style="background: ${idx % 2 === 0 ? HEX.bg : HEX.surface};">
                <td style="width: 7%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: center; font-weight: 800; line-height: 1.5; box-sizing: border-box;">${ltr(
                  r.rank
                )}</td>
                <td style="width: 28%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: right; font-weight: 800; color: ${HEX.text}; line-height: 1.5; box-sizing: border-box;">${esc(
                  r.name
                )}</td>
                <td style="width: 17%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: center; font-weight: 700; color: ${HEX.textMuted}; line-height: 1.5; box-sizing: border-box;">${esc(
                  r.cls
                )}</td>
                <td style="width: 12%; border: 1px solid ${HEX.borderStrong}; background: ${countBg}; color: ${countColor}; padding: 10px 14px; vertical-align: middle; text-align: center; font-weight: 900; line-height: 1.5; box-sizing: border-box;">${ltr(
                  r.totalViolations
                )}</td>
                <td style="width: 22%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: right; font-weight: 600; color: ${HEX.text}; line-height: 1.5; box-sizing: border-box;">${esc(
                  r.degreeBreakdownText
                )}</td>
                <td style="width: 14%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: center; font-family: monospace; font-weight: 700; color: ${HEX.textMuted}; line-height: 1.5; box-sizing: border-box;">${ltr(
                  r.lastDate || '—'
                )}</td>
              </tr>
            `;
          })
          .join('')
      : `
        <tr>
          <td colspan="6" style="border: 1px solid ${HEX.borderStrong}; padding: 18px 14px; text-align: center; color: ${HEX.textLight}; font-weight: 700;">
            لا توجد بيانات طلاب مطابقة للتصفية المحددة.
          </td>
        </tr>
      `;

  return `
    <div dir="rtl" lang="ar" style="background: ${HEX.bg}; color: ${HEX.text}; font-family: 'Tajawal', Tahoma, Arial, sans-serif; line-height: 1.5;">
      ${buildOfficialHeaderHtml(
        'كشف الإحصائية التراكمية لمخالفات الطلاب',
        `${gradeLabel} — ${
          includeCleanRecords
            ? 'جميع الطلاب شاملة السجل النظيف'
            : 'الطلاب المرصود ضدهم مخالفات'
        }`,
        [
          { label: 'التاريخ', value: todayStr },
          { label: 'عدد الطلاب', value: `(${rows.length})` },
          { label: 'إجمالي المخالفات', value: `(${totalViolationsCount})` }
        ]
      )}

      <table class="pdf-data-table" style="width: 100%; border-collapse: collapse; table-layout: fixed; margin-bottom: 16px; font-size: 11px;">
        <thead>
          <tr style="background: ${HEX.tint}; color: ${HEX.header};">
            <th style="width: 7%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: center; font-weight: 800; line-height: 1.5; box-sizing: border-box;">م</th>
            <th style="width: 28%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: right; font-weight: 800; line-height: 1.5; box-sizing: border-box;">اسم الطالب</th>
            <th style="width: 17%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: center; font-weight: 800; line-height: 1.5; box-sizing: border-box;">الصف</th>
            <th style="width: 12%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: center; font-weight: 800; line-height: 1.5; box-sizing: border-box;">المخالفات</th>
            <th style="width: 22%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: right; font-weight: 800; line-height: 1.5; box-sizing: border-box;">تفصيل الدرجات</th>
            <th style="width: 14%; border: 1px solid ${HEX.borderStrong}; padding: 10px 14px; vertical-align: middle; text-align: center; font-weight: 800; line-height: 1.5; box-sizing: border-box;">آخر مخالفة</th>
          </tr>
        </thead>
        <tbody>
          ${tableRowsHtml}
        </tbody>
      </table>

      <table class="pdf-layout-table" style="width: 100%; border-collapse: collapse; table-layout: fixed; text-align: center; margin-top: 14px; font-size: 11.5px; font-weight: 700;">
        <tbody>
          <tr>
            <td style="width: 33%; padding: 6px 10px; vertical-align: bottom;">
              <div style="color: ${HEX.header}; margin-bottom: 3px;">الموجه الطلابي</div>
              <div style="margin-bottom: 14px;">عبدالهادي بن محمد المحسن</div>
              <div style="border-bottom: 2px dotted #94a3b8; width: 100%; margin-top: 8px;"></div>
            </td>
            <td style="width: 33%; padding: 6px 10px; vertical-align: bottom;">
              <div style="color: ${HEX.header}; margin-bottom: 3px;">وكيل شؤون الطلاب</div>
              <div style="margin-bottom: 14px;">سلمان علي المشاري</div>
              <div style="border-bottom: 2px dotted #94a3b8; width: 100%; margin-top: 8px;"></div>
            </td>
            <td style="width: 34%; padding: 6px 10px; vertical-align: bottom;">
              <div style="color: ${HEX.header}; margin-bottom: 3px;">يُعتمد / مدير المدرسة</div>
              <div style="margin-bottom: 14px;">&nbsp;</div>
              <div style="border-bottom: 2px dotted #94a3b8; width: 100%; margin-top: 8px;"></div>
            </td>
          </tr>
        </tbody>
      </table>

      ${buildOfficialFooterHtml()}
    </div>
  `;
}
