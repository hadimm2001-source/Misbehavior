import React, { useState, useEffect, useMemo, useRef } from 'react';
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
import { StudentStatsModal } from './components/StudentStatsModal.tsx';
import {
  OfficialFormsModal,
  OfficialFormType
} from './components/OfficialFormsModal.tsx';
import {
  LoginScreen,
  AuthSessionProfile
} from './components/LoginScreen.tsx';
import {
  auth,
  isFirebaseConfigured,
  subscribeMisbehaviorRecords,
  subscribeCustomStudents,
  uploadRecordsToFirestore,
  deleteRecordFromFirestore,
  saveCustomStudentToFirestore,
  deleteCustomStudentFromFirestore,
  subscribeDeletedStudents,
  saveDeletedStudentToFirestore,
  restoreDeletedStudentInFirestore,
  signOut,
  signInAnonymously
} from './firebase.ts';
import { parseStudentsData, normalizeClass } from './data/students.ts';
import { violationsDatabase } from './data/violations.ts';
import {
  ArchiveRecord,
  SelectedStudent,
  Student,
  ViolationDegreeType
} from './types.ts';

const AUTH_SESSION_STORAGE_KEY = 'misbehavior_auth_session_v1';

function normalizeArchiveCounts(records: ArchiveRecord[]): ArchiveRecord[] {
  const asc = [...records].sort(
    (a, b) => (a.timestamp || 0) - (b.timestamp || 0)
  );
  const counts = new Map<string, number>();
  const updated = asc.map((rec) => {
    const key = rec.name.trim();
    const next = (counts.get(key) || 0) + 1;
    counts.set(key, next);
    return { ...rec, count: next };
  });
  return updated.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
}

