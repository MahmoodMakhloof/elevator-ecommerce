import type { Metadata } from "next";
import SharedDesignClient from "./SharedDesignClient";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: "تصميم كابينة مُشارَك — استوديو مونترا",
    // A private link someone chose to pass on: never indexed, never followed.
    robots: { index: false, follow: false },
  };
}

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <SharedDesignClient token={token} />;
}
