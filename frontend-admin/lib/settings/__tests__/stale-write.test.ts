import { test } from "node:test";
import assert from "node:assert/strict";
import {
  STALE_SETTINGS_FALLBACK,
  isStaleSettingsError,
  settingsSaveErrorMessage,
} from "../stale-write";

const stale = {
  response: { status: 409, data: { code: "SETTINGS_STALE", message: "Reload / أعد التحميل" } },
};

test("recognises the stale-write 409 only", () => {
  assert.equal(isStaleSettingsError(stale), true);
  assert.equal(isStaleSettingsError({ response: { status: 409, data: { code: "OTHER" } } }), false);
  assert.equal(isStaleSettingsError({ response: { status: 400, data: {} } }), false);
  assert.equal(isStaleSettingsError(null), false);
});

test("shows the server message, else the stale fallback, else the caller's fallback", () => {
  assert.equal(settingsSaveErrorMessage(stale, "x"), "Reload / أعد التحميل");
  assert.equal(
    settingsSaveErrorMessage({ response: { status: 400, data: { message: ["a", "b"] } } }, "x"),
    "a — b",
  );
  assert.equal(
    settingsSaveErrorMessage({ response: { status: 409, data: { code: "SETTINGS_STALE" } } }, "x"),
    STALE_SETTINGS_FALLBACK,
  );
  assert.equal(settingsSaveErrorMessage(new Error("net"), "تعذّر الحفظ"), "تعذّر الحفظ");
});
