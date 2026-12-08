import { ensureDbReady } from "./index";
import { listOrganizers, listTournaments } from "./repository";

async function main() {
  await ensureDbReady();
  const [tournaments, organizers] = await Promise.all([
    listTournaments(),
    listOrganizers(),
  ]);
  console.log(
    `Seeded OpenBracket database: ${tournaments.length} tournaments, ${organizers.length} organizers.`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
