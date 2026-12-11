import { AuthGuard } from "@/components/auth/AuthGuard";
import { LoginForm } from "@/components/auth/LoginForm";
import { BrandLogo } from "@/components/ui/BrandLogo";

export default function LoginPage() {
  return (
    <AuthGuard mode="guest-only">
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-12">
        <div className="w-full max-w-md space-y-6">
          <div className="text-center">
            <div className="mb-4 flex justify-center">
              <BrandLogo href="/" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Welcome back
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Sign in to access your documents and conversations
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
            <LoginForm />
          </div>
        </div>
      </div>
    </AuthGuard>
  );
}
