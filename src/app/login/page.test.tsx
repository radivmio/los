// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MIN_SESSION_SECRET_LENGTH } from "@/lib/auth/config";
import LoginPage from "./page";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
  redirect: vi.fn(),
}));

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("LoginPage", () => {
  it("renders the password form when auth is configured", async () => {
    vi.stubEnv("LIFEOS_PASSWORD", "correct horse battery staple");
    vi.stubEnv("LIFEOS_SESSION_SECRET", "s".repeat(MIN_SESSION_SECRET_LENGTH));

    render(await LoginPage({ searchParams: Promise.resolve({}) }));

    expect(screen.getByRole("heading", { name: "Welcome back" })).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();
  });

  it("explains how to configure auth when credentials are missing", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("LIFEOS_PASSWORD", "");
    vi.stubEnv("LIFEOS_SESSION_SECRET", "");

    render(await LoginPage({ searchParams: Promise.resolve({}) }));

    expect(
      screen.getByRole("heading", { name: "Sign-in is not configured" }),
    ).toBeInTheDocument();
    expect(screen.getByText("LIFEOS_PASSWORD")).toBeInTheDocument();
    expect(screen.queryByLabelText("Password")).not.toBeInTheDocument();
  });
});