export default function App() {
  // Authentication session state (protects student privacy)
  const [authSession, setAuthSession] = useState<AuthSessionProfile | null>(
    () => {
      try {
        const saved = localStorage.getItem(AUTH_SESSION_STORAGE_KEY);
        if (saved) return JSON.parse(saved);
      } catch {
        // ignore
      }
      return null;
    }
  );

  const handleAuthenticated = (profile: AuthSessionProfile) => {
    setAuthSession(profile);
    try {
      localStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(profile));
    } catch {
      // ignore
    }
  };

  const handleLogout = async () => {
    setAuthSession(null);
    try {
      localStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
    } catch {
      // ignore
    }
    if (isFirebaseConfigured && auth) {
      try {
        await signOut(auth);
      } catch {
        // ignore
      }
    }
  };

  // Parse base student and class database
  const { students: baseStudents, classMap: baseClassMap } = useMemo(
    () => parseStudentsData(),
    []
  );

  // Manually added custom students state persisted locally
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

  // Deleted (transferred) students list persisted locally & synced in background
  const [deletedStudents, setDeletedStudents] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('deleted_students_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        return Array.isArray(parsed)
          ? parsed.map((s) => String(s).trim()).filter(Boolean)
          : [];
      }
    } catch {
      // ignore
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(
        'deleted_students_v1',
        JSON.stringify(deletedStudents)
      );
    } catch {
      // ignore
    }
  }, [deletedStudents]);

  const deletedStudentsSet = useMemo(
    () => new Set(deletedStudents.map((n) => n.trim())),
    [deletedStudents]
  );

  // Full known students (including transferred) for historical phone lookups
  const allKnownStudents = useMemo(() => {
    return [...baseStudents, ...customStudents];
  }, [baseStudents, customStudents]);

  // Active students list (excluding transferred/deleted students)
  const allStudents = useMemo(() => {
    return allKnownStudents.filter(
      (s) => !deletedStudentsSet.has(s.name.trim())
    );
  }, [allKnownStudents, deletedStudentsSet]);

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

  const deletedIdsRef = useRef<Set<string>>(new Set());
  const autoUploadedIdsRef = useRef<Set<string>>(new Set());
  const autoUploadedDeletedStudentsRef = useRef<Set<string>>(new Set());
  const restoredStudentNamesRef = useRef<Set<string>>(new Set());

  // Current Generated Report State (or Semester Summary Report)
  const [currentReport, setCurrentReport] = useState<{
    students: SelectedStudent[];
    degree: ViolationDegreeType;
    problem: string;
    procedures: string[];
    warnings: string[];
    isSaved: boolean;
    isSemesterSummaryOnly?: boolean;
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

  // Smart WhatsApp Modal State
  const [whatsAppState, setWhatsAppState] = useState<{
    isOpen: boolean;
    students: SelectedStudent[];
    degree: string;
    problemDesc: string;
    selectedProcedures: string[];
    dateStr?: string;
    explicitCount?: number;
    isAlreadySavedRecord?: boolean;
  }>({
    isOpen: false,
    students: [],
    degree: '',
    problemDesc: '',
    selectedProcedures: []
  });

  const [isAddStudentModalOpen, setIsAddStudentModalOpen] = useState(false);
  const [isDirectoryModalOpen, setIsDirectoryModalOpen] = useState(false);
  const [isStudentStatsModalOpen, setIsStudentStatsModalOpen] = useState(false);
  const [pendingDeleteStudentName, setPendingDeleteStudentName] = useState<
    string | null
  >(null);

  const [studentProfileState, setStudentProfileState] = useState<{
    isOpen: boolean;
    name: string | null;
    cls?: string;
    phone?: string;
  }>({
    isOpen: false,
    name: null
  });

  const [officialFormState, setOfficialFormState] = useState<{
    isOpen: boolean;
    record: ArchiveRecord | null;
    formType: OfficialFormType;
  }>({
    isOpen: false,
    record: null,
    formType: 'pledge'
  });

  // Continuous automatic local persistence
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

  // Silent Background Real-time Sync & Automatic Migration of Old Local Records
  useEffect(() => {
    if (!authSession || !isFirebaseConfigured) {
      return undefined;
    }

    let unsubRecords: (() => void) | undefined;
    let unsubStudents: (() => void) | undefined;
    let unsubDeletedStudents: (() => void) | undefined;
    let cancelled = false;

    const startSilentSync = async () => {
      if (auth && !auth.currentUser) {
        try {
          await signInAnonymously(auth);
        } catch {
          // silent fallback
        }
      }
      if (cancelled) return;

      unsubRecords = subscribeMisbehaviorRecords((cloudRecords) => {
        const incomingIds = new Set(cloudRecords.map((r) => r.id));

        setBehaviorArchive((prevLocal) => {
          const mergedMap = new Map<string, ArchiveRecord>();
          const unsyncedToUpload: ArchiveRecord[] = [];

          cloudRecords.forEach((rec) => {
            if (!deletedIdsRef.current.has(rec.id)) {
              mergedMap.set(rec.id, rec);
            }
          });

          prevLocal.forEach((localRec) => {
            if (
              !mergedMap.has(localRec.id) &&
              !deletedIdsRef.current.has(localRec.id)
            ) {
              mergedMap.set(localRec.id, localRec);
              if (!autoUploadedIdsRef.current.has(localRec.id)) {
                autoUploadedIdsRef.current.add(localRec.id);
                unsyncedToUpload.push(localRec);
              }
            }
          });

          // Automatically push any older local-only records silently in the background
          if (unsyncedToUpload.length > 0) {
            uploadRecordsToFirestore(unsyncedToUpload).catch(() => {
              unsyncedToUpload.forEach((r) =>
                autoUploadedIdsRef.current.delete(r.id)
              );
            });
          }

          // Mark already-synced IDs
          incomingIds.forEach((id) => autoUploadedIdsRef.current.add(id));

          return normalizeArchiveCounts(Array.from(mergedMap.values()));
        });
      });

      unsubStudents = subscribeCustomStudents((cloudStudents) => {
        const cloudNames = new Set(cloudStudents.map((s) => s.name.trim()));
        setCustomStudents((prevLocal) => {
          // Silently upload any local custom students missing remotely
          prevLocal.forEach((localStd) => {
            if (!cloudNames.has(localStd.name.trim())) {
              saveCustomStudentToFirestore(localStd).catch(() => undefined);
            }
          });

          if (cloudStudents.length === 0) return prevLocal;
          const existingNames = new Set(
            [...baseStudents, ...prevLocal].map((s) => s.name.trim())
          );
          const additions = cloudStudents.filter(
            (s) => !existingNames.has(s.name.trim())
          );
          return additions.length > 0 ? [...prevLocal, ...additions] : prevLocal;
        });
      });

      unsubDeletedStudents = subscribeDeletedStudents((cloudDeletedNames) => {
        const cloudSet = new Set(cloudDeletedNames.map((n) => n.trim()));

        setDeletedStudents((prevLocal) => {
          const mergedSet = new Set<string>();

          cloudDeletedNames.forEach((n) => {
            const trimmed = n.trim();
            if (trimmed && !restoredStudentNamesRef.current.has(trimmed)) {
              mergedSet.add(trimmed);
              autoUploadedDeletedStudentsRef.current.add(trimmed);
            }
          });

          prevLocal.forEach((localName) => {
            const trimmed = localName.trim();
            if (!trimmed || restoredStudentNamesRef.current.has(trimmed)) {
              return;
            }
            mergedSet.add(trimmed);
            if (
              !cloudSet.has(trimmed) &&
              !autoUploadedDeletedStudentsRef.current.has(trimmed)
            ) {
              autoUploadedDeletedStudentsRef.current.add(trimmed);
              saveDeletedStudentToFirestore(trimmed).catch(() => {
                autoUploadedDeletedStudentsRef.current.delete(trimmed);
              });
            }
          });

          return Array.from(mergedSet);
        });

        // Remove any deleted student from active selectedStudents chips immediately
        setSelectedStudents((prev) =>
          prev.filter((s) => !cloudSet.has(s.name.trim()))
        );
      });
    };

    startSilentSync();

    return () => {
      cancelled = true;
      unsubRecords?.();
      unsubStudents?.();
      unsubDeletedStudents?.();
    };
  }, [authSession, baseStudents]);

  // Handlers for Group Selection
  const handleAddStudent = (name: string, cls: string, phone?: string) => {
    setSelectedStudents((prev) => [...prev, { name, cls, phone }]);
  };

  const handleRemoveStudent = (nameToRemove: string) => {
    setSelectedStudents((prev) =>
      prev.filter((s) => s.name !== nameToRemove)
    );
  };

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

  const handleOpenOfficialForm = (
    record: ArchiveRecord,
    formType: OfficialFormType = 'pledge'
  ) => {
    const std = allStudents.find((s) => s.name.trim() === record.name.trim());
    setOfficialFormState({
      isOpen: true,
      record: {
        ...record,
        phone: record.phone || std?.phone || ''
      },
      formType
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

    // If student was previously marked deleted, unmark so they appear cleanly
    const trimmedNewName = newStudent.name.trim();
    if (deletedStudentsSet.has(trimmedNewName)) {
      restoredStudentNamesRef.current.add(trimmedNewName);
      setDeletedStudents((prev) =>
        prev.filter((n) => n.trim() !== trimmedNewName)
      );
      restoreDeletedStudentInFirestore(trimmedNewName).catch(() => undefined);
    }

    setCustomStudents((prev) => [...prev, newStudent]);
    saveCustomStudentToFirestore(newStudent).catch(() => undefined);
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
    deleteCustomStudentFromFirestore(studentName).catch(() => undefined);
  };

  // Request confirmation to remove a transferred student from school lists
  const handleRequestDeleteStudent = (studentName: string) => {
    const trimmed = studentName.trim();
    if (!trimmed) return;
    setPendingDeleteStudentName(trimmed);
  };

  const handleConfirmDeleteStudent = () => {
    const trimmed = pendingDeleteStudentName?.trim();
    if (!trimmed) return;

    restoredStudentNamesRef.current.delete(trimmed);
    autoUploadedDeletedStudentsRef.current.add(trimmed);

    setDeletedStudents((prev) =>
      prev.some((n) => n.trim() === trimmed) ? prev : [...prev, trimmed]
    );
    setSelectedStudents((prev) =>
      prev.filter((s) => s.name.trim() !== trimmed)
    );
    setCustomStudents((prev) =>
      prev.filter((s) => s.name.trim() !== trimmed)
    );

    saveDeletedStudentToFirestore(trimmed).catch(() => {
      autoUploadedDeletedStudentsRef.current.delete(trimmed);
    });
    deleteCustomStudentFromFirestore(trimmed).catch(() => undefined);

    setPendingDeleteStudentName(null);
    setAlertModal({
      isOpen: true,
      message: `✅ تم حذف الطالب <b>${trimmed}</b> من قوائم المدرسة بنجاح، مع بقاء جميع سجلاته السابقة محفوظة في الأرشيف.`,
      type: 'success'
    });
  };

  // Generate Incident Report Handler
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
      isSaved: false,
      isSemesterSummaryOnly: false
    });

    setTimeout(() => {
      const element = document.getElementById('report-wrapper');
      if (element) {
        element.scrollIntoView({ behavior: 'smooth' });
      }
    }, 100);
  };

  // Open standalone Semester Statistical Report for Principal
  const handleOpenSemesterReport = () => {
    setCurrentReport({
      students: [],
      degree: 'الدرجة الأولى',
      problem: '',
      procedures: [],
      warnings: [],
      isSaved: true,
      isSemesterSummaryOnly: true
    });

    setTimeout(() => {
      const element = document.getElementById('report-wrapper');
      if (element) {
        element.scrollIntoView({ behavior: 'smooth' });
      }
    }, 100);
  };

  // Save current report to archive (silently synced in background)
  const handleSaveToArchive = () => {
    if (!currentReport || currentReport.isSemesterSummaryOnly) return;

    const todayStr = new Date().toLocaleDateString('ar-SA');
    const timestamp = Date.now();

    const newRecords: ArchiveRecord[] = currentReport.students.map(
      (student, idx) => {
        const pastCount = behaviorArchive.filter(
          (r) => r.name.trim() === student.name.trim()
        ).length;

        const recId = `${timestamp + idx}-${Math.random()
          .toString(36)
          .substring(2, 7)}`;
        autoUploadedIdsRef.current.add(recId);

        return {
          id: recId,
          date: todayStr,
          timestamp: timestamp + idx,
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

    setBehaviorArchive((prev) =>
      normalizeArchiveCounts([...newRecords, ...prev])
    );
    setCurrentReport((prev) => (prev ? { ...prev, isSaved: true } : null));

    uploadRecordsToFirestore(newRecords).catch(() => {
      newRecords.forEach((r) => autoUploadedIdsRef.current.delete(r.id));
    });

    setAlertModal({
      isOpen: true,
      message:
        '✅ تم اعتماد المشكلة وحفظها بنجاح في سجلات جميع الطلاب المحددين بالأرشيف!',
      type: 'success'
    });
  };

  // Delete record from archive
  const handleDeleteRecord = (id: string) => {
    deletedIdsRef.current.add(id);
    setBehaviorArchive((prev) =>
      normalizeArchiveCounts(prev.filter((r) => r.id !== id))
    );
    deleteRecordFromFirestore(id).catch(() => undefined);
  };

  // Export full JSON backup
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
        const newlyAddedRecords: ArchiveRecord[] = [];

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
              autoUploadedIdsRef.current.add(rec.id);
              newlyAddedRecords.push(rec);
            }
          });

          return normalizeArchiveCounts(Array.from(existingMap.values()));
        });

        if (newlyAddedRecords.length > 0) {
          uploadRecordsToFirestore(newlyAddedRecords).catch(() => undefined);
        }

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
                saveCustomStudentToFirestore(s).catch(() => undefined);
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

  // Open Smart WhatsApp Modal from ReportView
  const handleOpenWhatsAppFromReport = (
    selectedProcs: string[],
    targetStudents?: SelectedStudent[]
  ) => {
    if (!currentReport) return;
    setWhatsAppState({
      isOpen: true,
      students:
        targetStudents && targetStudents.length > 0
          ? targetStudents
          : currentReport.students,
      degree: currentReport.degree,
      problemDesc: currentReport.problem,
      selectedProcedures: selectedProcs,
      isAlreadySavedRecord: currentReport.isSaved
    });
  };

  // Open Smart WhatsApp Modal from ArchiveTable row
  const handleOpenWhatsAppFromArchive = (
    record: ArchiveRecord,
    phone: string
  ) => {
    setWhatsAppState({
      isOpen: true,
      students: [{ name: record.name, cls: record.cls, phone }],
      degree: record.degree,
      problemDesc: record.problem,
      selectedProcedures: record.procedures || [],
      dateStr: record.date,
      explicitCount: record.count,
      isAlreadySavedRecord: true
    });
  };

  const showAlert = (message: string) => {
    setAlertModal({
      isOpen: true,
      message,
      type: 'info'
    });
  };

  // Privacy Protection Gate
  if (!authSession) {
    return <LoginScreen onAuthenticated={handleAuthenticated} />;
  }

  return (
    <div className="min-h-[100dvh] w-full max-w-full overflow-x-hidden bg-[#f0fbfc] text-[#2c3e50] py-3 sm:py-4 md:py-6 font-['Tajawal'] flex flex-col">
      <div className="max-w-[1440px] w-full px-4 mx-auto flex-1 min-w-0">
        {/* Header */}
        <Header
          isActive={true}
          currentUser={authSession}
          onLogout={handleLogout}
        />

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
          onDeleteStudentRequest={handleRequestDeleteStudent}
        />

        {/* Active Report View (Incident Report + SVG Charts OR Semester Summary Report) */}
        {currentReport && (
          <ReportView
            students={currentReport.students}
            degree={currentReport.degree}
            problem={currentReport.problem}
            procedures={currentReport.procedures}
            warnings={currentReport.warnings}
            isSaved={currentReport.isSaved}
            archive={behaviorArchive}
            isSemesterSummaryOnly={currentReport.isSemesterSummaryOnly}
            onSaveToArchive={handleSaveToArchive}
            onOpenWhatsApp={handleOpenWhatsAppFromReport}
            onShowAlert={showAlert}
            onCloseReport={() => setCurrentReport(null)}
          />
        )}

        {/* Archive Section */}
        <ArchiveTable
          archive={behaviorArchive}
          classMap={classMap}
          allStudents={allKnownStudents}
          onViewProcedures={(record) => setActiveProcedureRecord(record)}
          onDeleteRecord={handleDeleteRecord}
          onOpenStudentProfile={handleOpenStudentProfile}
          onOpenOfficialForm={handleOpenOfficialForm}
          onOpenSmartWhatsAppForRecord={handleOpenWhatsAppFromArchive}
          onOpenSemesterReport={handleOpenSemesterReport}
          onOpenStudentStats={() => setIsStudentStatsModalOpen(true)}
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
          onDeleteStudent={(student) =>
            handleRequestDeleteStudent(student.name)
          }
        />

        <StudentStatsModal
          isOpen={isStudentStatsModalOpen}
          onClose={() => setIsStudentStatsModalOpen(false)}
          archive={behaviorArchive}
          allActiveStudents={allStudents}
          allKnownStudents={allKnownStudents}
          onOpenStudentProfile={(name, cls, phone) =>
            handleOpenStudentProfile(name, cls, phone)
          }
        />

        {/* Delete Transferred Student Confirmation Modal */}
        {pendingDeleteStudentName && (
          <div
            id="confirmDeleteStudentModal"
            className="fixed inset-0 bg-black/65 z-[60] p-4 flex items-center justify-center backdrop-blur-xs animate-fadeIn no-print"
            onClick={() => setPendingDeleteStudentName(null)}
          >
            <div
              className="bg-white max-w-md w-full rounded-2xl p-6 text-center shadow-2xl border border-red-100 border-t-4 border-t-red-600"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-12 h-12 mx-auto mb-3 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center text-2xl">
                🗑️
              </div>
              <h3 className="text-base sm:text-lg font-black text-red-700 mb-2">
                تأكيد حذف طالب من قوائم المدرسة
              </h3>
              <p className="text-sm text-[#2c3e50] leading-relaxed font-semibold mb-6">
                هل تريد حذف الطالب{' '}
                <span className="font-black text-red-700">
                  [{pendingDeleteStudentName}]
                </span>{' '}
                من قوائم المدرسة؟ (ستبقى سجلاته السابقة في الأرشيف محفوظة)
              </p>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={handleConfirmDeleteStudent}
                  className="flex-1 min-h-[44px] bg-red-600 hover:bg-red-700 text-white py-2.5 px-4 rounded-xl font-bold text-sm transition-all shadow-md active:scale-95 cursor-pointer"
                >
                  تأكيد الحذف
                </button>
                <button
                  type="button"
                  onClick={() => setPendingDeleteStudentName(null)}
                  className="flex-1 min-h-[44px] bg-gray-100 hover:bg-gray-200 text-gray-700 py-2.5 px-4 rounded-xl font-bold text-sm transition-all cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </div>
          </div>
        )}

        <StudentProfileModal
          isOpen={studentProfileState.isOpen}
          studentName={studentProfileState.name}
          studentClassHint={studentProfileState.cls}
          studentPhoneHint={studentProfileState.phone}
          archive={behaviorArchive}
          allStudents={allKnownStudents}
          onClose={() =>
            setStudentProfileState((prev) => ({ ...prev, isOpen: false }))
          }
          onViewProcedures={(record) => setActiveProcedureRecord(record)}
          onOpenOfficialForm={(record, formType) =>
            handleOpenOfficialForm(record, formType)
          }
        />

        <OfficialFormsModal
          isOpen={officialFormState.isOpen}
          record={officialFormState.record}
          initialFormType={officialFormState.formType}
          studentTotalViolations={
            officialFormState.record
              ? behaviorArchive.filter(
                  (r) =>
                    r.name.trim() === officialFormState.record!.name.trim()
                ).length
              : undefined
          }
          onClose={() =>
            setOfficialFormState((prev) => ({ ...prev, isOpen: false }))
          }
        />

        <ProceduresModal
          isOpen={!!activeProcedureRecord}
          record={activeProcedureRecord}
          onClose={() => setActiveProcedureRecord(null)}
        />

        <WhatsAppModal
          isOpen={whatsAppState.isOpen}
          students={whatsAppState.students}
          allStudentsData={allKnownStudents}
          archive={behaviorArchive}
          degree={whatsAppState.degree}
          problemDesc={whatsAppState.problemDesc}
          selectedProcedures={whatsAppState.selectedProcedures}
          dateStr={whatsAppState.dateStr}
          explicitCount={whatsAppState.explicitCount}
          isAlreadySavedRecord={whatsAppState.isAlreadySavedRecord}
          onClose={() =>
            setWhatsAppState((prev) => ({ ...prev, isOpen: false }))
          }
        />
      </div>
    </div>
  );
}
