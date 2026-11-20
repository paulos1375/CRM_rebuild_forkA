// Colour is used for status and nothing else (spec/05). Each meaning has one
// colour, and is always shown with text or an icon as well.
export const statusStyles = {
  overdue: "text-red-700",
  noNextAction: "text-amber-700",
  won: "border-green-300 bg-green-50 text-green-800",
  lost: "border-purple-300 bg-purple-50 text-purple-800",
} as const;
