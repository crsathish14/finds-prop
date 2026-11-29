/**
 * The zones of a city (owner, 29 Nov 2026; ADR-224): a name customers use for a part of the city ("South Chennai",
 * "OMR") and the listed areas (localities) inside it. The AI chat searches every area of a zone when a customer names
 * one. An area may sit in more than one zone. A city with no zones here works as before: the assistant asks for an
 * area.
 *
 * This list lives in code for Chennai only. When more cities come, it moves to a table the admin edits; the chat reads
 * zones only through `getZones()` (`src/features/ai-chat/zones.ts`), so nothing else changes then.
 *
 * The areas of each zone were approved by the owner on 29 Nov 2026.
 */

export interface ZoneDefinition {
  /** The city key, as `city_key()` writes it: lower case, letters and digits only. */
  readonly city: string;
  /** The zone's name as the assistant says it. */
  readonly name: string;
  /**
   * Other names customers use for it. "Chennai South" and the name in another order are matched without being listed
   * (the city's name is dropped before the match).
   */
  readonly aliases: readonly string[];
  /** The listed areas inside the zone, spelled as listings spell them. */
  readonly areas: readonly string[];
}

export const CITY_ZONES: readonly ZoneDefinition[] = [
  {
    city: "chennai",
    name: "South Chennai",
    aliases: ["South", "தென் சென்னை"],
    areas: [
      "Adyar",
      "Besant Nagar",
      "Thiruvanmiyur",
      "Guindy",
      "Saidapet",
      "Velachery",
      "Madipakkam",
      "Nanganallur",
      "Medavakkam",
      "Pallikaranai",
      "Perungudi",
      "Thoraipakkam",
      "Sholinganallur",
      "Navalur",
      "Kelambakkam",
      "Chromepet",
      "Pallavaram",
      "Pammal",
      "Tambaram",
      "Selaiyur",
    ],
  },
  {
    city: "chennai",
    name: "OMR",
    aliases: ["Old Mahabalipuram Road", "Rajiv Gandhi Salai", "IT Corridor"],
    areas: [
      "Perungudi",
      "Thoraipakkam",
      "Karapakkam",
      "Sholinganallur",
      "Navalur",
      "Siruseri",
      "Padur",
      "Kelambakkam",
    ],
  },
  {
    city: "chennai",
    name: "ECR",
    aliases: ["East Coast Road"],
    areas: ["Thiruvanmiyur", "Palavakkam", "Neelankarai", "Injambakkam", "Uthandi", "Muttukadu"],
  },
  {
    city: "chennai",
    name: "Central Chennai",
    aliases: ["Central", "மத்திய சென்னை"],
    areas: [
      "T Nagar",
      "Mylapore",
      "Nungambakkam",
      "Alwarpet",
      "Teynampet",
      "Royapettah",
      "Gopalapuram",
      "Egmore",
      "Kilpauk",
      "Chetpet",
    ],
  },
  {
    city: "chennai",
    name: "West Chennai",
    aliases: ["West", "மேற்கு சென்னை"],
    areas: [
      "Anna Nagar",
      "Ashok Nagar",
      "KK Nagar",
      "Vadapalani",
      "Kodambakkam",
      "Virugambakkam",
      "Valasaravakkam",
      "Ramapuram",
      "Porur",
      "Mogappair",
      "Koyambedu",
      "Maduravoyal",
      "Iyyappanthangal",
      "Ambattur",
      "Avadi",
      "Poonamallee",
    ],
  },
  {
    city: "chennai",
    name: "North Chennai",
    aliases: ["North", "வட சென்னை"],
    areas: [
      "Perambur",
      "Kolathur",
      "Madhavaram",
      "Kodungaiyur",
      "Vyasarpadi",
      "Tondiarpet",
      "Royapuram",
      "Washermanpet",
      "Thiruvottiyur",
      "Ennore",
      "Red Hills",
    ],
  },
];
