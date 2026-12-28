import { describe, expect, it, vi } from "vitest";
import {
  Updater,
  compareVersions,
  isNewer,
  progressLabel,
  type AvailableUpdate,
  type DownloadProgress,
  type UpdateBackend,
} from "../src/lib/updater/updater";
import { mockBackend, mockScenarioFromUrl } from "../src/lib/updater/backend";

class FakeBackend implements UpdateBackend {
  checks = 0;
  relaunched = 0;
  installed = 0;
  constructor(
    public current = "0.1.3",
    public result: AvailableUpdate | null | Error = { version: "0.1.7", notes: "Fixes" },
    public downloadError: Error | null = null,
  ) {}
  async currentVersion() {
    return this.current;
  }
  async check() {
    this.checks++;
    if (this.result instanceof Error) throw this.result;
    return this.result;
  }
  async downloadAndInstall(onProgress: (p: DownloadProgress) => void) {
    this.installed++;
    onProgress({ downloaded: 0, total: 100 });
    onProgress({ downloaded: 50, total: 100 });
    if (this.downloadError) throw this.downloadError;
    onProgress({ downloaded: 100, total: 100 });
  }
  async relaunch() {
    this.relaunched++;
  }
}

describe("version comparison (semver, like Tauri's updater)", () => {
  it("orders by major, minor, patch, numerically", () => {
    expect(compareVersions("0.1.10", "0.1.9")).toBeGreaterThan(0);
    expect(compareVersions("0.2.0", "0.1.99")).toBeGreaterThan(0);
    expect(compareVersions("1.0.0", "1.0.0")).toBe(0);
    expect(compareVersions("0.1.3", "0.1.4")).toBeLessThan(0);
  });
  it("ignores a leading v and build metadata", () => {
    expect(compareVersions("v0.1.4", "0.1.4")).toBe(0);
    expect(compareVersions("0.1.4+abc", "0.1.4")).toBe(0);
  });
  it("treats a pre-release as older than its release", () => {
    expect(compareVersions("1.0.0-beta.1", "1.0.0")).toBeLessThan(0);
    expect(compareVersions("1.0.0-beta.2", "1.0.0-beta.1")).toBeGreaterThan(0);
    expect(compareVersions("1.0.0-beta.11", "1.0.0-beta.2")).toBeGreaterThan(0);
  });
  it("isNewer only accepts strictly newer versions", () => {
    expect(isNewer("0.1.4", "0.1.3")).toBe(true);
    expect(isNewer("0.1.3", "0.1.3")).toBe(false);
    expect(isNewer("0.1.2", "0.1.3")).toBe(false);
  });
});

describe("updater state machine", () => {
  it("is unsupported without a backend (plain web build)", async () => {
    const u = new Updater(null);
    expect(u.state.supported).toBe(false);
    await u.check(true);
    expect(u.state.phase).toBe("idle");
  });

  it("loads the current version", async () => {
    const u = new Updater(new FakeBackend("0.1.5"));
    await u.loadVersion();
    expect(u.state.currentVersion).toBe("0.1.5");
  });

  it("finds a newer release and shows the banner", async () => {
    const u = new Updater(new FakeBackend(), "0.1.3");
    await u.check(false);
    expect(u.state.phase).toBe("available");
    expect(u.state.version).toBe("0.1.7");
    expect(u.state.notes).toBe("Fixes");
    expect(u.bannerVisible).toBe(true);
  });

  it("ignores a release that is not newer than this build", async () => {
    const u = new Updater(new FakeBackend("0.1.9", { version: "0.1.7" }), "0.1.9");
    await u.check(true);
    expect(u.state.phase).toBe("upToDate");
    expect(u.bannerVisible).toBe(false);
  });

  it("reports up to date when there is no update", async () => {
    const u = new Updater(new FakeBackend("0.1.3", null), "0.1.3");
    await u.check(true);
    expect(u.state.phase).toBe("upToDate");
    expect(u.state.manual).toBe(true);
  });

  it("fails silently on a background check (offline), but reports a manual check", async () => {
    const b = new FakeBackend("0.1.3", new Error("network error"));
    const u = new Updater(b, "0.1.3");
    await u.check(false);
    expect(u.state.phase).toBe("idle");
    expect(u.state.error).toBeNull();
    await u.check(true);
    expect(u.state.phase).toBe("error");
    expect(u.state.error).toMatch(/internet/);
  });

  it("dismiss hides the banner until the next manual check", async () => {
    const u = new Updater(new FakeBackend(), "0.1.3");
    await u.check(false);
    u.dismiss();
    expect(u.bannerVisible).toBe(false);
    await u.check(false);
    expect(u.bannerVisible).toBe(false);
    await u.check(true);
    expect(u.bannerVisible).toBe(true);
  });

  it("downloads with progress, installs and relaunches", async () => {
    const b = new FakeBackend();
    const u = new Updater(b, "0.1.3");
    const seen: string[] = [];
    u.subscribe(() => seen.push(u.state.phase + ":" + progressLabel(u.state)));
    await u.check(true);
    await u.installAndRestart();
    expect(seen).toContain("downloading:50%");
    expect(b.installed).toBe(1);
    expect(b.relaunched).toBe(1);
    expect(u.state.phase).toBe("restarting");
  });

  it("a failed download goes back to the banner with an error and never relaunches", async () => {
    const b = new FakeBackend("0.1.3", { version: "0.1.7" }, new Error("network error"));
    const u = new Updater(b, "0.1.3");
    await u.check(true);
    await u.installAndRestart();
    expect(u.state.phase).toBe("available");
    expect(u.state.error).toMatch(/downloaded|internet/);
    expect(b.relaunched).toBe(0);
    expect(u.bannerVisible).toBe(true);
  });

  it("does nothing on install when no update was found", async () => {
    const b = new FakeBackend("0.1.3", null);
    const u = new Updater(b, "0.1.3");
    await u.check(true);
    await u.installAndRestart();
    expect(b.installed).toBe(0);
  });

  it("ignores overlapping checks", async () => {
    const b = new FakeBackend();
    const spy = vi.spyOn(b, "check").mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 20));
      return { version: "0.1.7" };
    });
    const u = new Updater(b, "0.1.3");
    await Promise.all([u.check(true), u.check(true)]);
    expect(spy).toHaveBeenCalledTimes(1);
  });
});

describe("mock backend for tests", () => {
  it("reads the scenario from the URL", () => {
    expect(mockScenarioFromUrl("?updaterMock=available")).toEqual({ scenario: "available", next: undefined });
    expect(mockScenarioFromUrl("?updaterMock=offline&updaterVersion=0.2.0")?.scenario).toBe("offline");
    expect(mockScenarioFromUrl("?updaterMock=nope")).toBeNull();
    expect(mockScenarioFromUrl("")).toBeNull();
  });

  it("scripts available, up-to-date and offline", async () => {
    expect(await mockBackend("available", { stepMs: 1 }).check()).toEqual({
      version: "0.1.7",
      notes: "Latest changes from main",
    });
    expect(await mockBackend("uptodate", { stepMs: 1 }).check()).toBeNull();
    await expect(mockBackend("offline", { stepMs: 1 }).check()).rejects.toThrow(/network/);
  });
});
