export default function LoginPage() {
  return (
    <div className="fixed inset-0 bg-gradient-to-br from-blue-900 via-blue-800 to-blue-700 flex items-center justify-center p-4 z-50">
      <div className="w-full max-w-sm">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-white rounded-2xl shadow-lg flex items-center justify-center mx-auto mb-4">
            <svg
              className="w-9 h-9 text-blue-800"
              fill="currentColor"
              viewBox="0 0 24 24"
            >
              <path d="M12 2a10 10 0 100 20A10 10 0 0012 2zm1 14.93V17a1 1 0 11-2 0v-.07A8.001 8.001 0 014.07 13H5a1 1 0 110 2H4.07A8.001 8.001 0 0111 7.07V7a1 1 0 112 0v.07A8.001 8.001 0 0119.93 11H19a1 1 0 110 2h.93A8.001 8.001 0 0113 16.93z" />
            </svg>
          </div>
          <h1 className="text-3xl font-bold text-white">MedChain</h1>
          <p className="text-blue-200 text-sm mt-1">Hospital Admin Portal</p>
        </div>

        {/* Card */}
        <div className="bg-white rounded-2xl shadow-2xl p-8">
          <h2 className="text-xl font-semibold text-slate-800 mb-1">Sign in</h2>
          <p className="text-sm text-slate-400 mb-6">
            Enter your credentials to continue
          </p>

          <div className="flex flex-col gap-4">
            {/* Email */}
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-slate-700">
                Email address
              </label>
              <input
                type="email"
                placeholder="admin@hospital.com"
                className="border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none px-4 py-2.5 rounded-lg text-sm transition-all"
              />
            </div>

            {/* Password */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium text-slate-700">
                  Password
                </label>
                <a href="#" className="text-xs text-blue-600 hover:underline">
                  Forgot password?
                </a>
              </div>
              <input
                type="password"
                placeholder="••••••••"
                className="border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none px-4 py-2.5 rounded-lg text-sm transition-all"
              />
            </div>

            {/* Button */}
            <button className="mt-2 w-full bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-semibold py-3 rounded-xl shadow-sm transition-colors">
              Sign In
            </button>
          </div>
        </div>

        <p className="text-center text-blue-300 text-xs mt-6">
          © 2026 MedChain System. All rights reserved.
        </p>
      </div>
    </div>
  );
}
