// What teams have said about their players since the last matches, kept by hand: GRID only knows who played. A signing counts from its day until
// the player or the team plays again; from then on the line-ups tell (lib/stats.js). So nothing here has to be taken out when a season starts.
//
// By team: GRID's id (the number in /team/<id>), or the name of one GRID has no match of. Each line:
//   [day, kind, who or what, link, source or note]
// kind in, sub     joins, or joins as a substitute: "2794 keiko, 2513 brawk" (the number in /player/<id>, or only a name when GRID hasn't any)
//      out         leaves, or may
//      bench       isn't in the lineup any more, but hasn't left
//      stay        a new contract, or named for the new season
//      news        anything else the team or its people said, in our own words; "[312 skuba]" links to a player. The team's name comes before it
//                  in lists of more than one team
//      report      what others say and the team hasn't confirmed; shown as such, and it changes no lineup
// source: who says it, when that isn't plain from the link. note, for out and bench: how, as the end of "They are …": "on the bench"
// Everything here was read on 1 January 2027; vct.today helped to find the posts.
export const ANNOUNCED = {
  // ---------- Americas ----------

  // Sentinels
  1079: [
    ["2026-12-04", "news", "[312 skuba] had a trial with Sentinels before agreeing to stay with NRG, says Rob Moore of Sentinels", "https://x.com/RocketBullets/status/2128649798710382860"],
    ["2026-11-16", "in", "2794 keiko", "https://x.com/Sentinels/status/2122434769195782314"],
    ["2026-11-10", "out", "3320 cortezia", "https://x.com/Sentinels/status/2120245097015206032"],
    ["2026-11-10", "out", "10635 reduxx", "https://x.com/Sentinels/status/2120275179658162556"],
    ["2026-11-07", "sub", "94 Zellsis", "https://x.com/Sentinels/status/2119173511956861296"],
    ["2026-11-06", "in", "19844 canezerra", "https://x.com/Sentinels/status/2118811108446511416"],
    ["2026-11-04", "stay", "2512 johnqt", "https://x.com/Sentinels/status/2118092980875837549"],
    ["2026-11-03", "in", "2513 brawk", "https://x.com/Sentinels/status/2117723610593034481"],
    ["2026-11-02", "in", "10636 OXY", "https://x.com/Sentinels/status/2117363523470934036"],
    ["2026-10-31", "out", "2351 JonahP", "https://x.com/Sentinels/status/2116323107745173725"],
    ["2026-10-30", "out", "119476 Jerrwin", "https://x.com/Sentinels/status/2116266877160976541"],
  ],
  // NRG
  97: [
    ["2026-12-04", "in", "287 zekken", "https://x.com/NRGgg/status/2128966724590657907"],
    ["2026-12-01", "news", "Head coach bonkar stays for three more years", "https://x.com/NRGgg/status/2127839778284749069"],
    ["2026-11-23", "report", "[312 skuba] has agreed to stay, which completes the five for 2027. NRG hasn't announced the new contract yet", "https://www.sheepesports.com/kr/articles/nrg-completed-roster-for-vct-americas-2027/en", "Sheep Esports"],
    ["2026-11-18", "in", "2341 eeiu", "https://x.com/NRGgg/status/2123129111740612915"],
    ["2026-11-03", "out", "2513 brawk", "https://x.com/NRGgg/status/2117693444600508679"],
    ["2026-10-21", "out", "2794 keiko", "https://x.com/keikofps/status/2112989327030722767"],
  ],
  // 100 Thieves
  337: [["2026-11-30", "stay", "296 Asuna, 727 bang, 2361 Cryo, 124290 Vora, 31516 Timotino", "https://x.com/100T_VAL/status/2127523085935091929"]],
  // G2
  96: [
    ["2026-12-04", "in", "207 kiNgg, 14826 Sato, 19472 HYUNMIN", "https://x.com/G2VALORANT/status/2128912331912753462"],
    ["2026-12-04", "stay", "2353 trent, 1192 leaf", "https://x.com/G2VALORANT/status/2128912331912753462"],
    ["2026-10-27", "out", "2349 valyn", "https://x.com/G2VALORANT/status/2115156691138273719"],
  ],
  // LOUD
  3412: [
    ["2026-12-04", "in", "3320 cortezia, 2837 artzin, 42759 basic", "https://x.com/LOUDgg/status/2128972362343194904"],
    ["2026-12-04", "stay", "43258 tkzin, 13678 DaviH", "https://x.com/LOUDgg/status/2128972362343194904"],
  ],
  // MIBR
  81: [
    ["2026-12-18", "out", "10630 Verno", "https://x.com/MIBR/status/2134030949700472921"],
    ["2026-12-05", "report", "[30232 phc] is set to join, and there's no deal for [28 Less]", "https://thespike.gg/br/valorant/news/valorant-mibr-less-phc/9351", "The Spike Brazil"],
    ["2026-11-25", "report", "[74 Mazino] should stay, as the only one of the last five", "https://x.com/NextRoundBR/status/2125652911967687091", "Next Round"],
    ["2026-11-17", "out", "14 aspas", "https://x.com/MIBR/status/2122782524418015441"],
    ["2026-11-12", "report", "[42724 Kring] and [30210 turkish] are set to come up from the academy", "https://www.thespike.gg/br/valorant/news/valorant-mibr-kring-turkish/9210", "The Spike Brazil"],
    ["2026-11-08", "report", "[11333 dgzin] has agreed to join", "https://x.com/Sheep_VALORANT/status/2119545831623635421", "Sheep Esports"],
    ["2026-10-23", "bench", "14 aspas, 287 zekken, 10630 Verno, 74 Mazino, 2343 tex", "https://x.com/MIBR/status/2113646711612571941", "on the bench"],
  ],
  // KRÜ
  48457: [
    ["2026-12-19", "in", "2704 Darker, 3078 Shyy, 32931 benG, 124070 raised, 19254 David", "https://x.com/KRUesports/status/2134393998639013964"],
    ["2026-12-19", "bench", "28 Less", "https://x.com/KRUesports/status/2134393998639013964", "not in the new five"],
    ["2026-11-26", "news", "A statement on [28 Less] and what comes next", "https://x.com/KRUesports/status/2125974894122778801"],
    ["2026-11-04", "out", "58 Saadhak, 28813 Dante", "https://x.com/KRUesports/status/2118086380110880792"],
    ["2026-10-28", "out", "57 mwzera, 48 Heat", "https://x.com/KRUesports/status/2115485065098785133"],
  ],
  // Leviatán
  1611: [
    ["2026-12-01", "in", "32729 Erde, 32337 luk xo", "https://x.com/LeviatanGG/status/2127553286173843760"],
    ["2026-12-01", "stay", "111760 Neon, 32032 spikeziN, 30095 Blowz", "https://x.com/LeviatanGG/status/2127553286173843760"],
    ["2026-11-20", "out", "14826 Sato", "https://x.com/LeviatanGG/status/2123929135542100151"],
    ["2026-11-13", "out", "207 kiNgg", "https://x.com/LeviatanGG/status/2121042683074359442"],
  ],
  // Cloud9
  79: [
    ["2026-12-04", "news", "Stops playing Valorant: without a partner place in the VCT, the club says, it can't pay for a team", "https://dotesports.com/valorant/news/cloud9-valorant-disbands", "Dot Esports"],
    ["2026-12-04", "out", "41774 fireballops, 32249 glyph, 119046 alym, 306 Derrek, 31080 nightz", "https://dotesports.com/valorant/news/cloud9-valorant-disbands", "free to look for a team"],
    ["2026-11-07", "in", "32249 glyph, 119046 alym, 306 Derrek, 31080 nightz", "https://www.thespike.gg/valorant/news/cloud9-unveils-its-valorant-roster-for-the-vct-2027-season/9201", "The Spike"],
    ["2026-11-07", "out", "119279 Jackk, 10612 v1c", "https://www.thespike.gg/valorant/news/cloud9-unveils-its-valorant-roster-for-the-vct-2027-season/9201"],
  ],
  // FURIA
  99: [
    ["2026-10-30", "news", "Won't play in the VCT in 2027, and every player is free to look for a team", "https://www.thespike.gg/valorant/news/furia-leave-tier-1-valorant-after-missing-out-on-2027-partnership/9149", "The Spike"],
    ["2026-10-30", "out", "3078 Shyy, 2515 C0M, 2837 artziN, 42759 basic, 2510 koalanoob", "https://www.thespike.gg/valorant/news/furia-leave-tier-1-valorant-after-missing-out-on-2027-partnership/9149", "free to look for a team"],
  ],
  // Evil Geniuses
  281: [
    ["2026-10-20", "news", "Closes down on 2 November, and every player is free to look for a team", "https://x.com/EvilGeniuses/status/2112668963222302788"],
    ["2026-10-20", "out", "119319 Zerona, 121485 dgz, 12640 Paincakes, 32660 bao, 307 supamen", "https://x.com/EvilGeniuses/status/2112668963222302788", "free to look for a team"],
  ],
  // Team Solid
  55546: [["2026-11-19", "in", "57 mwzera, 1812 cauanzin", "https://x.com/TeamSolid_of/status/2123546035838456230"]],

  // ---------- EMEA ----------

  // Fnatic
  94: [
    ["2026-11-27", "in", "2637 Minny", "https://x.com/FNATIC/status/2126290181783187891"],
    ["2026-11-26", "in", "2349 valyn", "https://x.com/kuulvibes/status/2125938661715820811"],
    ["2026-11-25", "in", "1170 marteen", "https://x.com/FNATIC/status/2125632505479041390"],
    ["2026-11-06", "out", "6 Boaster", "https://x.com/FNATIC/status/2118788736964010338"],
    ["2026-11-05", "out", "2260 Alfajer", "https://x.com/FNATIC/status/2118357764804104372"],
  ],
  // Team Liquid
  83: [
    ["2026-12-16", "in", "165488 kachoww, 1688 Kicks", "https://x.com/LiquidValorant/status/2133155178459324671"],
    ["2026-12-16", "stay", "671 nAts, 1738 kamo, 124033 GSR", "https://x.com/LiquidValorant/status/2133155178459324671"],
  ],
  // Team Heretics
  173: [
    ["2026-12-17", "in", "167654 Jamelinho", "https://x.com/HereticsVal/status/2133623318892904807"],
    ["2026-12-17", "in", "13655 chloric", "https://x.com/HereticsVal/status/2133620351431221674"],
    ["2026-12-17", "in", "9276 hiro", "https://x.com/HereticsVal/status/2133627074866749445"],
    ["2026-12-17", "stay", "9253 benjyfishy, 2259 RieNs", "https://x.com/HereticsVal/status/2133561657993355481"],
    ["2026-10-21", "out", "9324 Wo0t", "https://x.com/HereticsVal/status/2112914304077017102"],
  ],
  // Karmine Corp
  3554: [
    ["2026-11-23", "news", "The line-up for 2027 is complete", "https://x.com/KarmineCorp/status/2124911430289760614"],
    ["2026-11-03", "report", "[645 SUYGETSU] stays for 2027", "https://www.sheepesports.com/en/articles/sources-suygetsu-extends-with-karmine-corp-ahead-of-2027-season/en", "Sheep Esports"],
    ["2026-10-28", "news", "[28788 LewN] is away for about a month, for military service", "https://x.com/LewNvlr/status/2115406878935040338"],
  ],
  // Gentle Mates
  43686: [
    ["2026-11-25", "in", "6 Boaster, 2261 Ruxic, 2260 Alfajer, 174923 kozzy, 105 MAGNUM", "https://x.com/gentlemates/status/2125711389578658120"],
    ["2026-11-25", "news", "[174923 kozzy] is still too young for the Kickoff", "https://vct.today/emea", "vct.today"],
  ],
  // FUT
  4245: [
    ["2026-11-17", "in", "14 aspas", "https://x.com/FUTesportsgg/status/2122786934888010134"],
    ["2026-11-12", "in", "43545 batujnax", "https://x.com/FUTesportsgg/status/2120939654971310175"],
    ["2026-11-12", "in", "144263 hezacoil", "https://x.com/FUTesportsgg/status/2120924606445887502"],
    ["2026-11-09", "stay", "2495 yetujey", "https://x.com/FUTesportsgg/status/2119852635415097844"],
    ["2026-11-06", "in", "9324 Wo0t", "https://x.com/kuulvibes/status/2118746364209201449"],
  ],
  // BBL
  1014: [
    ["2026-11-26", "in", "43544 ComeBack", "https://x.com/BBL_esports/status/2125967846606053624"],
    ["2026-11-26", "stay", "42409 Loita, 42405 Lar0k, 2496 Rose", "https://x.com/BBL_esports/status/2125990495545688299"],
    ["2026-11-25", "in", "128231 oroni", "https://x.com/BBL_esports/status/2125605465149046892"],
    ["2026-11-09", "bench", "29109 lovers rock", "https://x.com/BBL_esports/status/2119815169710645716", "on the bench"],
  ],
  // Vitality
  90: [["2026-11-11", "in", "2347 JAWGEMO", "https://x.com/TeamVitalityVAL/status/2120566494824124440"]],
  // NAVI
  46179: [
    ["2026-10-28", "news", "Gives up its VCT place and lets the whole team go; NAVI Junior plays on", "https://x.com/NAVIValorant/status/2115462316343075138"],
    ["2026-10-28", "out", "1841 ExiT, 2261 Ruxic, 13655 chloric, 9276 hiro", "https://x.com/NAVIValorant/status/2115462316343075138"],
  ],
  // Barça
  53135: [
    ["2026-11-03", "in", "630 purp0", "https://x.com/FCBeSports/status/2117648044619677974"],
    ["2026-11-03", "in", "112915 Proxh", "https://x.com/FCBeSports/status/2117632932252623331"],
  ],

  // ---------- Pacific ----------

  // Paper Rex
  917: [
    ["2026-12-03", "report", "Head coach alecks is set to sign a new contract", "https://www.sheepesports.com/en/articles/sources-paper-rex-set-to-re-sign-head-coach-alecks-for-vct-2027/en", "Sheep Esports"],
    ["2026-11-20", "news", "Panda joins as performance coach", "https://x.com/pprxteam/status/2123717998032908716"],
    ["2026-11-20", "news", "[467 something] counts as a local player in the Pacific from 2027, and no longer takes one of the places for imports", "https://sheepesports.com/de/articles/something-and-jemkin-officially-become-pacific-residents-ahead-of-2027-vct-season/en", "Sheep Esports"],
    ["2026-11-19", "in", "10302 PatMen, 1915 Primmie", "https://x.com/pprxteam/status/2123295238848647258"],
    ["2026-11-13", "stay", "467 something", "https://x.com/pprxteam/status/2121151088652931429"],
    ["2026-11-10", "stay", "1988 invy", "https://x.com/pprxteam/status/2120124317002613091"],
    ["2026-11-09", "stay", "814 f0rsakeN", "https://x.com/pprxteam/status/2119701524951519614"],
    ["2026-10-31", "out", "2232 Jinggg", "https://x.com/pprxteam/status/2116499822173671558"],
    ["2026-10-31", "out", "811 d4v41", "https://x.com/pprxteam/status/2116470243887292427"],
    ["2026-10-24", "news", "Assistant coach Wendler leaves, to be a head coach elsewhere", "https://x.com/WendlerTV/status/2113857988892958736"],
  ],
  // T1
  335: [
    ["2026-11-12", "in", "90 TenZ", "https://x.com/T1/status/2120713200475750401"],
    ["2026-11-11", "in", "291 crashies", "https://x.com/T1/status/2120350808248397831"],
    ["2026-11-06", "stay", "320 BuZz", "https://x.com/T1/status/2118538867091312687"],
    ["2026-11-05", "stay", "317 stax", "https://x.com/T1/status/2118236873957183861"],
    ["2026-11-02", "out", "115 Munchkin", "https://x.com/T1/status/2117089564258971974"],
    ["2026-11-02", "out", "42541 DH", "https://x.com/T1/status/2117089816193974327"],
  ],
  // Gen.G
  404: [
    ["2026-11-27", "news", "[118792 Raxcal] goes to VARREL on loan", "https://x.com/geng_gold/status/2126194317173706830"],
    ["2026-11-13", "in", "174756 Ray6", "https://x.com/geng_gold/status/2121181288828948616"],
    ["2026-11-06", "in", "319 MaKo", "https://x.com/geng_gold/status/2118652613197701426"],
    ["2026-11-06", "in", "11864 Dambi", "https://x.com/geng_gold/status/2118652361430426012"],
    ["2026-11-06", "stay", "32982 Karon", "https://x.com/geng_gold/status/2118652111298920801"],
    ["2026-11-03", "out", "347 Efina", "https://x.com/geng_gold/status/2117406653293195518"],
  ],
  // Rex Regum Qeon
  3604: [
    ["2026-12-12", "in", "1980 xavi8k", "https://x.com/teamrrqofficial/status/2131735827382501807"],
    ["2026-12-10", "in", "9933 autumn", "https://x.com/teamrrqofficial/status/2131011051563192695"],
    ["2026-12-07", "out", "122600 Kushy", "https://x.com/teamrrqofficial/status/2129848395594440847"],
    ["2026-12-02", "stay", "740 Xffero, 738 Monyet", "https://x.com/teamrrqofficial/status/2128036455654347187"],
    ["2026-11-21", "news", "[2621 Jemkin] counts as a local player in the Pacific from 2027", "https://x.com/teamrrqofficial/status/2124004880390181275"],
  ],
  // ZETA DIVISION
  3415: [
    ["2026-11-27", "in", "19742 yatsuka, KEN", "https://x.com/zetadivision/status/2126239860759613471"],
    ["2026-11-20", "out", "405 SugarZ3ro", "https://x.com/zetadivision/status/2123672958438953288"],
  ],
  // FULL SENSE
  3590: [
    ["2026-12-03", "in", "2438 Kr1stal", "https://x.com/fullsense_gg/status/2128435323743207430"],
    ["2026-12-03", "in", "131498 ara", "https://x.com/fullsense_gg/status/2128437840618918232"],
    ["2026-11-25", "stay", "1913 JitBoyS", "https://x.com/fullsense_gg/status/2125514847769018512"],
    ["2026-11-24", "stay", "177587 seph1roth", "https://x.com/fullsense_gg/status/2125182661895323834"],
    ["2026-11-24", "stay", "2203 Killua", "https://x.com/fullsense_gg/status/2125152451892498543"],
    ["2026-11-17", "bench", "116 Crws", "https://x.com/fullsense_gg/status/2122584649214107979", "now the head coach"],
  ],
  "Crazy Raccoon": [["2026-11-30", "in", "406 Meiy, 335 Akame, 451 CLZ, 42537 Aace, 405 SugarZ3ro", "https://x.com/crazyraccoon406/status/2127341891830386933"]],
  "GAM Esports": [
    ["2026-12-21", "report", "[775 SUKA], gin, MihLog and KillerS are set to join", "https://www.sheepesports.com/en/articles/sources-suka-set-to-join-gam-esports-for-2027-vct-season/en", "Sheep Esports"],
    ["2026-11-27", "in", "766 Crazyguy", "https://x.com/GAMValorant/status/2126181515583451308"],
  ],
  // Kiwoom DRX
  3413: [["2026-10-22", "out", "319 MaKo, 2380 BeYN, 32945 free1ng, 19472 HYUNMIN", "https://x.com/DRX_VALORANT/status/2113133281319203098"]],

  // ---------- China ----------

  // EDward Gaming
  359: [
    ["2026-12-21", "in", "2890 Rossy", "https://x.com/valesports_cn/status/2134975262437843436"],
    ["2026-12-21", "in", "131506 iamgrq", "https://x.com/valesports_cn/status/2134977030999466045"],
    ["2026-12-21", "in", "3215 yosemite", "https://x.com/valesports_cn/status/2134979040306254171"],
    ["2026-12-21", "stay", "10113 stew, 125270 Jieni7", "https://vct.today/china"],
  ],
  // Bilibili
  48626: [
    ["2026-11-13", "in", "69216 alvin", "https://x.com/valesports_cn/status/2121165890926567654"],
    ["2026-11-11", "in", "3223 Smoggy", "https://x.com/valesports_cn/status/2120441925673386330"],
    ["2026-11-11", "stay", "13524 Knight, 3006 nephh", "https://x.com/VALO2ASIA/status/2120448615772807448"],
  ],
  // TYLOO
  53318: [
    ["2026-12-20", "in", "176616 Sharks", "https://x.com/Tyloo_val/status/2134483944636821998"],
    ["2026-12-07", "report", "[131679 sunfloweR] has agreed to join", "https://x.com/GoodGoodGame_/status/2129825560193106057", "GoodGoodGame"],
    ["2026-12-03", "out", "173107 Erv", "https://x.com/Tyloo_val/status/2128398839283654778"],
  ],
  // JD Gaming
  53320: [
    ["2026-12-14", "report", "[143753 crownfisher] isn't in the plans for 2027", "https://www.sheepesports.com/en/articles/jd-gaming-completed-roster-for-vct-china-2027/en", "Sheep Esports"],
    ["2026-11-15", "sub", "177300 glacier", "https://x.com/valesports_cn/status/2121823040908714043"],
  ],
  // All Gamers
  53321: [
    ["2026-11-26", "in", "2232 Jinggg", "https://x.com/AG_VALORANT/status/2125855963450429446"],
    ["2026-11-25", "in", "732 Spring", "https://x.com/AG_VALORANT/status/2125492249681367486"],
    ["2026-11-04", "out", "121865 Bai", "https://x.com/AG_VALORANT/status/2117868863102804272"],
  ],
  // Trace
  53325: [
    ["2026-11-28", "out", "125241 FKEY", "https://x.com/VCTCNPosting/status/2126547458864103711"],
    ["2026-11-23", "in", "9529 Nicc", "https://x.com/TraceEsports_/status/2124822770001588534"],
    ["2026-11-20", "in", "3219 CHICHOO", "https://x.com/TraceEsports_/status/2123733101725749270"],
    ["2026-11-20", "in", "3221 nobody", "https://x.com/TraceEsports_/status/2123735606748385563"],
  ],
  // Xi Lai
  54395: [
    ["2026-12-16", "out", "2421 NoMan", "https://x.com/noman_val/status/2133064378622922937"],
    ["2026-12-05", "in", "811 d4v41", "https://x.com/valesports_cn/status/2129072023494418459"],
    ["2026-12-01", "in", "3220 ZmjjKK", "https://x.com/XLG_Valorant/status/2127670408354857164"],
    ["2026-11-25", "stay", "2399 WsLeo", "https://x.com/VCTCNPosting/status/2125440641786335584"],
    ["2026-11-16", "report", "[32656 Zeus] is set to join", "https://sheepesports.com/en/articles/sources-zeus-set-to-join-xi-lai-gaming-for-the-2027-vct-season/en", "Sheep Esports"],
    ["2026-11-06", "stay", "13488 happywei", "https://x.com/VCTCNPosting/status/2118695565592862914"],
    ["2026-11-05", "out", "1727 Rarga", "https://x.com/Rarga9/status/2118334354191741101"],
  ],
  "Weibo Gaming": [
    ["2026-12-21", "in", "709 BABYBAY", "https://x.com/WBGEsports/status/2134967117766184982"],
    ["2026-12-21", "sub", "116863 Razziss", "https://x.com/WBGEsports/status/2134959569038127259"],
    ["2026-12-21", "report", "[2407 Yoyo] stays", "https://www.sheepesports.com/en/articles/razziss-extends-his-contract-with-weibo-gaming-for-vct-cn-2027/en", "Sheep Esports"],
    ["2026-12-03", "in", "173107 Erv", "https://x.com/WBGEsports/status/2128421484968202609"],
    ["2026-12-03", "in", "13566 Lysoar", "https://x.com/WBGEsports/status/2128407933666890199"],
    ["2026-11-30", "stay", "Satoshi", "https://x.com/WBGEsports/status/2127364518590435799"],
  ],
  // Dragon Ranger
  53324: [
    ["2026-12-02", "in", "10689 AAAAY", "https://x.com/DRG_off/status/2128006246271771088"],
    ["2026-12-02", "out", "666 vo0kashu", "https://x.com/vo0kashu/status/2128081134106132544"],
    ["2026-11-27", "in", "30649 lucas", "https://x.com/DRG_off/status/2126164109012148591"],
    ["2026-11-12", "report", "The five are expected to be [118453 SpiritZ1], [13572 Flex1n], [13528 Life], [10689 AAAAY] and [30649 lucas]", "https://x.com/VCTCNPosting/status/2120897618502987844", "VCT CN Posting"],
  ],
  "Any Questions Gaming": [
    ["2026-12-01", "in", "14150 Scales", "https://sheepesports.com/en/articles/sources-sharks-set-to-join-tyloo-in-vct-china-for-2027/en"],
    ["2026-11-18", "in", "2510 koalanoob", "https://x.com/VALO2ASIA/status/2123041121622454565"],
  ],
};

// The same as a list, oldest first: { t, kind, team, players: [{ id, name }], link, note, by: who says it } and, for news and reports, text.
// t: the end of that day, because a farewell can come on the day of someone's last match.
export const GONE = ["out", "bench"];
export const said = (all = ANNOUNCED) =>
  Object.entries(all)
    .flatMap(([team, list]) =>
      list.map(([day, kind, what, link, note]) => {
        const text = kind === "news" || kind === "report" ? what : null;
        const names = text ? [...text.matchAll(/\[(\d+ [^\]]+)\]/g)].map((m) => m[1]) : what.split(", ");
        const { hostname, pathname } = new URL(link);
        return {
          ...{ t: Date.parse(day) + 864e5 - 1, kind, team, text, link, note: GONE.includes(kind) ? note : undefined },
          players: names.map((name) => (/^\d+ /.test(name) ? { id: name.split(" ")[0], name: name.replace(/^\d+ /, "") } : { id: null, name })),
          by: (!GONE.includes(kind) && note) || (hostname === "x.com" ? `@${pathname.split("/")[1]}` : hostname.replace("www.", "")),
        };
      }),
    )
    .sort((a, b) => a.t - b.t);
