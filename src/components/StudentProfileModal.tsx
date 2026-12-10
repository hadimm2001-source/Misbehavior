import React, { useMemo, useState, useEffect } from 'react';
import {
  X,
  Printer,
  FileText,
  Phone,
  Send,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  ArrowUpDown,
  Eye,
  FileSignature,
  MailCheck,
  Users,
  Share2,
  Loader2
} from 'lucide-react';
import { ArchiveRecord, Student } from '../types.ts';
import { formatPhoneDisplay, openWhatsAppChat } from '../utils/phoneUtils.ts';
import {
  buildStudentCaseReportHtml,
  generatePdfFromCleanHtml,
  printHtmlDocument
} from '../utils/pdfExport.ts';
import { extractBaseProblem, getSuggestedNextProcedure } from './ProceduresModal.tsx';
import { OfficialFormType } from './OfficialFormsModal.tsx';

interface StudentProfileModalProps {
  isOpen: boolean;
  studentName: string | null;
  studentClassHint?: string;
  studentPhoneHint?: string;
  archive: ArchiveRecord[];
  allStudents: Student[];
  onClose: () => void;
  onViewProcedures?: (record: ArchiveRecord) => void;
  onOpenOfficialForm?: (record: ArchiveRecord, formType: OfficialFormType) => void;
}

