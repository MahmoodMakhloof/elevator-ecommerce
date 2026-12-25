import { ElevatorPriceTable } from "@/components/calculator/ElevatorPriceTable";

/**
 * Live blocks inside seeded articles. An article's text lives in the database
 * and never carries a typed price; where the reader came for a price, the
 * page prints it from the rate card instead.
 */
const EXTRAS: Record<string, () => React.ReactNode> = {
  "اسعار-الاسانسيرات-في-مصر": () => <ElevatorPriceTable />,
  "تكلفة-تركيب-الاسانسير": () => <ElevatorPriceTable floors={[3, 4, 5, 6, 7, 8, 10]} />,
};

export function articleExtra(slug: string): React.ReactNode {
  return EXTRAS[slug]?.() ?? null;
}
