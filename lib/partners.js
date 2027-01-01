// Who has a place in the VCT Kickoff that opens the season, by region: eight partner teams each, by GRID's id, or by name when GRID has no
// match of theirs yet. The other four go to qualifiers. GRID has most of those (lib/stats.js reads who won them), and `through` has the rest.
// After the Kickoff, the partners have to qualify like everyone else.
// From en.wikipedia.org/wiki/2027_Valorant_Champions_Tour, hotspawn.com/valorant/news/vct-2027-kickoff-draw-pacific-emea-americas and
// dotesports.com/valorant/guides/vct-2027-partner-teams, read on 1 January 2027.
// A year that isn't here goes by who played the last time.
export const VCT = {
  2027: {
    Americas: {
      partners: ["337", "96", "48457", "1611", "3412", "81", "97", "1079"], // 100 Thieves, G2, KRÜ, Leviatán, LOUD, MIBR, NRG, Sentinels
      through: { 53637: "the North America qualifier", 54531: "the Brazil qualifier" }, // Shopify Rebellion Black, 2GAME
    },
    EMEA: { partners: ["1014", "94", "4245", "43686", "3554", "173", "83", "90"] }, // BBL, Fnatic, FUT, Gentle Mates, Karmine Corp, Heretics, Liquid, Vitality
    Pacific: { partners: ["Crazy Raccoon", "3590", "GAM Esports", "404", "917", "3604", "335", "3415"] }, // FULL SENSE, Gen.G, Paper Rex, RRQ, T1, ZETA
    China: {
      partners: ["53321", "48626", "359", "53320", "53325", "53318", "Weibo Gaming", "54395"], // All Gamers, Bilibili, EDward, JD, Trace, TYLOO, Xi Lai
      through: { 53324: "the Threshold tournament", 53323: "the Threshold tournament" }, // Dragon Ranger, Nova
    },
  },
};
