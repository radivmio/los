// @vitest-environment jsdom
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { UserEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Evaluation, Person } from "@/lib/domain/person";
import { RUBRIC_METRICS, type MetricScores } from "@/lib/domain/rubric";
import { PersonDetail } from "./PersonDetail";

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

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => router,
}));

const fetchMock = vi.fn();

const AUTOSAVE_TIMEOUT = { timeout: 3000 };

function echoEvaluationResponse(init: RequestInit, updatedAt = "2026-01-13T10:00:00.000Z") {
  const body = JSON.parse(String(init.body)) as {
    scores: MetricScores;
    bestSkill?: string;
    notes?: string;
  };
  return Response.json({
    person: makePerson({
      evaluation: {
        scores: body.scores,
        bestSkill: body.bestSkill ?? "",
        notes: body.notes ?? "",
        updatedAt,
      },
      updatedAt,
    }),
  });
}

beforeEach(() => {
  fetchMock.mockReset();
  router.push.mockReset();
  router.refresh.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    if (init?.method === "PUT" && String(url).endsWith("/evaluation")) {
      return echoEvaluationResponse(init);
    }
    throw new Error(`Unexpected fetch: ${init?.method ?? "GET"} ${String(url)}`);
  });
});

const SCORES: MetricScores = {
  followThrough: 5,
  earlyWarning: 4,
  outputCare: 5,
  selfDirection: 4,
  carryVsDrag: 4,
  roleFitSkill: 5,
  coachability: 4,
  creditBlame: 5,
  costFairness: 4,
  currentBandwidth: 3,
};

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

function makeEvaluation(overrides: Partial<Evaluation> = {}): Evaluation {
  return {
    scores: { ...SCORES },
    bestSkill: "Visual design",
    notes: "Ships clean files.",
    updatedAt: "2026-01-12T09:00:00.000Z",
    ...overrides,
  };
}

function radioName(metricIndex: number, value: number): string {
  const metric = RUBRIC_METRICS[metricIndex];
  return `${metric.name}: ${value} out of 5`;
}

async function scoreAll(user: UserEvent, overrides: Partial<MetricScores> = {}) {
  for (const metric of RUBRIC_METRICS) {
    const value = overrides[metric.id] ?? 4;
    await user.click(screen.getByRole("radio", { name: `${metric.name}: ${value} out of 5` }));
  }
}

