import { describe, expect, it } from "vitest";
import type { User } from "@/lib/types";
import { initialOf, realName, withRealName } from "./name";

describe("the person's own name", () => {
  it("keeps a real name", () => {
    expect(realName(" كريم فؤاد ")).toBe("كريم فؤاد");
  });

  it("the name an account is opened with, a bare number and one letter are no name", () => {
    for (const n of ["عميل مونترا", "Montra customer", "+20 101 111 0011", "م", "", null, undefined]) expect(realName(n)).toBe("");
  });

  it("the stored account carries it, and nobody stays nobody", () => {
    expect(withRealName({ id: "1", name: "عميل مونترا", phone: "+201011110011" } as User)).toMatchObject({ id: "1", name: "", phone: "+201011110011" });
    expect(withRealName(null)).toBeNull();
  });
});

describe("the letter in place of a photo", () => {
  it("is the first one, without the article", () => {
    expect(initialOf("كريم فؤاد")).toBe("ك");
    expect(initialOf("الأفق للمصاعد")).toBe("أ");
    expect(initialOf("ahmed elevators")).toBe("A");
  });

  it("a waw brings the letter after it, or it reads as a 9", () => {
    expect(initialOf("وليد رشاد")).toBe("ول");
    expect(initialOf("الوفاء للمصاعد")).toBe("وف");
  });
});
