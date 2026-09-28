import { beforeEach, describe, expect, it } from "vitest";
import { useStudioUiStore as ui } from "./studioUi.store";

beforeEach(() => {
  ui.setState({ mode: "simple", tool: "references", view: "3d", onboarded: false, startDismissed: false, placingDoor: false });
});

describe("studio UI store", () => {
  it("starts in simple mode on references, 3D, not onboarded", () => {
    expect(ui.getState()).toMatchObject({ mode: "simple", tool: "references", view: "3d", onboarded: false });
  });

  it("switching to simple leaves split view and the engineering tool", () => {
    ui.getState().setMode("pro");
    ui.getState().setView("split");
    ui.getState().setTool("engineering");
    ui.getState().setMode("simple");
    expect(ui.getState()).toMatchObject({ mode: "simple", view: "3d", tool: "references" });
  });

  it("switching to simple keeps other views and tools", () => {
    ui.getState().setMode("pro");
    ui.getState().setView("plan");
    ui.getState().setTool("doors");
    ui.getState().setMode("simple");
    expect(ui.getState()).toMatchObject({ view: "plan", tool: "doors" });
  });

  it("persists only mode and onboarded under montra-studio-ui", () => {
    const opts = ui.persist.getOptions();
    expect(opts.name).toBe("montra-studio-ui");
    ui.getState().setOnboarded(true);
    expect(opts.partialize!(ui.getState())).toEqual({ mode: "simple", onboarded: true });
  });

  it("dismissing the start screen for a visit is never persisted and leaves onboarded alone", () => {
    ui.getState().setStartDismissed(true);
    expect(ui.getState()).toMatchObject({ startDismissed: true, onboarded: false });
    expect(ui.persist.getOptions().partialize!(ui.getState())).toEqual({ mode: "simple", onboarded: false });
  });

  it("placing a door is never persisted and ends when another tool opens", () => {
    ui.getState().setTool("doors");
    ui.getState().setPlacingDoor(true);
    expect(ui.persist.getOptions().partialize!(ui.getState())).not.toHaveProperty("placingDoor");
    ui.getState().setTool("walls");
    expect(ui.getState().placingDoor).toBe(false);
  });

  it("switching mode cancels a pending door placement", () => {
    ui.getState().setMode("pro");
    ui.getState().setTool("doors");
    ui.getState().setPlacingDoor(true);
    ui.getState().setMode("simple");
    expect(ui.getState().placingDoor).toBe(false);
    ui.getState().setPlacingDoor(true);
    ui.getState().setMode("pro");
    expect(ui.getState().placingDoor).toBe(false);
  });
});
