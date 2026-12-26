export function getTutorFilterOptions(
  recordNames: (string | null | undefined)[],
  directory: { first_name: string; last_name: string }[],
) {
  return [...new Set([
    ...recordNames,
    ...directory.map(({ first_name, last_name }) => `${first_name} ${last_name}`.trim()),
  ].filter((name): name is string => Boolean(name)))].sort((a, b) => a.localeCompare(b));
}
