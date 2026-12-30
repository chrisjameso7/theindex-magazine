export const editorialNavigation = [
  { label: "Films", href: "/charts/films", slug: "films" },
  { label: "TV", href: "/charts/tv", slug: "tv" },
  { label: "Books", href: "/charts/books", slug: "books" },
  { label: "Games", href: "/charts/games", slug: "games" },
  { label: "Actors", href: "/charts/actors", slug: "actors" },
  { label: "Music", href: "/charts/music", slug: "music" },
  { label: "The Grid", href: "/grid", slug: "grid" },
] as const;
export const verdicts = {
  obsessed: { label: "Obsessed", tone: "highlight" },
  "on-repeat": { label: "On repeat", tone: "outline" },
  fine: { label: "It’s fine", tone: "dashed" },
  skip: { label: "Skip", tone: "ink" },
} as const;
export type VerdictKey = keyof typeof verdicts;
