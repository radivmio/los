import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/LoginForm";
import { getAuthState } from "@/lib/auth/config";
import { sanitizeNextPath } from "@/lib/auth/next-path";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign in",
};

interface LoginPageProps {
  searchParams: Promise<{ next?: string | string[] }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const nextParam = Array.isArray(params.next) ? params.next[0] : params.next;
  const nextPath = sanitizeNextPath(nextParam);
  const state = getAuthState();

  if (state.status === "open-dev") {
    redirect("/");
  }

  if (state.status === "unconfigured") {
    return (
      <main className="login-screen">
        <section className="login-card" aria-labelledby="login-title">
          <p className="login-eyebrow">LifeOS</p>
          <h1 id="login-title">Sign-in is not configured</h1>
          <p className="login-copy">
            Set <code>LIFEOS_PASSWORD</code> and{" "}
            <code>LIFEOS_SESSION_SECRET</code> in the environment, then reload
            this page.
          </p>
          <p className="login-hint">{state.reason}</p>
        </section>
      </main>
    );
  }

  return (
    <main className="login-screen">
      <section className="login-card" aria-labelledby="login-title">
        <p className="login-eyebrow">LifeOS</p>
        <h1 id="login-title">Welcome back</h1>
        <p className="login-copy">
          Enter the workspace password to open your personal operating system.
        </p>
        <LoginForm nextPath={nextPath} />
      </section>
    </main>
  );
}
