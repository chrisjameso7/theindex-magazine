import type { CollectionConfig } from "payload";
import { editorOnly, adminOnly, isEditor } from "../access";

/**
 * Call It: a game where players pick who's about to blow up, scored on real
 * growth. Artists and snapshots are public data; players, sign-in links and
 * picks are private and only reached through the site's own routes.
 */

export const callItScenes = [
  { label: "Pop", value: "pop" },
  { label: "R&B and rap", value: "rnb" },
  { label: "Country", value: "country" },
  { label: "Alternative", value: "alternative" },
  { label: "Latin", value: "latin" },
  { label: "K-pop", value: "kpop" },
  { label: "Africa", value: "afrobeats" },
];

export const Artists: CollectionConfig = {
  slug: "artists",
  labels: { singular: "Artist", plural: "Artists" },
  admin: {
    useAsTitle: "name",
    group: "Call It",
    defaultColumns: ["name", "scene", "status", "youtubeChannelId", "wikipediaTitle", "lastfmName"],
    description:
      "The board players pick from. Only active artists are tracked and shown. Player suggestions arrive as Suggested.",
  },
  defaultSort: "name",
  access: {
    read: ({ req }) => (isEditor(req.user) ? true : { status: { equals: "active" } }),
    create: editorOnly,
    update: editorOnly,
    delete: adminOnly,
  },
  fields: [
    { name: "name", type: "text", required: true },
    { name: "slug", type: "text", required: true, unique: true, index: true },
    { name: "scene", type: "select", required: true, options: callItScenes, index: true },
    {
      name: "status",
      type: "select",
      required: true,
      defaultValue: "suggested",
      index: true,
      options: [
        { label: "Active", value: "active" },
        { label: "Suggested", value: "suggested" },
        { label: "Retired", value: "retired" },
      ],
      admin: { position: "sidebar" },
    },
    {
      name: "youtubeChannelId",
      type: "text",
      admin: { description: "The channel @handle (e.g. @adela) or its ID starting UC…." },
      validate: (v: unknown) =>
        !v || /^UC[\w-]{22}$|^@[\w.-]{3,30}$/.test(String(v).trim()) || "Use the @handle or a channel ID starting UC.",
    },
    {
      name: "wikipediaTitle",
      type: "text",
      admin: { description: "The English Wikipedia article title, e.g. Alyssa_Grace_(singer). Leave empty if none." },
    },
    { name: "lastfmName", type: "text", admin: { description: "The artist name exactly as on Last.fm." } },
    { name: "photo", type: "upload", relationTo: "media" },
    { name: "suggestedBy", type: "relationship", relationTo: "players", admin: { position: "sidebar" } },
  ],
};

export const ArtistSnapshots: CollectionConfig = {
  slug: "artist-snapshots",
  labels: { singular: "Snapshot", plural: "Snapshots" },
  admin: {
    useAsTitle: "takenOn",
    group: "Call It",
    defaultColumns: ["artist", "takenOn", "ytViews", "ytSubs", "wikiViews7d", "lastfmListeners"],
    description: "One row per artist per day, written by the daily data job.",
  },
  defaultSort: "-takenOn",
  access: { read: () => true, create: editorOnly, update: editorOnly, delete: adminOnly },
  indexes: [{ fields: ["artist", "takenOn"], unique: true }],
  fields: [
    { name: "artist", type: "relationship", relationTo: "artists", required: true, index: true },
    { name: "takenOn", type: "date", required: true, index: true, admin: { date: { pickerAppearance: "dayOnly" } } },
    { name: "ytViews", type: "number" },
    { name: "ytSubs", type: "number" },
    { name: "wikiViews7d", type: "number" },
    { name: "lastfmListeners", type: "number" },
  ],
};

export const Players: CollectionConfig = {
  slug: "players",
  labels: { singular: "Player", plural: "Players" },
  admin: { useAsTitle: "handle", group: "Call It", defaultColumns: ["handle", "email", "createdAt"] },
  access: { read: editorOnly, create: () => false, update: adminOnly, delete: adminOnly },
  fields: [
    { name: "email", type: "email", required: true, unique: true, index: true },
    { name: "handle", type: "text", required: true, unique: true, index: true },
  ],
};

export const PlayerLogins: CollectionConfig = {
  slug: "player-logins",
  labels: { singular: "Sign-in link", plural: "Sign-in links" },
  admin: { hidden: true },
  access: { read: () => false, create: () => false, update: () => false, delete: adminOnly },
  fields: [
    { name: "email", type: "email", required: true, index: true },
    { name: "tokenHash", type: "text", required: true, unique: true, index: true },
    { name: "expiresAt", type: "date", required: true },
    { name: "usedAt", type: "date" },
  ],
};

export const Picks: CollectionConfig = {
  slug: "picks",
  labels: { singular: "Pick", plural: "Picks" },
  admin: { group: "Call It", defaultColumns: ["player", "week", "points"] },
  access: { read: editorOnly, create: () => false, update: adminOnly, delete: adminOnly },
  indexes: [{ fields: ["player", "week"], unique: true }],
  fields: [
    { name: "player", type: "relationship", relationTo: "players", required: true, index: true },
    {
      name: "week",
      type: "date",
      required: true,
      index: true,
      admin: { description: "The Thursday the picks lock.", date: { pickerAppearance: "dayOnly" } },
    },
    {
      name: "choices",
      type: "array",
      minRows: 1,
      maxRows: 5,
      fields: [
        { name: "artist", type: "relationship", relationTo: "artists", required: true },
        { name: "sizePercentile", type: "number", admin: { description: "How big the artist was when picked (0–100)." } },
        { name: "bonus", type: "number", admin: { description: "Early bonus fixed at pick time." } },
        { name: "points", type: "number" },
      ],
    },
    { name: "points", type: "number", defaultValue: 0, index: true },
  ],
};

export const callItCollections = [Artists, ArtistSnapshots, Players, PlayerLogins, Picks];
