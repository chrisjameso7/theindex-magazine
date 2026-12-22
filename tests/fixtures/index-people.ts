// Local preview only. Live data comes from Wikidata and Wikipedia page views.
import { slugify } from "../../src/people/core";
import type { Person } from "../../src/people/sources";

const actors = ["Zendaya", "Timothée Chalamet", "Sydney Sweeney", "Pedro Pascal", "Margot Robbie", "Austin Butler", "Jenna Ortega", "Glen Powell", "Florence Pugh", "Jacob Elordi", "Anya Taylor-Joy", "Paul Mescal", "Ayo Edebiri", "Jeremy Allen White", "Cillian Murphy", "Emma Stone"];
const music = ["Taylor Swift", "Sabrina Carpenter", "Chappell Roan", "Bad Bunny", "Billie Eilish", "Kendrick Lamar", "SZA", "Doechii", "Olivia Rodrigo", "Tyla", "Benson Boone", "Gracie Abrams", "Tems", "Rosé", "Charli XCX", "Alex Warren"];

export const fixturePeople: Person[] = [
  ...actors.map((name, i) => ({ qid: "QA" + i, kind: "actors" as const, name, slug: slugify(name), title: name, links: 100 - i })),
  ...music.map((name, i) => ({ qid: "QM" + i, kind: "music" as const, name, slug: slugify(name), title: name, links: 100 - i })),
];
