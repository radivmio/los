// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LoginForm } from "./LoginForm";

const navigation = vi.hoisted(() => ({
  replace: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: navigation.replace,
    refresh: navigation.refresh,
  }),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  navigation.replace.mockClear();
  navigation.refresh.mockClear();
});

function mockFetch(result: { ok: boolean; json: () => Promise<unknown> }) {
  const fetchMock = vi.fn().mockResolvedValue(result);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("LoginForm", () => {
  it("asks for a password before calling the API", async () => {
    const fetchMock = mockFetch({ ok: true, json: async () => ({ ok: true }) });
    const user = userEvent.setup();
    render(<LoginForm nextPath="/tasks" />);

    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(screen.getByRole("alert")).toHaveTextContent("Enter the workspace password.");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows the server error for a rejected password", async () => {
    const fetchMock = mockFetch({
      ok: false,
      json: async () => ({ error: { message: "Incorrect password." } }),
    });
    const user = userEvent.setup();
    render(<LoginForm nextPath="/tasks" />);

    await user.type(screen.getByLabelText("Password"), "wrong");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Incorrect password.");
    expect(fetchMock).toHaveBeenCalledWith("/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password: "wrong" }),
    });
  });

  it("submits the password and navigates to the sanitized next path", async () => {
    const fetchMock = mockFetch({ ok: true, json: async () => ({ ok: true }) });
    const user = userEvent.setup();
    render(<LoginForm nextPath="/people/abc" />);

    await user.type(screen.getByLabelText("Password"), "correct horse");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith("/people/abc"));
    expect(navigation.refresh).toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Sign in" })).toBeEnabled();
  });

  it("shows a network error when the request fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    const user = userEvent.setup();
    render(<LoginForm nextPath="/" />);

    await user.type(screen.getByLabelText("Password"), "secret");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Network error. Check your connection and try again.",
    );
  });
});
