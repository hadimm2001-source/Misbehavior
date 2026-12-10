import React, { useState, useMemo, useRef } from 'react';
import * as XLSX from 'xlsx';
import {
  Archive,
  Search,
  Trash2,
  Eye,
  FileSpreadsheet,
  Phone,
  Send,
  BarChart3,
  TrendingUp,
  GraduationCap,
  Download,
  Upload,
  Calendar,
  RotateCcw,
  FileSignature,
  PieChart,
  FileText,
  Loader2,
  BarChart2
} from 'lucide-react';
import { ArchiveRecord, Student } from '../types.ts';
import { normalizeClass } from '../data/students.ts';
import { formatPhoneDisplay } from '../utils/phoneUtils.ts';
import { exportOrShareArchiveRecordAsPdf } from '../utils/pdfExport.ts';
import { extractBaseProblem } from './ProceduresModal.tsx';
import { OfficialFormType } from './OfficialFormsModal.tsx';

interface ArchiveTableProps {
  archive: ArchiveRecord[];
  classMap: Map<string, string>;
  allStudents?: Student[];
  onViewProcedures: (record: ArchiveRecord) => void;
  onDeleteRecord?: (id: string) => void;
  onOpenStudentProfile?: (name: string, cls?: string, phone?: string) => void;
  onOpenOfficialForm?: (
    record: ArchiveRecord,
    formType?: OfficialFormType
  ) => void;
  onOpenSmartWhatsAppForRecord?: (record: ArchiveRecord, phone: string) => void;
  onOpenSemesterReport?: () => void;
  onOpenStudentStats?: () => void;
  onExportBackup?: () => void;
  onRestoreBackup?: (file: File) => void;
}

