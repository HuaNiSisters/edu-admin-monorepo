export const formatValuesRemoveUnderscores = (value: string) => {
    if (value === "cabramatta_and_canley_vale") return "Cabramatta & Canley Vale";
    return value
      .split("_")
      .map((word) =>
        word === "and" ? word : word.charAt(0).toUpperCase() + word.slice(1),
      )
      .join(" ");
};
