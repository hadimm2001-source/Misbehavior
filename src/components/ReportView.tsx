import React, { useState, useEffect, useMemo } from 'react';
import {
  AlertTriangle,
  FileCheck,
  FileText,
  FileCode,
  Send,
  Printer,
  Phone,
  BarChart3,
  PieChart,
  Eye,
  EyeOff,
  X,
  Share2,
  Loader2
} from 'lucide-react';
import { ArchiveRecord, SelectedStudent } from '../types.ts';
import { formatPhoneDisplay } from '../utils/phoneUtils.ts';
import {
  buildMainReportHtml,
  generatePdfFromCleanHtml,
  printHtmlDocument
} from '../utils/pdfExport.ts';
import { extractBaseProblem } from './ProceduresModal.tsx';

interface ReportViewProps {
  students: SelectedStudent[];
  degree: string;
  problem: string;
  procedures: string[];
  warnings: string[];
  isSaved: boolean;
  archive?: ArchiveRecord[];
  isSemesterSummaryOnly?: boolean;
  onSaveToArchive: () => void;
  onOpenWhatsApp: (
    selectedProcs: string[],
    targetStudents?: SelectedStudent[]
  ) => void;
  onShowAlert: (message: string) => void;
  onCloseReport?: () => void;
}

function classifyGradeLevel(
  clsName: string
): 'أول متوسط' | 'ثاني متوسط' | 'ثالث متوسط' | null {
  const c = (clsName || '').trim();
  if (!c) return null;
  if (c.includes('أول') || c.includes('اول') || /^1(\D|$)/.test(c)) {
    return 'أول متوسط';
  }
  if (c.includes('ثاني') || /^2(\D|$)/.test(c)) {
    return 'ثاني متوسط';
  }
  if (c.includes('ثالث') || /^3(\D|$)/.test(c)) {
    return 'ثالث متوسط';
  }
  return null;
}

const DEGREE_META: Array<{ key: string; label: string; color: string }> = [
  { key: 'الدرجة الأولى', label: 'الأولى', color: '#16a085' },
  { key: 'الدرجة الثانية', label: 'الثانية', color: '#27ae60' },
  { key: 'الدرجة الثالثة', label: 'الثالثة', color: '#f59e0b' },
  { key: 'الدرجة الرابعة', label: 'الرابعة', color: '#ea580c' },
  { key: 'الدرجة الخامسة', label: 'الخامسة', color: '#dc2626' },
  { key: 'الدرجة السادسة', label: 'السادسة', color: '#991b1b' }
];

