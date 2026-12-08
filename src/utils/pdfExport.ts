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
 * Works reliably on iOS Safari, Android Chrome, and Desktop browsers.
 */
export function printHtmlDocument(innerHtml: string): void {
  const existing = document.getElementById('print-area');
  if (existing) existing.remove();

  const printArea = document.createElement('div');
  printArea.id = 'print-area';
  printArea.setAttribute('dir', 'rtl');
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
    // Safety fallback cleanup for browsers that don't always fire afterprint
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
  iconBadge.style.width = '54px';
  iconBadge.style.height = '54px';
  iconBadge.style.margin = '0 auto 12px';
  iconBadge.style.borderRadius = '16px';
  iconBadge.style.backgroundColor = '#f0fbfc';
  iconBadge.style.color = '#008c95';
  iconBadge.style.display = 'flex';
  iconBadge.style.alignItems = 'center';
  iconBadge.style.justifyContent = 'center';
  iconBadge.style.fontSize = '26px';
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

  // Primary Button A: Share via WhatsApp Now (0ms synchronous navigator.share)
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

  // Secondary Button B: Open File in Browser Viewer (or Print)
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
 * Generates an A4 RTL PDF from a clean, Tailwind-free pure-HEX HTML string.
 * Removes all Tailwind stylesheets in onclone and strips any oklch() values from
 * inline styles & computed styles so html2canvas NEVER throws an oklch error.
 */
export async function generatePdfFromCleanHtml(options: {
  html: string;
  fileName: string;
  title: string;
}): Promise<void> {
  const { html, fileName, title } = options;
  const safeFileName = fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`;

  if (document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // continue
    }
  }

  // Clean white loading veil covering viewport while capture container paints behind it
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
    <div style="width: 44px; height: 44px; border: 4px solid #e2e8f0; border-top-color: #008c95; border-radius: 50%; animation: spin 0.8s linear infinite;"></div>
    <div style="font-size: 16px; font-weight: 800; color: #008c95;">جاري تجهيز ملف PDF...</div>
    <div style="font-size: 12px; color: #64748b; font-weight: 600;">يرجى الانتظار لحظة</div>
  `;

  // Isolated Tailwind-free visible capture stage at (0, 0) behind the white veil
  const stage = document.createElement('div');
  stage.id = 'pdf-clean-capture-stage';
  stage.setAttribute('dir', 'rtl');
  stage.style.position = 'absolute';
  stage.style.top = '0';
  stage.style.left = '0';
  stage.style.width = '794px';
  stage.style.backgroundColor = '#ffffff';
  stage.style.color = '#0f172a';
  stage.style.padding = '26px 30px';
  stage.style.boxSizing = 'border-box';
  stage.style.fontFamily = "'Tajawal', Tahoma, Arial, sans-serif";
  stage.style.direction = 'rtl';
  stage.style.letterSpacing = '0px';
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

    const captureHeight = Math.max(stage.scrollHeight, stage.offsetHeight, 400);

    const canvas = await html2canvas(stage, {
      scale: 2,
      useCORS: true,
      backgroundColor: '#ffffff',
      logging: false,
      width: 794,
      height: captureHeight,
      windowWidth: 1024,
      scrollX: 0,
      scrollY: 0,
      onclone: (clonedDoc) => {
        // 1. Remove ALL Tailwind <style> & local <link rel="stylesheet"> so zero oklch() CSS exists
        clonedDoc
          .querySelectorAll('link[rel="stylesheet"]')
          .forEach((linkEl) => {
            const href = linkEl.getAttribute('href') || '';
            if (!href.includes('fonts.googleapis.com')) {
              linkEl.remove();
            }
          });
        clonedDoc.querySelectorAll('style').forEach((s) => s.remove());

        // 2. Remove the loading veil & app root in cloned DOM so ONLY the clean stage exists
        const clonedVeil = clonedDoc.getElementById('pdf-capture-veil');
        if (clonedVeil) clonedVeil.remove();
        const clonedRoot = clonedDoc.getElementById('root');
        if (clonedRoot) clonedRoot.remove();

        // 3. Inject minimal 100% HEX-only baseline CSS
        const safeCss = clonedDoc.createElement('style');
        safeCss.textContent = `
          *, *::before, *::after {
            box-sizing: border-box;
            font-family: 'Tajawal', Tahoma, Arial, sans-serif;
            letter-spacing: 0px !important;
          }
          html, body {
            margin: 0;
            padding: 0;
            background: #ffffff !important;
            color: #0f172a !important;
            direction: rtl;
          }
        `;
        clonedDoc.head.appendChild(safeCss);

        // 4. Extra safety sweep: inspect all cloned elements & scrub any oklch/oklab color in style or computedStyle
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
    const marginMm = 8;
    const contentWidthMm = pageWidthMm - marginMm * 2;
    const pageContentHeightMm = pageHeightMm - marginMm * 2;
    const totalImgHeightMm = (canvas.height * contentWidthMm) / canvas.width;

    if (totalImgHeightMm <= pageContentHeightMm + 1) {
      const imgData = canvas.toDataURL('image/jpeg', 0.95);
      pdf.addImage(
        imgData,
        'JPEG',
        marginMm,
        marginMm,
        contentWidthMm,
        totalImgHeightMm
      );
    } else {
      const pxPerMm = canvas.width / contentWidthMm;
      const sliceHeightPx = Math.floor(pageContentHeightMm * pxPerMm);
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
          contentWidthMm,
          sliceHeightMm
        );

        offsetY += currentSlicePx;
        pageIndex += 1;
      }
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
 * PURE HEX HTML DOCUMENT BUILDERS (Zero Tailwind classes, 100% A4 RTL Tajawal)
 * ============================================================================ */

function buildOfficialHeaderHtml(
  docTitle: string,
  subTitle: string,
  leftLines: string[]
): string {
  return `
    <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid ${HEX.header}; padding-bottom: 14px; margin-bottom: 18px; gap: 12px;">
      <div style="text-align: right; font-weight: 700; font-size: 12.5px; color: ${HEX.text}; line-height: 1.65;">
        <div>المملكة العربية السعودية — وزارة التعليم</div>
        <div style="color: ${HEX.header}; font-weight: 800;">الإدارة العامة للتعليم بمحافظة الأحساء</div>
        <div>مدرسة الجشة المتوسطة — التوجيه الطلابي</div>
      </div>
      <div style="text-align: center;">
        <div style="background: ${HEX.tint}; border: 1.5px solid ${HEX.header}; color: ${HEX.header}; padding: 6px 16px; border-radius: 10px; font-weight: 900; font-size: 16px; display: inline-block;">
          ${esc(docTitle)}
        </div>
        <div style="font-size: 11px; color: ${HEX.textLight}; font-weight: 600; margin-top: 4px;">
          ${esc(subTitle)}
        </div>
      </div>
      <div style="text-align: left; font-size: 11.5px; font-weight: 700; color: ${HEX.textMuted}; line-height: 1.7;">
        ${leftLines.map((line) => `<div>${esc(line)}</div>`).join('')}
      </div>
    </div>
  `;
}

function buildOfficialFooterHtml(): string {
  return `
    <div style="margin-top: 26px; padding-top: 10px; border-top: 1px solid ${HEX.borderStrong}; text-align: center; font-size: 11.5px; font-weight: 700; color: ${HEX.textMuted};">
      الإدارة العامة للتعليم بمحافظة الأحساء — مدرسة الجشة المتوسطة — إعداد الموجه الطلابي: عبدالهادي المحسن
    </div>
  `;
}

/** 1. Individual Archive Violation Report HTML (used by ArchiveTable row PDF button) */
export function buildArchiveRecordHtml(
  record: ArchiveRecord,
  resolvedPhone?: string
): string {
  const phoneDisplay = esc(
    formatPhoneDisplay(resolvedPhone || record.phone || '')
  );
  const procs =
    record.procedures && record.procedures.length > 0
      ? record.procedures
      : ['توجيه الطالب تربوياً وتوثيق الحالة وفق قواعد السلوك والمواظبة.'];

  const procsRowsHtml = procs
    .map(
      (p, idx) => `
      <tr style="background-color: ${idx % 2 === 0 ? HEX.tintGreen : HEX.bg};">
        <td style="border: 1px solid ${HEX.borderStrong}; padding: 8px; text-align: center; font-weight: 800; color: ${HEX.header}; width: 54px;">☑</td>
        <td style="border: 1px solid ${HEX.borderStrong}; padding: 8px; text-align: center; font-weight: 700; color: ${HEX.header}; width: 92px;">الإجراء ${
          idx + 1
        }</td>
        <td style="border: 1px solid ${HEX.borderStrong}; padding: 8px 12px; text-align: right; color: ${HEX.text};">${esc(
          p
        )}</td>
      </tr>`
    )
    .join('');

  return `
    <div dir="rtl" style="background: ${HEX.bg}; color: ${HEX.text}; font-family: 'Tajawal', Tahoma, Arial, sans-serif; line-height: 1.65;">
      ${buildOfficialHeaderHtml(
        'تقرير مخالفة سلوكية فردي',
        'وفق قواعد السلوك والمواظبة المعتمدة',
        [`تاريخ المخالفة: ${record.date}`, `رقم التكرار: (${record.count || 1})`]
      )}

      <table style="width: 100%; border-collapse: collapse; margin-bottom: 18px; font-size: 13px;">
        <tbody>
          <tr>
            <th style="border: 1px solid ${HEX.borderStrong}; background: ${HEX.tint}; color: ${HEX.header}; padding: 10px 12px; text-align: right; width: 22%; font-weight: 800;">اسم الطالب</th>
            <td style="border: 1px solid ${HEX.borderStrong}; padding: 10px 12px; font-weight: 800; color: ${HEX.text}; width: 38%;">${esc(
              record.name
            )}</td>
            <th style="border: 1px solid ${HEX.borderStrong}; background: ${HEX.tint}; color: ${HEX.header}; padding: 10px 12px; text-align: right; width: 18%; font-weight: 800;">الصف الدراسي</th>
            <td style="border: 1px solid ${HEX.borderStrong}; padding: 10px 12px; font-weight: 700; color: ${HEX.text}; width: 22%;">${esc(
              record.cls
            )}</td>
          </tr>
          <tr>
            <th style="border: 1px solid ${HEX.borderStrong}; background: ${HEX.tint}; color: ${HEX.header}; padding: 10px 12px; text-align: right; font-weight: 800;">جوال ولي الأمر</th>
            <td style="border: 1px solid ${HEX.borderStrong}; padding: 10px 12px; font-family: monospace; font-weight: 700; direction: ltr; text-align: right;">${phoneDisplay}</td>
            <th style="border: 1px solid ${HEX.borderStrong}; background: ${HEX.tintRedHeader}; color: ${HEX.red}; padding: 10px 12px; text-align: right; font-weight: 800;">درجة المخالفة</th>
            <td style="border: 1px solid ${HEX.borderStrong}; background: ${HEX.tintRed}; color: ${HEX.red}; padding: 10px 12px; font-weight: 900;">${esc(
              record.degree
            )}</td>
          </tr>
          <tr>
            <th style="border: 1px solid ${HEX.borderStrong}; background: ${HEX.tint}; color: ${HEX.header}; padding: 10px 12px; text-align: right; font-weight: 800;">المشكلة السلوكية</th>
            <td colspan="3" style="border: 1px solid ${HEX.borderStrong}; padding: 10px 12px; white-space: pre-line; color: ${HEX.text}; font-weight: 600;">${esc(
              record.problem
            )}</td>
          </tr>
        </tbody>
      </table>

      <div style="font-size: 13px; font-weight: 800; color: ${HEX.header}; border-bottom: 1px dashed ${HEX.borderStrong}; padding-bottom: 6px; margin-bottom: 10px;">
        الإجراءات التربوية والنظامية المعتمدة حيال المشكلة:
      </div>

      <table style="width: 100%; border-collapse: collapse; margin-bottom: 26px; font-size: 12.5px;">
        <thead>
          <tr style="background: ${HEX.surface}; color: ${HEX.header};">
            <th style="border: 1px solid ${HEX.borderStrong}; padding: 8px; text-align: center;">الحالة</th>
            <th style="border: 1px solid ${HEX.borderStrong}; padding: 8px; text-align: center;">الإجراء</th>
            <th style="border: 1px solid ${HEX.borderStrong}; padding: 8px 12px; text-align: right;">وصف الإجراء التفصيلي</th>
          </tr>
        </thead>
        <tbody>${procsRowsHtml}</tbody>
      </table>

      <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; text-align: center; margin-top: 28px; font-size: 12.5px; font-weight: 700; color: ${HEX.text};">
        <div>
          <div style="color: ${HEX.header}; margin-bottom: 18px;">الموجه الطلابي</div>
          <div style="margin-bottom: 6px;">عبدالهادي بن محمد المحسن</div>
          <div style="color: #94a3b8; font-family: monospace;">......................</div>
        </div>
        <div>
          <div style="color: ${HEX.header}; margin-bottom: 18px;">وكيل شؤون الطلاب</div>
          <div style="margin-bottom: 6px;">سلمان علي المشاري</div>
          <div style="color: #94a3b8; font-family: monospace;">......................</div>
        </div>
        <div>
          <div style="color: ${HEX.header}; margin-bottom: 18px;">مدير المدرسة</div>
          <div style="margin-bottom: 6px;">&nbsp;</div>
          <div style="color: #94a3b8; font-family: monospace;">......................</div>
        </div>
      </div>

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

/** 2. Official Forms HTML Builder (Pledge / Summons / Referral) */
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
      <div style="border: 1px solid ${HEX.borderStrong}; border-radius: 12px; padding: 16px; background: ${HEX.surface}; margin-bottom: 16px; font-size: 13.5px; line-height: 2;">
        <div style="font-weight: 900; color: ${HEX.header}; margin-bottom: 8px; font-size: 14px;">نص الإقرار والتعهد الخطي:</div>
        <p style="margin: 0 0 8px; color: ${HEX.text}; text-align: justify;">
          نعم، أنا الطالب / <strong>${esc(record.name)}</strong> المقيّد بالصف (<strong>${esc(
      record.cls
    )}</strong>) بمدرسة الجشة المتوسطة، أُقرّ بأنني أُشعرتُ بالملاحظة السلوكية الصادرة مني بتاريخ (<strong>${esc(
      record.date
    )}</strong>) وهي: <strong>«${esc(cleanProblem)}»</strong> والمصنفة ضمن مخالفات (<strong style="color: ${
      HEX.red
    };">${esc(record.degree)}</strong>)، وقد اطلعتُ على الإجراء التربوي والنظامي المعتمد بشأنها.
        </p>
        <p style="margin: 0; color: ${HEX.text}; text-align: justify;">
          وعليه أتعهد خطياً أمام إدارة المدرسة ومكتب التوجيه الطلابي بعدم تكرار هذه المخالفة أو أي سلوك يتعارض مع قواعد السلوك والمواظبة المعتمدة، والالتزام التام بالانضباط المدرسي واحترام الأنظمة والتعليمات، وفي حال تكرار المخالفة أتحمل كافة الإجراءات النظامية المترتبة على ذلك. وعلى هذا جرى التوقيع.
        </p>
      </div>

      <div style="border: 1px solid ${HEX.borderStrong}; border-radius: 12px; padding: 14px; margin-bottom: 20px; font-size: 12.5px;">
        <div style="font-weight: 800; color: ${HEX.header}; margin-bottom: 6px;">ملاحظات وتوجيهات الموجه الطلابي:</div>
        <div style="color: ${HEX.textMuted}; margin-bottom: 14px;">تمت جلسة التوجيه الفردي مع الطالب وتبصيره بأثر السلوك الإيجابي وتوثيق الحالة في سجله السلوكي.</div>
        <div style="border-bottom: 1px dotted ${HEX.borderStrong}; height: 14px;"></div>
      </div>

      <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; text-align: center; font-size: 12px; font-weight: 700;">
        <div style="border: 1px solid ${HEX.border}; border-radius: 12px; padding: 12px;">
          <div style="color: ${HEX.header}; margin-bottom: 8px;">إقرار وتوقيع الطالب</div>
          <div style="color: ${HEX.text}; margin-bottom: 18px;">${esc(record.name)}</div>
          <div style="color: #94a3b8; font-family: monospace;">التوقيع: .................</div>
        </div>
        <div style="border: 1px solid ${HEX.border}; border-radius: 12px; padding: 12px;">
          <div style="color: ${HEX.header}; margin-bottom: 8px;">علم وتوقيع ولي الأمر</div>
          <div style="color: ${HEX.text}; direction: ltr; font-family: monospace; margin-bottom: 18px;">${esc(
      formatPhoneDisplay(record.phone)
    )}</div>
          <div style="color: #94a3b8; font-family: monospace;">التوقيع: .................</div>
        </div>
        <div style="border: 1px solid ${HEX.border}; border-radius: 12px; padding: 12px;">
          <div style="color: ${HEX.header}; margin-bottom: 8px;">الموجه الطلابي</div>
          <div style="color: ${HEX.text}; margin-bottom: 18px;">عبدالهادي بن محمد المحسن</div>
          <div style="color: #94a3b8; font-family: monospace;">التوقيع: .................</div>
        </div>
      </div>
    `;
  } else if (formType === 'summons') {
    bodySection = `
      <div style="border: 1px solid ${HEX.borderStrong}; border-radius: 12px; padding: 16px; margin-bottom: 18px; font-size: 13.5px; line-height: 2;">
        <div style="font-weight: 900; color: ${HEX.text}; margin-bottom: 6px;">المكرم ولي أمر الطالب / ${esc(
      record.name
    )} (${esc(record.cls)}) — وفقه الله</div>
        <div style="font-weight: 700; color: ${HEX.textMuted}; margin-bottom: 8px;">السلام عليكم ورحمة الله وبركاته،، وبعد:</div>
        <p style="margin: 0 0 8px; text-align: justify;">
          انطلاقاً من مبدأ الشراكة التربوية البناءة بين الأسرة والمدرسة، وحرصاً من مدرسة الجشة المتوسطة على متابعة أبنائها الطلاب سلوكياً وتربوياً، نُشعركم بأنه قد رُصدت على ابنكم الملاحظة السلوكية الموضحة بياناتها أعلاه (<strong>${esc(
            cleanProblem
          )}</strong> — <strong>${esc(record.degree)}</strong>) بتاريخ <strong>${esc(
      record.date
    )}</strong>.
        </p>
        <p style="margin: 0 0 12px; text-align: justify;">
          ونظراً لأهمية التكامل بين البيت والمدرسة لمعالجة الموقف تربوياً ودعم انضباط الطالب، نأمل من سعادتكم التكرم بحضوركم لمكتب التوجيه الطلابي بالمدرسة في الموعد المحدد أدناه:
        </p>
        <div style="background: ${HEX.tint}; border: 1px solid ${HEX.header}; border-radius: 10px; padding: 10px 14px; display: flex; justify-content: space-around; font-weight: 800; color: ${HEX.header}; font-size: 12.5px; margin-bottom: 12px;">
          <span>اليوم: ${esc(meetingDay || '................')}</span>
          <span>الموافق: ${esc(meetingDate || '.... / .... / 144هـ')}</span>
          <span>الساعة: ${esc(meetingTime || '09:00 صباحاً')}</span>
        </div>
        <div style="text-align: center; font-weight: 700; color: ${HEX.textMuted};">
          شاكرين ومقدرين كريم اهتمامكم وتعاونكم الدائم لما فيه مصلحة ابنكم ومستقبله الدراسي.
        </div>
      </div>

      <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 24px; text-align: center; font-size: 12.5px; font-weight: 700; margin-bottom: 22px;">
        <div>
          <div style="color: ${HEX.header}; margin-bottom: 4px;">الموجه الطلابي</div>
          <div style="margin-bottom: 18px;">عبدالهادي بن محمد المحسن</div>
          <div style="color: #94a3b8; font-family: monospace;">التوقيع: ......................</div>
        </div>
        <div>
          <div style="color: ${HEX.header}; margin-bottom: 4px;">مدير المدرسة</div>
          <div style="margin-bottom: 18px;">&nbsp;</div>
          <div style="color: #94a3b8; font-family: monospace;">الختم والتوقيع: ......................</div>
        </div>
      </div>

      <div style="border-top: 2px dashed #94a3b8; padding-top: 12px; font-size: 12px;">
        <div style="font-weight: 800; color: ${HEX.header}; margin-bottom: 6px;">✂ إيصال علم واستلام ولي الأمر (يُعاد لمكتب التوجيه الطلابي):</div>
        <div style="line-height: 1.8; margin-bottom: 12px;">
          أقر أنا ولي أمر الطالب / <strong>${esc(record.name)}</strong> بالصف (<strong>${esc(
      record.cls
    )}</strong>) باستلام خطاب الإشعار/الاستدعاء الصادر بتاريخ (${esc(
      todayStr
    )})، وسأقوم بمراجعة مكتب التوجيه الطلابي في الموعد المحدد بإذن الله.
        </div>
        <div style="display: flex; justify-content: space-between; font-weight: 700; color: ${HEX.textMuted};">
          <span>اسم ولي الأمر: .........................</span>
          <span>التوقيع: ....................</span>
          <span>التاريخ: .... / .... / 144هـ</span>
        </div>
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
      .map((p) => `<li style="margin-bottom: 4px;">${esc(p)}</li>`)
      .join('');

    bodySection = `
      <div style="border: 1px solid ${HEX.borderStrong}; border-radius: 12px; padding: 15px; margin-bottom: 14px; font-size: 13px; line-height: 1.85;">
        <div style="font-weight: 900; color: ${HEX.text}; margin-bottom: 6px;">المكرمون رئيس وأعضاء لجنة التوجيه الطلابي بمدرسة الجشة المتوسطة — حفظهم الله</div>
        <p style="margin: 0 0 12px; text-align: justify;">
          استناداً إلى الدليل الإجرائي لقواعد السلوك والمواظبة، نُحيل إليكم ملف الحالة السلوكية للطالب / <strong>${esc(
            record.name
          )}</strong> بالصف (<strong>${esc(
      record.cls
    )}</strong>)، وذلك للنظر في حالته واتخاذ القرار التربوي والنظامي المناسب حيالها، وفق البيانات التالية:
        </p>
        <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; background: ${HEX.surface}; padding: 10px 12px; border-radius: 10px; border: 1px solid ${HEX.border}; font-size: 12px;">
          <div><strong style="color: ${HEX.header};">إجمالي المخالفات المسجلة:</strong> <strong style="color: ${HEX.red};">(${totalCount}) مخالفات</strong></div>
          <div><strong style="color: ${HEX.header};">جوال ولي الأمر:</strong> <span style="font-family: monospace; font-weight: 700; direction: ltr;">${esc(
            formatPhoneDisplay(record.phone)
          )}</span></div>
          <div style="grid-column: span 2;"><strong style="color: ${HEX.header};">مبررات الإحالة للجنة:</strong> ${esc(
      reasonText
    )}</div>
        </div>
      </div>

      <div style="border: 1px solid ${HEX.borderStrong}; border-radius: 12px; padding: 14px; margin-bottom: 14px; font-size: 12.5px;">
        <div style="font-weight: 800; color: ${HEX.header}; margin-bottom: 6px;">أبرز الإجراءات التربوية والعلاجية المتخذة مسبقاً:</div>
        <ul style="margin: 0; padding-right: 20px; color: ${HEX.text};">${prevProcs}</ul>
      </div>

      <div style="border: 1px solid ${HEX.borderStrong}; border-radius: 12px; padding: 14px; margin-bottom: 20px; font-size: 12.5px;">
        <div style="font-weight: 800; color: ${HEX.header}; margin-bottom: 10px;">توصيات وقرار لجنة التوجيه الطلابي بالمدرسة:</div>
        <div style="border-bottom: 1px dotted ${HEX.borderStrong}; height: 20px; margin-bottom: 10px;"></div>
        <div style="border-bottom: 1px dotted ${HEX.borderStrong}; height: 20px; margin-bottom: 10px;"></div>
        <div style="border-bottom: 1px dotted ${HEX.borderStrong}; height: 20px;"></div>
      </div>

      <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; text-align: center; font-size: 12px; font-weight: 700;">
        <div>
          <div style="color: ${HEX.header}; margin-bottom: 4px;">الموجه الطلابي</div>
          <div style="margin-bottom: 16px;">عبدالهادي بن محمد المحسن</div>
          <div style="color: #94a3b8; font-family: monospace;">......................</div>
        </div>
        <div>
          <div style="color: ${HEX.header}; margin-bottom: 4px;">وكيل شؤون الطلاب</div>
          <div style="margin-bottom: 16px;">سلمان علي المشاري</div>
          <div style="color: #94a3b8; font-family: monospace;">......................</div>
        </div>
        <div>
          <div style="color: ${HEX.header}; margin-bottom: 4px;">مدير المدرسة / رئيس اللجنة</div>
          <div style="margin-bottom: 16px;">&nbsp;</div>
          <div style="color: #94a3b8; font-family: monospace;">......................</div>
        </div>
      </div>
    `;
  }

  return `
    <div dir="rtl" style="background: ${HEX.bg}; color: ${HEX.text}; font-family: 'Tajawal', Tahoma, Arial, sans-serif; line-height: 1.65;">
      ${buildOfficialHeaderHtml(
        formTitleMap[formType],
        'وفق الدليل الإجرائي لقواعد السلوك والمواظبة',
        [`تاريخ الإصدار: ${todayStr}`, `تاريخ الرصد: ${record.date}`]
      )}

      <table style="width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 12.5px;">
        <tbody>
          <tr>
            <th style="border: 1px solid ${HEX.borderStrong}; background: ${HEX.tint}; color: ${HEX.header}; padding: 9px 10px; text-align: right; width: 20%; font-weight: 800;">اسم الطالب</th>
            <td style="border: 1px solid ${HEX.borderStrong}; padding: 9px 10px; font-weight: 800; width: 40%;">${esc(
              record.name
            )}</td>
            <th style="border: 1px solid ${HEX.borderStrong}; background: ${HEX.tint}; color: ${HEX.header}; padding: 9px 10px; text-align: right; width: 18%; font-weight: 800;">الصف الدراسي</th>
            <td style="border: 1px solid ${HEX.borderStrong}; padding: 9px 10px; font-weight: 700; width: 22%;">${esc(
              record.cls
            )}</td>
          </tr>
          <tr>
            <th style="border: 1px solid ${HEX.borderStrong}; background: ${HEX.tint}; color: ${HEX.header}; padding: 9px 10px; text-align: right; font-weight: 800;">نوع المخالفة</th>
            <td style="border: 1px solid ${HEX.borderStrong}; padding: 9px 10px; font-weight: 600; white-space: pre-line;">${esc(
              record.problem
            )}</td>
            <th style="border: 1px solid ${HEX.borderStrong}; background: ${HEX.tintRedHeader}; color: ${HEX.red}; padding: 9px 10px; text-align: right; font-weight: 800;">الدرجة / التكرار</th>
            <td style="border: 1px solid ${HEX.borderStrong}; background: ${HEX.tintRed}; color: ${HEX.red}; padding: 9px 10px; font-weight: 900;">${esc(
              record.degree
            )} (المرة ${record.count || 1})</td>
          </tr>
          <tr>
            <th style="border: 1px solid ${HEX.borderStrong}; background: ${HEX.tint}; color: ${HEX.header}; padding: 9px 10px; text-align: right; font-weight: 800;">الإجراء المتخذ</th>
            <td colspan="3" style="border: 1px solid ${HEX.borderStrong}; padding: 9px 10px; font-weight: 600;">${esc(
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

/** 3. Cumulative Student Case Report HTML Builder (used by StudentProfileModal.tsx) */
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
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px; font-size: 12px;">
        <thead>
          <tr style="background: ${HEX.tint}; color: ${HEX.header};">
            <th style="border: 1px solid ${HEX.borderStrong}; padding: 8px; text-align: center; width: 36px;">م</th>
            <th style="border: 1px solid ${HEX.borderStrong}; padding: 8px; text-align: center; width: 90px;">التاريخ</th>
            <th style="border: 1px solid ${HEX.borderStrong}; padding: 8px; text-align: right;">المشكلة السلوكية المرصودة</th>
            <th style="border: 1px solid ${HEX.borderStrong}; padding: 8px; text-align: center; width: 92px;">الدرجة</th>
            <th style="border: 1px solid ${HEX.borderStrong}; padding: 8px; text-align: right; width: 32%;">الإجراء النظامي المتخذ</th>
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
                  <td style="border: 1px solid ${HEX.borderStrong}; padding: 8px; text-align: center; font-weight: 800;">${
                    idx + 1
                  }</td>
                  <td style="border: 1px solid ${HEX.borderStrong}; padding: 8px; text-align: center; font-family: monospace;">${esc(
                    rec.date
                  )}</td>
                  <td style="border: 1px solid ${HEX.borderStrong}; padding: 8px; text-align: right; white-space: pre-line;">${esc(
                    rec.problem
                  )}</td>
                  <td style="border: 1px solid ${HEX.borderStrong}; padding: 8px; text-align: center; font-weight: 800; color: ${HEX.red};">${esc(
                    rec.degree
                  )}</td>
                  <td style="border: 1px solid ${HEX.borderStrong}; padding: 8px; text-align: right;">${esc(
                    procText
                  )}</td>
                </tr>
              `;
            })
            .join('')}
        </tbody>
      </table>`
      : `
      <div style="border: 1px solid ${HEX.borderStrong}; border-radius: 10px; padding: 18px; text-align: center; font-size: 13px; font-weight: 800; color: ${HEX.accent}; margin-bottom: 20px;">
        لم تُسجل على الطالب المذكور أي مخالفات سلوكية في أرشيف المدرسة حتى تاريخه.
      </div>`;

  return `
    <div dir="rtl" style="background: ${HEX.bg}; color: ${HEX.text}; font-family: 'Tajawal', Tahoma, Arial, sans-serif; line-height: 1.65;">
      ${buildOfficialHeaderHtml(
        'تقرير حالة طالب (الملف السلوكي التراكمي)',
        'وفق قواعد السلوك والمواظبة المعتمدة',
        [
          `تاريخ التقرير: ${todayStr}`,
          `عدد السجلات: (${chronologicalRecords.length})`
        ]
      )}

      <table style="width: 100%; border-collapse: collapse; margin-bottom: 18px; font-size: 12.5px;">
        <tbody>
          <tr>
            <th style="border: 1px solid ${HEX.borderStrong}; background: ${HEX.tint}; color: ${HEX.header}; padding: 9px 10px; text-align: right; width: 20%; font-weight: 800;">اسم الطالب</th>
            <td style="border: 1px solid ${HEX.borderStrong}; padding: 9px 10px; font-weight: 800; width: 40%;">${esc(
              name
            )}</td>
            <th style="border: 1px solid ${HEX.borderStrong}; background: ${HEX.tint}; color: ${HEX.header}; padding: 9px 10px; text-align: right; width: 18%; font-weight: 800;">الصف الدراسي</th>
            <td style="border: 1px solid ${HEX.borderStrong}; padding: 9px 10px; font-weight: 700; width: 22%;">${esc(
              cls
            )}</td>
          </tr>
          <tr>
            <th style="border: 1px solid ${HEX.borderStrong}; background: ${HEX.tint}; color: ${HEX.header}; padding: 9px 10px; text-align: right; font-weight: 800;">جوال ولي الأمر</th>
            <td style="border: 1px solid ${HEX.borderStrong}; padding: 9px 10px; font-family: monospace; font-weight: 700; direction: ltr; text-align: right;">${esc(
              formatPhoneDisplay(phone)
            )}</td>
            <th style="border: 1px solid ${HEX.borderStrong}; background: ${HEX.tintRedHeader}; color: ${HEX.red}; padding: 9px 10px; text-align: right; font-weight: 800;">إجمالي المخالفات</th>
            <td style="border: 1px solid ${HEX.borderStrong}; background: ${HEX.tintRed}; color: ${HEX.red}; padding: 9px 10px; font-weight: 900;">${
              chronologicalRecords.length
            } مخالفة</td>
          </tr>
        </tbody>
      </table>

      <div style="font-size: 13px; font-weight: 800; color: ${HEX.header}; border-bottom: 1px dashed ${HEX.borderStrong}; padding-bottom: 6px; margin-bottom: 10px;">
        سجل المخالفات السلوكية والإجراءات التربوية المتخذة (مرتبة زمنياً):
      </div>

      ${rowsHtml}

      <div style="border: 1px solid ${HEX.borderStrong}; border-radius: 10px; padding: 14px; margin-bottom: 22px; font-size: 12.5px;">
        <div style="font-weight: 800; color: ${HEX.header}; margin-bottom: 12px;">توصيات ومرئيات الموجه الطلابي:</div>
        <div style="border-bottom: 1px dotted ${HEX.borderStrong}; height: 18px; margin-bottom: 12px;"></div>
        <div style="border-bottom: 1px dotted ${HEX.borderStrong}; height: 18px;"></div>
      </div>

      <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; text-align: center; font-size: 12px; font-weight: 700;">
        <div>
          <div style="color: ${HEX.header}; margin-bottom: 4px;">الموجه الطلابي</div>
          <div style="margin-bottom: 16px;">عبدالهادي بن محمد المحسن</div>
          <div style="color: #94a3b8; font-family: monospace;">......................</div>
        </div>
        <div>
          <div style="color: ${HEX.header}; margin-bottom: 4px;">وكيل شؤون الطلاب</div>
          <div style="margin-bottom: 16px;">سلمان علي المشاري</div>
          <div style="color: #94a3b8; font-family: monospace;">......................</div>
        </div>
        <div>
          <div style="color: ${HEX.header}; margin-bottom: 4px;">مدير المدرسة</div>
          <div style="margin-bottom: 16px;">&nbsp;</div>
          <div style="color: #94a3b8; font-family: monospace;">......................</div>
        </div>
      </div>

      ${buildOfficialFooterHtml()}
    </div>
  `;
}

/** 4. Main Incident Report & Semester Statistical Report HTML Builder (used by ReportView.tsx) */
export function buildMainReportHtml(params: {
  students: SelectedStudent[];
  degree: string;
  problem: string;
  procedures: string[];
  checkedProcs: boolean[];
  isSemesterSummaryOnly: boolean;
  includeCharts: boolean;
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
    includeCharts,
    analytics
  } = params;

  const todayStr = new Date().toLocaleDateString('ar-SA');
  const distinctClasses = Array.from(new Set(students.map((s) => s.cls))).join(
    ' ، '
  );

  // Pure inline-HEX SVG charts HTML (no Tailwind classes)
  const chartsHtml =
    includeCharts || isSemesterSummaryOnly
      ? `
      <div style="border: 1.5px solid #b2ebf2; border-radius: 14px; padding: 14px; background: #f8fdfe; margin-bottom: 18px;">
        <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #b2ebf2; padding-bottom: 8px; margin-bottom: 12px;">
          <div style="font-size: 13px; font-weight: 900; color: ${HEX.header};">
            📊 المؤشرات والرسوم البيانية الفصلية للمخالفات السلوكية (إجمالي: ${analytics.total})
          </div>
          <div style="font-size: 11px; color: ${HEX.textLight}; font-weight: 700;">مدرسة الجشة المتوسطة</div>
        </div>

        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px;">
          <div style="background: ${HEX.bg}; border: 1px solid ${HEX.border}; border-radius: 10px; padding: 12px;">
            <div style="font-size: 12px; font-weight: 800; color: ${HEX.header}; margin-bottom: 10px;">أ) توزيع المخالفات حسب الصفوف الدراسية:</div>
            ${analytics.grades
              .map((g) => {
                const barW = Math.max(
                  g.count > 0 ? 10 : 0,
                  Math.round((g.pct / 100) * 220)
                );
                return `
                  <div style="margin-bottom: 9px; font-size: 11.5px;">
                    <div style="display: flex; justify-content: space-between; font-weight: 700; margin-bottom: 3px;">
                      <span>${esc(g.label)}</span>
                      <span style="color: ${HEX.textMuted};">${g.count} مخالفة (${g.pct}%)</span>
                    </div>
                    <svg width="220" height="10" viewBox="0 0 220 10" style="width: 100%; height: 10px; display: block;">
                      <rect x="0" y="0" width="220" height="10" rx="5" fill="#e2e8f0" />
                      ${
                        barW > 0
                          ? `<rect x="${220 - barW}" y="0" width="${barW}" height="10" rx="5" fill="${g.color}" />`
                          : ''
                      }
                    </svg>
                  </div>
                `;
              })
              .join('')}

            <div style="font-size: 11.5px; font-weight: 800; color: ${HEX.header}; margin-top: 12px; padding-top: 10px; border-top: 1px dashed ${HEX.border}; margin-bottom: 8px;">ب) توزيع المخالفات حسب الدرجة:</div>
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
              ${analytics.degrees
                .map((d) => {
                  const barW = Math.max(
                    d.count > 0 ? 8 : 0,
                    Math.round((d.pct / 100) * 140)
                  );
                  return `
                    <div style="font-size: 10.5px;">
                      <div style="display: flex; justify-content: space-between; font-weight: 700; margin-bottom: 2px;">
                        <span>الدرجة ${esc(d.label)}</span>
                        <span style="color: ${d.color};">${d.count} (${d.pct}%)</span>
                      </div>
                      <svg width="140" height="7" viewBox="0 0 140 7" style="width: 100%; height: 7px; display: block;">
                        <rect x="0" y="0" width="140" height="7" rx="3.5" fill="#f1f5f9" />
                        ${
                          barW > 0
                            ? `<rect x="${140 - barW}" y="0" width="${barW}" height="7" rx="3.5" fill="${d.color}" />`
                            : ''
                        }
                      </svg>
                    </div>
                  `;
                })
                .join('')}
            </div>
          </div>

          <div style="background: ${HEX.bg}; border: 1px solid ${HEX.border}; border-radius: 10px; padding: 12px;">
            <div style="font-size: 12px; font-weight: 800; color: ${HEX.header}; margin-bottom: 10px;">ج) أكثر 5 مخالفات سلوكية تكراراً بالمدرسة:</div>
            ${
              analytics.topViolations.length > 0
                ? analytics.topViolations
                    .map((v, idx) => {
                      const ratio = v.count / Math.max(1, analytics.maxTopCount);
                      const barW = Math.max(14, Math.round(ratio * 220));
                      return `
                        <div style="margin-bottom: 10px; font-size: 11.5px;">
                          <div style="display: flex; justify-content: space-between; gap: 8px; margin-bottom: 3px;">
                            <span style="font-weight: 700; color: ${HEX.text};">${idx + 1}. ${esc(v.title)}</span>
                            <span style="font-weight: 800; color: ${HEX.blue}; white-space: nowrap;">${v.count} مرة (${v.pct}%)</span>
                          </div>
                          <svg width="220" height="9" viewBox="0 0 220 9" style="width: 100%; height: 9px; display: block;">
                            <rect x="0" y="0" width="220" height="9" rx="4.5" fill="#e2e8f0" />
                            <rect x="${220 - barW}" y="0" width="${barW}" height="9" rx="4.5" fill="${
                        idx === 0 ? HEX.header : HEX.blue
                      }" />
                          </svg>
                        </div>
                      `;
                    })
                    .join('')
                : `<div style="padding: 24px 0; text-align: center; color: ${HEX.textLight}; font-size: 12px;">لا توجد مخالفات مسجلة في الأرشيف بعد.</div>`
            }
          </div>
        </div>
      </div>`
      : '';

  const incidentBodyHtml = !isSemesterSummaryOnly
    ? `
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 12.5px;">
        <tbody>
          <tr>
            <th style="border: 1px solid ${HEX.borderStrong}; background: ${HEX.tint}; color: ${HEX.header}; padding: 9px 10px; text-align: right; width: 24%; font-weight: 800;">بيانات الطلاب وأولياء الأمور</th>
            <td style="border: 1px solid ${HEX.borderStrong}; padding: 9px 10px;">
              ${students
                .map(
                  (s) => `
                  <div style="display: flex; justify-content: space-between; align-items: center; padding: 6px 10px; background: ${HEX.surface}; border: 1px solid ${HEX.border}; border-radius: 8px; margin-bottom: 5px;">
                    <div><strong>${esc(s.name)}</strong> <span style="background: ${HEX.tint}; color: ${HEX.header}; padding: 2px 8px; border-radius: 6px; font-size: 11px; margin-right: 6px; font-weight: 700;">${esc(
                    s.cls
                  )}</span></div>
                    <div style="font-family: monospace; direction: ltr; font-weight: 700; color: ${HEX.textMuted};">${esc(
                    formatPhoneDisplay(s.phone)
                  )}</div>
                  </div>`
                )
                .join('')}
            </td>
          </tr>
          <tr>
            <th style="border: 1px solid ${HEX.borderStrong}; background: ${HEX.tint}; color: ${HEX.header}; padding: 9px 10px; text-align: right; font-weight: 800;">الصف الدراسي</th>
            <td style="border: 1px solid ${HEX.borderStrong}; padding: 9px 10px; font-weight: 700;">${esc(
              distinctClasses
            )}</td>
          </tr>
          <tr>
            <th style="border: 1px solid ${HEX.borderStrong}; background: ${HEX.tint}; color: ${HEX.header}; padding: 9px 10px; text-align: right; font-weight: 800;">وصف الموقف (المشكلة)</th>
            <td style="border: 1px solid ${HEX.borderStrong}; padding: 9px 10px; white-space: pre-line;">${esc(
              problem
            )}</td>
          </tr>
          <tr>
            <th style="border: 1px solid ${HEX.borderStrong}; background: ${HEX.tintRedHeader}; color: ${HEX.red}; padding: 9px 10px; text-align: right; font-weight: 800;">درجة المخالفة</th>
            <td style="border: 1px solid ${HEX.borderStrong}; background: ${HEX.tintRed}; color: ${HEX.red}; padding: 9px 10px; font-weight: 900;">${esc(
              degree
            )}</td>
          </tr>
        </tbody>
      </table>

      <div style="font-size: 13px; font-weight: 800; color: ${HEX.header}; border-bottom: 1px dashed ${HEX.borderStrong}; padding-bottom: 6px; margin-bottom: 10px;">
        الإجراءات التربوية والعلاجية المحددة للجميع:
      </div>

      <table style="width: 100%; border-collapse: collapse; margin-bottom: 22px; font-size: 12px;">
        <thead>
          <tr style="background: ${HEX.surface}; color: ${HEX.header};">
            <th style="border: 1px solid ${HEX.borderStrong}; padding: 8px; text-align: center; width: 54px;">المنفذ</th>
            <th style="border: 1px solid ${HEX.borderStrong}; padding: 8px; text-align: center; width: 88px;">الإجراء</th>
            <th style="border: 1px solid ${HEX.borderStrong}; padding: 8px 10px; text-align: right;">وصف الإجراء التفصيلي</th>
          </tr>
        </thead>
        <tbody>
          ${procedures
            .map((proc, idx) => {
              const checked = checkedProcs[idx];
              return `
                <tr style="background: ${checked ? HEX.tintGreen : HEX.bg};">
                  <td style="border: 1px solid ${HEX.borderStrong}; padding: 8px; text-align: center; font-weight: 800; color: ${
                checked ? HEX.header : '#94a3b8'
              }; font-size: 14px;">${checked ? '☑' : '☐'}</td>
                  <td style="border: 1px solid ${HEX.borderStrong}; padding: 8px; text-align: center; font-weight: 700; color: ${HEX.header};">الإجراء ${
                idx + 1
              }</td>
                  <td style="border: 1px solid ${HEX.borderStrong}; padding: 8px 10px; text-align: right; font-weight: ${
                checked ? '700' : '500'
              };">${esc(proc)}</td>
                </tr>
              `;
            })
            .join('')}
        </tbody>
      </table>`
    : '';

  return `
    <div dir="rtl" style="background: ${HEX.bg}; color: ${HEX.text}; font-family: 'Tajawal', Tahoma, Arial, sans-serif; line-height: 1.65;">
      ${buildOfficialHeaderHtml(
        isSemesterSummaryOnly
          ? 'التقرير الإحصائي الفصلي للمشكلات السلوكية'
          : 'تقرير معالجة مشكلة سلوكية والمؤشرات الإحصائية',
        'مرفوع لمدير المدرسة وفق قواعد السلوك والمواظبة المعتمدة',
        [`التاريخ: ${todayStr}`, `إجمالي المرصود: (${analytics.total})`]
      )}

      ${chartsHtml}
      ${incidentBodyHtml}

      <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; text-align: center; margin-top: 26px; font-size: 12px; font-weight: 700;">
        <div>
          <div style="color: ${HEX.header}; margin-bottom: 6px;">${
            isSemesterSummaryOnly ? 'الموجه الطلابي' : 'توقيع الطلاب المعنيين'
          }</div>
          <div style="margin-bottom: 14px;">${
            isSemesterSummaryOnly ? 'عبدالهادي بن محمد المحسن' : '&nbsp;'
          }</div>
          <div style="color: #94a3b8; font-family: monospace;">......................</div>
        </div>
        <div>
          <div style="color: ${HEX.header}; margin-bottom: 6px;">وكيل شؤون الطلاب</div>
          <div style="margin-bottom: 14px;">سلمان علي المشاري</div>
          <div style="color: #94a3b8; font-family: monospace;">......................</div>
        </div>
        <div>
          <div style="color: ${HEX.header}; margin-bottom: 6px;">يُعتمد / مدير المدرسة</div>
          <div style="margin-bottom: 14px;">&nbsp;</div>
          <div style="color: #94a3b8; font-family: monospace;">......................</div>
        </div>
      </div>

      ${buildOfficialFooterHtml()}
    </div>
  `;
}
