import { test } from "node:test";
import assert from "node:assert/strict";
import { cabinFinishGroupAr } from "../cabin-finish-label";

const door = { groupCode: "DOOR_STYLE", groupName: "Door style", groupNameAr: "نمط الباب" };

test("cabinFinishGroupAr: the door group is the door frame finish on non-HOME cars", () => {
  for (const t of ["PASSENGER", "BED", "FREIGHT", undefined]) assert.equal(cabinFinishGroupAr(t, door), "تشطيب حلق الباب");
});

test("cabinFinishGroupAr: HOME and every other group keep the catalog name", () => {
  assert.equal(cabinFinishGroupAr("HOME", door), "نمط الباب");
  assert.equal(cabinFinishGroupAr("PASSENGER", { groupCode: "WALL_MATERIAL", groupName: "Walls" }), "Walls");
});