describe("PersonDetail", () => {
  it("renders the person, all 10 rubric metrics, and the un-evaluated panel", () => {
    render(<PersonDetail person={makePerson()} />);

    expect(screen.getByRole("heading", { level: 1, name: "Maya Okafor" })).toBeInTheDocument();
    expect(screen.getAllByText("Designer").length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: /People/ })).toHaveAttribute("href", "/");

    expect(screen.getAllByRole("radiogroup")).toHaveLength(10);
    expect(screen.getAllByRole("radio")).toHaveLength(50);
    for (const metric of RUBRIC_METRICS) {
      expect(screen.getByRole("heading", { level: 3, name: metric.name })).toBeInTheDocument();
      expect(screen.getByText(metric.question)).toBeInTheDocument();
    }

    expect(screen.getByText("0 of 10 metrics scored")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /save|update|discard/i })).not.toBeInTheDocument();
    expect(
      screen.getByText("Scores save automatically once all 10 metrics are selected."),
    ).toBeInTheDocument();

    expect(screen.getByRole("heading", { name: "Not evaluated yet" })).toBeInTheDocument();
    expect(screen.getByText("average of metrics 1, 2, 3, 5, 8")).toBeInTheDocument();
    expect(screen.getByText("average of metrics 4, 6")).toBeInTheDocument();
    expect(screen.queryByText("Clear evaluation")).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("previews live once all 10 metrics are scored and saves automatically", async () => {
    const user = userEvent.setup();
    render(<PersonDetail person={makePerson()} />);

    for (const metric of RUBRIC_METRICS.slice(0, 9)) {
      await user.click(
        screen.getByRole("radio", { name: `${metric.name}: ${SCORES[metric.id]} out of 5` }),
      );
    }
    expect(screen.getByText("9 of 10 metrics scored")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Not evaluated yet" })).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole("radio", { name: radioName(9, SCORES.currentBandwidth) }));

    expect(screen.getByText("10 of 10 metrics scored")).toBeInTheDocument();
    expect(screen.getByText("Live preview")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Core / Co-Owner" })).toBeInTheDocument();
    expect(screen.getByText("4.6")).toBeInTheDocument();
    expect(screen.getByText("4.5")).toBeInTheDocument();
    expect(screen.getByText("Not saved yet")).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Best skill/), "Pitching");
    await user.type(screen.getByLabelText(/^Notes/), "Stays calm under pressure.");

    await waitFor(() => {
      expect(screen.getByText("Current assessment")).toBeInTheDocument();
    }, AUTOSAVE_TIMEOUT);
    expect(screen.getByText("Evaluation saved.")).toBeInTheDocument();
    const calls = fetchMock.mock.calls;
    const [url, init] = calls[calls.length - 1] as [string, RequestInit];
    expect(url).toBe("/api/people/p1/evaluation");
    expect(init.method).toBe("PUT");
    expect(JSON.parse(String(init.body))).toEqual({
      scores: SCORES,
      bestSkill: "Pitching",
      notes: "Stays calm under pressure.",
    });

    expect(screen.getByText("Current assessment")).toBeInTheDocument();
    expect(screen.queryByText("Not saved yet")).not.toBeInTheDocument();
    expect(screen.getByText("Scored 13 Jan 2026")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /save|update|discard/i })).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Best skill/)).toHaveValue("Pitching");
  });

  it("pre-fills a saved evaluation and autosaves score edits", async () => {
    const user = userEvent.setup();
    render(<PersonDetail person={makePerson({ evaluation: makeEvaluation() })} />);

    expect(screen.getByRole("radio", { name: radioName(0, 5) })).toBeChecked();
    expect(screen.getByLabelText(/Best skill/)).toHaveValue("Visual design");
    expect(screen.getByLabelText(/^Notes/)).toHaveValue("Ships clean files.");
    expect(screen.getByText("10 of 10 metrics scored")).toBeInTheDocument();
    expect(screen.getByText("Current assessment")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Core / Co-Owner" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /save|update|discard/i })).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    // Lower reliability while keeping independence high → Specialist / Consultant.
    await user.click(screen.getByRole("radio", { name: radioName(0, 1) })); // followThrough 1
    await user.click(screen.getByRole("radio", { name: radioName(1, 2) })); // earlyWarning 2
    await user.click(screen.getByRole("radio", { name: radioName(2, 3) })); // outputCare 3
    await user.click(screen.getByRole("radio", { name: radioName(4, 3) })); // carryVsDrag 3
    await user.click(screen.getByRole("radio", { name: radioName(7, 2) })); // creditBlame 2

    expect(screen.getByText("Live preview")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Specialist / Consultant" })).toBeInTheDocument();
    expect(screen.getByText("2.2")).toBeInTheDocument();
    expect(screen.getByText("4.5")).toBeInTheDocument();
    expect(screen.getByText("Not saved yet")).toBeInTheDocument();

    expect(
      await screen.findByText("Evaluation saved.", {}, AUTOSAVE_TIMEOUT),
    ).toBeInTheDocument();
    const calls = fetchMock.mock.calls;
    const [, init] = calls[calls.length - 1] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({
      scores: {
        ...SCORES,
        followThrough: 1,
        earlyWarning: 2,
        outputCare: 3,
        carryVsDrag: 3,
        creditBlame: 2,
      },
      bestSkill: "Visual design",
      notes: "Ships clean files.",
    });
    expect(
      await screen.findByText("Current assessment", {}, AUTOSAVE_TIMEOUT),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Specialist / Consultant" })).toBeInTheDocument();
    expect(await screen.findByText("Scored 13 Jan 2026")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: radioName(0, 1) })).toBeChecked();
    expect(screen.getByRole("radio", { name: radioName(7, 2) })).toBeChecked();
  });

  it("shows the bandwidth guardrail in the preview while Current Bandwidth is 2 or lower", async () => {
    const user = userEvent.setup();
    render(<PersonDetail person={makePerson()} />);

    await scoreAll(user, {
      selfDirection: 3,
      roleFitSkill: 3,
      currentBandwidth: 2,
    });

    expect(screen.getByText("Live preview")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Executor" })).toBeInTheDocument();
    const note = screen.getByRole("note");
    expect(note).toHaveTextContent("Bandwidth guardrail");
    expect(note).toHaveTextContent("Current Bandwidth is low");

    await user.click(screen.getByRole("radio", { name: radioName(9, 3) }));
    expect(screen.queryByRole("note")).not.toBeInTheDocument();
  });

  it("clears a saved evaluation", async () => {
    const user = userEvent.setup();
    const person = makePerson({ evaluation: makeEvaluation() });
    fetchMock.mockResolvedValueOnce(
      Response.json({
        person: { ...person, evaluation: null, updatedAt: "2026-01-14T08:00:00.000Z" },
      }),
    );

    render(<PersonDetail person={person} />);
    await user.click(screen.getByRole("button", { name: "Clear evaluation" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/people/p1/evaluation");
    expect(init.method).toBe("DELETE");

    expect(await screen.findByText("Evaluation cleared.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Not evaluated yet" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: radioName(0, 5) })).not.toBeChecked();
    expect(screen.getByText("0 of 10 metrics scored")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /save|update|discard|clear/i })).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("shows per-metric server errors when the automatic save is rejected", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      Response.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: "Please fix the highlighted fields.",
            fields: { "scores.outputCare": "Output Care must be a whole number from 1 to 5." },
          },
        },
        { status: 400 },
      ),
    );

    render(<PersonDetail person={makePerson()} />);
    await scoreAll(user);

    expect(await screen.findByRole("alert", {}, AUTOSAVE_TIMEOUT)).toHaveTextContent(
      "Please fix the highlighted fields.",
    );
    expect(
      screen.getByText("Output Care must be a whole number from 1 to 5."),
    ).toBeInTheDocument();
    expect(screen.getByText("Live preview")).toBeInTheDocument();
    expect(screen.queryByText("Evaluation saved.")).not.toBeInTheDocument();

    // Changing the flagged metric clears its error and retries the save.
    await user.click(screen.getByRole("radio", { name: radioName(2, 5) }));
    expect(
      screen.queryByText("Output Care must be a whole number from 1 to 5."),
    ).not.toBeInTheDocument();
    expect(
      await screen.findByText("Evaluation saved.", {}, AUTOSAVE_TIMEOUT),
    ).toBeInTheDocument();
  });

  it("keeps the draft intact and does not loop when the automatic save fails", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      Response.json(
        { error: { code: "INTERNAL_ERROR", message: "Something went wrong on our side." } },
        { status: 500 },
      ),
    );

    render(<PersonDetail person={makePerson()} />);
    await scoreAll(user);

    expect(await screen.findByRole("alert", {}, AUTOSAVE_TIMEOUT)).toHaveTextContent(
      "Something went wrong on our side.",
    );
    expect(screen.getByText("Live preview")).toBeInTheDocument();
    expect(screen.getByText("Not saved yet")).toBeInTheDocument();

    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // A further edit retries the save automatically.
    await user.click(screen.getByRole("radio", { name: radioName(9, 2) }));
    expect(
      await screen.findByText("Evaluation saved.", {}, AUTOSAVE_TIMEOUT),
    ).toBeInTheDocument();
  });

  it("queues a follow-up save when edits land while a save is in flight", async () => {
    const user = userEvent.setup();
    let resolveFirst: ((response: Response) => void) | null = null;
    let firstBody: RequestInit | null = null;
    fetchMock.mockImplementationOnce(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((resolve) => {
          firstBody = init;
          resolveFirst = resolve;
        }),
    );

    render(<PersonDetail person={makePerson()} />);
    await scoreAll(user, SCORES);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    // Edit notes while the first request is still pending.
    await user.type(screen.getByLabelText(/^Notes/), "Typed during flight.");
    expect(resolveFirst).not.toBeNull();
    resolveFirst!(echoEvaluationResponse(firstBody!));

    await waitFor(
      () => {
        expect(fetchMock).toHaveBeenCalledTimes(2);
      },
      AUTOSAVE_TIMEOUT,
    );
    const [, secondInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(JSON.parse(String(secondInit.body))).toEqual({
      scores: { ...SCORES },
      bestSkill: "",
      notes: "Typed during flight.",
    });
    expect(
      await screen.findByText("Evaluation saved.", {}, AUTOSAVE_TIMEOUT),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/^Notes/)).toHaveValue("Typed during flight.");
  });

  it("validates and saves edits to name and role", async () => {
    const user = userEvent.setup();
    const person = makePerson();
    const updated = {
      ...person,
      name: "Maya Okafor-Lind",
      role: "Lead Designer",
      updatedAt: "2026-01-15T09:00:00.000Z",
    };
    fetchMock.mockResolvedValueOnce(Response.json({ person: updated }));

    render(<PersonDetail person={person} />);

    await user.click(screen.getByRole("button", { name: "Edit details" }));
    expect(screen.getByLabelText("Name")).toHaveValue("Maya Okafor");
    expect(screen.getByLabelText("Role")).toHaveValue("Designer");

    await user.clear(screen.getByLabelText("Name"));
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(screen.getByText("Name is required.")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText("Name"), "Maya Okafor-Lind");
    await user.clear(screen.getByLabelText("Role"));
    await user.type(screen.getByLabelText("Role"), "Lead Designer");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/people/p1");
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(String(init.body))).toEqual({
      name: "Maya Okafor-Lind",
      role: "Lead Designer",
    });

    expect(await screen.findByText("Details updated.")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "Maya Okafor-Lind" }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Name")).not.toBeInTheDocument();
    expect(screen.getAllByText("Lead Designer").length).toBeGreaterThan(0);
  });

  it("confirms before removing a person, then navigates back to the roster", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));

    render(<PersonDetail person={makePerson()} />);

    await user.click(screen.getByRole("button", { name: "Remove person" }));
    let dialog = screen.getByRole("alertdialog");
    expect(within(dialog).getByRole("heading", { name: "Remove Maya Okafor?" })).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Remove person" }));
    dialog = screen.getByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Yes, remove Maya Okafor" }));

    await waitFor(() => {
      expect(router.push).toHaveBeenCalledWith("/");
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/people/p1");
    expect(init.method).toBe("DELETE");
    expect(router.refresh).toHaveBeenCalled();
  });

  it("reports a failed removal inside the confirmation but not after success", async () => {
    const user = userEvent.setup();
    fetchMock
      .mockResolvedValueOnce(
        Response.json(
          { error: { code: "NOT_FOUND", message: "Person not found." } },
          { status: 404 },
        ),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    render(<PersonDetail person={makePerson()} />);

    await user.click(screen.getByRole("button", { name: "Remove person" }));
    const dialog = screen.getByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Yes, remove Maya Okafor" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Person not found.");
    expect(router.push).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole("button", { name: "Yes, remove Maya Okafor" }));
    await waitFor(() => {
      expect(router.push).toHaveBeenCalledWith("/");
    });
  });
});
