import React from 'react';
import { X, CheckSquare, Sparkles } from 'lucide-react';
import { ArchiveRecord, ViolationDegreeType } from '../types.ts';
import { violationsDatabase } from '../data/violations.ts';

interface ProceduresModalProps {
  isOpen: boolean;
  record: ArchiveRecord | null;
  onClose: () => void;
}

export function extractBaseProblem(problemText: string): string {
  if (!problemText) return '';
  return problemText.split('\n(التفاصيل:')[0].trim();
}

export function getSuggestedNextProcedure(
  degree: ViolationDegreeType | string,
  occurrenceNumber: number,
  fallbackProcedures?: string[]
): {
  stepNumber: number;
  procedureText: string;
  allProcedures: string[];
} {
  const dbEntry = violationsDatabase[degree as ViolationDegreeType];
  const allProcedures =
    (dbEntry && dbEntry.procedures.length > 0
      ? dbEntry.procedures
      : fallbackProcedures) || [];

  if (allProcedures.length === 0) {
    return {
      stepNumber: 1,
      procedureText: 'توجيه الطالب تربوياً وتوثيق الحالة وفق الدليل الإجرائي.',
      allProcedures: []
    };
  }

  const safeOccurrence = Math.max(1, occurrenceNumber);
  const index = Math.min(safeOccurrence - 1, allProcedures.length - 1);

  return {
    stepNumber: index + 1,
    procedureText: allProcedures[index],
    allProcedures
  };
}

export const ProceduresModal: React.FC<ProceduresModalProps> = ({
  isOpen,
  record,
  onClose
}) => {
  if (!isOpen || !record) return null;

  const suggested = getSuggestedNextProcedure(
    record.degree,
    record.count || 1,
    record.procedures
  );

  return (
    <div
      id="procsModal"
      className="fixed inset-0 bg-black/60 z-50 p-2.5 sm:p-4 overflow-y-auto flex items-start sm:items-center justify-center backdrop-blur-xs no-print"
      onClick={onClose}
    >
      <div
        className="modal-card-landscape bg-white max-w-xl w-full my-auto rounded-2xl p-4 sm:p-6 shadow-2xl border border-emerald-100 max-h-[92dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center border-b border-emerald-200 pb-3 mb-4">
          <div className="flex items-center gap-2 text-[#16a085] font-bold text-base md:text-lg">
            <CheckSquare className="w-5 h-5 shrink-0" />
            <h3>الإجراءات المعتمدة للمشكلة السلوكية</h3>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 p-1 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="bg-emerald-50/60 p-3.5 rounded-xl mb-4 border border-emerald-100 text-xs md:text-sm text-gray-700 leading-relaxed">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <p className="font-bold text-[#16a085]">
              الطالب: {record.name} - ({record.cls})
            </p>
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
              المخالفة رقم ({record.count || 1})
            </span>
          </div>
          <p className="text-gray-600 whitespace-pre-line">
            <span className="font-semibold">المشكلة:</span> {record.problem}
          </p>
        </div>

        <ul className="space-y-2.5 pr-0 list-none">
          {record.procedures && record.procedures.length > 0 ? (
            record.procedures.map((proc, index) => {
              const isSuggestedStep = index + 1 === suggested.stepNumber;
              return (
                <li
                  key={index}
                  className={`flex items-start gap-2.5 text-xs md:text-sm p-3 rounded-xl border transition-colors ${
                    isSuggestedStep
                      ? 'bg-emerald-50/90 border-[#16a085] text-emerald-950 shadow-2xs'
                      : 'bg-gray-50/80 border-gray-100 text-gray-800'
                  }`}
                >
                  <span
                    className={`text-xs font-bold px-2.5 py-0.5 rounded-md shrink-0 ${
                      isSuggestedStep
                        ? 'bg-[#27ae60] text-white'
                        : 'bg-[#16a085] text-white'
                    }`}
                  >
                    الإجراء {index + 1}
                  </span>
                  <div className="flex-1 min-w-0 leading-relaxed">
                    <span>{proc}</span>
                    {isSuggestedStep && (
                      <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-[#16a085] bg-white px-2 py-0.5 rounded-full border border-emerald-200 mr-2">
                        <Sparkles className="w-3 h-3" />
                        <span>الإجراء النظامي الموافق للتكرار الحالي</span>
                      </div>
                    )}
                  </div>
                </li>
              );
            })
          ) : (
            <li className="text-center text-gray-500 py-4">
              لا توجد إجراءات مسجلة لهذه المشكلة.
            </li>
          )}
        </ul>

        <button
          onClick={onClose}
          className="mt-6 w-full bg-[#16a085] hover:bg-[#138d75] text-white py-2.5 px-4 rounded-xl font-bold transition-all shadow-md active:scale-98 cursor-pointer"
        >
          إغلاق
        </button>
      </div>
    </div>
  );
};
