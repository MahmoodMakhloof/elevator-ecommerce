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

  it("persists only the mode, the tour flag and the edit-point choices under montra-studio-ui", () => {
    const opts = ui.persist.getOptions();
    expect(opts.name).toBe("montra-studio-ui");
    ui.getState().setOnboarded(true);
    expect(opts.partialize!(ui.getState())).toEqual({ mode: "simple", onboarded: true, dots: true, quickSeen: false });
  });

  it("dismissing the start screen for a visit is never persisted and leaves onboarded alone", () => {
    ui.getState().setStartDismissed(true);
    expect(ui.getState()).toMatchObject({ startDismissed: true, onboarded: false });
    expect(ui.persist.getOptions().partialize!(ui.getState())).toEqual({ mode: "simple", onboarded: false, dots: true, quickSeen: false });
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

  it("selects a wall for the Walls panel, never persisted", () => {
    ui.getState().setSelectedWall("BACK");
    expect(ui.getState().selectedWall).toBe("BACK");
    const opts = ui.persist.getOptions();
    expect(opts.partialize!(ui.getState())).not.toHaveProperty("selectedWall");
  });

  it("focusOn opens the tool and re-triggers the same target each time", () => {
    ui.getState().focusOn("layout", "MIRROR");
    const first = ui.getState().focus;
    expect(ui.getState().tool).toBe("layout");
    expect(first?.target).toBe("MIRROR");
    ui.getState().focusOn("layout", "MIRROR");
    expect(ui.getState().focus?.nonce).not.toBe(first?.nonce);
    ui.getState().focusOn("ceiling");
    expect(ui.getState()).toMatchObject({ tool: "ceiling", focus: null });
  });

  it("opens a tapped part's quick editor with its panel behind it; asking for a panel closes it", () => {
    const asks = ui.getState().panelAsks;
    ui.getState().openQuick("WALL:LEFT", { at: { x: 5, y: 6 } });
    expect(ui.getState()).toMatchObject({ quick: { key: "WALL:LEFT", index: 0, x: 5, y: 6 }, tool: "walls", selectedWall: "LEFT", quickSeen: true, panelAsks: asks });
    ui.getState().openQuick("MIRROR", { index: 1 });
    expect(ui.getState()).toMatchObject({ quick: { key: "MIRROR", index: 1, x: null }, tool: "layout", selectedWall: null, focus: { target: "MIRROR" } });
    ui.getState().setTool("floor");
    expect(ui.getState()).toMatchObject({ quick: null, tool: "floor", panelAsks: asks + 1 });
  });
});
