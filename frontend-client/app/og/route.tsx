import { ImageResponse } from "next/og";

/**
 * The site's default Open Graph / Twitter image (1200×630), drawn with
 * next/og and prerendered at build time. It shows the hero's idea: one request,
 * three sealed offers, and the best one open.
 *
 * Latin text only: the image renderer (satori) does not shape Arabic, and
 * unshaped Arabic letters look broken. The Arabic title and description travel
 * in og:title and og:description beside the image.
 */
export const dynamic = "force-static";

const W = 1200;
const H = 630;
const INK = "#0B1B3A";
const INK2 = "#17305A";
const ACTION = "#0A6FD8";
const SOFT = "#E7F0FB";
const SIGNAL = "#F5A524";
const MUTED = "#AFC0D8";

function Offer({ price, best }: { price: string; best?: boolean }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        width: 420,
        height: 84,
        padding: "0 24px",
        borderRadius: 16,
        background: "#FFFFFF",
        border: best ? `4px solid ${SIGNAL}` : "4px solid #FFFFFF",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
        <div style={{ display: "flex", width: 64, height: 40, borderRadius: 8, background: SOFT, border: `2px solid ${INK}` }} />
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ display: "flex", width: 120, height: 12, borderRadius: 6, background: INK }} />
          <div style={{ display: "flex", width: 72, height: 10, borderRadius: 5, background: ACTION }} />
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 8, color: INK }}>
        <span style={{ fontSize: 34, fontWeight: 700 }}>{price}</span>
        <span style={{ fontSize: 18, color: "#46546B" }}>EGP</span>
      </div>
    </div>
  );
}

export function GET() {
  return new ImageResponse(
    (
      <div style={{ display: "flex", width: W, height: H, background: INK, padding: 72, justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 24, width: 560 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <div style={{ display: "flex", width: 56, height: 56, borderRadius: 14, background: ACTION, alignItems: "center", justifyContent: "center", color: "#FFFFFF", fontSize: 34, fontWeight: 700 }}>
              M
            </div>
            <span style={{ fontSize: 40, fontWeight: 700, color: "#FFFFFF", letterSpacing: 6 }}>MONTRA</span>
          </div>
          <span style={{ fontSize: 56, fontWeight: 700, color: "#FFFFFF", lineHeight: 1.15 }}>Elevator parts at the best price</span>
          <span style={{ fontSize: 28, color: MUTED, lineHeight: 1.4 }}>Free quotes from verified traders across the Arab world</span>
          <span style={{ fontSize: 26, color: SIGNAL, fontWeight: 700 }}>montralift.com</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 16, padding: 32, borderRadius: 24, background: INK2 }}>
          <Offer price="4,150" />
          <Offer price="3,980" best />
          <Offer price="4,420" />
        </div>
      </div>
    ),
    { width: W, height: H },
  );
}