export const StudentProfileModal: React.FC<StudentProfileModalProps> = ({
  isOpen,
  studentName,
  studentClassHint,
  studentPhoneHint,
  archive = [],
  allStudents = [],
  onClose,
  onViewProcedures,
  onOpenOfficialForm
}) => {
  const [sortAsc, setSortAsc] = useState<boolean>(true);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState<boolean>(false);

  useEffect(() => {
    const cleanupPrintClass = () => {
      document.body.classList.remove('print-mode-student-profile');
    };
    window.addEventListener('afterprint', cleanupPrintClass);
    return () => {
      window.removeEventListener('afterprint', cleanupPrintClass);
      cleanupPrintClass();
    };
  }, []);

  const studentInfo = useMemo(() => {
    if (!studentName) return null;
    const trimmed = studentName.trim();
    const fromDirectory = allStudents.find((s) => s.name.trim() === trimmed);
    const records = archive.filter((r) => r.name.trim() === trimmed);

    // Chronological oldest -> newest for accurate sequence numbering
    const chronologicalAsc = [...records].sort(
      (a, b) => (a.timestamp || 0) - (b.timestamp || 0)
    );

    const cls =
      fromDirectory?.class ||
      studentClassHint ||
      chronologicalAsc[chronologicalAsc.length - 1]?.cls ||
      'غير محدد';

    const phone =
      fromDirectory?.phone ||
      studentPhoneHint ||
      chronologicalAsc.find((r) => r.phone)?.phone ||
      '';

    // Frequency of base problems
    const problemCounts = new Map<string, number>();
    const degreeCounts = new Map<string, number>();
    chronologicalAsc.forEach((rec) => {
      const base = extractBaseProblem(rec.problem) || rec.problem;
      problemCounts.set(base, (problemCounts.get(base) || 0) + 1);
      if (rec.degree) {
        degreeCounts.set(rec.degree, (degreeCounts.get(rec.degree) || 0) + 1);
      }
    });

    let topProblem = 'لا يوجد';
    let topProblemCount = 0;
    problemCounts.forEach((cnt, prob) => {
      if (cnt > topProblemCount) {
        topProblemCount = cnt;
        topProblem = prob;
      }
    });

    return {
      name: trimmed,
      cls,
      phone,
      chronologicalAsc,
      totalCount: chronologicalAsc.length,
      topProblem,
      topProblemCount,
      degreeSummary: Array.from(degreeCounts.entries())
    };
  }, [studentName, allStudents, archive, studentClassHint, studentPhoneHint]);

  if (!isOpen || !studentInfo) return null;

  const displayedRecords = sortAsc
    ? studentInfo.chronologicalAsc
    : [...studentInfo.chronologicalAsc].reverse();

  const todayStr = new Date().toLocaleDateString('ar-SA');

  const handlePrintCaseReport = () => {
    const html = buildStudentCaseReportHtml({
      name: studentInfo.name,
      cls: studentInfo.cls,
      phone: studentInfo.phone,
      chronologicalRecords: studentInfo.chronologicalAsc
    });
    printHtmlDocument(html);
  };

  const handleExportOrShareCasePdf = async () => {
    if (isGeneratingPdf) return;

    setIsGeneratingPdf(true);
    const start = Date.now();
    try {
      const cleanStdName = studentInfo.name.replace(/\s+/g, '_');
      const html = buildStudentCaseReportHtml({
        name: studentInfo.name,
        cls: studentInfo.cls,
        phone: studentInfo.phone,
        chronologicalRecords: studentInfo.chronologicalAsc
      });
      await generatePdfFromCleanHtml({
        html,
        fileName: `تقرير_حالة_${cleanStdName}.pdf`,
        title: `تقرير حالة طالب — ${studentInfo.name}`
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

  const handleWhatsAppGuardian = () => {
    const msg = `السلام عليكم ورحمة الله وبركاته
المكرم ولي أمر الطالب / ${studentInfo.name} المحترم (الصف: ${studentInfo.cls})
تحية طيبة من مدرسة الجشة المتوسطة،
نود التواصل معكم لمتابعة الملف السلوكي والتربوي لابنكم (إجمالي الملاحظات المسجلة: ${studentInfo.totalCount}).
شاكرين ومقدرين كريم تعاونكم معنا لما فيه مصلحة الطالب.

*مدرسة الجشة المتوسطة*
*الموجه الطلابي: عبدالهادي بن محمد المحسن*`;
    openWhatsAppChat(studentInfo.phone, msg);
  };

  return (
    <>
      {/* Screen Modal */}
      <div
        id="studentProfileModal"
        className="fixed inset-0 bg-black/60 z-50 p-2.5 sm:p-5 overflow-y-auto flex items-start sm:items-center justify-center backdrop-blur-xs animate-fadeIn no-print"
        onClick={onClose}
      >
        <div
          className="modal-card-landscape bg-white max-w-4xl w-full my-auto rounded-2xl p-3.5 sm:p-6 shadow-2xl border border-emerald-100 flex flex-col max-h-[92dvh]"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Modal Header */}
          <div className="flex justify-between items-start gap-3 border-b border-emerald-100 pb-3.5 mb-4 shrink-0">
            <div className="min-w-0">
              <h3 className="text-base sm:text-xl font-black text-[#16a085] flex items-center gap-2">
                <FileText className="w-5 h-5 text-[#16a085] shrink-0" />
                <span className="truncate">الملف السلوكي التراكمي للطالب</span>
              </h3>
              <p className="text-xs text-gray-500 mt-0.5">
                السجل الزمني الكامل للمخالفات والإجراءات التربوية المتخذة — مدرسة الجشة المتوسطة
              </p>
            </div>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600 p-1.5 rounded-lg transition-colors cursor-pointer shrink-0"
              title="إغلاق"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Student Summary Card */}
          <div className="bg-gradient-to-l from-emerald-50/90 to-cyan-50/60 border border-[#b2ebf2] rounded-2xl p-4 mb-4 shrink-0">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base sm:text-lg font-extrabold text-[#2c3e50]">
                    {studentInfo.name}
                  </span>
                  <span className="bg-[#16a085] text-white text-xs font-bold px-2.5 py-0.5 rounded-full">
                    {studentInfo.cls}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs text-gray-600">
                  <span
                    className="inline-flex items-center gap-1 font-mono bg-white px-2.5 py-1 rounded-lg border border-emerald-200 text-gray-700"
                    dir="ltr"
                  >
                    <Phone className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="font-bold">
                      {formatPhoneDisplay(studentInfo.phone)}
                    </span>
                  </span>

                  {studentInfo.degreeSummary.map(([deg, cnt]) => (
                    <span
                      key={deg}
                      className="bg-red-50 text-red-700 border border-red-200 px-2.5 py-0.5 rounded-full font-bold text-[11px]"
                    >
                      {deg}: {cnt}
                    </span>
                  ))}
                </div>
              </div>

              {/* Top Action Buttons */}
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isGeneratingPdf}
                  onClick={handleExportOrShareCasePdf}
                  className="min-h-[40px] bg-[#e74c3c] hover:bg-[#c0392b] text-white text-xs sm:text-sm font-bold py-2 px-3.5 rounded-xl flex items-center gap-1.5 shadow-sm transition-all active:scale-95 disabled:opacity-75 cursor-pointer"
                  title="تحويل تقرير حالة الطالب إلى PDF وإرساله مباشرة عبر واتساب"
                >
                  {isGeneratingPdf ? (
                    <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
                  ) : (
                    <Share2 className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {isGeneratingPdf
                      ? 'جاري تجهيز PDF...'
                      : 'مشاركة PDF (واتساب)'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handlePrintCaseReport}
                  className="min-h-[40px] bg-[#16a085] hover:bg-[#138d75] text-white text-xs sm:text-sm font-bold py-2 px-3.5 rounded-xl flex items-center gap-1.5 shadow-sm transition-all active:scale-95 cursor-pointer"
                  title="طباعة تقرير حالة طالب رسمي بمقاس A4"
                >
                  <Printer className="w-4 h-4 shrink-0" />
                  <span>طباعة</span>
                </button>

                <button
                  type="button"
                  onClick={handleWhatsAppGuardian}
                  className="min-h-[40px] bg-[#25d366] hover:bg-[#128c7e] text-white text-xs sm:text-sm font-bold py-2 px-3.5 rounded-xl flex items-center gap-1.5 shadow-sm transition-all active:scale-95 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5 shrink-0" />
                  <span>تواصل واتساب</span>
                </button>
              </div>
            </div>

            {/* Quick KPI row inside student profile */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mt-3.5 pt-3 border-t border-emerald-200/60 text-xs">
              <div className="bg-white/90 rounded-xl p-2.5 border border-emerald-100 flex items-center justify-between">
                <span className="text-gray-500 font-semibold">إجمالي المخالفات المسجلة:</span>
                <span
                  className={`font-black text-sm px-2.5 py-0.5 rounded-full ${
                    studentInfo.totalCount >= 2
                      ? 'bg-red-100 text-red-700'
                      : studentInfo.totalCount === 1
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-emerald-100 text-emerald-700'
                  }`}
                >
                  {studentInfo.totalCount}
                </span>
              </div>

              <div className="bg-white/90 rounded-xl p-2.5 border border-emerald-100 flex items-center justify-between gap-2 sm:col-span-2 min-w-0">
                <span className="text-gray-500 font-semibold shrink-0">
                  أكثر مخالفة تكررت لدى الطالب:
                </span>
                <span className="font-bold text-[#16a085] truncate">
                  {studentInfo.totalCount > 0
                    ? `${studentInfo.topProblem} (${studentInfo.topProblemCount})`
                    : 'سجل سلوكي نقي — لا توجد مخالفات'}
                </span>
              </div>
            </div>
            {/* Quick Official Forms Bar for Latest Record */}
            {onOpenOfficialForm && studentInfo.chronologicalAsc.length > 0 && (
              <div className="mt-3 pt-3 border-t border-emerald-200/60 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-extrabold text-[#16a085] flex items-center gap-1.5">
                  <FileSignature className="w-4 h-4" />
                  <span>النماذج الرسمية الجاهزة للطباعة (A4):</span>
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onOpenOfficialForm(
                        studentInfo.chronologicalAsc[
                          studentInfo.chronologicalAsc.length - 1
                        ],
                        'pledge'
                      )
                    }
                    className="bg-white hover:bg-emerald-50 text-[#16a085] border border-emerald-300 px-2.5 py-1.5 rounded-lg font-bold flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <FileSignature className="w-3.5 h-3.5" />
                    <span>تعهد خطي للطالب</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenOfficialForm(
                        studentInfo.chronologicalAsc[
                          studentInfo.chronologicalAsc.length - 1
                        ],
                        'summons'
                      )
                    }
                    className="bg-white hover:bg-cyan-50 text-[#2980b9] border border-[#b2ebf2] px-2.5 py-1.5 rounded-lg font-bold flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <MailCheck className="w-3.5 h-3.5" />
                    <span>استدعاء ولي أمر</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenOfficialForm(
                        studentInfo.chronologicalAsc[
                          studentInfo.chronologicalAsc.length - 1
                        ],
                        'referral'
                      )
                    }
                    className="bg-white hover:bg-amber-50 text-amber-800 border border-amber-300 px-2.5 py-1.5 rounded-lg font-bold flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>إحالة للجنة التوجيه</span>
                  </button>
                </div>
              </div>
            )}
          </div>
          {studentInfo.totalCount > 0 && (
            <div className="flex items-center justify-between mb-2.5 shrink-0 text-xs">
              <span className="font-bold text-gray-600 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#16a085]" />
                <span>التسلسل الزمني للمخالفات المرصودة:</span>
              </span>
              <button
                type="button"
                onClick={() => setSortAsc((prev) => !prev)}
                className="text-[#16a085] hover:bg-emerald-50 px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 border border-emerald-200 transition-colors cursor-pointer"
              >
                <ArrowUpDown className="w-3.5 h-3.5" />
                <span>{sortAsc ? 'مرتب: الأقدم إلى الأحدث' : 'مرتب: الأحدث إلى الأقدم'}</span>
              </button>
            </div>
          )}

          {/* Chronological Violations List */}
          <div className="flex-1 overflow-y-auto space-y-3 pr-0.5">
            {displayedRecords.length > 0 ? (
              displayedRecords.map((rec) => {
                const chronologicalIndex =
                  studentInfo.chronologicalAsc.findIndex((r) => r.id === rec.id) + 1;
                const suggested = getSuggestedNextProcedure(
                  rec.degree,
                  chronologicalIndex,
                  rec.procedures
                );

                return (
                  <div
                    key={rec.id}
                    className="bg-gray-50/70 hover:bg-emerald-50/30 border border-gray-200 rounded-xl p-3.5 transition-colors"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="bg-[#16a085] text-white text-xs font-bold px-2.5 py-0.5 rounded-lg">
                          المخالفة #{chronologicalIndex}
                        </span>
                        <span className="font-mono text-xs text-gray-600 bg-white px-2.5 py-0.5 rounded-lg border border-gray-200">
                          📅 {rec.date}
                        </span>
                        <span className="bg-red-50 text-red-700 border border-red-200 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                          {rec.degree}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {onOpenOfficialForm && (
                          <button
                            type="button"
                            onClick={() => onOpenOfficialForm(rec, 'pledge')}
                            className="bg-emerald-50 hover:bg-emerald-100 text-[#16a085] border border-emerald-200 px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
                            title="طباعة النماذج الرسمية لهذه المخالفة (تعهد / استدعاء / إحالة)"
                          >
                            <FileSignature className="w-3.5 h-3.5" />
                            <span>النماذج الرسمية</span>
                          </button>
                        )}
                        {onViewProcedures && (
                          <button
                            type="button"
                            onClick={() => onViewProcedures(rec)}
                            className="bg-[#e0f7fa] hover:bg-[#b2ebf2] text-[#16a085] border border-[#b2ebf2] px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>كامل الإجراءات</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="text-xs sm:text-sm font-bold text-[#2c3e50] whitespace-pre-line leading-relaxed mb-2">
                      {rec.problem}
                    </p>

                    <div className="text-xs bg-white border border-emerald-100 rounded-lg p-2.5 text-gray-700">
                      <span className="font-bold text-[#27ae60]">
                        الإجراء النظامي المعتمد (الإجراء {suggested.stepNumber}):{' '}
                      </span>
                      <span>{suggested.procedureText}</span>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="py-10 text-center bg-emerald-50/40 rounded-2xl border border-dashed border-emerald-200">
                <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
                <p className="font-bold text-emerald-800 text-sm">
                  لا توجد أي مخالفات سلوكية مسجلة على هذا الطالب في الأرشيف.
                </p>
                <p className="text-xs text-gray-500 mt-1">
                  يمكنك طباعة تقرير حالة طالب يوضح خلو سجله السلوكي من الملاحظات.
                </p>
              </div>
            )}
          </div>

          {/* Modal Footer with Bottom PDF Share, Print & Close */}
          <div className="pt-3 mt-4 border-t border-gray-200 flex flex-wrap justify-between items-center gap-2 shrink-0">
            <span className="text-[11px] text-gray-500 font-medium">
              إعداد الموجه الطلابي: عبدالهادي المحسن
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isGeneratingPdf}
                onClick={handleExportOrShareCasePdf}
                className="min-h-[38px] bg-[#e74c3c] hover:bg-[#c0392b] text-white text-xs font-bold py-2 px-3.5 rounded-xl flex items-center gap-1.5 shadow-sm transition-all active:scale-95 disabled:opacity-75 cursor-pointer"
              >
                {isGeneratingPdf ? (
                  <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
                ) : (
                  <Share2 className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>
                  {isGeneratingPdf
                    ? 'جاري تجهيز PDF...'
                    : 'مشاركة PDF (واتساب)'}
                </span>
              </button>

              <button
                type="button"
                onClick={handlePrintCaseReport}
                className="min-h-[38px] bg-[#16a085] hover:bg-[#138d75] text-white text-xs font-bold py-2 px-3.5 rounded-xl flex items-center gap-1.5 shadow-sm transition-all active:scale-95 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 shrink-0" />
                <span>طباعة</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="min-h-[38px] bg-gray-600 hover:bg-gray-700 text-white text-xs font-bold py-2 px-4 rounded-xl transition-all cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Dedicated In-Page A4 RTL Print Sheet for Student Case Report (NO window.open) */}
      <div
        id="student-profile-print-sheet"
        dir="rtl"
        className="hidden bg-white text-[#2c3e50] font-['Tajawal'] overflow-hidden w-full"
      >
        {/* Official Header */}
        <div className="flex justify-between items-center border-b-2 border-[#16a085] pb-3 mb-5">
          <div className="text-right leading-relaxed font-bold text-xs text-gray-800">
            المملكة العربية السعودية
            <br />
            وزارة التعليم
            <br />
            إدارة التعليم بمحافظة الأحساء
            <br />
            مدرسة الجشة المتوسطة
          </div>

          <div className="text-center">
            <h1 className="text-lg font-black text-[#16a085]">
              تقرير حالة طالب (الملف السلوكي التراكمي)
            </h1>
            <p className="text-xs text-gray-600 font-semibold mt-0.5">
              وفق قواعد السلوك والمواظبة المعتمدة
            </p>
          </div>

          <div className="text-left text-xs text-gray-700 font-bold leading-relaxed">
            <div>تاريخ التقرير: {todayStr}</div>
            <div>عدد السجلات: ({studentInfo.totalCount})</div>
          </div>
        </div>

        {/* Student Metadata Table */}
        <table className="w-full border-collapse border border-gray-300 text-xs mb-5">
          <tbody>
            <tr>
              <th className="border border-gray-300 bg-[#f0fbfc] text-[#16a085] p-2.5 text-right font-bold w-1/5">
                اسم الطالب
              </th>
              <td className="border border-gray-300 p-2.5 font-extrabold text-gray-900 w-2/5">
                {studentInfo.name}
              </td>
              <th className="border border-gray-300 bg-[#f0fbfc] text-[#16a085] p-2.5 text-right font-bold w-1/5">
                الصف الدراسي
              </th>
              <td className="border border-gray-300 p-2.5 font-bold text-gray-800 w-1/5">
                {studentInfo.cls}
              </td>
            </tr>
            <tr>
              <th className="border border-gray-300 bg-[#f0fbfc] text-[#16a085] p-2.5 text-right font-bold">
                جوال ولي الأمر
              </th>
              <td className="border border-gray-300 p-2.5 font-mono font-bold" dir="ltr">
                {formatPhoneDisplay(studentInfo.phone)}
              </td>
              <th className="border border-gray-300 bg-[#f0fbfc] text-[#16a085] p-2.5 text-right font-bold">
                إجمالي المخالفات
              </th>
              <td className="border border-gray-300 p-2.5 font-extrabold text-red-700">
                {studentInfo.totalCount} مخالفة
              </td>
            </tr>
          </tbody>
        </table>

        {/* Chronological Violations Table */}
        <h2 className="text-xs font-extrabold text-[#16a085] mb-2 pb-1 border-b border-dashed border-gray-300">
          سجل المخالفات السلوكية والإجراءات التربوية المتخذة (مرتبة زمنياً):
        </h2>

        {studentInfo.chronologicalAsc.length > 0 ? (
          <table className="w-full border-collapse border border-gray-300 text-xs mb-6">
            <thead>
              <tr className="bg-[#f0fbfc] text-[#16a085]">
                <th className="border border-gray-300 p-2 text-center w-10">م</th>
                <th className="border border-gray-300 p-2 text-center w-24">التاريخ</th>
                <th className="border border-gray-300 p-2 text-right">
                  المشكلة السلوكية المرصودة
                </th>
                <th className="border border-gray-300 p-2 text-center w-24">الدرجة</th>
                <th className="border border-gray-300 p-2 text-right w-1/3">
                  الإجراء النظامي المتخذ
                </th>
              </tr>
            </thead>
            <tbody>
              {studentInfo.chronologicalAsc.map((rec, idx) => {
                const suggested = getSuggestedNextProcedure(
                  rec.degree,
                  idx + 1,
                  rec.procedures
                );
                return (
                  <tr key={rec.id || idx}>
                    <td className="border border-gray-300 p-2 text-center font-bold">
                      {idx + 1}
                    </td>
                    <td className="border border-gray-300 p-2 text-center font-mono">
                      {rec.date}
                    </td>
                    <td className="border border-gray-300 p-2 text-right whitespace-pre-line leading-relaxed">
                      {rec.problem}
                    </td>
                    <td className="border border-gray-300 p-2 text-center font-bold text-red-700">
                      {rec.degree}
                    </td>
                    <td className="border border-gray-300 p-2 text-right leading-relaxed">
                      {rec.procedures && rec.procedures.length > 0
                        ? rec.procedures.slice(0, 2).join(' — ')
                        : suggested.procedureText}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <div className="border border-gray-300 rounded-lg p-5 text-center text-xs font-bold text-emerald-800 mb-6">
            لم تُسجل على الطالب المذكور أي مخالفات سلوكية في أرشيف المدرسة حتى تاريخه.
          </div>
        )}

        {/* Counselor Notes Box */}
        <div className="border border-gray-300 rounded-lg p-3 mb-8 text-xs">
          <div className="font-bold text-[#16a085] mb-4">
            توصيات ومرئيات الموجه الطلابي:
          </div>
          <div className="border-b border-dotted border-gray-300 mb-4 h-4" />
          <div className="border-b border-dotted border-gray-300 mb-2 h-4" />
        </div>

        {/* Signatures */}
        <div className="grid grid-cols-3 gap-2 items-stretch text-center w-full mt-8 pt-2 text-xs font-bold text-gray-800">
          <div className="flex flex-col justify-between min-h-[90px] px-1">
            <div className="text-[#16a085]">الموجه الطلابي</div>
            <div className="text-gray-700 text-[11px] sm:text-xs my-1">
              عبدالهادي بن محمد المحسن
            </div>
            <div className="border-b-2 border-dotted border-slate-400 w-full mt-4" />
          </div>
          <div className="flex flex-col justify-between min-h-[90px] px-1">
            <div className="text-[#16a085]">وكيل شؤون الطلاب</div>
            <div className="text-gray-700 text-[11px] sm:text-xs my-1">
              سلمان علي المشاري
            </div>
            <div className="border-b-2 border-dotted border-slate-400 w-full mt-4" />
          </div>
          <div className="flex flex-col justify-between min-h-[90px] px-1">
            <div className="text-[#16a085]">مدير المدرسة</div>
            <div className="border-b-2 border-dotted border-slate-400 w-full mt-4" />
          </div>
        </div>

        {/* Fixed Print Footer */}
        <div className="print-fixed-footer">
          مدرسة الجشة المتوسطة — إعداد الموجه الطلابي: عبدالهادي المحسن
        </div>
      </div>
    </>
  );
};
