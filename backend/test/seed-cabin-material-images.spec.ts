import { PrismaClient } from "@prisma/client";
import {
  MATERIAL_IMAGES,
  seedCabinMaterialImages,
} from "../prisma/seed-cabin-material-images";

describe("cabin material image seed", () => {
  it("fills only empty images and changes no commercial data", async () => {
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    const prisma = { cabinOption: { updateMany } } as unknown as PrismaClient;
    const count = await seedCabinMaterialImages(
      prisma,
      "https://client.example",
    );
    expect(count).toBe(Object.keys(MATERIAL_IMAGES).length);
    for (const [input] of updateMany.mock.calls) {
      expect(input.where.OR).toEqual([{ image: null }, { image: "" }]);
      expect(Object.keys(input.data)).toEqual(["image"]);
      expect(input.data.image).toMatch(
        /^https:\/\/client.example\/materials\/cabin\/[a-z]+\.webp$/,
      );
    }
  });
  it("rejects an invalid asset origin before writing", async () => {
    const updateMany = jest.fn();
    const prisma = { cabinOption: { updateMany } } as unknown as PrismaClient;
    await expect(
      seedCabinMaterialImages(prisma, "file:///tmp"),
    ).rejects.toThrow("HTTP(S)");
    expect(updateMany).not.toHaveBeenCalled();
  });
});
