import { describe, expect, it } from "bun:test";
import { Elysia } from "elysia";
import type { HostServices } from "@vibecontrols/plugin-sdk";
import { createPlugin } from "../index.js";

function makeHostServices(): HostServices {
  return {
    logger: {
      info() {},
      warn() {},
      error() {},
      debug() {},
    },
    telemetry: {
      emit() {},
    },
  } as unknown as HostServices;
}

describe("vibe-plugin-tool-git per-profile API key isolation (BOFF-17650)", () => {
  it("does not allow Profile B onServerStart to overwrite Profile A proxy API key", async () => {
    const pluginA = createPlugin({ name: "profile-a", dataDir: "/tmp/git-a" });
    const pluginB = createPlugin({ name: "profile-b", dataDir: "/tmp/git-b" });

    const appA = new Elysia().decorate("apiKey", "synth-git-key-a");
    const appB = new Elysia().decorate("apiKey", "synth-git-key-b");

    await pluginA.onServerStart?.(appA, makeHostServices());
    await pluginB.onServerStart?.(appB, makeHostServices());

    // Profile B's key MUST NOT authenticate to Profile A's /git/ proxy
    const crossRespA = await appA.handle(
      new Request("http://localhost/git/?apiKey=synth-git-key-b"),
    );
    expect(crossRespA.status).toBe(401);

    // Profile A's own key MUST still pass auth (503 since ungit process is not started)
    const validRespA = await appA.handle(
      new Request("http://localhost/git/?apiKey=synth-git-key-a"),
    );
    expect(validRespA.status).not.toBe(401);

    // Profile A's key MUST NOT authenticate to Profile B's /git/ proxy
    const crossRespB = await appB.handle(
      new Request("http://localhost/git/?apiKey=synth-git-key-a"),
    );
    expect(crossRespB.status).toBe(401);
  });
});
