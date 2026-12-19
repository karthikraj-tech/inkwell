"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { ErrorBanner } from "@/components/ErrorBanner";
import { useToast } from "@/components/Toast";
import { authClient } from "@/lib/auth-client";

interface AuthFormProps {
  mode: "login" | "register";
}

export function AuthForm({ mode }: AuthFormProps) {
  const router = useRouter();
  const toast = useToast();
  const isRegister = mode === "register";

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || password.length < 8) {
      setError(
        "Please enter a valid email and a password of at least 8 characters.",
      );
      return;
    }

    if (isRegister && name.trim().length < 2) {
      setError("Please enter your name (at least 2 characters).");
      return;
    }

    setSubmitting(true);
    try {
      const result = isRegister
        ? await authClient.signUp.email({
            name: name.trim(),
            email: trimmedEmail,
            password,
          })
        : await authClient.signIn.email({
            email: trimmedEmail,
            password,
          });

      if (result.error) {
        const message =
          result.error.message ?? "Authentication failed. Please try again.";
        setError(message);
        toast.error(message);
        return;
      }

      toast.success(isRegister ? "Account created." : "Welcome back!");
      router.push(isRegister ? "/dashboard" : "/");
      router.refresh();
    } catch {
      const message = "Something went wrong. Please try again.";
      setError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-md rounded-xl border border-stone-200 bg-white p-6 shadow-xs sm:p-8">
      <h1 className="font-serif text-2xl font-bold text-stone-900">
        {isRegister ? "Create your account" : "Sign in to Inkwell"}
      </h1>
      <p className="mt-1.5 text-sm text-stone-600">
        {isRegister
          ? "Join with your email and a password of 8+ characters."
          : "Welcome back. Enter your email and password to continue."}
      </p>

      {error ? (
        <div className="mt-4">
          <ErrorBanner message={error} />
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        {isRegister ? (
          <div>
            <label
              htmlFor="auth-name"
              className="block text-sm font-medium text-stone-800"
            >
              Display name
            </label>
            <input
              id="auth-name"
              name="name"
              type="text"
              required
              minLength={2}
              maxLength={80}
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-sm text-stone-900 focus:border-teal-700 focus:bg-white"
              placeholder="Alex Rivera"
            />
          </div>
        ) : null}

        <div>
          <label
            htmlFor="auth-email"
            className="block text-sm font-medium text-stone-800"
          >
            Email address
          </label>
          <input
            id="auth-email"
            name="email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-sm text-stone-900 focus:border-teal-700 focus:bg-white"
            placeholder="you@example.com"
          />
        </div>

        <div>
          <label
            htmlFor="auth-password"
            className="block text-sm font-medium text-stone-800"
          >
            Password
          </label>
          <input
            id="auth-password"
            name="password"
            type="password"
            required
            minLength={8}
            maxLength={128}
            autoComplete={isRegister ? "new-password" : "current-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-sm text-stone-900 focus:border-teal-700 focus:bg-white"
            placeholder="At least 8 characters"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting
            ? isRegister
              ? "Creating account..."
              : "Signing in..."
            : isRegister
              ? "Create account"
              : "Sign in"}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-stone-600">
        {isRegister ? (
          <>
            Already have an account?{" "}
            <Link
              href="/login"
              className="font-medium text-teal-700 underline underline-offset-2 hover:text-teal-900"
            >
              Sign in
            </Link>
          </>
        ) : (
          <>
            New to Inkwell?{" "}
            <Link
              href="/register"
              className="font-medium text-teal-700 underline underline-offset-2 hover:text-teal-900"
            >
              Register
            </Link>
          </>
        )}
      </p>
    </div>
  );
}
