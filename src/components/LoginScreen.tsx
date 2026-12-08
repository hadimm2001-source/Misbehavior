import React, { useState } from 'react';
import {
  ShieldCheck,
  Lock,
  Mail,
  KeyRound,
  Eye,
  EyeOff
} from 'lucide-react';
import {
  auth,
  isFirebaseConfigured,
  signInWithEmailAndPassword,
  signInAnonymously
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
          // silent fallback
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
          name: cred.user.displayName || 'عبدالهادي بن محمد المحسن',
          roleTitle: 'التوجيه الطلابي / الإدارة',
          email: cred.user.email || trimmedEmail,
          mode: 'firebase-email'
        });
        return;
      }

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

      setError('البريد الإلكتروني أو كلمة المرور غير صحيحة.');
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      dir="rtl"
      className="min-h-[100dvh] w-full max-w-full overflow-x-hidden overflow-y-auto bg-[#f0fbfc] text-[#2c3e50] flex items-center justify-center py-6 px-3 sm:p-6 font-['Tajawal']"
    >
      <div className="w-full max-w-md space-y-4 my-auto">
        <div className="bg-white rounded-2xl p-5 sm:p-8 shadow-xl border border-emerald-100 border-t-4 border-t-[#16a085]">
          {/* School Branding */}
          <div className="flex flex-col items-center text-center mb-5">
            <div className="w-13 h-13 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-[#27ae60] to-[#2980b9] text-white flex items-center justify-center mb-3 shadow-md">
              <ShieldCheck className="w-7 h-7 sm:w-8 sm:h-8" />
            </div>
            <h1 className="text-lg sm:text-xl font-black text-[#16a085]">
              نظام معالجة المشكلات السلوكية
            </h1>
            <p className="text-xs sm:text-sm font-bold text-gray-600 mt-1">
              مدرسة الجشة المتوسطة — التوجيه الطلابي
            </p>
          </div>

          {/* Auth Mode Tabs */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-gray-100 mb-5">
            <button
              type="button"
              onClick={() => {
                setActiveTab('code');
                setError('');
              }}
              className={`min-h-[42px] py-2.5 px-2 rounded-lg text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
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
              className={`min-h-[42px] py-2.5 px-2 rounded-lg text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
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
                    className="w-full max-w-full min-w-0 pr-10 pl-10 py-3 border border-[#b2ebf2] rounded-xl text-base bg-gray-50/70 focus:outline-none focus:border-[#16a085] focus:bg-white text-center font-bold"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSecret((prev) => !prev)}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1 cursor-pointer"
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
                className="w-full min-h-[46px] bg-[#16a085] hover:bg-[#138d75] text-white py-3 rounded-xl font-bold text-sm shadow-md transition-all active:scale-98 disabled:opacity-60 cursor-pointer"
              >
                {loading ? 'جارِ التحقق والدخول...' : 'دخول آمن للنظام'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleEmailLogin} className="space-y-4">
              <div>
                <label className="block text-xs sm:text-sm font-bold text-[#27ae60] mb-1.5">
                  البريد الإلكتروني:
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
                    className="w-full max-w-full min-w-0 pr-10 pl-3 py-3 border border-[#b2ebf2] rounded-xl text-base bg-gray-50/70 focus:outline-none focus:border-[#16a085] focus:bg-white text-left"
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
                    className="w-full max-w-full min-w-0 pr-10 pl-10 py-3 border border-[#b2ebf2] rounded-xl text-base bg-gray-50/70 focus:outline-none focus:border-[#16a085] focus:bg-white text-left"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSecret((prev) => !prev)}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1 cursor-pointer"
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
                className="w-full min-h-[46px] bg-[#2980b9] hover:bg-[#2471a3] text-white py-3 rounded-xl font-bold text-sm shadow-md transition-all active:scale-98 disabled:opacity-60 cursor-pointer"
              >
                {loading ? 'جارِ تسجيل الدخول...' : 'تسجيل الدخول'}
              </button>
            </form>
          )}
        </div>

        <p className="text-center text-xs font-bold text-gray-500">
          إعداد الموجه الطلابي: عبدالهادي المحسن
        </p>
      </div>
    </div>
  );
};
