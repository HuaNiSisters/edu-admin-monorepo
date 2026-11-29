import { prisma } from "../src/lib/prisma.js";
import { generateTermsForYear } from "./generate-term-dates.js";

const years = process.argv.slice(2).map(Number);

if (!years.length || years.some((year) => !Number.isInteger(year) || year < 1900 || year > 9999)) {
  console.error("Usage: npm run terms:sync -- <year> [year ...]");
  process.exitCode = 1;
} else {
  try {
    for (const year of [...new Set(years)].sort((a, b) => a - b)) {
      for (const term of generateTermsForYear(year)) {
        const key = { year_name: { year, name: term.term } };
        const existing = await prisma.term.findUnique({
          where: key,
          select: { term_id: true, start_date: true, end_date: true },
        });
        const dates = { start_date: term.start, end_date: term.end };

        if (existing) {
          await prisma.term.update({ where: { term_id: existing.term_id }, data: dates });
          console.log(
            `Updated ${year} Term ${term.term}: ${term.start.toISOString().slice(0, 10)} to ${term.end.toISOString().slice(0, 10)}`,
          );
        } else {
          await prisma.term.create({ data: { year, name: term.term, ...dates } });
          console.log(
            `Added ${year} Term ${term.term}: ${term.start.toISOString().slice(0, 10)} to ${term.end.toISOString().slice(0, 10)}`,
          );
        }
      }
    }
  } catch (error) {
    console.error("Could not sync term dates:", error);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}
