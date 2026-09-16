/** Image-only, repeatable seed. Does not create options, change prices or overwrite uploads. */
import { PrismaClient } from "@prisma/client";

export const MATERIAL_IMAGES: Record<string, string> = {
  "WALL_MATERIAL:WOOD_VENEER_HPL": "walnut",
  "CEILING_DESIGN:WOODEN_SLAT": "walnut",
  "HANDRAIL:WOODEN": "walnut",
  "WALL_MATERIAL:STAINLESS_304_BRUSHED": "steel",
  "DOOR_STYLE:CENTRE_OPENING_STAINLESS": "steel",
  "HANDRAIL:ROUND_STAINLESS": "steel",
  "HANDRAIL:FLAT_STAINLESS": "steel",
  "FLOOR_MARBLE:CARRARA_MARBLE": "marble",
  "FLOOR_MARBLE:GRANITE": "granite",
};

export async function seedCabinMaterialImages(
  prisma: PrismaClient,
  assetOrigin: string,
) {
  const origin = new URL(assetOrigin);
  if (!["https:", "http:"].includes(origin.protocol))
    throw new Error("Use an HTTP(S) client asset origin");
  let updated = 0;
  for (const [key, filename] of Object.entries(MATERIAL_IMAGES)) {
    const [groupCode, code] = key.split(":");
    const image = new URL(`/materials/cabin/${filename}.webp`, origin).href;
    const result = await prisma.cabinOption.updateMany({
      where: {
        code,
        group: { code: groupCode },
        OR: [{ image: null }, { image: "" }],
      },
      data: { image },
    });
    updated += result.count;
  }
  return updated;
}

if (require.main === module) {
  const origin = process.env.CABIN_ASSET_ORIGIN;
  if (!origin)
    throw new Error(
      "Set CABIN_ASSET_ORIGIN to the deployed client URL (or http://localhost:3004 for local development)",
    );
  const prisma = new PrismaClient();
  seedCabinMaterialImages(prisma, origin)
    .then((count) =>
      console.log(
        `Seeded ${count} cabin material images. Existing images and prices preserved.`,
      ),
    )
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
