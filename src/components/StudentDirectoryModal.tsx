import React, { useState, useMemo } from 'react';
import {
  BookOpen,
  Search,
  Phone,
  Send,
  Copy,
  Check,
  X,
  Users,
  FileText,
  Trash2
} from 'lucide-react';
import { ArchiveRecord, Student } from '../types.ts';
import { formatPhoneDisplay, openWhatsAppChat } from '../utils/phoneUtils.ts';
import { normalizeClass } from '../data/students.ts';

interface StudentDirectoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  students: Student[];
  archive?: ArchiveRecord[];
  classMap: Map<string, string>;
  onSelectStudentForReport?: (student: Student) => void;
  onOpenStudentProfile?: (name: string, cls?: string, phone?: string) => void;
  onDeleteStudent?: (student: Student) => void;
}

export const StudentDirectoryModal: React.FC<StudentDirectoryModalProps> = ({
  isOpen,
  onClose,
  students,
  archive = [],
  classMap,
  onOpenStudentProfile,
  onDeleteStudent
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClass, setSelectedClass] = useState('الكل');
  const [copiedPhone, setCopiedPhone] = useState<string | null>(null);

  // Precompute violation counts per student for instant badge lookup
  const violationCountByStudent = useMemo(() => {
    const map = new Map<string, number>();
    archive.forEach((rec) => {
      const key = rec.name.trim();
      map.set(key, (map.get(key) || 0) + 1);
    });
    return map;
  }, [archive]);

  if (!isOpen) return null;

  const sortedClasses = Array.from(classMap.entries()).sort((a, b) =>
    a[1].localeCompare(b[1])
  );

  const filteredStudents = students.filter((s) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      s.name.toLowerCase().includes(q) ||
      s.class.toLowerCase().includes(q) ||
      (s.phone && s.phone.includes(searchQuery.trim()));
    const matchesClass =
      selectedClass === 'الكل' ||
      s.normalizedClass === selectedClass ||
      normalizeClass(s.class) === selectedClass;
    return matchesSearch && matchesClass;
  });

  const handleCopyPhone = (phone: string, studentName: string) => {
    navigator.clipboard.writeText(phone);
    setCopiedPhone(studentName);
    setTimeout(() => setCopiedPhone(null), 2000);
  };

  const handleQuickWhatsApp = (student: Student) => {
    const message = `السلام عليكم ورحمة الله وبركاته
المكرم ولي أمر الطالب / ${student.name} المحترم (${student.class})
تحية طيبة من مدرسة الجشة المتوسطة،
نود التواصل معكم بشأن ابنكم.
شاكرين تعاونكم معنا.`;
    openWhatsAppChat(student.phone, message);
  };

  return (
    <div
      className="fixed inset-0 bg-black/60 z-50 p-2.5 sm:p-5 overflow-y-auto flex items-start sm:items-center justify-center backdrop-blur-xs animate-fadeIn no-print"
      onClick={onClose}
    >
      <div
        className="modal-card-landscape bg-white max-w-3xl w-full my-auto rounded-2xl p-3.5 sm:p-5 md:p-6 shadow-2xl border border-emerald-100 flex flex-col max-h-[92dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex justify-between items-center border-b border-emerald-100 pb-3 mb-4 shrink-0">
          <div>
            <h3 className="text-base sm:text-lg md:text-xl font-black text-[#16a085] flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>دليل وإدارة الطلاب (الملفات السلوكية وحذف المنقولين)</span>
            </h3>
            <p className="text-xs text-gray-500 mt-1">
              اضغط على اسم الطالب لفتح ملفه السلوكي، أو استخدم أيقونة الحذف الحمراء لإزالة الطالب المنقول
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 p-1 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Stats and Search Controls */}
        <div className="space-y-3 mb-4 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="bg-emerald-50 text-emerald-800 border border-emerald-200 px-3 py-1 rounded-full font-bold flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-emerald-600" />
              <span>إجمالي الطلاب المسجلين: {students.length} طالباً</span>
            </span>
            <span className="text-gray-500 font-medium">
              النتائج المعروضة: {filteredStudents.length}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Search Input */}
            <div className="relative min-w-0">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث باسم الطالب أو الصف أو الجوال..."
                className="w-full max-w-full min-w-0 p-2.5 pr-9 border border-[#b2ebf2] rounded-xl text-base md:text-sm bg-gray-50/70 focus:outline-none focus:border-[#16a085] focus:bg-white"
              />
              <Search className="w-4 h-4 text-gray-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {/* Class Filter */}
            <div className="relative min-w-0">
              <select
                value={selectedClass}
                onChange={(e) => setSelectedClass(e.target.value)}
                className="w-full max-w-full min-w-0 p-2.5 border border-[#b2ebf2] rounded-xl text-base md:text-sm bg-gray-50/70 focus:outline-none focus:border-[#16a085] focus:bg-white cursor-pointer"
              >
                <option value="الكل">
                  جميع الفصول الدراسية ({students.length} طالباً)
                </option>
                {sortedClasses.map(([normKey, displayValue]) => {
                  const count = students.filter(
                    (s) =>
                      s.normalizedClass === normKey ||
                      normalizeClass(s.class) === normKey
                  ).length;
                  return (
                    <option key={normKey} value={normKey}>
                      {displayValue} ({count} طالباً)
                    </option>
                  );
                })}
              </select>
            </div>
          </div>
        </div>

        {/* Students Table */}
        <div className="flex-1 overflow-auto border border-gray-200 rounded-xl bg-gray-50/40">
          <table className="w-full border-collapse text-xs md:text-sm text-right min-w-[620px]">
            <thead className="sticky top-0 bg-gradient-to-r from-emerald-600 to-teal-700 text-white font-bold z-10 shadow-xs">
              <tr>
                <th className="p-3 w-12 text-center">#</th>
                <th className="p-3 text-right">اسم الطالب (اضغط للملف السلوكي)</th>
                <th className="p-3">الفصل</th>
                <th className="p-3">رقم جوال ولي الأمر</th>
                <th className="p-3 text-center w-40">التواصل والملف</th>
                <th className="p-3 w-16 text-center">إجراء</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 bg-white">
              {filteredStudents.length > 0 ? (
                filteredStudents.map((student, idx) => {
                  const vCount =
                    violationCountByStudent.get(student.name.trim()) || 0;

                  return (
                    <tr
                      key={student.name + idx}
                      className="hover:bg-emerald-50/60 transition-colors"
                    >
                      <td className="p-2.5 text-center text-gray-400 font-mono text-[11px]">
                        {idx + 1}
                      </td>
                      <td className="p-2.5 text-right font-bold text-gray-800">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() =>
                              onOpenStudentProfile?.(
                                student.name,
                                student.class,
                                student.phone
                              )
                            }
                            className="text-right font-bold text-[#16a085] hover:text-[#138d75] hover:underline transition-colors cursor-pointer"
                            title="فتح الملف السلوكي التراكمي للطالب"
                          >
                            {student.name}
                          </button>
                          {vCount > 0 && (
                            <span className="bg-amber-100 text-amber-800 border border-amber-200 text-[10px] font-extrabold px-2 py-0.5 rounded-full">
                              {vCount} مخالفة
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="p-2.5 text-gray-600 font-medium">
                        <span className="bg-gray-100 text-gray-700 px-2 py-0.5 rounded-md text-xs whitespace-nowrap">
                          {student.class}
                        </span>
                      </td>
                      <td className="p-2.5 font-mono text-xs" dir="ltr">
                        <div className="flex items-center gap-1.5 justify-end">
                          <span className="font-bold text-emerald-800 tracking-wide">
                            {formatPhoneDisplay(student.phone)}
                          </span>
                          <Phone className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        </div>
                      </td>
                      <td className="p-2.5 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          {onOpenStudentProfile && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenStudentProfile(
                                  student.name,
                                  student.class,
                                  student.phone
                                )
                              }
                              className="bg-emerald-50 hover:bg-emerald-100 text-[#16a085] border border-emerald-200 p-1.5 rounded-lg transition-colors cursor-pointer"
                              title="الملف السلوكي التراكمي"
                            >
                              <FileText className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleQuickWhatsApp(student)}
                            className="bg-[#25d366] hover:bg-[#128c7e] text-white text-[11px] font-bold py-1.5 px-2.5 rounded-lg flex items-center gap-1 shadow-2xs transition-all active:scale-95 cursor-pointer"
                            title="فتح محادثة واتساب فورية"
                          >
                            <Send className="w-3 h-3" />
                            <span>واتساب</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyPhone(student.phone, student.name)
                            }
                            className="bg-gray-100 hover:bg-gray-200 text-gray-700 p-1.5 rounded-lg transition-colors cursor-pointer"
                            title="نسخ الرقم للحافظة"
                          >
                            {copiedPhone === student.name ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5 text-gray-500" />
                            )}
                          </button>
                        </div>
                      </td>
                      <td className="p-2.5 w-16 text-center align-middle">
                        {onDeleteStudent && (
                          <button
                            type="button"
                            onClick={() => onDeleteStudent(student)}
                            className="mx-auto flex items-center justify-center text-red-500 hover:text-red-700 hover:bg-red-50 p-1.5 rounded-lg transition-colors cursor-pointer"
                            title={`حذف الطالب المنقول (${student.name}) من قوائم المدرسة`}
                            aria-label={`حذف الطالب ${student.name}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td
                    colSpan={6}
                    className="p-8 text-center text-gray-400 text-xs"
                  >
                    لا توجد نتائج مطابقة لبحثك
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Footer */}
        <div className="pt-3 mt-3 border-t border-gray-200 flex justify-between items-center shrink-0">
          <span className="text-xs text-gray-500">
            جميع الأرقام مربوطة برمز المملكة الدولي (966+) وجاهزة للإرسال
          </span>
          <button
            onClick={onClose}
            className="bg-gray-600 hover:bg-gray-700 text-white text-xs font-bold py-2 px-5 rounded-xl transition-all cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
};
