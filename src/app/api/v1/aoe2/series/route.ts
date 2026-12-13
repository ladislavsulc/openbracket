import { getArchive } from "@/lib/aoe2/results.server";

export const dynamic = "force-static";

export async function GET() {
  const { archive } = await getArchive();
  return Response.json(
    {
      source: "https://aoe-elo.com/about",
      columns: [
        "date",
        "round",
        "bestOf",
        "a",
        "b",
        "scoreA",
        "scoreB",
        "winner",
        "ratingA",
        "ratingB",
        "changeA",
        "changeB",
        "decision",
      ],
      ...archive,
    },
    {
      headers: {
        "Cache-Control": "public, max-age=900, stale-while-revalidate=3600",
        "Access-Control-Allow-Origin": "*",
      },
    },
  );
}
