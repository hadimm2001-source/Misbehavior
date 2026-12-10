import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  X,
  BarChart2,
  Search,
  FileSpreadsheet,
  Printer,
  Share2,
  Loader2,
  FileText,
  Users,
  AlertTriangle,
  CheckCircle2
} from 'lucide-react';
import { ArchiveRecord, Student } from '../types.ts';
import {
  buildStudentStatsReportHtml,
  generatePdfFromCleanHtml,
  printHtmlDocument,
  StudentStatPrintRow
} from '../utils/pdfExport.ts';

interface StudentStatsModalProps {
  isOpen: boolean;
  onClose: () => void;
  archive: ArchiveRecord[];
  allActiveStudents: Student[];
  allKnownStudents: Student[];
  onOpenStudentProfile: (name: string, cls?: string, phone?: string) => void;
}

type GradeFilterType = 'الكل' | 'أول متوسط' | 'ثاني متوسط' | 'ثالث متوسط';

const DEGREE_ORDER: Array<{
  match: string;
  shortLabel: string;
  badgeClass: string;
}> = [
  {
    match: 'الأولى',
    shortLabel: 'أولى',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200'
  },
  {
    match: 'الثانية',
    shortLabel: 'ثانية',
    badgeClass: 'bg-cyan-50 text-cyan-800 border-cyan-200'
  },
  {
    match: 'الثالثة',
    shortLabel: 'ثالثة',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200'
  },
  {
    match: 'الرابعة',
    shortLabel: 'رابعة',
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-200'
  },
  {
    match: 'الخامسة',
    shortLabel: 'خامسة',
    badgeClass: 'bg-red-50 text-red-800 border-red-200'
  },
  {
    match: 'السادسة',
    shortLabel: 'سادسة',
    badgeClass: 'bg-rose-100 text-rose-900 border-rose-300'
  }
];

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

interface AggregatedStudentRow {
  name: string;
  cls: string;
  phone: string;
  totalViolations: number;
  degreeCounts: Map<string, number>;
  degreeBreakdownText: string;
  lastDate: string;
  lastTimestamp: number;
}

