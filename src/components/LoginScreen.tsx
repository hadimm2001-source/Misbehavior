import React, { useState } from 'react';
import {
  ShieldCheck,
  Lock,
  Mail,
  KeyRound,
  Eye,
  EyeOff,
  Cloud,
  Settings,
  CheckCircle2
} from 'lucide-react';
import {
  auth,
  isFirebaseConfigured,
  signInWithEmailAndPassword,
  signInAnonymously,
  saveRuntimeFirebaseConfig
} from '../firebase.ts';

export interface AuthSessionProfile {
  name: string;
  roleTitle: string;
  email?: string;
  mode: 'firebase-email' | 'access-code';
}

interface LoginScreenProps {
  onAuthenticated: (profile: AuthSessionProfile) => void;
}

// Authorized quick access codes for School Counselor & Vice Principal
const AUTHORIZED_CODES: Record<
  string,
  { name: string; roleTitle: string }
> = {
  'hadi@': {
    name: 'عبدالهادي بن محمد المحسن',
    roleTitle: 'الموجه الطلابي'
  },
  '2030': {
    name: 'عبدالهادي بن محمد المحسن',
    roleTitle: 'الموجه الطلابي'
  },
  '0504934280': {
    name: 'سلمان علي المشاري',
    roleTitle: 'وكيل شؤون الطلاب'
  },
  '504934280': {
    name: 'سلمان علي المشاري',
    roleTitle: 'وكيل شؤون الطلاب'
  },
  'salman@': {
    name: 'سلمان علي المشاري',
    roleTitle: 'وكيل شؤون الطلاب'
  }
};

function mapAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'البريد الإلكتروني أو كلمة المرور غير صحيحة.';
    case 'auth/invalid-email':
      return 'صيغة البريد الإلكتروني غير صحيحة.';
    case 'auth/too-many-requests':
      return 'تم تجاوز عدد المحاولات المسموح بها مؤقتاً. حاول بعد قليل أو استخدم رمز الدخول الآمن.';
    case 'auth/network-request-failed':
      return 'تعذر الاتصال بالشبكة. تحقق من الإنترنت أو استخدم رمز الدخول الآمن.';
    default:
      return 'تعذر تسجيل الدخول، يرجى التحقق من البيانات والمحاولة مجدداً.';
  }
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onAuthenticated
}) => {
  const [activeTab, setActiveTab] = useState<'code' | 'email'>('code');
  const [accessCode, setAccessCode] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Optional Cloud Config Panel (helpful if deployed without build-time env vars)
  const [showCloudSetup, setShowCloudSetup] = useState(false);
  const [cfgApiKey, setCfgApiKey] = useState('');
  const [cfgProjectId, setCfgProjectId] = useState('');
  const [cfgAppId, setCfgAppId] = useState('');

  const handleCodeLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const normalized = accessCode
      .trim()
      .replace(/[٠-٩]/g, (d) => '0123456789'['٠١٢٣٤٥٦٧٨٩'.indexOf(d)]);

    const matched = AUTHORIZED_CODES[normalized];
    if (!matched) {
      setError('رمز الدخول غير صحيح. هذا النظام مخصص للتوجيه الطلابي وإدارة المدرسة.');
      return;
    }

    setLoading(true);
    try {
      if (isFirebaseConfigured && auth && !auth.currentUser) {
        try {
          await signInAnonymously(auth);
        } catch {
          // Even if anonymous auth isn't enabled in Firebase console, allow authorized staff access
        }
      }
      onAuthenticated({
        name: matched.name,
        roleTitle: matched.roleTitle,
        mode: 'access-code'
      });
    } finally {
      setLoading(false);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('يرجى إدخال البريد الإلكتروني وكلمة المرور.');
      return;
    }

    setLoading(true);
    try {
      if (isFirebaseConfigured && auth) {
        const cred = await signInWithEmailAndPassword(
          auth,
          trimmedEmail,
          password
        );
        onAuthenticated({
          name:
            cred.user.displayName ||
            'عبدالهادي بن محمد المحسن',
          roleTitle: 'التوجيه الطلابي / الإدارة',
          email: cred.user.email || trimmedEmail,
          mode: 'firebase-email'
        });
        return;
      }

      // Fallback when Firebase isn't configured locally
      if (AUTHORIZED_CODES[password]) {
        const matched = AUTHORIZED_CODES[password];
        onAuthenticated({
          name: matched.name,
          roleTitle: matched.roleTitle,
          email: trimmedEmail,
          mode: 'access-code'
        });
        return;
      }

      setError(
        'لم يتم إعداد مفاتيح Firebase Auth بعد؛ يمكنك الدخول عبر تبويب "رمز الدخول الآمن" أو إدخال إعدادات السحابة بالأسفل.'
      );
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSaveCloudConfig = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cfgApiKey.trim() || !cfgProjectId.trim()) return;
    const pid = cfgProjectId.trim();
    saveRuntimeFirebaseConfig({
      apiKey: cfgApiKey.trim(),
      projectId: pid,
      authDomain: `${pid}.firebaseapp.com`,
      storageBucket: `${pid}.firebasestorage.app`,
      appId: cfgAppId.trim()
    });
    window.location.reload();
  };

  return (
    <div
      dir="rtl"
      className="min-h-screen bg-[#f0fbfc] text-[#2c3e50] flex items-center justify-center p-4 font-['Tajawal']"
    >
      <div className="w-full max-w-md space-y-4">
        <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-xl border border-emerald-100 border-t-4 border-t-[#16a085]">
          {/* School Branding */}
          <div className="flex flex-col items-center text-center mb-6">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#27ae60] to-[#2980b9] text-white flex items-center justify-center mb-3 shadow-md">
              <ShieldCheck className="w-8 h-8" />
            </div>
            <h1 className="text-lg sm:text-xl font-black text-[#16a085]">
              نظام معالجة المشكلات السلوكية
            </h1>
            <p className="text-xs sm:text-sm font-bold text-gray-600 mt-1">
              مدرسة الجشة المتوسطة — التوجيه الطلابي
            </p>
            <div className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-bold px-3 py-1 rounded-full bg-emerald-50 text-[#16a085] border border-emerald-200">
              <Cloud className="w-3.5 h-3.5" />
              <span>
                {isFirebaseConfigured
                  ? 'المزامنة السحابية الفورية (Firestore) مفعّلة'
                  : 'وضع الحفظ المحلي الآمن (LocalStorage)'}
              </span>
            </div>
          </div>

          {/* Auth Mode Tabs */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-gray-100 mb-5">
            <button
              type="button"
              onClick={() => {
                setActiveTab('code');
                setError('');
              }}
              className={`py-2.5 px-2 rounded-lg text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === 'code'
                  ? 'bg-[#16a085] text-white shadow-xs'
                  : 'text-gray-600 hover:text-[#16a085]'
              }`}
            >
              <KeyRound className="w-4 h-4 shrink-0" />
              <span>رمز دخول آمن</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('email');
                setError('');
              }}
              className={`py-2.5 px-2 rounded-lg text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === 'email'
                  ? 'bg-[#16a085] text-white shadow-xs'
                  : 'text-gray-600 hover:text-[#16a085]'
              }`}
            >
              <Mail className="w-4 h-4 shrink-0" />
              <span>البريد الإلكتروني</span>
            </button>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold leading-relaxed">
              {error}
            </div>
          )}

          {activeTab === 'code' ? (
            <form onSubmit={handleCodeLogin} className="space-y-4">
              <div>
                <label className="block text-xs sm:text-sm font-bold text-[#27ae60] mb-1.5">
                  رمز الدخول للموجه الطلابي أو وكيل شؤون الطلاب:
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-gray-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showSecret ? 'text' : 'password'}
                    dir="ltr"
                    required
                    value={accessCode}
                    onChange={(e) => setAccessCode(e.target.value)}
                    placeholder="أدخل رمز الدخول الآمن..."
                    className="w-full pr-10 pl-10 py-3 border border-[#b2ebf2] rounded-xl text-base md:text-sm bg-gray-50/70 focus:outline-none focus:border-[#16a085] focus:bg-white text-center font-bold"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSecret((prev) => !prev)}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
                  >
                    {showSecret ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
                <p className="text-[11px] text-gray-500 mt-1.5">
                  لحماية خصوصية وسرية سجلات الطلاب وفق ضوابط التوجيه الطلابي.
                </p>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-[#16a085] hover:bg-[#138d75] text-white py-3.5 rounded-xl font-bold text-sm shadow-md transition-all active:scale-98 disabled:opacity-60 cursor-pointer"
              >
                {loading ? 'جارِ التحقق والدخول...' : 'دخول آمن للنظام'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleEmailLogin} className="space-y-4">
              <div>
                <label className="block text-xs sm:text-sm font-bold text-[#27ae60] mb-1.5">
                  البريد الإلكتروني (Firebase Auth):
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-gray-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="email"
                    dir="ltr"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="counselor@school.edu.sa"
                    className="w-full pr-10 pl-3 py-3 border border-[#b2ebf2] rounded-xl text-base md:text-sm bg-gray-50/70 focus:outline-none focus:border-[#16a085] focus:bg-white text-left"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-bold text-[#27ae60] mb-1.5">
                  كلمة المرور:
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-gray-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showSecret ? 'text' : 'password'}
                    dir="ltr"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pr-10 pl-10 py-3 border border-[#b2ebf2] rounded-xl text-base md:text-sm bg-gray-50/70 focus:outline-none focus:border-[#16a085] focus:bg-white text-left"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSecret((prev) => !prev)}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
                  >
                    {showSecret ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-[#2980b9] hover:bg-[#2471a3] text-white py-3.5 rounded-xl font-bold text-sm shadow-md transition-all active:scale-98 disabled:opacity-60 cursor-pointer"
              >
                {loading ? 'جارِ تسجيل الدخول السحابي...' : 'تسجيل الدخول بالبريد'}
              </button>
            </form>
          )}

          {/* Optional Runtime Cloud Setup if env vars were not bundled */}
          {!isFirebaseConfigured && (
            <div className="mt-4 pt-3 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setShowCloudSetup((p) => !p)}
                className="text-[11px] text-[#16a085] hover:underline font-bold flex items-center gap-1 mx-auto cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>إعداد الربط السحابي (Firebase) على هذا المتصفح</span>
              </button>

              {showCloudSetup && (
                <form
                  onSubmit={handleSaveCloudConfig}
                  className="mt-3 space-y-2 bg-gray-50 p-3 rounded-xl border border-gray-200 text-xs"
                >
                  <input
                    type="text"
                    dir="ltr"
                    value={cfgApiKey}
                    onChange={(e) => setCfgApiKey(e.target.value)}
                    placeholder="Firebase API Key (AIza...)"
                    className="w-full p-2 border border-gray-300 rounded-lg bg-white text-left font-mono"
                    required
                  />
                  <input
                    type="text"
                    dir="ltr"
                    value={cfgProjectId}
                    onChange={(e) => setCfgProjectId(e.target.value)}
                    placeholder="Project ID (e.g. school-tracker-app-13434)"
                    className="w-full p-2 border border-gray-300 rounded-lg bg-white text-left font-mono"
                    required
                  />
                  <input
                    type="text"
                    dir="ltr"
                    value={cfgAppId}
                    onChange={(e) => setCfgAppId(e.target.value)}
                    placeholder="App ID (optional)"
                    className="w-full p-2 border border-gray-300 rounded-lg bg-white text-left font-mono"
                  />
                  <button
                    type="submit"
                    className="w-full bg-[#27ae60] text-white py-2 rounded-lg font-bold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>حفظ وتفعيل المزامنة السحابية</span>
                  </button>
                </form>
              )}
            </div>
          )}
        </div>

        <p className="text-center text-xs font-bold text-gray-500">
          إعداد الموجه الطلابي: عبدالهادي المحسن
        </p>
      </div>
    </div>
  );
};