export const ReportView: React.FC<ReportViewProps> = ({
  students = [],
  degree,
  problem,
  procedures = [],
  warnings = [],
  isSaved,
  archive = [],
  isSemesterSummaryOnly = false,
  onSaveToArchive,
  onOpenWhatsApp,
  onShowAlert,
  onCloseReport
}) => {
  const [checkedProcs, setCheckedProcs] = useState<boolean[]>(() =>
    (procedures || []).map(() => true)
  );
  const [includeChartsInReport, setIncludeChartsInReport] =
    useState<boolean>(true);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState<boolean>(false);

  useEffect(() => {
    setCheckedProcs((procedures || []).map(() => true));
  }, [procedures]);

  const toggleProc = (index: number) => {
    setCheckedProcs((prev) => {
      const copy = [...prev];
      copy[index] = !copy[index];
      return copy;
    });
  };

  const todayStr = new Date().toLocaleDateString('ar-SA');
  const distinctClasses = Array.from(new Set(students.map((s) => s.cls))).join(
    ' ، '
  );

  // Aggregate dataset for Semester / Report Charts (archive + unsaved current incident if applicable)
  const analytics = useMemo(() => {
    const combined: Array<{ cls: string; degree: string; problem: string }> =
      archive.map((r) => ({
        cls: r.cls,
        degree: r.degree,
        problem: r.problem
      }));

    if (!isSaved && !isSemesterSummaryOnly && students.length > 0 && problem) {
      students.forEach((s) => {
        combined.push({
          cls: s.cls,
          degree,
          problem
        });
      });
    }

    const total = combined.length;

    // A) Grade distribution: أول متوسط، ثاني متوسط، ثالث متوسط
    const gradeCounts: Record<'أول متوسط' | 'ثاني متوسط' | 'ثالث متوسط', number> =
      {
        'أول متوسط': 0,
        'ثاني متوسط': 0,
        'ثالث متوسط': 0
      };

    // B-1) Degree distribution
    const degreeCounts = new Map<string, number>();
    DEGREE_META.forEach((d) => degreeCounts.set(d.key, 0));

    // B-2) Top 5 repeated violations
    const problemCounts = new Map<string, number>();

    combined.forEach((item) => {
      const g = classifyGradeLevel(item.cls);
      if (g) {
        gradeCounts[g] += 1;
      }

      const matchedDeg = DEGREE_META.find(
        (d) => item.degree === d.key || (item.degree && item.degree.includes(d.label))
      );
      if (matchedDeg) {
        degreeCounts.set(
          matchedDeg.key,
          (degreeCounts.get(matchedDeg.key) || 0) + 1
        );
      }

      const baseProb = extractBaseProblem(item.problem) || item.problem.trim();
      if (baseProb) {
        problemCounts.set(baseProb, (problemCounts.get(baseProb) || 0) + 1);
      }
    });

    const grades = (
      [
        { label: 'أول متوسط', color: '#16a085' },
        { label: 'ثاني متوسط', color: '#27ae60' },
        { label: 'ثالث متوسط', color: '#2980b9' }
      ] as const
    ).map((g) => {
      const count = gradeCounts[g.label];
      const pct = total > 0 ? Math.round((count / total) * 100) : 0;
      return { ...g, count, pct };
    });

    const degrees = DEGREE_META.map((d) => {
      const count = degreeCounts.get(d.key) || 0;
      const pct = total > 0 ? Math.round((count / total) * 100) : 0;
      return { ...d, count, pct };
    });

    const topViolations = Array.from(problemCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([title, count]) => ({
        title,
        count,
        pct: total > 0 ? Math.round((count / total) * 100) : 0
      }));

    const maxTopCount =
      topViolations.length > 0
        ? Math.max(...topViolations.map((v) => v.count), 1)
        : 1;

    return {
      total,
      grades,
      degrees,
      topViolations,
      maxTopCount
    };
  }, [archive, isSaved, isSemesterSummaryOnly, students, degree, problem]);

  const handleSendSingleWhatsApp = (student: SelectedStudent) => {
    const selectedProcs = procedures.filter((_, idx) => checkedProcs[idx]);
    onOpenWhatsApp(selectedProcs, [student]);
  };

  // Direct page-level A4 RTL print via #print-area (works on iPhone Safari & Desktop)
  const handleDirectPrint = () => {
    const html = buildMainReportHtml({
      students,
      degree,
      problem,
      procedures,
      checkedProcs,
      isSemesterSummaryOnly,
      includeCharts: includeChartsInReport,
      analytics
    });
    printHtmlDocument(html);
  };

  // Generate clean HEX-only A4 RTL PDF (zero oklch) & open "ملف PDF جاهز" modal
  const handleExportOrSharePDF = async () => {
    if (isGeneratingPdf) return;

    setIsGeneratingPdf(true);
    const start = Date.now();
    try {
      const baseTitle = isSemesterSummaryOnly
        ? 'التقرير_الإحصائي_الفصلي_مدرسة_الجشة'
        : students.length > 1
        ? 'تقرير_سلوكي_جماعي_مدرسة_الجشة'
        : `تقرير_سلوكي_${(students[0]?.name || 'طالب').replace(/\s+/g, '_')}`;

      const html = buildMainReportHtml({
        students,
        degree,
        problem,
        procedures,
        checkedProcs,
        isSemesterSummaryOnly,
        includeCharts: includeChartsInReport,
        analytics
      });

      await generatePdfFromCleanHtml({
        html,
        fileName: `${baseTitle}.pdf`,
        title: isSemesterSummaryOnly
          ? 'التقرير الإحصائي الفصلي — مدرسة الجشة المتوسطة'
          : `تقرير معالجة مشكلة سلوكية — ${students.map((s) => s.name).join('، ')}`
      });
    } catch {
      // Error toast is already displayed by generatePdfFromCleanHtml
    } finally {
      const elapsed = Date.now() - start;
      setTimeout(() => {
        setIsGeneratingPdf(false);
      }, Math.max(0, 500 - elapsed));
    }
  };

  const handleExportWord = () => {
    const stdName = students
      .map(
        (s) =>
          `${s.name} (الصف: ${s.cls} - جوال ولي الأمر: ${formatPhoneDisplay(
            s.phone
          )})`
      )
      .join(' <br> ');
    const stdClass = distinctClasses;
    const stdProblem = problem;
    const stdDegree = degree;

    let proceduresHTML = '';
    procedures.forEach((proc, index) => {
      const isChecked = checkedProcs[index];
      const checkSymbol = isChecked
        ? '<span style="color:#27ae60; font-size:12pt;">&#9745;</span>'
        : '<span style="color:#95a5a6; font-size:12pt;">&#9744;</span>';
      const bgColor = index % 2 === 0 ? '#ffffff' : '#f9fbfb';
      proceduresHTML += `<tr bgcolor="${bgColor}">
        <td style="border: 1px solid #b2ebf2; text-align: center; vertical-align: middle; padding: 10px; font-family: 'Tajawal', Tahoma, sans-serif; font-size: 10pt;">${checkSymbol}</td>
        <td style="border: 1px solid #b2ebf2; text-align: center; font-weight: bold; color: #16a085; padding: 10px; font-family: 'Tajawal', Tahoma, sans-serif; font-size: 10pt;">الإجراء ${
          index + 1
        }</td>
        <td style="border: 1px solid #b2ebf2; padding: 10px; color: #2c3e50; font-family: 'Tajawal', Tahoma, sans-serif; line-height: 1.6; font-size: 10pt;">${proc}</td>
      </tr>`;
    });

    const wordHTML = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="utf-8">
  <title>تقرير سلوكي</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Tajawal:wght@400;700;800&display=swap');
    body { font-family: 'Tajawal', Tahoma, Arial, sans-serif !important; direction: rtl; font-size: 10pt; }
  </style>
</head>
<body dir="rtl" style="font-family: 'Tajawal', Tahoma, Arial, sans-serif; color: #2c3e50; font-size: 10pt;">
  <table width="100%" cellpadding="0" cellspacing="0" style="border: none; margin-bottom: 20px; font-family: 'Tajawal', Tahoma, sans-serif;">
    <tr>
      <td width="33%" style="border: none; text-align: right; line-height: 1.8; font-size: 10pt; font-weight: bold; color: #34495e;">
        المملكة العربية السعودية<br>وزارة التعليم<br>الإدارة العامة للتعليم بمحافظة الأحساء<br>مدرسة الجشة المتوسطة
      </td>
      <td width="34%" style="border: none; text-align: center; vertical-align: top;">
        <h2 style="margin: 0; margin-top: 10px; color: #16a085; border-bottom: 2px solid #16a085; display: inline-block; padding-bottom: 5px; font-size: 12pt;">تقرير معالجة مشكلة سلوكية</h2>
      </td>
      <td width="33%" style="border: none; text-align: left; vertical-align: top; color: #7f8c8d; font-size: 10pt;">
        <br><strong>تاريخ التقرير:</strong> ${todayStr}
      </td>
    </tr>
  </table>
  <table width="100%" cellpadding="10" cellspacing="0" border="1" bordercolor="#b2ebf2" style="border-collapse: collapse; margin-bottom: 20px; font-family: 'Tajawal', Tahoma, sans-serif;">
    <tr>
      <th width="20%" bgcolor="#f0fbfc" style="background-color: #f0fbfc; color: #16a085; text-align: right; font-size: 10pt; vertical-align:top;">اسم الطالب (أو الطلاب):</th>
      <td width="80%" colspan="3" style="font-weight: bold; font-size: 10pt; color: #2c3e50; line-height:1.6;">${stdName}</td>
    </tr>
    <tr>
      <th width="20%" bgcolor="#f0fbfc" style="background-color: #f0fbfc; color: #16a085; text-align: right; font-size: 10pt;">الصف:</th>
      <td width="30%" style="color: #2c3e50; font-size: 10pt;">${stdClass}</td>
      <th width="20%" bgcolor="#ffebee" style="background-color: #ffebee; color: #c62828; text-align: right; font-size: 10pt;">درجة المخالفة:</th>
      <td width="30%" style="font-weight: bold; color: #c62828; font-size: 10pt;">${stdDegree}</td>
    </tr>
    <tr>
      <th width="20%" bgcolor="#f0fbfc" style="background-color: #f0fbfc; color: #16a085; text-align: right; vertical-align: top; font-size: 10pt;">المشكلة السلوكية:</th>
      <td colspan="3" style="line-height: 1.8; color: #34495e; background-color: #fdfefe; font-size: 10pt;">${stdProblem}</td>
    </tr>
  </table>
  <h3 style="color: #16a085; font-family: 'Tajawal', Tahoma, sans-serif; margin-bottom: 10px; font-size: 11pt;">الإجراءات التربوية والعلاجية المنفذة:</h3>
  <table width="100%" cellpadding="0" cellspacing="0" border="1" bordercolor="#b2ebf2" style="border-collapse: collapse; font-family: 'Tajawal', Tahoma, sans-serif;">
    <thead>
      <tr bgcolor="#16a085">
        <th width="10%" style="padding: 10px; color: white; text-align: center; font-size: 10pt;">المنفذ</th>
        <th width="20%" style="padding: 10px; color: white; text-align: center; font-size: 10pt;">الإجراء</th>
        <th width="70%" style="padding: 10px; color: white; text-align: right; font-size: 10pt;">وصف الإجراء التفصيلي</th>
      </tr>
    </thead>
    <tbody>${proceduresHTML}</tbody>
  </table>
  <br><br>
  <table width="100%" cellpadding="10" cellspacing="0" style="border: none; text-align: center; margin-top: 30px; font-family: 'Tajawal', Tahoma, sans-serif; color: #34495e;">
    <tr>
      <td style="border: none; width: 33%; font-size: 10pt;"><strong style="color: #16a085;">توقيع الطالب (أو الطلاب)</strong><br><br><br>........................</td>
      <td style="border: none; width: 33%; font-size: 10pt;"><strong style="color: #16a085;">توقيع وكيل المدرسة</strong><br><br><br>........................</td>
      <td style="border: none; width: 34%; font-size: 10pt;"><strong style="color: #16a085;">توقيع مدير المدرسة</strong><br><br><br>........................</td>
    </tr>
  </table>
  <p style="text-align: center; margin-top: 24px; font-size: 9pt; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 8px;">
    مدرسة الجشة المتوسطة — إعداد الموجه الطلابي: عبدالهادي المحسن
  </p>
</body>
</html>`;

    const blob = new Blob([wordHTML], {
      type: 'application/msword;charset=utf-8'
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const fileName =
      students.length > 1
        ? 'مشكلة_جماعية'
        : students[0]?.name.replace(/\s+/g, '_') || 'تقرير';
    a.download = `تقرير_سلوكي_${fileName}.doc`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleWhatsAppClick = () => {
    const selectedProcs = procedures.filter((_, idx) => checkedProcs[idx]);
    if (selectedProcs.length === 0) {
      onShowAlert('يرجى اختيار إجراء واحد على الأقل.');
      return;
    }
    onOpenWhatsApp(selectedProcs, students);
  };

  return (
    <div id="report-wrapper" className="mb-8 animate-fadeIn max-w-full">
      {/* Early Warning Panel */}
      {warnings.length > 0 && !isSemesterSummaryOnly && (
        <div
          id="early-warning-panel"
          className="bg-red-50/90 border-r-4 border-red-600 text-red-800 p-4 mb-5 rounded-xl shadow-xs no-print"
        >
          <div className="flex items-center gap-2 font-bold text-sm md:text-base mb-1">
            <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" />
            <span>🚨 إنذار مبكر لوجود مشكلات سابقة للطلاب:</span>
          </div>
          <ul
            id="alert-warning-list"
            className="pr-6 list-disc space-y-1 text-xs md:text-sm font-semibold"
          >
            {warnings.map((warn, i) => (
              <li key={i} dangerouslySetInnerHTML={{ __html: warn }} />
            ))}
          </ul>
        </div>
      )}

      {/* Quick Control Bar above Printable Sheet */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3 no-print">
        {!isSemesterSummaryOnly ? (
          <button
            type="button"
            onClick={() => setIncludeChartsInReport((p) => !p)}
            className={`text-xs font-bold px-3.5 py-2 rounded-xl border flex items-center gap-1.5 transition-all cursor-pointer ${
              includeChartsInReport
                ? 'bg-emerald-50 text-[#16a085] border-emerald-300'
                : 'bg-gray-100 text-gray-600 border-gray-200'
            }`}
          >
            {includeChartsInReport ? (
              <Eye className="w-3.5 h-3.5" />
            ) : (
              <EyeOff className="w-3.5 h-3.5" />
            )}
            <span>
              {includeChartsInReport
                ? 'الإحصائيات والرسوم البيانية الفصلية مدمجة أعلى التقرير (جاهز لمدير المدرسة)'
                : 'إظهار الرسوم البيانية الفصلية أعلى التقرير'}
            </span>
          </button>
        ) : (
          <span className="text-xs font-extrabold text-[#16a085] bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl">
            📊 وضع التقرير الإحصائي الفصلي المعتمد لمدير المدرسة (A4)
          </span>
        )}

        {onCloseReport && (
          <button
            type="button"
            onClick={onCloseReport}
            className="text-xs text-gray-500 hover:text-red-600 bg-white border border-gray-200 px-3 py-1.5 rounded-xl font-bold flex items-center gap-1 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>إغلاق معاينة التقرير</span>
          </button>
        )}
      </div>

      {/* Official Report Card Document (A4 RTL Print Ready) */}
      <div
        id="report-container"
        dir="rtl"
        className="bg-white p-4 sm:p-6 md:p-9 rounded-2xl border border-gray-200 shadow-lg text-[#2c3e50] leading-relaxed relative font-['Tajawal']"
      >
        {/* Document Header */}
        <div className="report-print-header flex flex-col sm:flex-row justify-between items-center border-b-2 border-[#16a085] pb-4 mb-5 gap-3">
          <div className="text-center sm:text-right leading-snug font-bold text-xs md:text-sm text-gray-700">
            المملكة العربية السعودية — وزارة التعليم
            <br />
            الإدارة العامة للتعليم بمحافظة الأحساء
            <br />
            مدرسة الجشة المتوسطة — التوجيه الطلابي
          </div>

          <div className="text-center">
            <h3 className="text-base md:text-xl font-black text-[#16a085]">
              {isSemesterSummaryOnly
                ? 'التقرير الإحصائي الفصلي للمشكلات السلوكية'
                : 'تقرير معالجة مشكلة سلوكية والمؤشرات الإحصائية'}
            </h3>
            <span className="text-xs text-gray-500 font-semibold">
              مرفوع لمدير المدرسة وفق قواعد السلوك والمواظبة المعتمدة
            </span>
          </div>

          <div className="text-center sm:text-left text-xs text-gray-600 font-bold leading-relaxed">
            <div>التاريخ: {todayStr}</div>
            <div>إجمالي المرصود: ({analytics.total})</div>
          </div>
        </div>

        {/* SVG/CSS Vector Charts Integrated at Top of Printed A4 Report */}
        {(includeChartsInReport || isSemesterSummaryOnly) && (
          <div
            id="report-svg-analytics"
            className="mb-6 border border-[#b2ebf2] rounded-2xl p-3.5 sm:p-4 bg-[#f8fdfe]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#b2ebf2]/80 pb-2 mb-3">
              <div className="flex items-center gap-1.5 text-xs sm:text-sm font-black text-[#16a085]">
                <BarChart3 className="w-4 h-4 shrink-0" />
                <span>
                  المؤشرات والرسوم البيانية الفصلية للمخالفات السلوكية (إجمالي:{' '}
                  {analytics.total})
                </span>
              </div>
              <span className="text-[11px] text-gray-500 font-bold">
                مدرسة الجشة المتوسطة
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Chart A: Distribution by Grade Level (أول / ثاني / ثالث متوسط) */}
              <div className="bg-white border border-gray-200 rounded-xl p-3">
                <h5 className="text-xs font-extrabold text-[#16a085] mb-2.5 flex items-center gap-1.5">
                  <PieChart className="w-3.5 h-3.5 shrink-0" />
                  <span>أ) توزيع المخالفات حسب الصفوف الدراسية:</span>
                </h5>
                <div className="space-y-2.5">
                  {analytics.grades.map((g) => {
                    const barW = Math.max(
                      g.count > 0 ? 8 : 0,
                      Math.round((g.pct / 100) * 220)
                    );
                    return (
                      <div key={g.label} className="text-xs">
                        <div className="flex justify-between items-center mb-1 font-bold">
                          <span className="text-gray-800">{g.label}</span>
                          <span className="text-gray-600">
                            {g.count} مخالفة ({g.pct}%)
                          </span>
                        </div>
                        <svg
                          viewBox="0 0 220 12"
                          className="w-full h-3 block"
                          preserveAspectRatio="none"
                          aria-label={g.label}
                        >
                          <rect
                            x="0"
                            y="1"
                            width="220"
                            height="10"
                            rx="5"
                            fill="#e2e8f0"
                          />
                          {barW > 0 && (
                            <rect
                              x={220 - barW}
                              y="1"
                              width={barW}
                              height="10"
                              rx="5"
                              fill={g.color}
                            />
                          )}
                        </svg>
                      </div>
                    );
                  })}
                </div>

                {/* Degree Distribution inside Left/Right column */}
                <h5 className="text-xs font-extrabold text-[#16a085] mt-4 mb-2 pt-2.5 border-t border-dashed border-gray-200">
                  ب) توزيع المخالفات حسب الدرجة (الأولى — السادسة):
                </h5>
                <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                  {analytics.degrees.map((d) => {
                    const barW = Math.max(
                      d.count > 0 ? 8 : 0,
                      Math.round((d.pct / 100) * 140)
                    );
                    return (
                      <div key={d.key} className="text-[11px]">
                        <div className="flex justify-between items-center mb-0.5 font-bold">
                          <span className="text-gray-700">
                            الدرجة {d.label}
                          </span>
                          <span style={{ color: d.color }}>
                            {d.count} ({d.pct}%)
                          </span>
                        </div>
                        <svg
                          viewBox="0 0 140 8"
                          className="w-full h-2 block"
                          preserveAspectRatio="none"
                        >
                          <rect
                            x="0"
                            y="0"
                            width="140"
                            height="8"
                            rx="4"
                            fill="#f1f5f9"
                          />
                          {barW > 0 && (
                            <rect
                              x={140 - barW}
                              y="0"
                              width={barW}
                              height="8"
                              rx="4"
                              fill={d.color}
                            />
                          )}
                        </svg>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Chart B-2: Top 5 Most Frequent Violations */}
              <div className="bg-white border border-gray-200 rounded-xl p-3 flex flex-col justify-between">
                <div>
                  <h5 className="text-xs font-extrabold text-[#16a085] mb-2.5 flex items-center gap-1.5">
                    <BarChart3 className="w-3.5 h-3.5 shrink-0" />
                    <span>ج) أكثر 5 مخالفات سلوكية تكراراً بالمدرسة:</span>
                  </h5>

                  {analytics.topViolations.length > 0 ? (
                    <div className="space-y-2.5">
                      {analytics.topViolations.map((v, idx) => {
                        const ratio = v.count / analytics.maxTopCount;
                        const barW = Math.max(12, Math.round(ratio * 220));
                        return (
                          <div key={v.title} className="text-xs">
                            <div className="flex justify-between items-start gap-2 mb-1">
                              <span className="font-bold text-gray-800 leading-snug line-clamp-1">
                                {idx + 1}. {v.title}
                              </span>
                              <span className="font-extrabold text-[#2980b9] shrink-0 text-[11px]">
                                {v.count} مرة ({v.pct}%)
                              </span>
                            </div>
                            <svg
                              viewBox="0 0 220 10"
                              className="w-full h-2.5 block"
                              preserveAspectRatio="none"
                            >
                              <rect
                                x="0"
                                y="0"
                                width="220"
                                height="10"
                                rx="5"
                                fill="#e2e8f0"
                              />
                              <rect
                                x={220 - barW}
                                y="0"
                                width={barW}
                                height="10"
                                rx="5"
                                fill={idx === 0 ? '#16a085' : '#2980b9'}
                              />
                            </svg>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="py-8 text-center text-xs text-gray-400 font-semibold">
                      لا توجد مخالفات مسجلة في الأرشيف بعد لعرض الترتيب.
                    </div>
                  )}
                </div>

                <div className="mt-3 pt-2 border-t border-dashed border-gray-200 text-[11px] text-gray-500 flex justify-between items-center">
                  <span>المصدر: قاعدة بيانات السلوك والمواظبة</span>
                  <span className="font-bold text-[#16a085]">
                    تحديث لحظي تلقائي
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Incident Student & Problem Details (shown when not in semester-only mode) */}
        {!isSemesterSummaryOnly && (
          <>
            <div className="overflow-x-auto mb-5">
              <table className="w-full border-collapse border border-gray-300 text-xs md:text-sm">
                <tbody>
                  <tr>
                    <th className="border border-gray-300 bg-[#f0fbfc] text-[#16a085] p-3 text-right font-bold w-1/4">
                      بيانات الطلاب وأولياء الأمور
                    </th>
                    <td
                      id="rep-name"
                      className="border border-gray-300 p-3 text-gray-800"
                    >
                      <div className="space-y-2">
                        {students.map((s, idx) => (
                          <div
                            key={idx}
                            className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-xl bg-gray-50 border border-gray-200"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-gray-900 text-sm">
                                {s.name}
                              </span>
                              <span className="text-xs bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded font-medium">
                                {s.cls}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <div
                                className="flex items-center gap-1 text-xs font-mono bg-white px-2.5 py-1 rounded-lg border border-gray-200 text-gray-700"
                                dir="ltr"
                              >
                                <Phone className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                <span className="font-bold">
                                  {formatPhoneDisplay(s.phone)}
                                </span>
                              </div>

                              <button
                                type="button"
                                onClick={() => handleSendSingleWhatsApp(s)}
                                className="bg-[#25d366] hover:bg-[#128c7e] text-white text-xs font-bold py-1 px-3 rounded-lg flex items-center gap-1 shadow-2xs transition-all active:scale-95 no-print cursor-pointer"
                                title="فتح قوالب الواتساب الذكية لولي الأمر"
                              >
                                <Send className="w-3 h-3" />
                                <span>إرسال واتساب</span>
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </td>
                  </tr>
                  <tr>
                    <th className="border border-gray-300 bg-[#f0fbfc] text-[#16a085] p-3 text-right font-bold">
                      الصف
                    </th>
                    <td
                      id="rep-class"
                      className="border border-gray-300 p-3 text-gray-800 font-bold"
                    >
                      {distinctClasses}
                    </td>
                  </tr>
                  <tr>
                    <th className="border border-gray-300 bg-[#f0fbfc] text-[#16a085] p-3 text-right font-bold">
                      وصف الموقف (المشكلة)
                    </th>
                    <td
                      id="rep-problem"
                      className="border border-gray-300 p-3 text-gray-800 whitespace-pre-line leading-relaxed"
                    >
                      {problem}
                    </td>
                  </tr>
                  <tr>
                    <th className="border border-gray-300 bg-[#ffebee] text-red-800 p-3 text-right font-bold">
                      درجة المخالفة
                    </th>
                    <td
                      id="rep-degree"
                      className="border border-gray-300 p-3 font-extrabold text-red-700 bg-red-50/40"
                    >
                      {degree}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Procedures Table */}
            <h4 className="text-xs md:text-sm font-bold text-[#16a085] border-b border-dashed border-gray-300 pb-2 mb-3">
              الإجراءات التربوية والعلاجية المحددة للجميع (ضع علامة صح أمام
              المنفذ):
            </h4>
            <div className="overflow-x-auto mb-6">
              <table className="w-full border-collapse border border-gray-300 text-xs md:text-sm">
                <thead>
                  <tr className="bg-gray-100 text-[#16a085]">
                    <th className="border border-gray-300 p-2.5 text-center w-14">
                      المنفذ
                    </th>
                    <th className="border border-gray-300 p-2.5 text-center w-24">
                      الإجراء
                    </th>
                    <th className="border border-gray-300 p-2.5 text-right">
                      وصف الإجراء التفصيلي
                    </th>
                  </tr>
                </thead>
                <tbody id="rep-procedures-body">
                  {procedures.map((proc, index) => {
                    const isChecked = checkedProcs[index];
                    return (
                      <tr
                        key={index}
                        className={`transition-colors ${
                          isChecked
                            ? 'bg-emerald-50/70 font-semibold border-emerald-300 text-emerald-950'
                            : 'hover:bg-gray-50 text-gray-700'
                        }`}
                      >
                        <td className="border border-gray-300 p-2.5 text-center">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleProc(index)}
                            className="w-4 h-4 cursor-pointer accent-[#16a085] no-print"
                          />
                          <span className="print-only-inline font-bold text-base text-[#16a085]">
                            {isChecked ? '☑' : '☐'}
                          </span>
                        </td>
                        <td className="border border-gray-300 p-2.5 text-center font-bold text-[#16a085]">
                          الإجراء {index + 1}
                        </td>
                        <td className="border border-gray-300 p-2.5 leading-relaxed">
                          {proc}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* Signatures */}
        <div className="grid grid-cols-3 gap-3 sm:gap-4 text-center mt-8 pt-4 text-xs md:text-sm font-bold text-gray-700">
          <div>
            <div className="text-[#16a085] mb-4">
              {isSemesterSummaryOnly
                ? 'الموجه الطلابي'
                : 'توقيع الطلاب المعنيين'}
            </div>
            {isSemesterSummaryOnly && (
              <div className="text-xs text-gray-800 mb-2">
                عبدالهادي بن محمد المحسن
              </div>
            )}
            <div className="text-gray-400 font-mono">......................</div>
          </div>
          <div>
            <div className="text-[#16a085] mb-4">وكيل شؤون الطلاب</div>
            {isSemesterSummaryOnly && (
              <div className="text-xs text-gray-800 mb-2">
                سلمان علي المشاري
              </div>
            )}
            <div className="text-gray-400 font-mono">......................</div>
          </div>
          <div>
            <div className="text-[#16a085] mb-4">يُعتمد / مدير المدرسة</div>
            {isSemesterSummaryOnly && <div className="mb-2">&nbsp;</div>}
            <div className="text-gray-400 font-mono">......................</div>
          </div>
        </div>

        {/* Fixed A4 Print Footer */}
        <div className="print-fixed-footer">
          الإدارة العامة للتعليم بمحافظة الأحساء — مدرسة الجشة المتوسطة — إعداد
          الموجه الطلابي: عبدالهادي المحسن
        </div>
      </div>

      {/* Buttons Container */}
      <div className="flex flex-wrap justify-center gap-3 mt-6 no-print">
        {!isSaved && !isSemesterSummaryOnly && (
          <button
            id="btnSaveArchive"
            onClick={onSaveToArchive}
            className="flex-1 min-w-[200px] bg-[#27ae60] hover:bg-[#219653] text-white py-3.5 px-5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-md hover:shadow-lg transition-all active:scale-95 cursor-pointer"
          >
            <FileCheck className="w-5 h-5 shrink-0" />
            <span>✅ الحفظ والأرشفة في سجل الطلاب</span>
          </button>
        )}

        <button
          id="btnExportPDF"
          type="button"
          disabled={isGeneratingPdf}
          onClick={handleExportOrSharePDF}
          className="flex-1 min-w-[175px] bg-[#e74c3c] hover:bg-[#c0392b] text-white py-3.5 px-5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-md hover:shadow-lg transition-all active:scale-95 disabled:opacity-70 cursor-pointer"
          title="توليد ملف PDF رسمي ومشاركته مباشرة عبر واتساب على الجوال أو تنزيله"
        >
          {isGeneratingPdf ? (
            <Loader2 className="w-5 h-5 shrink-0 animate-spin" />
          ) : (
            <Share2 className="w-5 h-5 shrink-0" />
          )}
          <span>
            {isGeneratingPdf
              ? 'جاري تجهيز PDF...'
              : 'مشاركة PDF (واتساب)'}
          </span>
        </button>

        {!isSemesterSummaryOnly && (
          <>
            <button
              id="btnExportWord"
              onClick={handleExportWord}
              className="flex-1 min-w-[130px] bg-[#2980b9] hover:bg-[#2471a3] text-white py-3.5 px-5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-md hover:shadow-lg transition-all active:scale-95 cursor-pointer"
            >
              <FileCode className="w-5 h-5 shrink-0" />
              <span>تصدير Word</span>
            </button>

            <button
              id="btnWhatsApp"
              onClick={handleWhatsAppClick}
              className="flex-1 min-w-[200px] bg-[#25d366] hover:bg-[#128c7e] text-white py-3.5 px-5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-md hover:shadow-lg transition-all active:scale-95 cursor-pointer"
            >
              <Send className="w-5 h-5 shrink-0" />
              <span>قوالب الواتساب الذكية</span>
            </button>
          </>
        )}

        <button
          id="btnPrintReport"
          onClick={handleDirectPrint}
          className="bg-gray-700 hover:bg-gray-800 text-white py-3.5 px-5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-md hover:shadow-lg transition-all active:scale-95 cursor-pointer"
          title="طباعة التقرير مباشرة داخل الصفحة"
        >
          <Printer className="w-5 h-5 shrink-0" />
          <span>طباعة</span>
        </button>
      </div>
    </div>
  );
};