export const StudentStatsModal: React.FC<StudentStatsModalProps> = ({
  isOpen,
  onClose,
  archive = [],
  allActiveStudents = [],
  allKnownStudents = [],
  onOpenStudentProfile
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [gradeFilter, setGradeFilter] = useState<GradeFilterType>('الكل');
  const [includeCleanStudents, setIncludeCleanStudents] = useState(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

  // Aggregate violation statistics per student
  const aggregatedRows = useMemo<AggregatedStudentRow[]>(() => {
    const knownMap = new Map<string, Student>();
    allKnownStudents.forEach((s) => {
      knownMap.set(s.name.trim(), s);
    });

    const map = new Map<
      string,
      {
        name: string;
        cls: string;
        phone: string;
        totalViolations: number;
        degreeCounts: Map<string, number>;
        lastDate: string;
        lastTimestamp: number;
      }
    >();

    // Populate all active school students first when clean-record toggle is enabled
    if (includeCleanStudents) {
      allActiveStudents.forEach((std) => {
        const key = std.name.trim();
        if (!key || map.has(key)) return;
        map.set(key, {
          name: key,
          cls: std.class,
          phone: std.phone || '',
          totalViolations: 0,
          degreeCounts: new Map(),
          lastDate: '—',
          lastTimestamp: 0
        });
      });
    }

    // Aggregate all archived violations
    archive.forEach((rec) => {
      const key = rec.name.trim();
      if (!key) return;

      const known = knownMap.get(key);
      let entry = map.get(key);
      if (!entry) {
        entry = {
          name: key,
          cls: rec.cls || known?.class || 'غير محدد',
          phone: rec.phone || known?.phone || '',
          totalViolations: 0,
          degreeCounts: new Map(),
          lastDate: '—',
          lastTimestamp: 0
        };
        map.set(key, entry);
      }

      if (!entry.cls && rec.cls) entry.cls = rec.cls;
      if (!entry.phone && (rec.phone || known?.phone)) {
        entry.phone = rec.phone || known?.phone || '';
      }

      entry.totalViolations += 1;

      const matchedDeg = DEGREE_ORDER.find(
        (d) => rec.degree && rec.degree.includes(d.match)
      );
      if (matchedDeg) {
        entry.degreeCounts.set(
          matchedDeg.shortLabel,
          (entry.degreeCounts.get(matchedDeg.shortLabel) || 0) + 1
        );
      } else if (rec.degree) {
        entry.degreeCounts.set(
          rec.degree,
          (entry.degreeCounts.get(rec.degree) || 0) + 1
        );
      }

      const recTs = Number(rec.timestamp) || 0;
      if (recTs >= entry.lastTimestamp) {
        entry.lastTimestamp = recTs;
        entry.lastDate = rec.date || '—';
      }
    });

    const list: AggregatedStudentRow[] = Array.from(map.values()).map(
      (item) => {
        const parts: string[] = [];
        DEGREE_ORDER.forEach((d) => {
          const cnt = item.degreeCounts.get(d.shortLabel) || 0;
          if (cnt > 0) {
            parts.push(`${d.shortLabel} (${cnt})`);
          }
        });
        item.degreeCounts.forEach((cnt, label) => {
          if (!DEGREE_ORDER.some((d) => d.shortLabel === label) && cnt > 0) {
            parts.push(`${label} (${cnt})`);
          }
        });

        return {
          ...item,
          degreeBreakdownText:
            item.totalViolations === 0
              ? 'سجل نظيف'
              : parts.join(' / ') || `${item.totalViolations}`
        };
      }
    );

    // Default descending sort: highest violations first, then latest date, then Arabic alphabetical
    return list.sort((a, b) => {
      if (b.totalViolations !== a.totalViolations) {
        return b.totalViolations - a.totalViolations;
      }
      if (b.lastTimestamp !== a.lastTimestamp) {
        return b.lastTimestamp - a.lastTimestamp;
      }
      return a.name.localeCompare(b.name, 'ar');
    });
  }, [archive, allActiveStudents, allKnownStudents, includeCleanStudents]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return aggregatedRows.filter((row) => {
      const matchGrade =
        gradeFilter === 'الكل' || classifyGradeLevel(row.cls) === gradeFilter;
      const matchSearch =
        !q ||
        row.name.toLowerCase().includes(q) ||
        row.cls.toLowerCase().includes(q);
      return matchGrade && matchSearch;
    });
  }, [aggregatedRows, gradeFilter, searchQuery]);

  const summaryStats = useMemo(() => {
    const studentsWithViolations = filteredRows.filter(
      (r) => r.totalViolations > 0
    ).length;
    const totalViolations = filteredRows.reduce(
      (sum, r) => sum + r.totalViolations,
      0
    );
    const repeatOffenders = filteredRows.filter(
      (r) => r.totalViolations >= 2
    ).length;
    return {
      studentsWithViolations,
      totalViolations,
      repeatOffenders
    };
  }, [filteredRows]);

  if (!isOpen) return null;

  const handleExportExcel = () => {
    if (filteredRows.length === 0) return;

    const headers = [
      'الترتيب',
      'اسم الطالب',
      'الصف',
      'إجمالي المخالفات المسجلة',
      'تفصيل الدرجات',
      'آخر تاريخ مخالفة'
    ];

    const dataRows = filteredRows.map((row, idx) => [
      idx + 1,
      row.name,
      row.cls,
      row.totalViolations,
      row.degreeBreakdownText,
      row.lastDate
    ]);

    const worksheet = XLSX.utils.aoa_to_sheet([headers, ...dataRows]);
    worksheet['!views'] = [{ rightToLeft: true }];
    worksheet['!cols'] = [
      { wch: 10 },
      { wch: 30 },
      { wch: 20 },
      { wch: 24 },
      { wch: 32 },
      { wch: 18 }
    ];

    const workbook = XLSX.utils.book_new();
    workbook.Workbook = { Views: [{ RTL: true }] };
    XLSX.utils.book_append_sheet(workbook, worksheet, 'إحصائية الطلاب');

    const dateStamp = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(
      workbook,
      `إحصائية_مخالفات_الطلاب_مدرسة_الجشة_${dateStamp}.xlsx`
    );
  };

  const buildReportHtmlForCurrentRows = () => {
    const printRows: StudentStatPrintRow[] = filteredRows.map((r, idx) => ({
      rank: idx + 1,
      name: r.name,
      cls: r.cls,
      totalViolations: r.totalViolations,
      degreeBreakdownText: r.degreeBreakdownText,
      lastDate: r.lastDate
    }));

    return buildStudentStatsReportHtml({
      rows: printRows,
      gradeLabel:
        gradeFilter === 'الكل' ? 'جميع الصفوف الدراسية' : gradeFilter,
      includeCleanRecords: includeCleanStudents,
      totalViolationsCount: summaryStats.totalViolations
    });
  };

  const handlePrintStats = () => {
    const html = buildReportHtmlForCurrentRows();
    printHtmlDocument(html);
  };

  const handleSharePdfStats = async () => {
    if (isGeneratingPdf) return;
    setIsGeneratingPdf(true);
    const start = Date.now();
    try {
      const html = buildReportHtmlForCurrentRows();
      const dateStamp = new Date().toISOString().slice(0, 10);
      await generatePdfFromCleanHtml({
        html,
        fileName: `إحصائية_مخالفات_الطلاب_${dateStamp}.pdf`,
        title: 'الإحصائية التراكمية لمخالفات الطلاب — مدرسة الجشة المتوسطة',
        allowMultiPage: true
      });
    } catch {
      // Error toast is already handled by generatePdfFromCleanHtml
    } finally {
      const elapsed = Date.now() - start;
      setTimeout(() => {
        setIsGeneratingPdf(false);
      }, Math.max(0, 500 - elapsed));
    }
  };

  return (
    <div
      id="studentStatsModal"
      className="fixed inset-0 bg-black/60 z-50 p-2.5 sm:p-5 overflow-y-auto flex items-start sm:items-center justify-center backdrop-blur-xs animate-fadeIn no-print"
      onClick={onClose}
    >
      <div
        className="modal-card-landscape bg-white max-w-5xl w-full my-auto rounded-2xl p-3.5 sm:p-6 shadow-2xl border border-emerald-100 flex flex-col max-h-[92dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header & Export/Print Toolbar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-emerald-100 pb-3.5 mb-4 shrink-0">
          <div className="min-w-0">
            <h3 className="text-base sm:text-xl font-black text-[#16a085] flex items-center gap-2">
              <BarChart2 className="w-5 h-5 shrink-0" />
              <span>الإحصائية التراكمية لمخالفات الطلاب</span>
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              ترتيب تنازلي للطلاب من الأكثر مخالفات إلى الأقل لرصد الحالات التي تتطلب تدخلاً علاجياً عاجلاً
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={filteredRows.length === 0}
              onClick={handleExportExcel}
              className="min-h-[38px] bg-[#27ae60] hover:bg-[#219653] text-white text-xs font-bold py-2 px-3.5 rounded-xl flex items-center gap-1.5 shadow-sm transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
              title="تصدير جدول إحصائية الطلاب المصفّى حالياً إلى ملف Excel"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span>تصدير Excel (.xlsx)</span>
            </button>

            <button
              type="button"
              disabled={isGeneratingPdf || filteredRows.length === 0}
              onClick={handleSharePdfStats}
              className="min-h-[38px] bg-[#e74c3c] hover:bg-[#c0392b] text-white text-xs font-bold py-2 px-3.5 rounded-xl flex items-center gap-1.5 shadow-sm transition-all active:scale-95 disabled:opacity-60 cursor-pointer"
              title="توليد ملف PDF للمشاركة عبر واتساب أو الحفظ"
            >
              {isGeneratingPdf ? (
                <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
              ) : (
                <Share2 className="w-4 h-4 shrink-0" />
              )}
              <span>
                {isGeneratingPdf ? 'جاري تجهيز PDF...' : 'مشاركة PDF'}
              </span>
            </button>

            <button
              type="button"
              disabled={filteredRows.length === 0}
              onClick={handlePrintStats}
              className="min-h-[38px] bg-[#16a085] hover:bg-[#138d75] text-white text-xs font-bold py-2 px-3.5 rounded-xl flex items-center gap-1.5 shadow-sm transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
              title="طباعة كشف إحصائية الطلاب بمقاس A4 RTL"
            >
              <Printer className="w-4 h-4 shrink-0" />
              <span>طباعة / PDF</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600 p-1.5 rounded-lg transition-colors cursor-pointer"
              title="إغلاق"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Summary KPI Chips & Clean-Record Toggle */}
        <div className="space-y-3 mb-4 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="bg-emerald-50 text-[#16a085] border border-emerald-200 px-3 py-1 rounded-full font-bold flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" />
                <span>الطلاب المعروضون: {filteredRows.length}</span>
              </span>
              <span className="bg-cyan-50 text-[#2980b9] border border-[#b2ebf2] px-3 py-1 rounded-full font-bold">
                إجمالي المخالفات: {summaryStats.totalViolations}
              </span>
              {summaryStats.repeatOffenders > 0 && (
                <span className="bg-red-50 text-red-700 border border-red-200 px-3 py-1 rounded-full font-bold flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>
                    حالات تكرار (مرتان فأكثر): {summaryStats.repeatOffenders}
                  </span>
                </span>
              )}
            </div>

            <label className="inline-flex items-center gap-2 bg-gray-50 hover:bg-emerald-50/70 border border-gray-200 px-3 py-1.5 rounded-xl cursor-pointer select-none transition-colors">
              <input
                type="checkbox"
                checked={includeCleanStudents}
                onChange={(e) => setIncludeCleanStudents(e.target.checked)}
                className="w-4 h-4 accent-[#16a085] cursor-pointer"
              />
              <span className="font-bold text-gray-700 text-xs">
                عرض جميع طلاب المدرسة (بمن فيهم أصحاب السجل النظيف 0 مخالفات)
              </span>
            </label>
          </div>

          {/* Grade Quick Filter + Student Name Search */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 items-center bg-gray-50/80 border border-[#b2ebf2]/70 rounded-xl p-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                ['الكل', 'أول متوسط', 'ثاني متوسط', 'ثالث متوسط'] as const
              ).map((grade) => (
                <button
                  key={grade}
                  type="button"
                  onClick={() => setGradeFilter(grade)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    gradeFilter === grade
                      ? 'bg-[#16a085] text-white shadow-2xs'
                      : 'bg-white text-gray-700 border border-gray-200 hover:bg-emerald-50'
                  }`}
                >
                  {grade}
                </button>
              ))}
            </div>

            <div className="relative min-w-0">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث باسم الطالب أو الفصل..."
                className="w-full max-w-full min-w-0 p-2.5 pr-9 border border-[#b2ebf2] rounded-xl text-base lg:text-sm bg-white focus:outline-none focus:border-[#16a085]"
              />
              <Search className="w-4 h-4 text-gray-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>
        </div>

        {/* Statistics Table */}
        <div className="flex-1 overflow-auto overscroll-x-contain border border-gray-200 rounded-xl bg-white touch-pan-x">
          <table className="w-full border-collapse text-xs md:text-sm text-center min-w-[780px]">
            <thead className="sticky top-0 bg-[#16a085] text-white font-bold z-10 shadow-xs">
              <tr>
                <th className="p-3 w-16">الترتيب</th>
                <th className="p-3 text-right">
                  اسم الطالب (اضغط للملف السلوكي)
                </th>
                <th className="p-3 w-36">الصف</th>
                <th className="p-3 w-32">إجمالي المخالفات</th>
                <th className="p-3 text-right">تفصيل الدرجات</th>
                <th className="p-3 w-28">آخر تاريخ مخالفة</th>
                <th className="p-3 w-32">الملف السلوكي</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 text-gray-700">
              {filteredRows.length > 0 ? (
                filteredRows.map((row, idx) => (
                  <tr
                    key={row.name}
                    className={`hover:bg-emerald-50/50 transition-colors ${
                      idx % 2 === 0 ? 'bg-white' : 'bg-gray-50/50'
                    }`}
                  >
                    <td className="p-3 font-mono font-bold text-gray-500">
                      {idx + 1}
                    </td>

                    <td className="p-3 text-right font-bold">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenStudentProfile(row.name, row.cls, row.phone)
                        }
                        className="text-right font-bold text-[#16a085] hover:text-[#138d75] hover:underline transition-colors cursor-pointer"
                        title="فتح الملف السلوكي التراكمي للطالب"
                      >
                        {row.name}
                      </button>
                    </td>

                    <td className="p-3 font-medium text-gray-600 whitespace-nowrap">
                      <span className="bg-gray-100 text-gray-700 px-2.5 py-0.5 rounded-md text-xs">
                        {row.cls}
                      </span>
                    </td>

                    <td className="p-3">
                      <span
                        className={`inline-flex items-center justify-center min-w-[34px] px-2.5 py-0.5 rounded-full font-black text-xs border ${
                          row.totalViolations >= 2
                            ? 'bg-red-50 text-red-700 border-red-200'
                            : row.totalViolations === 1
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        {row.totalViolations}
                      </span>
                    </td>

                    <td className="p-3 text-right">
                      {row.totalViolations === 0 ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>سجل نظيف</span>
                        </span>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {DEGREE_ORDER.map((d) => {
                            const cnt = row.degreeCounts.get(d.shortLabel) || 0;
                            if (cnt === 0) return null;
                            return (
                              <span
                                key={d.shortLabel}
                                className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${d.badgeClass}`}
                              >
                                {d.shortLabel}: {cnt}
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </td>

                    <td className="p-3 font-mono text-[11px] text-gray-500 whitespace-nowrap">
                      {row.lastDate}
                    </td>

                    <td className="p-3">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenStudentProfile(row.name, row.cls, row.phone)
                        }
                        className="min-h-[32px] mx-auto bg-[#e0f7fa] hover:bg-[#b2ebf2] text-[#16a085] border border-[#b2ebf2] px-2.5 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                        title="فتح الملف السلوكي التراكمي للطالب"
                      >
                        <FileText className="w-3.5 h-3.5 shrink-0" />
                        <span>فتح الملف</span>
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan={7}
                    className="p-10 text-center text-gray-400 text-sm"
                  >
                    {includeCleanStudents
                      ? 'لا توجد نتائج طلاب مطابقة للبحث أو الصف المحدد.'
                      : 'لا توجد مخالفات مسجلة حالياً ضمن هذا التصنيف. يمكنك تفعيل خيار عرض جميع طلاب المدرسة.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Footer */}
        <div className="pt-3 mt-3 border-t border-gray-200 flex flex-wrap justify-between items-center gap-2 shrink-0">
          <span className="text-[11px] text-gray-500 font-semibold">
            إعداد الموجه الطلابي: عبدالهادي المحسن
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] bg-gray-600 hover:bg-gray-700 text-white text-xs font-bold py-2 px-5 rounded-xl transition-all cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
};
