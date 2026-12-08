import React, { useState, useEffect, useMemo } from 'react';
import { Header } from './components/Header.tsx';
import { BehaviorForm } from './components/BehaviorForm.tsx';
import { ReportView } from './components/ReportView.tsx';
import { ArchiveTable } from './components/ArchiveTable.tsx';
import { CustomAlertModal } from './components/CustomAlertModal.tsx';
import {
  ProceduresModal,
  extractBaseProblem,
  getSuggestedNextProcedure
} from './components/ProceduresModal.tsx';
import { WhatsAppModal } from './components/WhatsAppModal.tsx';
import { AddStudentModal } from './components/AddStudentModal.tsx';
import { StudentDirectoryModal } from './components/StudentDirectoryModal.tsx';
import { StudentProfileModal } from './components/StudentProfileModal.tsx';
import { parseStudentsData, normalizeClass } from './data/students.ts';
import { violationsDatabase } from './data/violations.ts';
import {
  ArchiveRecord,
  SelectedStudent,
  Student,
  ViolationDegreeType
} from './types.ts';

export default function App() {
  // Parse base student and class database
  const { students: baseStudents, classMap: baseClassMap } = useMemo(
    () => parseStudentsData(),
    []
  );

  // Manually added custom students state persisted in localStorage
  const [customStudents, setCustomStudents] = useState<Student[]>(() => {
    try {
      const saved = localStorage.getItem('custom_students_v1');
      if (saved) {
        return JSON.parse(saved);
      }
    } catch {
      // ignore
    }
    return [];
  });

  // Save custom students when updated
  useEffect(() => {
    try {
      localStorage.setItem(
        'custom_students_v1',
        JSON.stringify(customStudents)
      );
    } catch {
      // ignore
    }
  }, [customStudents]);

  // Combined students list
  const allStudents = useMemo(() => {
    return [...baseStudents, ...customStudents];
  }, [baseStudents, customStudents]);

  // Dynamic class map including any newly added classes
  const classMap = useMemo(() => {
    const map = new Map(baseClassMap);
    customStudents.forEach((std) => {
      const norm = std.normalizedClass || normalizeClass(std.class);
      if (std.class && !map.has(norm)) {
        map.set(norm, std.class);
      }
    });
    return map;
  }, [baseClassMap, customStudents]);

  // App States
  const [selectedStudents, setSelectedStudents] = useState<SelectedStudent[]>(
    []
  );
  const [behaviorArchive, setBehaviorArchive] = useState<ArchiveRecord[]>(
    () => {
      try {
        const saved = localStorage.getItem('behavior_archive_v1');
        if (saved) {
          return JSON.parse(saved);
        }
      } catch {
        // ignore
      }
      return [];
    }
  );

  // Current Generated Report State
  const [currentReport, setCurrentReport] = useState<{
    students: SelectedStudent[];
    degree: ViolationDegreeType;
    problem: string;
    procedures: string[];
    warnings: string[];
    isSaved: boolean;
  } | null>(null);

  // Modal States
  const [alertModal, setAlertModal] = useState<{
    isOpen: boolean;
    message: string;
    type?: 'info' | 'success' | 'warning';
  }>({
    isOpen: false,
    message: ''
  });

  const [activeProcedureRecord, setActiveProcedureRecord] =
    useState<ArchiveRecord | null>(null);

  const [isWhatsAppModalOpen, setIsWhatsAppModalOpen] = useState(false);
  const [selectedProceduresForWA, setSelectedProceduresForWA] = useState<
    string[]
  >([]);

  const [isAddStudentModalOpen, setIsAddStudentModalOpen] = useState(false);
  const [isDirectoryModalOpen, setIsDirectoryModalOpen] = useState(false);

  const [studentProfileState, setStudentProfileState] = useState<{
    isOpen: boolean;
    name: string | null;
    cls?: string;
    phone?: string;
  }>({
    isOpen: false,
    name: null
  });

  // Sync state (local storage is always ready and syncing)
  const isSynced = true;

  // Persist archive updates
  useEffect(() => {
    try {
      localStorage.setItem(
        'behavior_archive_v1',
        JSON.stringify(behaviorArchive)
      );
    } catch {
      // ignore
    }
  }, [behaviorArchive]);

  // Handlers for Group Selection
  const handleAddStudent = (name: string, cls: string, phone?: string) => {
    setSelectedStudents((prev) => [...prev, { name, cls, phone }]);
  };

  const handleRemoveStudent = (nameToRemove: string) => {
    setSelectedStudents((prev) =>
      prev.filter((s) => s.name !== nameToRemove)
    );
  };

  // Open cumulative behavioral profile for a student
  const handleOpenStudentProfile = (
    name: string,
    cls?: string,
    phone?: string
  ) => {
    setStudentProfileState({
      isOpen: true,
      name,
      cls,
      phone
    });
  };

  // Handler to save a newly added student
  const handleSaveCustomStudent = (
    newStudent: Student,
    addToSelected: boolean
  ) => {
    const existing = allStudents.find(
      (s) => s.name.trim() === newStudent.name.trim()
    );
    if (existing) {
      setAlertModal({
        isOpen: true,
        message: `⚠️ تنبيه: الطالب "${newStudent.name}" مسجل مسبقاً في الصف (${existing.class}).`,
        type: 'warning'
      });
      return;
    }

    setCustomStudents((prev) => [...prev, newStudent]);
    setIsAddStudentModalOpen(false);

    if (addToSelected) {
      setSelectedStudents((prev) => {
        if (prev.some((s) => s.name === newStudent.name)) return prev;
        return [
          ...prev,
          {
            name: newStudent.name,
            cls: newStudent.class,
            phone: newStudent.phone
          }
        ];
      });
    }

    setAlertModal({
      isOpen: true,
      message: `✅ تم إضافة الطالب <b>${newStudent.name}</b> بنجاح إلى صف <b>(${newStudent.class})</b> وسجلات المدرسة!`,
      type: 'success'
    });
  };

  const handleDeleteCustomStudent = (studentName: string) => {
    setCustomStudents((prev) => prev.filter((s) => s.name !== studentName));
    setSelectedStudents((prev) => prev.filter((s) => s.name !== studentName));
  };

  // Generate Report Handler
  const handleGenerateReport = (
    degree: ViolationDegreeType,
    problemSelected: string,
    details: string
  ) => {
    let fullProblemDescription = problemSelected;
    if (details.trim() !== '') {
      fullProblemDescription += `\n(التفاصيل: ${details.trim()})`;
    }

    const procedures = violationsDatabase[degree]?.procedures || [];
    const warnings: string[] = [];

    selectedStudents.forEach((student) => {
      const pastViolations = behaviorArchive.filter(
        (record) => record.name.trim() === student.name.trim()
      );
      const sameViolations = pastViolations.filter(
        (record) =>
          extractBaseProblem(record.problem) === problemSelected.trim()
      );
      const totalNext = pastViolations.length + 1;
      const sameNext = sameViolations.length + 1;

      if (totalNext >= 2) {
        const suggested = getSuggestedNextProcedure(
          degree,
          sameViolations.length > 0 ? sameNext : Math.min(totalNext, 2),
          procedures
        );
        warnings.push(
          `<b>${student.name}:</b> هذه المخالفة رقم (${
            sameViolations.length > 0 ? sameNext : totalNext
          }) للطالب (إجمالي المخالفات شاملة الحالية: ${totalNext}) — الإجراء النظامي المقترح: <b>${
            suggested.procedureText
          }</b>`
        );
      }
    });

    setCurrentReport({
      students: [...selectedStudents],
      degree,
      problem: fullProblemDescription,
      procedures,
      warnings,
      isSaved: false
    });

    setTimeout(() => {
      const element = document.getElementById('report-wrapper');
      if (element) {
        element.scrollIntoView({ behavior: 'smooth' });
      }
    }, 100);
  };

  // Save current report to archive
  const handleSaveToArchive = () => {
    if (!currentReport) return;

    const todayStr = new Date().toLocaleDateString('ar-SA');
    const timestamp = Date.now();

    const newRecords: ArchiveRecord[] = currentReport.students.map(
      (student) => {
        const pastCount = behaviorArchive.filter(
          (r) => r.name.trim() === student.name.trim()
        ).length;

        return {
          id: `${timestamp}-${Math.random().toString(36).substring(2, 7)}`,
          date: todayStr,
          timestamp,
          name: student.name,
          cls: student.cls,
          problem: currentReport.problem,
          degree: currentReport.degree,
          count: pastCount + 1,
          procedures: currentReport.procedures,
          phone: student.phone
        };
      }
    );

    setBehaviorArchive((prev) => [...newRecords, ...prev]);
    setCurrentReport((prev) => (prev ? { ...prev, isSaved: true } : null));

    setAlertModal({
      isOpen: true,
      message:
        '✅ تم اعتماد المشكلة وحفظها بنجاح في سجلات جميع الطلاب المحددين بالأرشيف!',
      type: 'success'
    });
  };

  // Delete record from archive
  const handleDeleteRecord = (id: string) => {
    setBehaviorArchive((prev) => prev.filter((r) => r.id !== id));
  };

  // Export full JSON backup (Archive + Custom Students)
  const handleExportBackup = () => {
    const backupPayload = {
      version: 1,
      school: 'مدرسة الجشة المتوسطة',
      counselor: 'عبدالهادي المحسن',
      exportedAt: new Date().toISOString(),
      archive: behaviorArchive,
      customStudents
    };

    const jsonString = JSON.stringify(backupPayload, null, 2);
    const blob = new Blob([jsonString], {
      type: 'application/json;charset=utf-8'
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `نسخة_احتياطية_سلوك_مدرسة_الجشة_${dateStamp}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setAlertModal({
      isOpen: true,
      message: `✅ تم تصدير النسخة الاحتياطية بنجاح!<br>تحتوي على <b>(${behaviorArchive.length})</b> سجل مخالفة و <b>(${customStudents.length})</b> طلاب مضافين يدوياً.`,
      type: 'success'
    });
  };

  // Restore JSON backup safely without losing existing data
  const handleRestoreBackup = (file: File) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = String(event.target?.result || '');
        const parsed = JSON.parse(text);

        const incomingArchiveRaw: unknown[] = Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed?.archive)
          ? parsed.archive
          : [];

        const incomingCustomStudentsRaw: unknown[] = Array.isArray(
          parsed?.customStudents
        )
          ? parsed.customStudents
          : [];

        if (
          !Array.isArray(parsed) &&
          !Array.isArray(parsed?.archive) &&
          !Array.isArray(parsed?.customStudents)
        ) {
          throw new Error('صيغة ملف غير صالحة');
        }

        const validIncomingRecords: ArchiveRecord[] = incomingArchiveRaw
          .filter(
            (item): item is Record<string, unknown> =>
              typeof item === 'object' &&
              item !== null &&
              typeof (item as Record<string, unknown>).name === 'string' &&
              typeof (item as Record<string, unknown>).problem === 'string'
          )
          .map((item, idx) => ({
            id:
              typeof item.id === 'string' && item.id
                ? item.id
                : `restored-${Date.now()}-${idx}`,
            date:
              typeof item.date === 'string' && item.date
                ? item.date
                : new Date().toLocaleDateString('ar-SA'),
            timestamp:
              typeof item.timestamp === 'number' && item.timestamp > 0
                ? item.timestamp
                : Date.now() - idx,
            name: String(item.name).trim(),
            cls: typeof item.cls === 'string' ? item.cls : 'غير محدد',
            problem: String(item.problem),
            degree:
              typeof item.degree === 'string' ? item.degree : 'الدرجة الأولى',
            count: typeof item.count === 'number' ? item.count : 1,
            procedures: Array.isArray(item.procedures)
              ? item.procedures.map(String)
              : [],
            phone: typeof item.phone === 'string' ? item.phone : undefined
          }));

        let addedRecordsCount = 0;
        setBehaviorArchive((prev) => {
          const existingMap = new Map<string, ArchiveRecord>();
          const signatureSet = new Set<string>();

          prev.forEach((rec) => {
            existingMap.set(rec.id, rec);
            signatureSet.add(
              `${rec.name}|${rec.date}|${rec.problem}|${rec.timestamp}`
            );
          });

          validIncomingRecords.forEach((rec) => {
            const sig = `${rec.name}|${rec.date}|${rec.problem}|${rec.timestamp}`;
            if (!existingMap.has(rec.id) && !signatureSet.has(sig)) {
              existingMap.set(rec.id, rec);
              signatureSet.add(sig);
              addedRecordsCount += 1;
            }
          });

          // Recalculate chronological counts per student accurately & sort newest first
          const mergedAsc = Array.from(existingMap.values()).sort(
            (a, b) => (a.timestamp || 0) - (b.timestamp || 0)
          );
          const runningCounts = new Map<string, number>();
          const normalized = mergedAsc.map((rec) => {
            const key = rec.name.trim();
            const nextCnt = (runningCounts.get(key) || 0) + 1;
            runningCounts.set(key, nextCnt);
            return { ...rec, count: nextCnt };
          });

          return normalized.sort(
            (a, b) => (b.timestamp || 0) - (a.timestamp || 0)
          );
        });

        let addedStudentsCount = 0;
        if (incomingCustomStudentsRaw.length > 0) {
          const validCustom: Student[] = incomingCustomStudentsRaw
            .filter(
              (s): s is Record<string, unknown> =>
                typeof s === 'object' &&
                s !== null &&
                typeof (s as Record<string, unknown>).name === 'string' &&
                typeof (s as Record<string, unknown>).class === 'string'
            )
            .map((s) => {
              const clsStr = String(s.class);
              return {
                name: String(s.name).trim(),
                class: clsStr,
                normalizedClass:
                  typeof s.normalizedClass === 'string' && s.normalizedClass
                    ? s.normalizedClass
                    : normalizeClass(clsStr),
                phone: typeof s.phone === 'string' ? s.phone : ''
              };
            });

          setCustomStudents((prev) => {
            const existingNames = new Set(
              [...baseStudents, ...prev].map((s) => s.name.trim())
            );
            const toAdd: Student[] = [];
            validCustom.forEach((s) => {
              if (!existingNames.has(s.name)) {
                existingNames.add(s.name);
                toAdd.push(s);
                addedStudentsCount += 1;
              }
            });
            return [...prev, ...toAdd];
          });
        }

        setAlertModal({
          isOpen: true,
          message: `✅ تمت استعادة النسخة الاحتياطية ودمجها بأمان دون فقدان أي بيانات!<br>إجمالي السجلات بالملف: <b>(${validIncomingRecords.length})</b> — المضاف الجديد: <b>(${addedRecordsCount})</b>${
            addedStudentsCount > 0
              ? ` وطلاب جدد: <b>(${addedStudentsCount})</b>`
              : ''
          }.`,
          type: 'success'
        });
      } catch {
        setAlertModal({
          isOpen: true,
          message:
            '⚠️ تعذّر قراءة ملف النسخة الاحتياطية. يرجى التأكد من اختيار ملف JSON صالح تم تصديره من النظام.',
          type: 'warning'
        });
      }
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleOpenWhatsAppModal = (selectedProcs: string[]) => {
    setSelectedProceduresForWA(selectedProcs);
    setIsWhatsAppModalOpen(true);
  };

  const showAlert = (message: string) => {
    setAlertModal({
      isOpen: true,
      message,
      type: 'info'
    });
  };

  return (
    <div className="min-h-screen bg-[#f0fbfc] text-[#2c3e50] p-3 sm:p-4 md:p-6 font-['Tajawal'] max-w-full overflow-x-hidden flex flex-col">
      <div className="max-w-5xl w-full mx-auto flex-1">
        {/* Header */}
        <Header isSynced={isSynced} />

        {/* Behavior Registration Form */}
        <BehaviorForm
          studentsData={allStudents}
          classMap={classMap}
          selectedStudents={selectedStudents}
          archive={behaviorArchive}
          onAddStudent={handleAddStudent}
          onRemoveStudent={handleRemoveStudent}
          onGenerateReport={handleGenerateReport}
          onShowAlert={showAlert}
          onOpenAddStudent={() => setIsAddStudentModalOpen(true)}
          onOpenStudentDirectory={() => setIsDirectoryModalOpen(true)}
          onOpenStudentProfile={handleOpenStudentProfile}
        />

        {/* Active Report View (if generated) */}
        {currentReport && (
          <ReportView
            students={currentReport.students}
            degree={currentReport.degree}
            problem={currentReport.problem}
            procedures={currentReport.procedures}
            warnings={currentReport.warnings}
            isSaved={currentReport.isSaved}
            onSaveToArchive={handleSaveToArchive}
            onOpenWhatsApp={handleOpenWhatsAppModal}
            onShowAlert={showAlert}
          />
        )}

        {/* Archive Section */}
        <ArchiveTable
          archive={behaviorArchive}
          classMap={classMap}
          allStudents={allStudents}
          onViewProcedures={(record) => setActiveProcedureRecord(record)}
          onDeleteRecord={handleDeleteRecord}
          onOpenStudentProfile={handleOpenStudentProfile}
          onExportBackup={handleExportBackup}
          onRestoreBackup={handleRestoreBackup}
        />

        {/* App Light Footer */}
        <footer className="mt-8 pt-4 pb-2 border-t border-emerald-200/60 text-center text-xs md:text-sm text-gray-500 font-semibold no-print">
          إعداد الموجه الطلابي: عبدالهادي المحسن
        </footer>

        {/* Modals */}
        <CustomAlertModal
          isOpen={alertModal.isOpen}
          message={alertModal.message}
          type={alertModal.type}
          onClose={() => setAlertModal((prev) => ({ ...prev, isOpen: false }))}
        />

        <AddStudentModal
          isOpen={isAddStudentModalOpen}
          onClose={() => setIsAddStudentModalOpen(false)}
          onSaveStudent={handleSaveCustomStudent}
          customStudents={customStudents}
          onDeleteCustomStudent={handleDeleteCustomStudent}
          classMap={classMap}
          onShowAlert={showAlert}
        />

        <StudentDirectoryModal
          isOpen={isDirectoryModalOpen}
          onClose={() => setIsDirectoryModalOpen(false)}
          students={allStudents}
          archive={behaviorArchive}
          classMap={classMap}
          onOpenStudentProfile={(name, cls, phone) => {
            handleOpenStudentProfile(name, cls, phone);
          }}
        />

        <StudentProfileModal
          isOpen={studentProfileState.isOpen}
          studentName={studentProfileState.name}
          studentClassHint={studentProfileState.cls}
          studentPhoneHint={studentProfileState.phone}
          archive={behaviorArchive}
          allStudents={allStudents}
          onClose={() =>
            setStudentProfileState((prev) => ({ ...prev, isOpen: false }))
          }
          onViewProcedures={(record) => setActiveProcedureRecord(record)}
        />

        <ProceduresModal
          isOpen={!!activeProcedureRecord}
          record={activeProcedureRecord}
          onClose={() => setActiveProcedureRecord(null)}
        />

        {currentReport && (
          <WhatsAppModal
            isOpen={isWhatsAppModalOpen}
            students={currentReport.students}
            allStudentsData={allStudents}
            degree={currentReport.degree}
            problemDesc={currentReport.problem}
            selectedProcedures={selectedProceduresForWA}
            onClose={() => setIsWhatsAppModalOpen(false)}
          />
        )}
      </div>
    </div>
  );
}
