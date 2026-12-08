/**
 * Phone and WhatsApp utility functions for school communications
 */

export type WhatsAppTemplateType =
  | 'first_notice'
  | 'repeat_warning'
  | 'counseling_invite';

export type OfficialSignatureType = 'counselor' | 'vice_principal';

export const OFFICIAL_SIGNATURES: Record<OfficialSignatureType, string> = {
  counselor: 'الموجه الطلابي: عبدالهادي المحسن',
  vice_principal: 'وكيل شؤون الطلاب: سلمان علي المشاري'
};

export function cleanPhoneForWhatsApp(phoneStr?: string): string {
  if (!phoneStr) return '';

  let clean = phoneStr
    .replace(/[٠-٩]/g, (d) => '0123456789'['٠١٢٣٤٥٦٧٨٩'.indexOf(d)])
    .replace(/\D/g, '');

  if (!clean) return '';

  if (clean.startsWith('00966')) {
    clean = clean.substring(2);
  } else if (clean.startsWith('05')) {
    clean = '966' + clean.substring(1);
  } else if (clean.startsWith('5') && clean.length === 9) {
    clean = '966' + clean;
  }

  return clean;
}

export function formatPhoneDisplay(phoneStr?: string): string {
  if (!phoneStr) return 'غير متوفر';

  let clean = phoneStr
    .replace(/[٠-٩]/g, (d) => '0123456789'['٠١٢٣٤٥٦٧٨٩'.indexOf(d)])
    .replace(/\D/g, '');

  if (clean.startsWith('966') && clean.length >= 12) {
    clean = '0' + clean.substring(3);
  } else if (clean.startsWith('5') && clean.length === 9) {
    clean = '0' + clean;
  }

  if (clean.length === 10 && clean.startsWith('05')) {
    return `${clean.substring(0, 3)} ${clean.substring(3, 6)} ${clean.substring(
      6
    )}`;
  }

  return clean || phoneStr;
}

export function createWhatsAppSmartMessage(params: {
  template: WhatsAppTemplateType;
  studentName: string;
  className?: string;
  problemDesc: string;
  degree: string;
  procedures?: string[];
  dateStr?: string;
  repetitionCount?: number;
  appointmentText?: string;
  signatureKey?: OfficialSignatureType;
}): string {
  const {
    template,
    studentName,
    className,
    problemDesc,
    degree,
    procedures = [],
    dateStr,
    repetitionCount = 1,
    appointmentText = '',
    signatureKey = 'counselor'
  } = params;

  const today = dateStr || new Date().toLocaleDateString('ar-SA');
  const days = [
    'الأحد',
    'الإثنين',
    'الثلاثاء',
    'الأربعاء',
    'الخميس',
    'الجمعة',
    'السبت'
  ];
  const dayName = days[new Date().getDay()];
  const signatureLine = OFFICIAL_SIGNATURES[signatureKey];

  const procsText =
    procedures.length > 0
      ? procedures.map((p) => `• ${p}`).join('\n')
      : '• توجيه الطالب تربوياً وتدوين الملاحظة وفق الدليل الإجرائي.';

  if (template === 'first_notice') {
    return `السلام عليكم ورحمة الله وبركاته
المكرم ولي أمر الطالب / *${studentName}* المحترم ${
      className ? `(الصف: ${className})` : ''
    }

تحية طيبة وبعد،،
انطلاقاً من حرصنا المشترك على دعم أبنائنا الطلاب تربوياً وسلوكياً، نود إطلاع سعادتكم بلطف على رصد ملاحظة سلوكية أولى على ابنكم اليوم (${dayName} ${today}):
📌 الملاحظة: *${problemDesc}*
📊 التصنيف: *${degree}*

وقد تم التعامل مع الموقف تربوياً داخل المدرسة:
${procsText}

ثقتنا كبيرة في متابعتكم الأبوية وتعاونكم المثمر مع المدرسة لتعزيز السلوك الإيجابي لدى ابنكم.
شاكرين ومقدرين كريم اهتمامكم وحرصكم الدائم.

*مدرسة الجشة المتوسطة*
*${signatureLine}*`;
  }

  if (template === 'repeat_warning') {
    return `السلام عليكم ورحمة الله وبركاته
المكرم ولي أمر الطالب / *${studentName}* المحترم ${
      className ? `(الصف: ${className})` : ''
    }

نفيد سعادتكم بأنه تم رصد تكرار مخالفة سلوكية على ابنكم للمرة رقم *(${Math.max(
      2,
      repetitionCount
    )})* في سجله السلوكي بتاريخ (${dayName} ${today}):
📌 المخالفة: *${problemDesc}*
📊 التصنيف: *${degree}*
🔁 عدد مرات التكرار المسجلة: *(${Math.max(2, repetitionCount)})*

واستناداً إلى قواعد السلوك والمواظبة المعتمدة، تم اتخاذ الإجراءات النظامية التالية:
${procsText}

نأمل من سعادتكم التكرم بمتابعة الطالب بشكل عاجل والتأكيد عليه بالالتزام بالأنظمة المدرسية لتفادي تصعيد الإجراءات النظامية.
شاكرين تعاونكم معنا لما فيه مصلحة ابنكم.

*مدرسة الجشة المتوسطة*
*${signatureLine}*`;
  }

  // counseling_invite
  const appointmentBlock = appointmentText.trim()
    ? `\n🗓️ *الموعد المقترح للزيارة:* ${appointmentText.trim()}`
    : `\n🗓️ *موعد الزيارة:* خلال أوقات الدوام الرسمي (من الساعة 8:00 إلى 11:30 صباحاً) بالتنسيق المسبق.`;

  return `السلام عليكم ورحمة الله وبركاته
المكرم ولي أمر الطالب / *${studentName}* المحترم ${
    className ? `(الصف: ${className})` : ''
  }

تحية تقدير واحترام،،
تعزيزاً للشراكة التربوية بين الأسرة ومدرسة الجشة المتوسطة، يسرنا دعوتكم لزيارة المدرسة ومراجعة مكتب التوجيه الطلابي لمناقشة المستجدات السلوكية والتربوية الخاصة بابنكم بشأن:
📌 الموضوع: *${problemDesc}* (${degree})
${appointmentBlock}

حضوركم الكريم يمثل دعماً كبيراً لمسيرة ابنكم التعليمية والتربوية، ويسعدنا الرد على هذه الرسالة لتأكيد الموعد المناسب لكم.
وتقبلوا خالص الشكر والتقدير.

*مدرسة الجشة المتوسطة*
*${signatureLine}*`;
}

export function createWhatsAppOfficialMessage(params: {
  studentName: string;
  className?: string;
  problemDesc: string;
  degree: string;
  procedures?: string[];
  dateStr?: string;
}): string {
  return createWhatsAppSmartMessage({
    template: 'first_notice',
    ...params
  });
}

export function openWhatsAppChat(phoneStr: string, message: string): void {
  const cleanPhone = cleanPhoneForWhatsApp(phoneStr);
  const encoded = encodeURIComponent(message);
  const url = cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;

  window.open(url, '_blank', 'noopener,noreferrer');
}
