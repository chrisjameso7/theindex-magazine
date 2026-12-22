// Local preview only. Live data comes from Wikidata and Wikipedia page views.
import { slugify } from "../../src/people/core";
import type { Person } from "../../src/people/sources";

const actors = ["Zendaya", "Timothée Chalamet", "Sydney Sweeney", "Pedro Pascal", "Margot Robbie", "Austin Butler", "Jenna Ortega", "Glen Powell", "Florence Pugh", "Jacob Elordi", "Anya Taylor-Joy", "Paul Mescal", "Ayo Edebiri", "Jeremy Allen White", "Cillian Murphy", "Emma Stone"];
const music = ["Taylor Swift", "Sabrina Carpenter", "Chappell Roan", "Bad Bunny", "Billie Eilish", "Kendrick Lamar", "SZA", "Doechii", "Olivia Rodrigo", "Tyla", "Benson Boone", "Gracie Abrams", "Tems", "Rosé", "Charli XCX", "Alex Warren"];

export const fixturePeople: Person[] = [
  ...actors.map((name, i) => ({ qid: "QA" + i, kind: "actors" as const, name, slug: slugify(name), title: name, links: 100 - i })),
  ...music.map((name, i) => ({ qid: "QM" + i, kind: "music" as const, name, slug: slugify(name), title: name, links: 100 - i })),
];

// ---- Local preview data for the title charts (made-up numbers) ----
import type { Game } from "../../src/people/sources";
import type { TmdbTitle } from "../../src/charts/tmdb";
import type { Book } from "../../src/charts/openlibrary";

const games = ["Grand Theft Auto VI", "Ghost of Yōtei", "Hollow Knight: Silksong", "Death Stranding 2", "Clair Obscur: Expedition 33", "Elden Ring Nightreign", "Mario Kart World", "Split Fiction", "Monster Hunter Wilds", "Kingdom Come: Deliverance II", "Battlefield 6", "Minecraft"];
export const fixtureGames: Game[] = games.map((name, i) => ({ qid: "QG" + i, name, slug: slugify(name), title: name, links: 80 - i, year: i === 11 ? 2011 : 2025, subtitle: i === 11 ? "2011 · By Mojang Studios" : "2025", trailer: i % 2 ? null : "aqz-KE-bpKQ" }));

const films = [["Avengers: Doomsday", 2026, "Anthony Russo and Joe Russo"], ["Dune: Part Three", 2026, "Denis Villeneuve"], ["Shrek 5", 2026, "Walt Dohrn"], ["The Debut", 2026, "Jesse Eisenberg"], ["Bad Day", 2026, "Jake Szymanski"], ["Home Alone", 1990, "Chris Columbus"], ["Wicked: For Good", 2025, "Jon M. Chu"], ["Zootopia 2", 2025, "Jared Bush"], ["Avatar: Fire and Ash", 2025, "James Cameron"], ["Marty Supreme", 2025, "Josh Safdie"]] as const;
const shows = [["Pride and Prejudice", 2026, "Dolly Alderton"], ["Stranger Things", 2016, "The Duffer Brothers"], ["The White Lotus", 2021, "Mike White"], ["Wednesday", 2022, "Alfred Gough"], ["The Last of Us", 2023, "Craig Mazin"], ["Severance", 2022, "Dan Erickson"], ["Squid Game", 2021, "Hwang Dong-hyuk"], ["The Bear", 2022, "Christopher Storer"], ["Andor", 2022, "Tony Gilroy"], ["Slow Horses", 2022, "Will Smith"]] as const;
// Local-only placeholder art (gradients), so layouts can be checked offline.
const art = (hue: number, w: number, h: number, label: string) =>
  "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue},70%,45%)"/><stop offset="1" stop-color="hsl(${(hue + 60) % 360},60%,12%)"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><text x="50%" y="55%" font-family="Georgia" font-size="${Math.round(w / 9)}" fill="rgba(255,255,255,.55)" text-anchor="middle">${label.replace(/&/g, "and")}</text></svg>`);
export function fixtureTitles(kind: "films" | "tv"): TmdbTitle[] {
  const list = kind === "films" ? films : shows;
  return list.map(([name, year, by], i) => ({
    key: i % 3 === 2 ? `tmdb-${kind === "films" ? "m" : "t"}${1000 + i}` : `Q${kind === "films" ? 9100 : 9200}${i}`,
    kind, tmdbId: 1000 + i, wikidata: i % 3 === 2 ? null : `Q${kind === "films" ? 9100 : 9200}${i}`, name, slug: slugify(`${name} ${year}`), year, date: `${year}-06-01`,
    subtitle: `${year} · ${kind === "films" ? "Directed" : "Created"} by ${by}`, overview: `A made-up summary for ${name}, used only for local testing of The Index.`,
    poster: art(i * 37, 342, 513, name.split(":")[0]), popularity: 400 - i * 30,
    media: { backdrop: art(i * 37 + 20, 1280, 720, name), trailer: i % 4 === 3 ? null : "aqz-KE-bpKQ", genres: ["Drama", "Adventure"], runtime: kind === "films" ? 118 + i : 52, seasons: kind === "tv" ? 1 + (i % 4) : null },
  }));
}

const books = [["Atomic Habits", "James Clear", 2016], ["The Hunger Games", "Suzanne Collins", 2008], ["Rich Dad, Poor Dad", "Robert T. Kiyosaki", 1997], ["Onyx Storm", "Rebecca Yarros", 2025], ["Fourth Wing", "Rebecca Yarros", 2023], ["The Let Them Theory", "Mel Robbins", 2024], ["It Ends with Us", "Colleen Hoover", 2016], ["Project Hail Mary", "Andy Weir", 2021], ["The Housemaid", "Freida McFadden", 2022], ["Dune", "Frank Herbert", 1965], ["1984", "George Orwell", 1949], ["Sunrise on the Reaping", "Suzanne Collins", 2025]] as const;
export const fixtureBooks: Book[] = books.map(([name, author, year], i) => ({
  key: `ol-OL${100 + i}W`, olKey: `OL${100 + i}W`, name, slug: slugify(`${name} ${author}`), year, subtitle: `By ${author} · First published ${year}`, cover: null, points: 100 - i,
}));
