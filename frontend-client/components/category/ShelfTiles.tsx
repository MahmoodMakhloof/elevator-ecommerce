import type { Category } from "@/lib/types";
import { SHELF_GRID } from "./shelf-grid";
import { ShelfTile } from "./ShelfTile";

/** The parts of one place of the lift, on that place's own page (Arabic, server-rendered). */
export function ShelfTiles({ shelves, title }: { shelves: Category[]; title: string }) {
  return (
    <section aria-label={title} className="mb-8">
      <ul className={SHELF_GRID}>
        {shelves.map((s) => (
          <li key={s.id}>
            <ShelfTile shelf={s} ar />
          </li>
        ))}
      </ul>
    </section>
  );
}
