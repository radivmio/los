import { beforeEach, describe, expect, it, vi } from "vitest";

const execSyncMock = vi.hoisted(() => vi.fn());

vi.mock("node:child_process", () => ({
  execSync: execSyncMock,
}));

import { getCurrentBranch, getCurrentCommit } from "./git-commit";

beforeEach(() => {
  execSyncMock.mockReset();
});

describe("getCurrentBranch", () => {
  it("returns the checked-out branch name", () => {
    execSyncMock.mockReturnValueOnce("neptune-based-features\n");

    expect(getCurrentBranch()).toBe("neptune-based-features");
  });

  it("reports detached HEAD as detached", () => {
    execSyncMock.mockReturnValueOnce("HEAD\n");

    expect(getCurrentBranch()).toBe("detached");
  });

  it("falls back to unknown when git fails", () => {
    execSyncMock.mockImplementationOnce(() => {
      throw new Error("not a git repository");
    });

    expect(getCurrentBranch()).toBe("unknown");
  });

  it("falls back to unknown on empty output", () => {
    execSyncMock.mockReturnValueOnce("  \n");

    expect(getCurrentBranch()).toBe("unknown");
  });
});

describe("getCurrentCommit", () => {
  it("returns the short commit hash", () => {
    execSyncMock.mockReturnValueOnce("abc1234\n");

    expect(getCurrentCommit()).toBe("abc1234");
  });

  it("falls back to unknown when git fails", () => {
    execSyncMock.mockImplementationOnce(() => {
      throw new Error("git missing");
    });

    expect(getCurrentCommit()).toBe("unknown");
  });
});
