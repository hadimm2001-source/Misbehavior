import React, { useState, useEffect } from 'react';
import {
  X,
  Printer,
  FileSignature,
  MailCheck,
  Users,
  Calendar,
  Share2,
  Loader2
} from 'lucide-react';
import { ArchiveRecord } from '../types.ts';
import { formatPhoneDisplay } from '../utils/phoneUtils.ts';
import {
  buildOfficialFormHtml,
  generatePdfFromCleanHtml,
  printHtmlDocument
} from '../utils/pdfExport.ts';
import {
  extractBaseProblem,
  getSuggestedNextProcedure
} from './ProceduresModal.tsx';

export type OfficialFormType = 'pledge' | 'summons' | 'referral';

interface OfficialFormsModalProps {
  isOpen: boolean;
  record: ArchiveRecord | null;
  initialFormType?: OfficialFormType;
  studentTotalViolations?: number;
  onClose: () => void;
}

export const OfficialFormsModal: React.FC<OfficialFormsModalProps> = ({
  isOpen,
  record,
  initialFormType = 'pledge',
  studentTotalViolations,
  onClose
}) => {
  const [formType, setFormType] = useState<OfficialFormType>(initialFormType);
  const [meetingDay, setMeetingDay] = useState<string>('الأحد');
  const [meetingDate, setMeetingDate] = useState<string>('');
  const [meetingTime, setMeetingTime] = useState<string>('09:00 صباحاً');
  const [referralReasonNote, setReferralReasonNote] = useState<string>('');
  const [isGeneratingPdf, setIsGeneratingPdf] = useState<boolean>(false);

  useEffect(() => {
    setFormType(initialFormType);
  }, [initialFormType, record]);

  useEffect(() => {
    const cleanup = () => {
      document.body.classList.remove('print-mode-official-form');
    };
    window.addEventListener('afterprint', cleanup);
    return () => {
      window.removeEventListener('afterprint', cleanup);
      cleanup();
    };
  }, []);

  if (!isOpen || !record) return null;

  const todayStr = new Date().toLocaleDateString('ar-SA');
  const cleanProblem = extractBaseProblem(record.problem) || record.problem;
  const totalCount = Math.max(
    studentTotalViolations || record.count || 1,
    record.count || 1
  );
  const suggestedProc = getSuggestedNextProcedure(
    record.degree,
    record.count || 1,
    record.procedures
  );
  const primaryProcedure =
    suggestedProc.procedureText ||
    (record.procedures && record.procedures[0]) ||
    'توجيه الطالب تربوياً وأخذ تعهد خطي بعدم التكرار.';

  const handlePrintForm = () => {
    const html = buildOfficialFormHtml({
      record,
      formType,
      totalCount,
      meetingDay,
      meetingDate,
      meetingTime,
      referralReasonNote
    });
    printHtmlDocument(html);
  };

  const handleExportOrShareFormPdf = async () => {
    if (isGeneratingPdf) return;

    setIsGeneratingPdf(true);
    const start = Date.now();
    try {
      const formLabelMap: Record<OfficialFormType, string> = {
        pledge: 'تعهد',
        summons: 'استدعاء',
        referral: 'إحالة'
      };
      const cleanStdName = record.name.trim().replace(/\s+/g, '_');
      const html = buildOfficialFormHtml({
        record,
        formType,
        totalCount,
        meetingDay,
        meetingDate,
        meetingTime,
        referralReasonNote
      });
      await generatePdfFromCleanHtml({
        html,
        fileName: `${formLabelMap[formType]}_${cleanStdName}.pdf`,
        title: `${formTitleMap[formType]} — ${record.name}`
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

  const formTitleMap: Record<OfficialFormType, string> = {
    pledge: 'نموذج تعهد خطي للطالب',
    summons: 'خطاب إشعار واستدعاء ولي أمر طالب',
    referral: 'نموذج إحالة طالب إلى لجنة التوجيه الطلابي'
  };

  const renderFormDocument = () => (
    <div
      dir="rtl"
      className="bg-white text-[#2c3e50] font-['Tajawal'] leading-relaxed overflow-hidden w-full"
    >
      {/* Official Unified Header */}
      <div className="flex justify-between items-center border-b-2 border-[#16a085] pb-3.5 mb-5 gap-3">
        <div className="text-right font-bold text-xs leading-relaxed text-gray-800">
          <div>المملكة العربية السعودية — وزارة التعليم</div>
          <div className="text-[#16a085] font-extrabold">
            الإدارة العامة للتعليم بمحافظة الأحساء
          </div>
          <div>مدرسة الجشة المتوسطة — التوجيه الطلابي</div>
        </div>

        <div className="text-center">
          <div className="inline-block bg-[#f0fbfc] border border-[#16a085] text-[#16a085] px-4 py-1.5 rounded-xl font-black text-sm sm:text-base">
            {formTitleMap[formType]}
          </div>
          <div className="text-[11px] text-gray-500 font-semibold mt-1">
            وفق الدليل الإجرائي لقواعد السلوك والمواظبة
          </div>
        </div>

        <div className="text-left text-xs font-bold text-gray-700 leading-relaxed">
          <div>تاريخ الإصدار: {todayStr}</div>
          <div>تاريخ الرصد: {record.date}</div>
        </div>
      </div>

      {/* Auto-filled Student & Violation Table */}
      <table className="w-full border-collapse border border-gray-300 text-xs mb-5">
        <tbody>
          <tr>
            <th className="border border-gray-300 bg-[#f0fbfc] text-[#16a085] p-2.5 text-right font-bold w-1/5">
              اسم الطالب
            </th>
            <td className="border border-gray-300 p-2.5 font-extrabold text-gray-900 w-2/5">
              {record.name}
            </td>
            <th className="border border-gray-300 bg-[#f0fbfc] text-[#16a085] p-2.5 text-right font-bold w-1/5">
              الصف الدراسي
            </th>
            <td className="border border-gray-300 p-2.5 font-bold text-gray-800 w-1/5">
              {record.cls}
            </td>
          </tr>
          <tr>
            <th className="border border-gray-300 bg-[#f0fbfc] text-[#16a085] p-2.5 text-right font-bold">
              نوع المخالفة السلوكية
            </th>
            <td className="border border-gray-300 p-2.5 font-semibold text-gray-800 whitespace-pre-line">
              {record.problem}
            </td>
            <th className="border border-gray-300 bg-[#ffebee] text-red-800 p-2.5 text-right font-bold">
              درجة المخالفة / التكرار
            </th>
            <td className="border border-gray-300 p-2.5 font-extrabold text-red-700">
              {record.degree} (المرة {record.count || 1})
            </td>
          </tr>
          <tr>
            <th className="border border-gray-300 bg-[#f0fbfc] text-[#16a085] p-2.5 text-right font-bold">
              الإجراء النظامي المتخذ
            </th>
            <td
              colSpan={3}
              className="border border-gray-300 p-2.5 font-semibold text-gray-800"
            >
              {primaryProcedure}
            </td>
          </tr>
        </tbody>
      </table>

      {/* Form A: Written Student Pledge */}
      {formType === 'pledge' && (
        <div className="space-y-5 text-xs sm:text-sm">
          <div className="border border-gray-300 rounded-xl p-4 bg-gray-50/40 leading-loose text-justify">
            <h4 className="font-black text-[#16a085] mb-2 text-sm">
              نص الإقرار والتعهد الخطي:
            </h4>
            <p className="text-gray-800 font-medium leading-8">
              نعم، أنا الطالب /{' '}
              <strong className="text-gray-950 underline decoration-dotted">
                {record.name}
              </strong>{' '}
              المقيّد بالصف (<strong>{record.cls}</strong>) بمدرسة الجشة
              المتوسطة، أُقرّ بأنني أُشعرتُ بالملاحظة السلوكية الصادرة مني
              بتاريخ (<strong>{record.date}</strong>) وهي:{' '}
              <strong>«{cleanProblem}»</strong> والمصنفة ضمن مخالفات (
              <strong className="text-red-700">{record.degree}</strong>)، وقد
              اطلعتُ على الإجراء التربوي والنظامي المعتمد بشأنها.
            </p>
            <p className="text-gray-800 font-medium leading-8 mt-2">
              وعليه أتعهد خطياً أمام إدارة المدرسة ومكتب التوجيه الطلابي بعدم
              تكرار هذه المخالفة أو أي سلوك يتعارض مع قواعد السلوك والمواظبة
              المعتمدة، والالتزام التام بالانضباط المدرسي واحترام الأنظمة
              والتعليمات، وفي حال تكرار المخالفة أتحمل كافة الإجراءات النظامية
              المترتبة على ذلك. وعلى هذا جرى التوقيع.
            </p>
          </div>

          <div className="border border-gray-300 rounded-xl p-3.5 text-xs">
            <div className="font-bold text-[#16a085] mb-2">
              ملاحظات وتوجيهات الموجه الطلابي:
            </div>
            <p className="text-gray-700 mb-3">
              تمت جلسة التوجيه الفردي مع الطالب وتبصيره بأثر السلوك الإيجابي
              وتوثيق الحالة في سجله السلوكي.
            </p>
            <div className="border-b border-dotted border-gray-300 h-4" />
          </div>

          {/* Pledge 3 Signatures */}
          <div className="grid grid-cols-3 gap-2 items-stretch text-center w-full pt-5 text-xs font-bold text-gray-800">
            <div className="border border-gray-200 rounded-xl p-2.5 sm:p-3 flex flex-col justify-between min-h-[90px]">
              <div className="text-[#16a085]">إقرار وتوقيع الطالب</div>
              <div className="text-gray-700 text-[11px] my-1">
                {record.name}
              </div>
              <div className="border-b-2 border-dotted border-slate-400 w-full mt-4" />
            </div>

            <div className="border border-gray-200 rounded-xl p-2.5 sm:p-3 flex flex-col justify-between min-h-[90px]">
              <div className="text-[#16a085]">علم وتوقيع ولي الأمر</div>
              <div className="text-gray-700 text-[11px] my-1" dir="ltr">
                {formatPhoneDisplay(record.phone)}
              </div>
              <div className="border-b-2 border-dotted border-slate-400 w-full mt-4" />
            </div>

            <div className="border border-gray-200 rounded-xl p-2.5 sm:p-3 flex flex-col justify-between min-h-[90px]">
              <div className="text-[#16a085]">الموجه الطلابي</div>
              <div className="text-gray-800 text-[11px] my-1">
                عبدالهادي بن محمد المحسن
              </div>
              <div className="border-b-2 border-dotted border-slate-400 w-full mt-4" />
            </div>
          </div>
        </div>
      )}

      {/* Form B: Guardian Notification / Summons Letter */}
      {formType === 'summons' && (
        <div className="space-y-4 text-xs sm:text-sm">
          <div className="border border-gray-300 rounded-xl p-4 leading-loose">
            <div className="font-extrabold text-gray-900 text-sm mb-2">
              المكرم ولي أمر الطالب / {record.name} ({record.cls}) — وفقه الله
            </div>
            <div className="text-gray-700 font-bold mb-2">
              السلام عليكم ورحمة الله وبركاته،، وبعد:
            </div>
            <p className="text-gray-800 leading-8 text-justify">
              انطلاقاً من مبدأ الشراكة التربوية البناءة بين الأسرة والمدرسة،
              وحرصاً من مدرسة الجشة المتوسطة على متابعة أبنائها الطلاب سلوكياً
              وتربوياً، نُشعركم بأنه قد رُصدت على ابنكم الملاحظة السلوكية
              الموضحة بياناتها أعلاه (<strong>{cleanProblem}</strong> —{' '}
              <strong>{record.degree}</strong>) بتاريخ{' '}
              <strong>{record.date}</strong>.
            </p>
            <p className="text-gray-800 leading-8 text-justify mt-2">
              ونظراً لأهمية التكامل بين البيت والمدرسة لمعالجة الموقف تربوياً
              ودعم انضباط الطالب، نأمل من سعادتكم التكرم بحضوركم لمكتب التوجيه
              الطلابي بالمدرسة في الموعد المحدد أدناه:
            </p>

            <div className="my-3 bg-[#f0fbfc] border border-[#16a085]/40 rounded-xl p-3 flex flex-wrap justify-around items-center gap-3 font-extrabold text-[#16a085] text-xs">
              <span className="inline-flex items-baseline gap-1.5">
                <span>اليوم:</span>
                {meetingDay ? (
                  <span>{meetingDay}</span>
                ) : (
                  <span className="inline-block w-20 border-b-2 border-dotted border-slate-400" />
                )}
              </span>
              <span className="inline-flex items-baseline gap-1.5">
                <span>الموافق:</span>
                {meetingDate ? (
                  <span>{meetingDate}</span>
                ) : (
                  <span className="inline-flex items-baseline gap-1">
                    <span className="inline-block w-8 border-b-2 border-dotted border-slate-400" />
                    <span>/</span>
                    <span className="inline-block w-8 border-b-2 border-dotted border-slate-400" />
                    <span>/ 144هـ</span>
                  </span>
                )}
              </span>
              <span>الساعة: {meetingTime || '09:00 صباحاً'}</span>
            </div>

            <p className="text-gray-700 font-semibold text-center mt-2">
              شاكرين ومقدرين كريم اهتمامكم وتعاونكم الدائم لما فيه مصلحة ابنكم
              ومستقبله الدراسي.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 items-stretch text-center w-full pt-3 text-xs font-bold text-gray-800">
            <div className="flex flex-col justify-between min-h-[90px] px-2">
              <div className="text-[#16a085]">الموجه الطلابي</div>
              <div className="my-1">عبدالهادي بن محمد المحسن</div>
              <div className="border-b-2 border-dotted border-slate-400 w-full mt-4" />
            </div>
            <div className="flex flex-col justify-between min-h-[90px] px-2">
              <div className="text-[#16a085]">مدير المدرسة</div>
              <div className="text-[11px] text-gray-500 my-1">الختم والتوقيع</div>
              <div className="border-b-2 border-dotted border-slate-400 w-full mt-4" />
            </div>
          </div>

          {/* Tear-off Guardian Receipt Slip */}
          <div className="mt-5 pt-3 border-t-2 border-dashed border-gray-400 text-xs">
            <div className="font-extrabold text-[#16a085] mb-1.5">
              ✂ إيصال علم واستلام ولي الأمر (يُعاد لمكتب التوجيه الطلابي):
            </div>
            <p className="text-gray-800 leading-7">
              أقر أنا ولي أمر الطالب / <strong>{record.name}</strong> بالصف (
              <strong>{record.cls}</strong>) باستلام خطاب الإشعار/الاستدعاء
              الصادر بتاريخ ({todayStr})، وسأقوم بمراجعة مكتب التوجيه الطلابي في
              الموعد المحدد بإذن الله.
            </p>
            <div className="grid grid-cols-3 gap-2 items-stretch text-center w-full mt-4 font-bold text-gray-700 text-xs">
              <div className="flex flex-col justify-between min-h-[56px] px-1">
                <span>اسم ولي الأمر</span>
                <div className="border-b-2 border-dotted border-slate-400 w-full mt-4" />
              </div>
              <div className="flex flex-col justify-between min-h-[56px] px-1">
                <span>التوقيع</span>
                <div className="border-b-2 border-dotted border-slate-400 w-full mt-4" />
              </div>
              <div className="flex flex-col justify-between min-h-[56px] px-1">
                <span>التاريخ</span>
                <div className="border-b-2 border-dotted border-slate-400 w-full mt-4" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Form C: Referral to Student Counseling Committee */}
      {formType === 'referral' && (
        <div className="space-y-4 text-xs sm:text-sm">
          <div className="border border-gray-300 rounded-xl p-4 leading-relaxed">
            <div className="font-extrabold text-gray-900 text-sm mb-2">
              المكرمون رئيس وأعضاء لجنة التوجيه الطلابي بمدرسة الجشة المتوسطة —
              حفظهم الله
            </div>
            <p className="text-gray-800 leading-7 text-justify">
              استناداً إلى الدليل الإجرائي لقواعد السلوك والمواظبة، نُحيل إليكم
              ملف الحالة السلوكية للطالب / <strong>{record.name}</strong> بالصف
              (<strong>{record.cls}</strong>)، وذلك للنظر في حالته واتخاذ
              القرار التربوي والنظامي المناسب حيالها، وفق البيانات التالية:
            </p>

            <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs bg-gray-50 p-3 rounded-xl border border-gray-200">
              <div>
                <span className="font-bold text-[#16a085]">
                  إجمالي المخالفات المسجلة للطالب:{' '}
                </span>
                <span className="font-extrabold text-red-700">
                  ({totalCount}) مخالفات
                </span>
              </div>
              <div>
                <span className="font-bold text-[#16a085]">
                  رقم جوال ولي الأمر:{' '}
                </span>
                <span className="font-mono font-bold" dir="ltr">
                  {formatPhoneDisplay(record.phone)}
                </span>
              </div>
              <div className="col-span-2">
                <span className="font-bold text-[#16a085]">
                  مبررات الإحالة للجنة:{' '}
                </span>
                <span className="font-semibold text-gray-800">
                  {referralReasonNote.trim() ||
                    (totalCount >= 2
                      ? `تكرار المخالفات السلوكية من الطالب (${totalCount} مرات) واستنفاد الإجراءات الأولية.`
                      : `طبيعة المخالفة المصنفة ضمن (${record.degree}) وما تستوجبه من قرار لجنة التوجيه الطلابي.`)}
                </span>
              </div>
            </div>
          </div>

          {/* Previous Procedures Taken */}
          <div className="border border-gray-300 rounded-xl p-3.5 text-xs">
            <div className="font-extrabold text-[#16a085] mb-1.5">
              أبرز الإجراءات التربوية والعلاجية المتخذة مسبقاً:
            </div>
            <ul className="list-disc pr-5 space-y-1 text-gray-800">
              {(record.procedures && record.procedures.length > 0
                ? record.procedures.slice(0, 4)
                : [primaryProcedure]
              ).map((p, i) => (
                <li key={i}>{p}</li>
              ))}
            </ul>
          </div>

          {/* Committee Decision Box */}
          <div className="border border-gray-300 rounded-xl p-3.5 text-xs">
            <div className="font-extrabold text-[#16a085] mb-2">
              توصيات وقرار لجنة التوجيه الطلابي بالمدرسة:
            </div>
            <div className="border-b border-dotted border-gray-300 h-5 mb-3" />
            <div className="border-b border-dotted border-gray-300 h-5 mb-3" />
            <div className="border-b border-dotted border-gray-300 h-5 mb-1" />
          </div>

          {/* Committee Signatures */}
          <div className="grid grid-cols-3 gap-2 items-stretch text-center w-full pt-4 text-xs font-bold text-gray-800">
            <div className="flex flex-col justify-between min-h-[90px] px-1">
              <div className="text-[#16a085]">الموجه الطلابي</div>
              <div className="text-[11px] sm:text-xs my-1">
                عبدالهادي بن محمد المحسن
              </div>
              <div className="border-b-2 border-dotted border-slate-400 w-full mt-4" />
            </div>
            <div className="flex flex-col justify-between min-h-[90px] px-1">
              <div className="text-[#16a085]">وكيل شؤون الطلاب</div>
              <div className="text-[11px] sm:text-xs my-1">
                سلمان علي المشاري
              </div>
              <div className="border-b-2 border-dotted border-slate-400 w-full mt-4" />
            </div>
            <div className="flex flex-col justify-between min-h-[90px] px-1">
              <div className="text-[#16a085]">مدير المدرسة / رئيس اللجنة</div>
              <div className="border-b-2 border-dotted border-slate-400 w-full mt-4" />
            </div>
          </div>
        </div>
      )}

      {/* Official Fixed Print Footer */}
      <div className="print-fixed-footer">
        الإدارة العامة للتعليم بمحافظة الأحساء — مدرسة الجشة المتوسطة — إعداد
        الموجه الطلابي: عبدالهادي المحسن
      </div>
    </div>
  );

  return (
    <>
      {/* Interactive Modal Preview & Form Selector */}
      <div
        id="officialFormsModal"
        className="fixed inset-0 bg-black/60 z-50 p-2.5 sm:p-5 overflow-y-auto flex items-start sm:items-center justify-center backdrop-blur-xs animate-fadeIn no-print"
        onClick={onClose}
      >
        <div
          className="modal-card-landscape bg-white max-w-4xl w-full my-auto rounded-2xl p-3.5 sm:p-6 shadow-2xl border border-emerald-100 flex flex-col max-h-[92dvh]"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Modal Header + Top PDF Share & Print Actions */}
          <div className="flex flex-wrap justify-between items-center gap-2.5 border-b border-emerald-100 pb-3 mb-3.5 shrink-0">
            <div className="min-w-0">
              <h3 className="text-base sm:text-xl font-black text-[#16a085] flex items-center gap-2">
                <FileSignature className="w-5 h-5 shrink-0" />
                <span>النماذج الرسمية المعتمدة للطباعة (A4 RTL)</span>
              </h3>
              <p className="text-xs text-gray-500 mt-0.5">
                معبّأة تلقائياً ببيانات الطالب والمخالفة وجاهزة للمشاركة عبر واتساب أو الطباعة
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isGeneratingPdf}
                onClick={handleExportOrShareFormPdf}
                className="min-h-[38px] bg-[#e74c3c] hover:bg-[#c0392b] text-white text-xs font-bold py-2 px-3.5 rounded-xl flex items-center gap-1.5 shadow-sm transition-all active:scale-95 disabled:opacity-75 cursor-pointer"
                title="تحويل النموذج إلى PDF وإرساله مباشرة عبر واتساب"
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
                onClick={handlePrintForm}
                className="min-h-[38px] bg-[#16a085] hover:bg-[#138d75] text-white text-xs font-bold py-2 px-3.5 rounded-xl flex items-center gap-1.5 shadow-sm transition-all active:scale-95 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 shrink-0" />
                <span>طباعة</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="text-gray-400 hover:text-gray-600 p-1.5 rounded-lg cursor-pointer"
                title="إغلاق"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* 3 Form Selector Tabs */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-4 shrink-0">
            <button
              type="button"
              onClick={() => setFormType('pledge')}
              className={`p-3 rounded-xl border text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                formType === 'pledge'
                  ? 'bg-[#16a085] text-white border-[#16a085] shadow-sm'
                  : 'bg-gray-50 hover:bg-emerald-50 text-gray-700 border-gray-200'
              }`}
            >
              <FileSignature className="w-4 h-4 shrink-0" />
              <span>أ) تعهد خطي للطالب</span>
            </button>

            <button
              type="button"
              onClick={() => setFormType('summons')}
              className={`p-3 rounded-xl border text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                formType === 'summons'
                  ? 'bg-[#16a085] text-white border-[#16a085] shadow-sm'
                  : 'bg-gray-50 hover:bg-emerald-50 text-gray-700 border-gray-200'
              }`}
            >
              <MailCheck className="w-4 h-4 shrink-0" />
              <span>ب) إشعار / استدعاء ولي أمر</span>
            </button>

            <button
              type="button"
              onClick={() => setFormType('referral')}
              className={`p-3 rounded-xl border text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                formType === 'referral'
                  ? 'bg-[#16a085] text-white border-[#16a085] shadow-sm'
                  : 'bg-gray-50 hover:bg-emerald-50 text-gray-700 border-gray-200'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              <span>ج) إحالة للجنة التوجيه</span>
            </button>
          </div>

          {/* Optional Quick Customizers for Summons / Referral */}
          {formType === 'summons' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-emerald-50/70 border border-emerald-200 rounded-xl p-3 mb-3 shrink-0 text-xs">
              <div>
                <label className="block font-bold text-[#16a085] mb-1">
                  اليوم المقترح للحضور:
                </label>
                <select
                  value={meetingDay}
                  onChange={(e) => setMeetingDay(e.target.value)}
                  className="w-full p-2 border border-[#b2ebf2] rounded-lg bg-white text-base md:text-xs"
                >
                  <option value="الأحد">الأحد</option>
                  <option value="الإثنين">الإثنين</option>
                  <option value="الثلاثاء">الثلاثاء</option>
                  <option value="الأربعاء">الأربعاء</option>
                  <option value="الخميس">الخميس</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-[#16a085] mb-1 flex items-center gap-1">
                  <Calendar className="w-3 h-3" />
                  <span>التاريخ (اختياري):</span>
                </label>
                <input
                  type="text"
                  value={meetingDate}
                  onChange={(e) => setMeetingDate(e.target.value)}
                  placeholder="مثال: 15 / 6 / 1447هـ"
                  className="w-full p-2 border border-[#b2ebf2] rounded-lg bg-white text-base md:text-xs"
                />
              </div>
              <div>
                <label className="block font-bold text-[#16a085] mb-1">
                  الموعد / الساعة:
                </label>
                <input
                  type="text"
                  value={meetingTime}
                  onChange={(e) => setMeetingTime(e.target.value)}
                  placeholder="مثال: 09:00 صباحاً"
                  className="w-full p-2 border border-[#b2ebf2] rounded-lg bg-white text-base md:text-xs"
                />
              </div>
            </div>
          )}

          {formType === 'referral' && (
            <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3 mb-3 shrink-0 text-xs">
              <label className="block font-bold text-[#16a085] mb-1">
                سبب الإحالة للجنة (يُعبّأ تلقائياً ويمكنك تعديله):
              </label>
              <input
                type="text"
                value={referralReasonNote}
                onChange={(e) => setReferralReasonNote(e.target.value)}
                placeholder="اتركه فارغاً لاستخدام الصياغة النظامية التلقائية..."
                className="w-full p-2 border border-[#b2ebf2] rounded-lg bg-white text-base md:text-xs"
              />
            </div>
          )}

          {/* Live A4 Preview Box */}
          <div className="flex-1 overflow-y-auto border border-gray-300 rounded-xl p-4 sm:p-6 bg-white shadow-inner">
            {renderFormDocument()}
          </div>

          {/* Bottom Print, PDF Share & Close Actions */}
          <div className="pt-3 mt-4 border-t border-gray-200 flex flex-wrap justify-between items-center gap-2 shrink-0">
            <span className="text-[11px] text-gray-500 font-semibold">
              إعداد الموجه الطلابي: عبدالهادي المحسن
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isGeneratingPdf}
                onClick={handleExportOrShareFormPdf}
                className="min-h-[40px] bg-[#e74c3c] hover:bg-[#c0392b] text-white text-xs sm:text-sm font-bold py-2 px-4 rounded-xl flex items-center gap-1.5 shadow-md transition-all active:scale-95 disabled:opacity-75 cursor-pointer"
                title="توليد ملف PDF ومشاركته مباشرة عبر واتساب على الجوال أو تنزيله"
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
                onClick={handlePrintForm}
                className="min-h-[40px] bg-[#16a085] hover:bg-[#138d75] text-white text-xs sm:text-sm font-bold py-2 px-4 rounded-xl flex items-center gap-1.5 shadow-md transition-all active:scale-95 cursor-pointer"
              >
                <Printer className="w-4 h-4 shrink-0" />
                <span>طباعة</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] bg-gray-600 hover:bg-gray-700 text-white text-xs sm:text-sm font-bold py-2 px-4 rounded-xl transition-all cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Dedicated In-Page A4 RTL Print Sheet for Official Form */}
      <div id="official-form-print-sheet" className="hidden">
        {renderFormDocument()}
      </div>
    </>
  );
};
