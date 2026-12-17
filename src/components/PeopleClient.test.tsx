// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Person } from "@/lib/domain/person";
import type { MetricScores } from "@/lib/domain/rubric";
import { PeopleClient } from "./PeopleClient";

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

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

function scores(overrides: Partial<MetricScores> = {}): MetricScores {
  return {
    followThrough: 4,
    earlyWarning: 4,
    outputCare: 4,
    selfDirection: 3,
    carryVsDrag: 4,
    roleFitSkill: 3,
    coachability: 4,
    creditBlame: 4,
    costFairness: 4,
    currentBandwidth: 4,
    ...overrides,
  };
}

function makePerson(overrides: Partial<Person> = {}): Person {
  return {
    id: "p1",
    name: "Maya Okafor",
    role: "Designer",
    createdAt: "2026-01-10T09:00:00.000Z",
    updatedAt: "2026-01-10T09:00:00.000Z",
    evaluation: null,
    ...overrides,
  };
}

function evaluated(person: Person, overrides: Partial<MetricScores> = {}): Person {
  return {
    ...person,
    evaluation: {
      scores: scores(overrides),
      bestSkill: "Visual design",
      notes: "",
      updatedAt: "2026-01-12T09:00:00.000Z",
    },
  };
}

describe("PeopleClient", () => {
  it("shows the empty state when there are no people", () => {
    render(<PeopleClient initialPeople={[]} />);

    expect(screen.getByRole("heading", { level: 1, name: "People" })).toBeInTheDocument();
    expect(screen.getByText("No one here yet")).toBeInTheDocument();
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
  });

  it("renders people with their role, evaluation summary, or un-evaluated hint", () => {
    const maya = evaluated(makePerson());
    const luca = makePerson({ id: "p2", name: "Luca Reyes", role: "Developer" });
    render(<PeopleClient initialPeople={[luca, maya]} />);

    const mayaLink = screen.getByRole("link", { name: /Maya Okafor/ });
    expect(mayaLink).toHaveAttribute("href", "/people/p1");
    expect(within(mayaLink).getByText("Designer")).toBeInTheDocument();
    expect(within(mayaLink).getByText("Executor")).toBeInTheDocument();
    expect(within(mayaLink).getByText("4.0")).toBeInTheDocument();
    expect(within(mayaLink).getByText("3.0")).toBeInTheDocument();

    const lucaLink = screen.getByRole("link", { name: /Luca Reyes/ });
    expect(lucaLink).toHaveAttribute("href", "/people/p2");
    expect(within(lucaLink).getByText("Developer")).toBeInTheDocument();
    expect(within(lucaLink).getByText(/Not evaluated yet/)).toBeInTheDocument();

    const summary = screen.getByLabelText("Roster summary");
    expect(summary).toHaveTextContent(/2\s*people/i);
    expect(summary).toHaveTextContent(/1\s*evaluated/i);
    expect(summary).toHaveTextContent(/1\s*to evaluate/i);
  });

  it("sorts people by name regardless of input order", () => {
    const people = [
      makePerson({ id: "1", name: "Zoe" }),
      makePerson({ id: "2", name: "amara" }),
      makePerson({ id: "3", name: "Ben" }),
    ];
    render(<PeopleClient initialPeople={people} />);

    const links = screen.getAllByRole("link").map((link) => link.textContent ?? "");
    expect(links[0]).toContain("amara");
    expect(links[1]).toContain("Ben");
    expect(links[2]).toContain("Zoe");
  });

  it("validates name and role before calling the API", async () => {
    const user = userEvent.setup();
    render(<PeopleClient initialPeople={[]} />);

    await user.click(screen.getByRole("button", { name: "Add person" }));

    expect(screen.getByText("Name is required.")).toBeInTheDocument();
    expect(screen.getByText("Role is required.")).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toHaveAttribute("aria-invalid", "true");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("adds a person, clears the form, and updates the roster", async () => {
    const user = userEvent.setup();
    const created = makePerson({ id: "p9", name: "Ada Lovelace", role: "Analyst" });
    fetchMock.mockResolvedValueOnce(Response.json({ person: created }, { status: 201 }));

    render(<PeopleClient initialPeople={[]} />);

    await user.type(screen.getByLabelText("Name"), "  Ada Lovelace ");
    await user.type(screen.getByLabelText("Role"), "Analyst");
    await user.click(screen.getByRole("button", { name: "Add person" }));

    expect(await screen.findByText("Ada Lovelace added to your people.")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/people",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ name: "Ada Lovelace", role: "Analyst" }),
      }),
    );

    expect(screen.getByRole("link", { name: /Ada Lovelace/ })).toHaveAttribute(
      "href",
      "/people/p9",
    );
    expect(screen.getByLabelText("Name")).toHaveValue("");
    expect(screen.getByLabelText("Role")).toHaveValue("");
    expect(screen.getByLabelText("Name")).toHaveFocus();
    expect(screen.queryByText("No one here yet")).not.toBeInTheDocument();
  });

  it("shows field errors returned by the server", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      Response.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: "Please fix the highlighted fields.",
            fields: { name: "Name is already on the roster." },
          },
        },
        { status: 400 },
      ),
    );

    render(<PeopleClient initialPeople={[]} />);
    await user.type(screen.getByLabelText("Name"), "Ada");
    await user.type(screen.getByLabelText("Role"), "Analyst");
    await user.click(screen.getByRole("button", { name: "Add person" }));

    expect(await screen.findByText("Name is already on the roster.")).toBeInTheDocument();
    expect(screen.getByText("No one here yet")).toBeInTheDocument();
  });

  it("clears a field error as soon as the user edits that field", async () => {
    const user = userEvent.setup();
    render(<PeopleClient initialPeople={[]} />);

    await user.click(screen.getByRole("button", { name: "Add person" }));
    expect(screen.getByText("Name is required.")).toBeInTheDocument();

    await user.type(screen.getByLabelText("Name"), "A");
    expect(screen.queryByText("Name is required.")).not.toBeInTheDocument();
    expect(screen.getByText("Role is required.")).toBeInTheDocument();
  });

  it("surfaces a form-level error when the server fails", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      Response.json(
        { error: { code: "INTERNAL_ERROR", message: "Something went wrong on our side." } },
        { status: 500 },
      ),
    );

    render(<PeopleClient initialPeople={[]} />);
    await user.type(screen.getByLabelText("Name"), "Ada");
    await user.type(screen.getByLabelText("Role"), "Analyst");
    await user.click(screen.getByRole("button", { name: "Add person" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Something went wrong on our side.",
    );
  });

  it("surfaces a network error when the request cannot be sent", async () => {
    const user = userEvent.setup();
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));

    render(<PeopleClient initialPeople={[]} />);
    await user.type(screen.getByLabelText("Name"), "Ada");
    await user.type(screen.getByLabelText("Role"), "Analyst");
    await user.click(screen.getByRole("button", { name: "Add person" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not reach the server. Check your connection and try again.",
    );
  });

  it("filters people by name or role and clears the search", async () => {
    const user = userEvent.setup();
    const people = [
      makePerson({ id: "p1", name: "Maya Okafor", role: "Designer" }),
      makePerson({ id: "p2", name: "Luca Reyes", role: "Developer" }),
    ];
    render(<PeopleClient initialPeople={people} />);

    const search = screen.getByRole("searchbox", { name: "Search people" });
    await user.type(search, "dev");
    expect(screen.getByText("Luca Reyes")).toBeInTheDocument();
    expect(screen.queryByText("Maya Okafor")).not.toBeInTheDocument();

    await user.clear(search);
    await user.type(search, "maya");
    expect(screen.getByText("Maya Okafor")).toBeInTheDocument();
    expect(screen.queryByText("Luca Reyes")).not.toBeInTheDocument();

    await user.clear(search);
    await user.type(search, "zzz");
    expect(screen.getByText("No matches for “zzz”")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Clear search" }));
    expect(screen.getByText("Maya Okafor")).toBeInTheDocument();
    expect(screen.getByText("Luca Reyes")).toBeInTheDocument();
    expect(search).toHaveValue("");
  });
});
