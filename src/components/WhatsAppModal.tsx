import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Send,
  Phone,
  Sparkles,
  Calendar,
  UserCheck,
  MessageSquareText
} from 'lucide-react';
import { ArchiveRecord, SelectedStudent, Student } from '../types.ts';
import {
  formatPhoneDisplay,
  createWhatsAppSmartMessage,
  openWhatsAppChat,
  WhatsAppTemplateType,
  OfficialSignatureType,
  OFFICIAL_SIGNATURES
} from '../utils/phoneUtils.ts';

interface WhatsAppModalProps {
  isOpen: boolean;
  students: SelectedStudent[];
  allStudentsData: Student[];
  archive?: ArchiveRecord[];
  degree: string;
  problemDesc: string;
  selectedProcedures: string[];
  dateStr?: string;
  explicitCount?: number;
  isAlreadySavedRecord?: boolean;
  onClose: () => void;
}

export const WhatsAppModal: React.FC<WhatsAppModalProps> = ({
  isOpen,
  students,
  allStudentsData,
  archive = [],
  degree,
  problemDesc,
  selectedProcedures,
  dateStr,
  explicitCount,
  isAlreadySavedRecord = false,
  onClose
}) => {
  const [selectedTemplate, setSelectedTemplate] =
    useState<WhatsAppTemplateType>('first_notice');
  const [signatureKey, setSignatureKey] =
    useState<OfficialSignatureType>('counselor');
  const [appointmentText, setAppointmentText] = useState<string>('');
  const [previewStudentIdx, setPreviewStudentIdx] = useState<number>(0);

  // Compute repetition count for each student
  const getStudentRepetitionCount = (studentName: string): number => {
    if (typeof explicitCount === 'number' && explicitCount > 0) {
      return explicitCount;
    }
    const pastInArchive = archive.filter(
      (r) => r.name.trim() === studentName.trim()
    ).length;
    return isAlreadySavedRecord
      ? Math.max(1, pastInArchive)
      : pastInArchive + 1;
  };

  // Automatically pick the most appropriate template when modal opens
  useEffect(() => {
    if (!isOpen || students.length === 0) return;
    setPreviewStudentIdx(0);

    const maxRepetition = Math.max(
      ...students.map((s) => getStudentRepetitionCount(s.name))
    );

    if (maxRepetition >= 2) {
      setSelectedTemplate('repeat_warning');
    } else {
      setSelectedTemplate('first_notice');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, students, explicitCount, isAlreadySavedRecord]);

  const activePreviewStudent =
    students[previewStudentIdx] || students[0] || null;

  const previewMessage = useMemo(() => {
    if (!activePreviewStudent) return '';
    const repCount = getStudentRepetitionCount(activePreviewStudent.name);
    return createWhatsAppSmartMessage({
      template: selectedTemplate,
      studentName: activePreviewStudent.name,
      className: activePreviewStudent.cls,
      problemDesc,
      degree,
      procedures: selectedProcedures,
      dateStr,
      repetitionCount: repCount,
      appointmentText,
      signatureKey
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    activePreviewStudent,
    selectedTemplate,
    problemDesc,
    degree,
    selectedProcedures,
    dateStr,
    appointmentText,
    signatureKey,
    archive,
    explicitCount,
    isAlreadySavedRecord
  ]);

  if (!isOpen) return null;

  const handleSend = (student: SelectedStudent) => {
    const stdData = allStudentsData.find((s) => s.name === student.name);
    const phoneStr = student.phone || (stdData && stdData.phone) || '';
    const repCount = getStudentRepetitionCount(student.name);

    const message = createWhatsAppSmartMessage({
      template: selectedTemplate,
      studentName: student.name,
      className: student.cls,
      problemDesc,
      degree,
      procedures: selectedProcedures,
      dateStr,
      repetitionCount: repCount,
      appointmentText,
      signatureKey
    });

    openWhatsAppChat(phoneStr, message);
  };

  return (
    <div
      id="groupWaModal"
      className="fixed inset-0 bg-black/60 z-50 p-2.5 sm:p-4 overflow-y-auto flex items-start sm:items-center justify-center backdrop-blur-xs animate-fadeIn no-print"
      onClick={onClose}
    >
      <div
        className="modal-card-landscape bg-white max-w-2xl w-full my-auto rounded-2xl p-3.5 sm:p-6 shadow-2xl border border-emerald-100 max-h-[92dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex justify-between items-center border-b border-[#16a085]/30 pb-3 mb-4">
          <div>
            <h3 className="text-base sm:text-lg font-black text-[#16a085] flex items-center gap-2">
              <Send className="w-5 h-5 text-[#25d366] shrink-0" />
              <span>إرسال رسائل واتساب الذكية لأولياء الأمور</span>
            </h3>
            <p className="text-[11px] text-gray-500 mt-0.5 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-[#16a085]" />
              <span>
                يتم اختيار القالب الأنسب تلقائياً حسب تكرار المخالفة مع إمكانية التبديل اليدوي
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 p-1 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 3 Smart Template Selector Cards */}
        <div className="mb-4">
          <label className="block text-xs font-extrabold text-[#16a085] mb-2">
            1. اختر قالب الرسالة الرسمية:
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setSelectedTemplate('first_notice')}
              className={`p-2.5 rounded-xl border text-right transition-all cursor-pointer ${
                selectedTemplate === 'first_notice'
                  ? 'bg-emerald-50 border-[#16a085] ring-2 ring-[#16a085]/15'
                  : 'bg-gray-50/70 hover:bg-gray-100 border-gray-200'
              }`}
            >
              <div className="text-xs font-extrabold text-[#16a085]">
                أ) إشعار تربوي أول
              </div>
              <div className="text-[11px] text-gray-500 mt-0.5 leading-snug">
                للمخالفة الأولى بأسلوب تربوي لطيف
              </div>
            </button>

            <button
              type="button"
              onClick={() => setSelectedTemplate('repeat_warning')}
              className={`p-2.5 rounded-xl border text-right transition-all cursor-pointer ${
                selectedTemplate === 'repeat_warning'
                  ? 'bg-amber-50 border-amber-500 ring-2 ring-amber-500/15'
                  : 'bg-gray-50/70 hover:bg-gray-100 border-gray-200'
              }`}
            >
              <div className="text-xs font-extrabold text-amber-800">
                ب) تنبيه تكرار وإجراء نظامي
              </div>
              <div className="text-[11px] text-gray-500 mt-0.5 leading-snug">
                يوضح رقم التكرار والإجراء المعتمد
              </div>
            </button>

            <button
              type="button"
              onClick={() => setSelectedTemplate('counseling_invite')}
              className={`p-2.5 rounded-xl border text-right transition-all cursor-pointer ${
                selectedTemplate === 'counseling_invite'
                  ? 'bg-cyan-50 border-[#2980b9] ring-2 ring-[#2980b9]/15'
                  : 'bg-gray-50/70 hover:bg-gray-100 border-gray-200'
              }`}
            >
              <div className="text-xs font-extrabold text-[#2980b9]">
                ج) دعوة حضور لمكتب التوجيه
              </div>
              <div className="text-[11px] text-gray-500 mt-0.5 leading-snug">
                دعوة رسمية لزيارة المدرسة والتنسيق
              </div>
            </button>
          </div>
        </div>

        {/* Optional Appointment Field when Counseling Invite Template is active */}
        {selectedTemplate === 'counseling_invite' && (
          <div className="mb-4 bg-cyan-50/60 border border-[#b2ebf2] rounded-xl p-3 animate-fadeIn">
            <label className="block text-xs font-bold text-[#2980b9] mb-1.5 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" />
              <span>تحديد اليوم / الموعد المقترح للزيارة (اختياري):</span>
            </label>
            <input
              type="text"
              value={appointmentText}
              onChange={(e) => setAppointmentText(e.target.value)}
              placeholder="مثال: يوم الإثنين القادم الساعة 9:30 صباحاً"
              className="w-full p-2.5 border border-[#b2ebf2] rounded-xl text-base md:text-xs bg-white focus:outline-none focus:border-[#16a085]"
            />
          </div>
        )}

        {/* Signature Switcher */}
        <div className="mb-4">
          <label className="block text-xs font-extrabold text-[#16a085] mb-1.5 flex items-center gap-1.5">
            <UserCheck className="w-3.5 h-3.5" />
            <span>2. التوقيع المعتمد أسفل الرسالة:</span>
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setSignatureKey('counselor')}
              className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                signatureKey === 'counselor'
                  ? 'bg-[#16a085] text-white border-[#16a085] shadow-2xs'
                  : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-emerald-50'
              }`}
            >
              {OFFICIAL_SIGNATURES.counselor}
            </button>

            <button
              type="button"
              onClick={() => setSignatureKey('vice_principal')}
              className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                signatureKey === 'vice_principal'
                  ? 'bg-[#16a085] text-white border-[#16a085] shadow-2xs'
                  : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-emerald-50'
              }`}
            >
              {OFFICIAL_SIGNATURES.vice_principal}
            </button>
          </div>
        </div>

        {/* Live Message Preview */}
        {previewMessage && (
          <div className="mb-4 bg-[#f0fdf4] border border-emerald-200 rounded-xl p-3">
            <div className="flex items-center justify-between mb-1.5 text-[11px] font-bold text-emerald-800">
              <span className="flex items-center gap-1">
                <MessageSquareText className="w-3.5 h-3.5" />
                <span>معاينة نص الرسالة قبل الإرسال:</span>
              </span>
              {students.length > 1 && (
                <span>(معاينة للطالب: {activePreviewStudent?.name})</span>
              )}
            </div>
            <pre className="whitespace-pre-wrap font-['Tajawal'] text-xs text-gray-800 leading-relaxed max-h-40 overflow-y-auto bg-white/85 p-2.5 rounded-lg border border-emerald-100">
              {previewMessage}
            </pre>
          </div>
        )}

        {/* Target Students List with Direct Send Button */}
        <div
          id="groupWaList"
          className="bg-gray-50 border border-gray-200 rounded-xl divide-y divide-gray-200 max-h-56 overflow-y-auto mb-4"
        >
          {students.map((student, idx) => {
            const stdData = allStudentsData.find(
              (s) => s.name === student.name
            );
            const phoneStr = student.phone || (stdData && stdData.phone) || '';
            const repCount = getStudentRepetitionCount(student.name);

            return (
              <div
                key={idx}
                onClick={() => setPreviewStudentIdx(idx)}
                className="flex flex-wrap items-center justify-between gap-2 p-3 hover:bg-emerald-50/50 transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="font-bold text-gray-800 text-xs sm:text-sm flex flex-wrap items-center gap-1.5">
                    <span>{student.name}</span>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full font-extrabold ${
                        repCount >= 2
                          ? 'bg-amber-100 text-amber-800 border border-amber-200'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      المخالفة رقم ({repCount})
                    </span>
                  </div>
                  <div className="text-xs text-gray-500 mt-0.5 flex flex-wrap items-center gap-2">
                    <span className="text-emerald-700 font-medium">
                      ({student.cls})
                    </span>
                    <span className="font-mono text-gray-600" dir="ltr">
                      <Phone className="w-3 h-3 text-emerald-600 inline mr-1" />
                      {formatPhoneDisplay(phoneStr)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleSend(student);
                  }}
                  className="bg-[#25d366] hover:bg-[#128c7e] text-white text-xs font-bold py-2 px-3.5 rounded-xl flex items-center gap-1.5 transition-all shadow-xs active:scale-95 cursor-pointer shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>إرسال واتساب</span>
                </button>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full bg-gray-500 hover:bg-gray-600 text-white py-2.5 px-4 rounded-xl font-bold text-sm transition-all cursor-pointer"
        >
          إغلاق
        </button>
      </div>
    </div>
  );
};
