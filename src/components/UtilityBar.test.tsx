// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { UtilityBar } from "./UtilityBar";

const navigation = vi.hoisted(() => ({ pathname: "/" }));

vi.mock("next/navigation", () => ({
  usePathname: () => navigation.pathname,
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: React.ReactNode;
  } & React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

beforeEach(() => {
  navigation.pathname = "/";
});

describe("UtilityBar", () => {
  it("links to Settings from the main column", () => {
    render(<UtilityBar />);

    const link = screen.getByRole("link", { name: "Settings" });
    expect(link).toHaveAttribute("href", "/settings");
    expect(link).toHaveTextContent("Settings");
    expect(link).not.toHaveAttribute("aria-current");
  });

  it("marks Settings active on the settings route and its children", () => {
    navigation.pathname = "/settings";
    const { rerender } = render(<UtilityBar />);
    expect(screen.getByRole("link", { name: "Settings" })).toHaveAttribute("aria-current", "page");

    navigation.pathname = "/settings/advanced";
    rerender(<UtilityBar />);
    expect(screen.getByRole("link", { name: "Settings" })).toHaveAttribute("aria-current", "page");
  });

  it("leaves Settings inactive on other routes, including lookalike paths", () => {
    navigation.pathname = "/settings-old";
    render(<UtilityBar />);

    expect(screen.getByRole("link", { name: "Settings" })).not.toHaveAttribute("aria-current");
  });

  it("draws the gear icon inside the link", () => {
    render(<UtilityBar />);

    const icon = screen.getByRole("link", { name: "Settings" }).querySelector("svg");
    expect(icon).not.toBeNull();
    expect(icon).toHaveAttribute("aria-hidden", "true");
    expect(icon?.innerHTML).toContain('<circle cx="12" cy="12" r="3">');
  });
});
