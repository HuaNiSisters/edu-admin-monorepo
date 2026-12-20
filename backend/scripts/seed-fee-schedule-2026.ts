import { Location } from "../generated/prisma/enums.js";
import { prisma } from "../src/lib/prisma.js";
import { subjectFees2026 } from "./subject-fees-2026.js";

// The fee schedule does not distinguish campuses, so create each offering for
// every configured location. The compound-key upsert makes reruns safe and
// updates an existing price to the 2026 fee.
const locations = Object.values(Location);

async function main() {
  let count = 0;

  for (const location of locations) {
    for (const { grade, subject_name, price_per_term } of subjectFees2026) {
      await prisma.subjectOffering.upsert({
        where: {
          subject_name_grade_location: {
            subject_name,
            grade,
            location,
          },
        },
        update: { price_per_term },
        create: { subject_name, grade, price_per_term, location },
      });
      count += 1;
    }
  }

  console.log(`Seeded ${count} 2026 subject offerings across ${locations.length} locations.`);
}

main()
  .catch((error: unknown) => {
    console.error("Failed to seed the 2026 fee schedule:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
