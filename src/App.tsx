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

  // Cloud sync state
  const [cloudConnected, setCloudConnected] = useState<boolean>(false);
  const [cloudRecordIds, setCloudRecordIds] = useState<Set<string>>(
    () => new Set()
  );
  const [isUploadingCloud, setIsUploadingCloud] = useState<boolean>(false);
  const deletedIdsRef = useRef<Set<string>>(new Set());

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

  // Smart WhatsApp Modal State (works from both ReportView and ArchiveTable)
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

  const isSynced = true;

  // Automatic localStorage backup on every archive update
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

  // Real-time Firestore Subscription (onSnapshot) on independent 'misbehavior_records'
  useEffect(() => {
    if (!authSession || !isFirebaseConfigured) {
      setCloudConnected(false);
      return undefined;
    }

    let unsubRecords: (() => void) | undefined;
    let unsubStudents: (() => void) | undefined;
    let cancelled = false;

    const startSubscriptions = async () => {
      if (auth && !auth.currentUser) {
        try {
          await signInAnonymously(auth);
        } catch {
          // proceed even if anonymous auth is disabled
        }
      }
      if (cancelled) return;

      unsubRecords = subscribeMisbehaviorRecords(
        (cloudRecords) => {
          setCloudConnected(true);
          const incomingIds = new Set(cloudRecords.map((r) => r.id));
          setCloudRecordIds(incomingIds);

          // Non-destructive merge: keep any unsynced local records safe alongside cloud records
          setBehaviorArchive((prevLocal) => {
            const mergedMap = new Map<string, ArchiveRecord>();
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
              }
            });
            return normalizeArchiveCounts(Array.from(mergedMap.values()));
          });
        },
        () => {
          setCloudConnected(false);
        }
      );

      unsubStudents = subscribeCustomStudents((cloudStudents) => {
        if (cloudStudents.length === 0) return;
        setCustomStudents((prev) => {
          const existingNames = new Set(
            [...baseStudents, ...prev].map((s) => s.name.trim())
          );
          const additions = cloudStudents.filter(
            (s) => !existingNames.has(s.name.trim())
          );
          return additions.length > 0 ? [...prev, ...additions] : prev;
        });
      });
    };

    startSubscriptions();

    return () => {
      cancelled = true;
      unsubRecords?.();
      unsubStudents?.();
    };
  }, [authSession, baseStudents]);

  // Count how many local records haven't been synced to cloud yet
  const unsyncedLocalCount = useMemo(() => {
    if (!cloudConnected) return behaviorArchive.length;
    return behaviorArchive.filter((r) => !cloudRecordIds.has(r.id)).length;
  }, [behaviorArchive, cloudRecordIds, cloudConnected]);

  // 1-Click Migrate / Upload Local Records to Cloud Firestore
  const handleUploadLocalToCloud = async () => {
    if (!isFirebaseConfigured) {
      setAlertModal({
        isOpen: true,
        message:
          '⚠️ لم يتم إعداد مفاتيح مشروع Firebase في هذا المتصفح بعد. سجلاتك محفوظة بأمان تام في التخزين المحلي (LocalStorage) ويمكنك تصديرها كنسخة JSON.',
        type: 'warning'
      });
      return;
    }

    if (behaviorArchive.length === 0 && customStudents.length === 0) {
      setAlertModal({
        isOpen: true,
        message: 'لا توجد سجلات محلية حالياً لرفعها إلى السحابة.',
        type: 'info'
      });
      return;
    }

    setIsUploadingCloud(true);
    try {
      if (auth && !auth.currentUser) {
        try {
          await signInAnonymously(auth);
        } catch {
          // ignore
        }
      }

      const uploadedCount = await uploadRecordsToFirestore(behaviorArchive);
      for (const std of customStudents) {
        await saveCustomStudentToFirestore(std);
      }

      setCloudConnected(true);
      setAlertModal({
        isOpen: true,
        message: `☁️✅ تم رفع ومزامنة <b>(${uploadedCount})</b> سجل مخالفة${
          customStudents.length > 0
            ? ` و <b>(${customStudents.length})</b> طلاب مضافين`
            : ''
        } إلى سحابة Firestore (<b>misbehavior_records</b>) بنجاح دون فقدان أي سجل!`,
        type: 'success'
      });
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      setAlertModal({
        isOpen: true,
        message:
          code === 'permission-denied'
            ? '⚠️ تعذر الكتابة في Firestore بسبب صلاحيات القواعد (Security Rules). يرجى إضافة صلاحية المجموعة المستقلة <b>misbehavior_records</b> في لوحة Firebase (موجودة في ملف firestore.rules). بياناتك المحلية محفوظة بالكامل.'
            : '⚠️ تعذر الاتصال بالسحابة حالياً. جميع سجلاتك محفوظة بأمان في الذاكرة المحلية ويمكنك إعادة المحاولة لاحقاً.',
        type: 'warning'
      });
    } finally {
      setIsUploadingCloud(false);
    }
  };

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

  // Save current report to archive (LocalStorage + Firestore real-time)
  const handleSaveToArchive = () => {
    if (!currentReport || currentReport.isSemesterSummaryOnly) return;

    const todayStr = new Date().toLocaleDateString('ar-SA');
    const timestamp = Date.now();

    const newRecords: ArchiveRecord[] = currentReport.students.map(
      (student, idx) => {
        const pastCount = behaviorArchive.filter(
          (r) => r.name.trim() === student.name.trim()
        ).length;

        return {
          id: `${timestamp + idx}-${Math.random().toString(36).substring(2, 7)}`,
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

    // Sync immediately to Firestore in background
    uploadRecordsToFirestore(newRecords).catch(() => undefined);

    setAlertModal({
      isOpen: true,
      message: cloudConnected
        ? '✅☁️ تم اعتماد المشكلة وحفظها فوراً في الأرشيف المحلي ومزامنتها سحابياً عبر جميع الأجهزة!'
        : '✅ تم اعتماد المشكلة وحفظها بنجاح في سجلات جميع الطلاب المحددين بالأرشيف!',
      type: 'success'
    });
  };

  // Delete record from archive (Local + Firestore)
  const handleDeleteRecord = (id: string) => {
    deletedIdsRef.current.add(id);
    setBehaviorArchive((prev) =>
      normalizeArchiveCounts(prev.filter((r) => r.id !== id))
    );
    deleteRecordFromFirestore(id).catch(() => undefined);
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
        const newlyAddedForCloud: ArchiveRecord[] = [];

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
              newlyAddedForCloud.push(rec);
            }
          });

          return normalizeArchiveCounts(Array.from(existingMap.values()));
        });

        if (newlyAddedForCloud.length > 0) {
          uploadRecordsToFirestore(newlyAddedForCloud).catch(() => undefined);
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
    <div className="min-h-screen bg-[#f0fbfc] text-[#2c3e50] p-3 sm:p-4 md:p-6 font-['Tajawal'] max-w-full overflow-x-hidden flex flex-col">
      <div className="max-w-5xl w-full mx-auto flex-1">
        {/* Header */}
        <Header
          isSynced={isSynced}
          cloudConnected={cloudConnected}
          isUploadingCloud={isUploadingCloud}
          unsyncedCount={unsyncedLocalCount}
          currentUser={authSession}
          onUploadLocalToCloud={handleUploadLocalToCloud}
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
          allStudents={allStudents}
          onViewProcedures={(record) => setActiveProcedureRecord(record)}
          onDeleteRecord={handleDeleteRecord}
          onOpenStudentProfile={handleOpenStudentProfile}
          onOpenOfficialForm={handleOpenOfficialForm}
          onOpenSmartWhatsAppForRecord={handleOpenWhatsAppFromArchive}
          onOpenSemesterReport={handleOpenSemesterReport}
          onUploadLocalToCloud={handleUploadLocalToCloud}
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
          allStudentsData={allStudents}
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