export const ArchiveTable: React.FC<ArchiveTableProps> = ({
  archive = [],
  classMap,
  allStudents = [],
  onViewProcedures,
  onDeleteRecord,
  onOpenStudentProfile,
  onOpenOfficialForm,
  onOpenSmartWhatsAppForRecord,
  onOpenSemesterReport,
  onOpenStudentStats,
  onExportBackup,
  onRestoreBackup
}) => {
  const [filterNameOrClass, setFilterNameOrClass] = useState('');
  const [filterClass, setFilterClass] = useState('الكل');
  const [filterDegree, setFilterDegree] = useState('الكل');
  const [filterCount, setFilterCount] = useState('الكل');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [generatingPdfRowId, setGeneratingPdfRowId] = useState<string | null>(
    null
  );

  const fileInputRef = useRef<HTMLInputElement>(null);

  const safeArchive = archive || [];

  const getRecordPhone = (record: ArchiveRecord): string => {
    if (record.phone) return record.phone;
    const std = allStudents.find((s) => s.name === record.name);
    return std?.phone || '';
  };

  // Quick Statistics Bar computations
  const stats = useMemo(() => {
    const total = safeArchive.length;
    if (total === 0) {
      return {
        total: 0,
        topViolation: 'لا توجد بيانات بعد',
        topViolationCount: 0,
        topClass: 'لا توجد بيانات بعد',
        topClassCount: 0
      };
    }

    const violationMap = new Map<string, number>();
    const classCountMap = new Map<string, number>();

    safeArchive.forEach((rec) => {
      const baseProb = extractBaseProblem(rec.problem) || rec.problem.trim();
      if (baseProb) {
        violationMap.set(baseProb, (violationMap.get(baseProb) || 0) + 1);
      }
      const clsName = (rec.cls || '').trim();
      if (clsName) {
        classCountMap.set(clsName, (classCountMap.get(clsName) || 0) + 1);
      }
    });

    let topViolation = '—';
    let topViolationCount = 0;
    violationMap.forEach((cnt, prob) => {
      if (cnt > topViolationCount) {
        topViolationCount = cnt;
        topViolation = prob;
      }
    });

    let topClass = '—';
    let topClassCount = 0;
    classCountMap.forEach((cnt, cls) => {
      if (cnt > topClassCount) {
        topClassCount = cnt;
        topClass = cls;
      }
    });

    return {
      total,
      topViolation,
      topViolationCount,
      topClass,
      topClassCount
    };
  }, [safeArchive]);

  const filteredRecords = useMemo(() => {
    const query = filterNameOrClass.trim().toLowerCase();
    const fromMs = dateFrom
      ? new Date(`${dateFrom}T00:00:00`).getTime()
      : null;
    const toMs = dateTo
      ? new Date(`${dateTo}T23:59:59.999`).getTime()
      : null;

    return safeArchive.filter((record) => {
      const matchQuery =
        !query ||
        record.name.toLowerCase().includes(query) ||
        (record.cls && record.cls.toLowerCase().includes(query));

      const matchClass =
        filterClass === 'الكل' || normalizeClass(record.cls) === filterClass;

      const matchDegree =
        filterDegree === 'الكل' ||
        (record.degree && record.degree.includes(filterDegree));

      const matchCount =
        filterCount === 'الكل'
          ? true
          : filterCount === '1'
          ? record.count === 1
          : record.count >= 2;

      let matchDate = true;
      if (fromMs !== null || toMs !== null) {
        const recTs =
          typeof record.timestamp === 'number' && record.timestamp > 0
            ? record.timestamp
            : Date.parse(record.date);

        if (!Number.isNaN(recTs)) {
          if (fromMs !== null && recTs < fromMs) matchDate = false;
          if (toMs !== null && recTs > toMs) matchDate = false;
        }
      }

      return (
        matchQuery && matchClass && matchDegree && matchCount && matchDate
      );
    });
  }, [
    safeArchive,
    filterNameOrClass,
    filterClass,
    filterDegree,
    filterCount,
    dateFrom,
    dateTo
  ]);

  const hasActiveFilters =
    filterNameOrClass.trim() !== '' ||
    filterClass !== 'الكل' ||
    filterDegree !== 'الكل' ||
    filterCount !== 'الكل' ||
    dateFrom !== '' ||
    dateTo !== '';

  const resetFilters = () => {
    setFilterNameOrClass('');
    setFilterClass('الكل');
    setFilterDegree('الكل');
    setFilterCount('الكل');
    setDateFrom('');
    setDateTo('');
  };

  const sortedClasses = Array.from(classMap.entries()).sort((a, b) =>
    a[1].localeCompare(b[1])
  );

  // Static RTL Excel (.xlsx) Export
  const exportArchiveToExcel = () => {
    if (filteredRecords.length === 0) return;

    const headers = [
      'م',
      'التاريخ',
      'اسم الطالب',
      'الصف',
      'جوال ولي الأمر',
      'المشكلة السلوكية',
      'درجة المخالفة',
      'عدد المرات',
      'الإجراءات المعتمدة'
    ];

    const rows = filteredRecords.map((r, idx) => [
      idx + 1,
      r.date,
      r.name,
      r.cls,
      formatPhoneDisplay(getRecordPhone(r)),
      r.problem.replace(/\n/g, ' - '),
      r.degree,
      r.count,
      (r.procedures || []).join(' | ')
    ]);

    const worksheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);

    worksheet['!views'] = [{ rightToLeft: true }];
    worksheet['!cols'] = [
      { wch: 6 },
      { wch: 15 },
      { wch: 28 },
      { wch: 18 },
      { wch: 18 },
      { wch: 44 },
      { wch: 16 },
      { wch: 12 },
      { wch: 52 }
    ];

    const workbook = XLSX.utils.book_new();
    workbook.Workbook = { Views: [{ RTL: true }] };
    XLSX.utils.book_append_sheet(workbook, worksheet, 'أرشيف السلوك');

    const dateStamp = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(
      workbook,
      `أرشيف_المشكلات_السلوكية_مدرسة_الجشة_${dateStamp}.xlsx`
    );
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && onRestoreBackup) {
      onRestoreBackup(file);
    }
    e.target.value = '';
  };

  const handleShareRowPdf = async (record: ArchiveRecord, phone: string) => {
    if (generatingPdfRowId) return;
    setGeneratingPdfRowId(record.id);
    const start = Date.now();
    try {
      await exportOrShareArchiveRecordAsPdf(record, phone);
    } catch {
      // Error toast is already displayed by exportOrShareElementAsPdf
    } finally {
      const elapsed = Date.now() - start;
      const waitMore = Math.max(0, 650 - elapsed);
      setTimeout(() => {
        setGeneratingPdfRowId((curr) => (curr === record.id ? null : curr));
      }, waitMore);
    }
  };

  return (
    <div
      id="archive-section"
      className="bg-white rounded-2xl p-3.5 sm:p-5 md:p-7 shadow-sm border border-emerald-100/80 border-t-4 border-t-[#16a085] no-print w-full max-w-full overflow-hidden"
    >
      {/* Section Header & Touch-Friendly Wrapping Toolbar */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3 mb-5">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <h2 className="text-[#16a085] text-base md:text-lg font-bold flex items-center gap-2">
            <Archive className="w-5 h-5 text-[#16a085] shrink-0" />
            <span>أرشيف معالجة المشكلات السلوكية للطلاب</span>
          </h2>
          <span className="text-xs bg-emerald-50 text-[#16a085] border border-emerald-200 px-3 py-1 rounded-full font-bold">
            السجلات: {filteredRecords.length} من {safeArchive.length}
          </span>
        </div>

        {/* Flexible Touch-Friendly Action Buttons */}
        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          {onOpenStudentStats && (
            <button
              type="button"
              onClick={onOpenStudentStats}
              className="min-h-[40px] text-xs bg-[#2980b9] hover:bg-[#2471a3] text-white px-3.5 py-2 rounded-xl font-bold flex items-center justify-center gap-1.5 transition-all shadow-2xs active:scale-95 cursor-pointer"
              title="عرض الإحصائية التراكمية لمخالفات كل طالب مرتبة من الأكثر للأقل"
            >
              <BarChart2 className="w-4 h-4 shrink-0" />
              <span>إحصائية الطلاب</span>
            </button>
          )}

          {onOpenSemesterReport && (
            <button
              type="button"
              onClick={onOpenSemesterReport}
              className="min-h-[40px] text-xs bg-[#16a085] hover:bg-[#138d75] text-white px-3.5 py-2 rounded-xl font-bold flex items-center justify-center gap-1.5 transition-all shadow-2xs active:scale-95 cursor-pointer"
              title="عرض وتصدير التقرير الإحصائي الفصلي المصور (PDF / A4)"
            >
              <PieChart className="w-4 h-4 shrink-0" />
              <span>التقرير الفصلي المصور (PDF)</span>
            </button>
          )}

          {filteredRecords.length > 0 && (
            <button
              type="button"
              onClick={exportArchiveToExcel}
              className="min-h-[40px] text-xs bg-[#27ae60] hover:bg-[#219653] text-white px-3.5 py-2 rounded-xl font-bold flex items-center justify-center gap-1.5 transition-all shadow-2xs active:scale-95 cursor-pointer"
              title="تصدير السجل المصفّى حالياً إلى ملف Excel (.xlsx) منسق من اليمين لليسار"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span>تصدير Excel (.xlsx)</span>
            </button>
          )}

          {onExportBackup && (
            <button
              type="button"
              onClick={onExportBackup}
              className="min-h-[40px] text-xs bg-emerald-50 hover:bg-emerald-100 text-[#16a085] border border-emerald-200 px-3.5 py-2 rounded-xl font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
              title="حفظ نسخة احتياطية كاملة للأرشيف والطلاب بصيغة JSON"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>تصدير نسخة احتياطية (JSON)</span>
            </button>
          )}

          {onRestoreBackup && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[40px] text-xs bg-cyan-50 hover:bg-cyan-100 text-[#2980b9] border border-[#b2ebf2] px-3.5 py-2 rounded-xl font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                title="استعادة نسخة احتياطية من ملف JSON دون فقدان البيانات الحالية"
              >
                <Upload className="w-4 h-4 shrink-0" />
                <span>استعادة نسخة احتياطية</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Quick Statistics Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5">
        <div className="bg-gradient-to-l from-emerald-50/90 to-white border border-emerald-200/80 rounded-xl p-3.5 flex items-center gap-3 min-w-0">
          <div className="bg-[#16a085]/10 text-[#16a085] p-2.5 rounded-xl shrink-0">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] text-gray-500 font-bold">
              إجمالي المخالفات المرصودة
            </div>
            <div className="text-lg font-black text-[#16a085] leading-tight mt-0.5">
              {stats.total}{' '}
              <span className="text-xs font-semibold text-gray-500">مخالفة</span>
            </div>
          </div>
        </div>

        <div className="bg-gradient-to-l from-cyan-50/70 to-white border border-[#b2ebf2] rounded-xl p-3.5 flex items-center gap-3 min-w-0">
          <div className="bg-[#27ae60]/10 text-[#27ae60] p-2.5 rounded-xl shrink-0">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] text-gray-500 font-bold">
              أكثر مخالفة تكراراً
            </div>
            <div
              className="text-xs sm:text-sm font-extrabold text-[#2c3e50] truncate mt-0.5"
              title={stats.topViolation}
            >
              {stats.topViolation}
            </div>
            {stats.topViolationCount > 0 && (
              <div className="text-[11px] text-[#27ae60] font-bold">
                تكررت ({stats.topViolationCount}) مرة
              </div>
            )}
          </div>
        </div>

        <div className="bg-gradient-to-l from-emerald-50/60 to-white border border-emerald-200/70 rounded-xl p-3.5 flex items-center gap-3 min-w-0">
          <div className="bg-[#2980b9]/10 text-[#2980b9] p-2.5 rounded-xl shrink-0">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] text-gray-500 font-bold">
              أكثر الفصول رصداً
            </div>
            <div
              className="text-xs sm:text-sm font-extrabold text-[#2c3e50] truncate mt-0.5"
              title={stats.topClass}
            >
              {stats.topClass}
            </div>
            {stats.topClassCount > 0 && (
              <div className="text-[11px] text-[#2980b9] font-bold">
                ({stats.topClassCount}) مخالفات مسجلة
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Advanced Filter Bar (16px text-base inputs prevent iOS auto-zoom in Portrait & Landscape) */}
      <div className="bg-gray-50/70 border border-[#b2ebf2]/70 rounded-xl p-3 sm:p-3.5 mb-5 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative min-w-0">
            <input
              type="text"
              id="filterArchiveName"
              value={filterNameOrClass}
              onChange={(e) => setFilterNameOrClass(e.target.value)}
              placeholder="ابحث باسم الطالب أو الفصل..."
              className="w-full max-w-full min-w-0 p-2.5 pr-8 border border-[#b2ebf2] rounded-xl text-base lg:text-sm bg-white focus:outline-none focus:border-[#16a085] focus:ring-1 focus:ring-emerald-500/20"
            />
            <Search className="w-3.5 h-3.5 text-gray-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          <div className="min-w-0">
            <select
              id="filterArchiveClass"
              value={filterClass}
              onChange={(e) => setFilterClass(e.target.value)}
              className="w-full max-w-full min-w-0 p-2.5 border border-[#b2ebf2] rounded-xl text-base lg:text-sm bg-white focus:outline-none focus:border-[#16a085] focus:ring-1 focus:ring-emerald-500/20 cursor-pointer"
            >
              <option value="الكل">جميع الصفوف</option>
              {sortedClasses.map(([normKey, displayValue]) => (
                <option key={normKey} value={normKey}>
                  {displayValue}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <select
              id="filterArchiveDegree"
              value={filterDegree}
              onChange={(e) => setFilterDegree(e.target.value)}
              className="w-full max-w-full min-w-0 p-2.5 border border-[#b2ebf2] rounded-xl text-base lg:text-sm bg-white focus:outline-none focus:border-[#16a085] focus:ring-1 focus:ring-emerald-500/20 cursor-pointer"
            >
              <option value="الكل">جميع درجات المخالفات</option>
              <option value="الأولى">الدرجة الأولى</option>
              <option value="الثانية">الدرجة الثانية</option>
              <option value="الثالثة">الدرجة الثالثة</option>
              <option value="الرابعة">الدرجة الرابعة</option>
              <option value="الخامسة">الدرجة الخامسة</option>
              <option value="السادسة">الدرجة السادسة</option>
            </select>
          </div>

          <div className="min-w-0">
            <select
              id="filterArchiveCount"
              value={filterCount}
              onChange={(e) => setFilterCount(e.target.value)}
              className="w-full max-w-full min-w-0 p-2.5 border border-[#b2ebf2] rounded-xl text-base lg:text-sm bg-white focus:outline-none focus:border-[#16a085] focus:ring-1 focus:ring-emerald-500/20 cursor-pointer"
            >
              <option value="الكل">الكل (مرات التكرار)</option>
              <option value="1">مرة واحدة فقط</option>
              <option value="2">تكرار المخالفة (مرتان فأكثر)</option>
            </select>
          </div>
        </div>

        {/* Date Range Filter Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 items-end pt-1">
          <div className="min-w-0">
            <label
              htmlFor="filterDateFrom"
              className="block text-[11px] font-bold text-[#16a085] mb-1 flex items-center gap-1"
            >
              <Calendar className="w-3 h-3 shrink-0" />
              <span>من تاريخ:</span>
            </label>
            <input
              type="date"
              id="filterDateFrom"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full max-w-full min-w-0 p-2.5 border border-[#b2ebf2] rounded-xl text-base lg:text-sm bg-white focus:outline-none focus:border-[#16a085]"
            />
          </div>

          <div className="min-w-0">
            <label
              htmlFor="filterDateTo"
              className="block text-[11px] font-bold text-[#16a085] mb-1 flex items-center gap-1"
            >
              <Calendar className="w-3 h-3 shrink-0" />
              <span>إلى تاريخ:</span>
            </label>
            <input
              type="date"
              id="filterDateTo"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full max-w-full min-w-0 p-2.5 border border-[#b2ebf2] rounded-xl text-base lg:text-sm bg-white focus:outline-none focus:border-[#16a085]"
            />
          </div>

          {hasActiveFilters && (
            <div className="flex sm:col-span-2 lg:col-span-1 justify-end">
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-[42px] w-full lg:w-auto justify-center bg-white hover:bg-red-50 text-red-600 border border-red-200 px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>إعادة ضبط التصفية</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Contained Horizontal Scroll Table Wrapper (keeps outer page width fixed) */}
      <div className="w-full max-w-full overflow-x-auto overscroll-x-contain rounded-xl border border-gray-200 touch-pan-x">
        <table
          className="w-full border-collapse text-xs md:text-sm text-center"
          id="archiveTable"
        >
          <thead>
            <tr className="bg-[#16a085] text-white font-bold">
              <th className="py-3 px-2.5 align-middle whitespace-nowrap">
                التاريخ
              </th>
              <th className="py-3 px-2.5 align-middle text-right min-w-[160px] whitespace-nowrap">
                اسم الطالب
              </th>
              <th className="py-3 px-2.5 align-middle whitespace-nowrap">
                الصف
              </th>
              <th className="py-3 px-2.5 align-middle whitespace-nowrap">
                جوال ولي الأمر
              </th>
              <th className="py-3 px-2.5 align-middle text-right min-w-[240px] max-w-[320px]">
                المشكلة السلوكية
              </th>
              <th className="py-3 px-2.5 align-middle whitespace-nowrap">
                الدرجة
              </th>
              <th className="py-3 px-2.5 align-middle whitespace-nowrap">
                المرات
              </th>
              <th className="py-3 px-2.5 align-middle whitespace-nowrap min-w-[175px]">
                الإجراءات والمشاركة
              </th>
            </tr>
          </thead>
          <tbody
            id="archiveBody"
            className="divide-y divide-gray-200 text-gray-700"
          >
            {filteredRecords.length > 0 ? (
              filteredRecords.map((record, index) => {
                const phone = getRecordPhone(record);
                const rawProblem = (record.problem || '').trim();
                const newlineDetailsMatch = rawProblem.match(/\n\s*(\([\s\S]*\))$/);
                const inlineDetailsMatch = !newlineDetailsMatch
                  ? rawProblem.match(/\s*(\(التفاصيل[\s\S]*\))$/)
                  : null;
                const detailsMatch = newlineDetailsMatch || inlineDetailsMatch;
                const problemTitle =
                  detailsMatch && detailsMatch.index !== undefined
                    ? rawProblem.slice(0, detailsMatch.index).trim()
                    : rawProblem;
                const problemDetails = detailsMatch ? detailsMatch[1].trim() : '';

                return (
                  <tr
                    key={record.id || index}
                    className={`hover:bg-emerald-50/40 transition-colors ${
                      index % 2 === 0 ? 'bg-white' : 'bg-gray-50/50'
                    }`}
                  >
                    <td className="py-3 px-2.5 align-middle font-mono text-[11px] text-gray-500 whitespace-nowrap">
                      {record.date}
                    </td>
                    <td className="py-3 px-2.5 align-middle font-bold text-gray-800 text-right min-w-[160px]">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenStudentProfile?.(record.name, record.cls, phone)
                        }
                        className="text-right font-bold text-[#16a085] hover:text-[#138d75] hover:underline transition-colors cursor-pointer leading-snug"
                        title="فتح الملف السلوكي التراكمي للطالب وطباعة تقرير الحالة والنماذج الرسمية"
                      >
                        {record.name}
                      </button>
                    </td>
                    <td className="py-3 px-2.5 align-middle font-medium text-gray-600 whitespace-nowrap">
                      {record.cls}
                    </td>
                    <td
                      className="py-3 px-2.5 align-middle font-mono text-xs whitespace-nowrap"
                      dir="ltr"
                    >
                      <div className="inline-flex items-center justify-center gap-1 text-gray-700 bg-gray-100 px-2 py-0.5 rounded-md border border-gray-200">
                        <Phone className="w-3 h-3 text-emerald-600 shrink-0" />
                        <span className="font-bold">
                          {formatPhoneDisplay(phone)}
                        </span>
                      </div>
                    </td>
                    <td
                      className="py-3 px-2.5 align-middle text-right min-w-[240px] max-w-[320px]"
                      title={rawProblem}
                    >
                      <div className="font-semibold text-gray-800 leading-snug">
                        {problemTitle}
                      </div>
                      {problemDetails && (
                        <p className="mt-1 text-[11px] text-gray-500 leading-relaxed line-clamp-2">
                          {problemDetails}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-2.5 align-middle whitespace-nowrap">
                      <span className="inline-block bg-red-50 text-red-700 font-bold px-2 py-0.5 rounded-full text-[11px] border border-red-200 whitespace-nowrap">
                        {record.degree}
                      </span>
                    </td>
                    <td className="py-3 px-2.5 align-middle whitespace-nowrap">
                      <span
                        className={`inline-block font-black text-xs px-2 py-0.5 rounded-full whitespace-nowrap ${
                          record.count >= 2
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {record.count}
                      </span>
                    </td>
                    <td className="py-3 px-2.5 align-middle">
                      <div className="grid grid-cols-2 gap-1.5 min-w-[175px]">
                        <button
                          type="button"
                          disabled={generatingPdfRowId === record.id}
                          onClick={() => handleShareRowPdf(record, phone)}
                          className="w-full min-h-[32px] bg-[#e74c3c] hover:bg-[#c0392b] text-white px-2 py-1 rounded-lg text-[11px] font-bold transition-all flex items-center justify-center gap-1 shadow-2xs active:scale-95 disabled:opacity-75 cursor-pointer whitespace-nowrap"
                          title="توليد ملف PDF لتقرير هذه المخالفة ومشاركته فوراً عبر واتساب"
                        >
                          {generatingPdfRowId === record.id ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
                              <span>جاري...</span>
                            </>
                          ) : (
                            <>
                              <FileText className="w-3.5 h-3.5 shrink-0" />
                              <span>PDF</span>
                            </>
                          )}
                        </button>

                        {onOpenOfficialForm ? (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenOfficialForm(
                                { ...record, phone },
                                record.count >= 3 ? 'referral' : 'pledge'
                              )
                            }
                            className="w-full min-h-[32px] bg-emerald-50 hover:bg-emerald-100 text-[#16a085] border border-emerald-300 px-2 py-1 rounded-lg text-[11px] font-bold transition-all flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                            title="توليد وطباعة النماذج الرسمية (تعهد خطي / استدعاء ولي أمر / إحالة للجنة)"
                          >
                            <FileSignature className="w-3.5 h-3.5 shrink-0" />
                            <span>النماذج</span>
                          </button>
                        ) : (
                          <div />
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            onOpenSmartWhatsAppForRecord?.(record, phone)
                          }
                          className="w-full min-h-[32px] bg-[#25d366] hover:bg-[#128c7e] text-white px-2 py-1 rounded-lg text-[11px] font-bold transition-all flex items-center justify-center gap-1 shadow-2xs active:scale-95 cursor-pointer whitespace-nowrap"
                          title="إرسال إشعار لولي الأمر بالقوالب الذكية عبر واتساب"
                        >
                          <Send className="w-3.5 h-3.5 shrink-0" />
                          <span>واتساب</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onViewProcedures(record)}
                          className="w-full min-h-[32px] bg-[#e0f7fa] hover:bg-[#b2ebf2] text-[#16a085] border border-[#b2ebf2] px-2 py-1 rounded-lg text-[11px] font-bold transition-all flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                          title="عرض تفاصيل الإجراءات المتخذة"
                        >
                          <Eye className="w-3.5 h-3.5 shrink-0" />
                          <span>الإجراءات</span>
                        </button>

                        {onDeleteRecord && (
                          <button
                            type="button"
                            onClick={() => onDeleteRecord(record.id)}
                            className="col-span-2 py-1 px-2 rounded-md text-[11px] font-medium text-gray-400 hover:text-red-600 hover:bg-red-50 border border-transparent hover:border-red-100 transition-colors flex items-center justify-center gap-1 cursor-pointer"
                            title="حذف هذا السجل"
                          >
                            <Trash2 className="w-3 h-3 shrink-0" />
                            <span>حذف السجل</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td
                  colSpan={8}
                  className="p-8 text-center text-gray-400 text-sm"
                >
                  لا توجد سجلات مطابقة لمعايير البحث في الأرشيف.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
