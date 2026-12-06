import { Location } from "../generated/prisma/enums.js";
import { prisma } from "../src/lib/prisma.js";

/** 2026 fee schedule for a 10-week term. Prices are in dollars per term. */
const feeSchedule = [
  ...[1, 2].flatMap((grade) => [
    { grade, subject_name: "Maths", price_per_term: 200 },
    { grade, subject_name: "English", price_per_term: 200 },
  ]),
  ...[3, 4, 5].flatMap((grade) => [
    { grade, subject_name: "Maths", price_per_term: 300 },
    { grade, subject_name: "English", price_per_term: 300 },
  ]),
  ...[6, 7, 8, 9, 10].flatMap((grade) => [
    { grade, subject_name: "Maths", price_per_term: 350 },
    { grade, subject_name: "English", price_per_term: 350 },
    { grade, subject_name: "Science", price_per_term: 400 },
  ]),
  { grade: 11, subject_name: "Maths", price_per_term: 400 },
  { grade: 11, subject_name: "English", price_per_term: 400 },
  { grade: 12, subject_name: "Maths", price_per_term: 450 },
  { grade: 12, subject_name: "English", price_per_term: 450 },
  { grade: 11, subject_name: "Biology", price_per_term: 550 },
  { grade: 12, subject_name: "Biology", price_per_term: 550 },
  { grade: 4, subject_name: "OC", price_per_term: 600 },
  { grade: 5, subject_name: "Selective", price_per_term: 800 },
  { grade: 6, subject_name: "Selective", price_per_term: 800 },
] as const;

// The fee schedule does not distinguish campuses, so create each offering for
// every configured location. The compound-key upsert makes reruns safe and
// updates an existing price to the 2026 fee.
const locations = Object.values(Location);

async function main() {
  let count = 0;

  for (const location of locations) {
    for (const offering of feeSchedule) {
      await prisma.subjectOffering.upsert({
        where: {
          subject_name_grade_location: {
            subject_name: offering.subject_name,
            grade: offering.grade,
            location,
          },
        },
        update: { price_per_term: offering.price_per_term },
        create: { ...offering, location },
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
