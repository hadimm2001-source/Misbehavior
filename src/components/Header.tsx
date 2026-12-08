import React, { useState, useEffect } from 'react';
import {
  User,
  Lightbulb,
  Calendar,
  CloudUpload,
  LogOut,
  Cloud
} from 'lucide-react';
import { AuthSessionProfile } from './LoginScreen.tsx';

interface HeaderProps {
  isSynced: boolean;
  cloudConnected?: boolean;
  isUploadingCloud?: boolean;
  unsyncedCount?: number;
  currentUser?: AuthSessionProfile | null;
  onUploadLocalToCloud?: () => void;
  onLogout?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  isSynced,
  cloudConnected = false,
  isUploadingCloud = false,
  unsyncedCount = 0,
  currentUser,
  onUploadLocalToCloud,
  onLogout
}) => {
  const [currentDateStr, setCurrentDateStr] = useState('');

  useEffect(() => {
    const today = new Date();
    try {
      const formatted = today.toLocaleDateString('ar-SA', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      });
      setCurrentDateStr(formatted);
    } catch {
      setCurrentDateStr(today.toLocaleDateString('ar-EG'));
    }
  }, []);

  return (
    <header className="bg-gradient-to-l from-[#27ae60] to-[#2980b9] text-white px-4 py-4 sm:px-5 md:px-6 md:py-5 rounded-2xl mb-6 shadow-lg shadow-emerald-950/10 no-print max-w-full overflow-hidden">
      <div className="flex flex-col md:flex-row justify-between items-center gap-3 md:gap-4">
        {/* School & Counselor Info */}
        <div className="text-center md:text-right min-w-0">
          <h1 className="text-sm md:text-base lg:text-lg font-bold tracking-tight leading-tight text-white">
            مدرسة الجشة المتوسطة
          </h1>
          <div className="text-[11px] md:text-xs text-emerald-100 flex flex-wrap items-center justify-center md:justify-start gap-1 font-medium mt-0.5">
            <User className="w-3.5 h-3.5 opacity-90 shrink-0" />
            <span>الموجه الطلابي: عبدالهادي بن محمد المحسن</span>
          </div>
        </div>

        {/* Center Title & Sync Bulb */}
        <div className="flex items-center justify-center gap-2 text-base sm:text-lg md:text-xl lg:text-2xl font-extrabold text-white text-center drop-shadow-sm min-w-0">
          <span className="leading-snug">نظام معالجة المشكلات السلوكية</span>
          <div
            className={`inline-flex items-center transition-all duration-300 cursor-help shrink-0 ${
              cloudConnected
                ? 'text-emerald-300 drop-shadow-[0_0_12px_rgba(52,211,153,0.9)]'
                : isSynced
                ? 'text-cyan-200 drop-shadow-[0_0_10px_rgba(165,243,252,0.8)]'
                : 'text-amber-300 drop-shadow-[0_0_8px_rgba(252,211,77,0.7)]'
            }`}
            title={
              cloudConnected
                ? 'متصل بسحابة Firestore — مزامنة لحظية نشطة'
                : 'حفظ محلي آمن وتلقائي في المتصفح'
            }
          >
            <Lightbulb className="w-6 h-6 md:w-7 md:h-7 fill-current animate-pulse shrink-0" />
          </div>
        </div>

        {/* Date Container */}
        <div className="flex items-center justify-center md:justify-end max-w-full">
          <div className="flex items-center gap-2 font-bold text-xs md:text-sm bg-white/15 px-3.5 sm:px-4 py-2 rounded-full backdrop-blur-md border border-white/10 shadow-inner max-w-full">
            <Calendar className="w-4 h-4 text-emerald-200 shrink-0" />
            <span id="currentDateDisplay" className="truncate">
              {currentDateStr || 'جارِ التحميل...'}
            </span>
          </div>
        </div>
      </div>

      {/* Cloud Sync Bar & Active Staff Controls */}
      <div className="mt-3 pt-2.5 border-t border-white/15 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 bg-white/15 px-3 py-1 rounded-full font-bold text-[11px]">
            <Cloud className="w-3.5 h-3.5 text-emerald-200 shrink-0" />
            <span>
              {cloudConnected
                ? 'مزامنة سحابية فورية نشطة (Firestore)'
                : 'نسخ احتياطي محلي نشط (LocalStorage)'}
            </span>
          </span>

          {currentUser && (
            <span className="bg-black/15 px-2.5 py-1 rounded-full text-[11px] text-emerald-50 font-semibold">
              المستخدم: {currentUser.roleTitle} — {currentUser.name}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onUploadLocalToCloud && (
            <button
              type="button"
              onClick={onUploadLocalToCloud}
              disabled={isUploadingCloud}
              className="bg-white text-[#16a085] hover:bg-emerald-50 px-3 py-1.5 rounded-xl font-extrabold text-[11px] sm:text-xs flex items-center gap-1.5 shadow-xs transition-all active:scale-95 disabled:opacity-60 cursor-pointer"
              title="ترحيل ومزامنة جميع السجلات المحفوظة على هذا الجهاز إلى سحابة Firestore دون فقدان أي سجل"
            >
              <CloudUpload className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isUploadingCloud
                  ? 'جارِ الرفع للسحابة...'
                  : 'رفع السجلات المحلية للسحابة'}
              </span>
              {unsyncedCount > 0 && (
                <span className="bg-amber-500 text-white px-1.5 py-0.2 rounded-full text-[10px]">
                  {unsyncedCount}
                </span>
              )}
            </button>
          )}

          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className="bg-white/15 hover:bg-white/25 text-white px-2.5 py-1.5 rounded-xl font-bold text-[11px] flex items-center gap-1 transition-colors cursor-pointer"
              title="تسجيل الخروج لحماية خصوصية البيانات"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span>خروج</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
