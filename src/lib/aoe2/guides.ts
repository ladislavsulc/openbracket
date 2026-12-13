// Original reference notes. Values are for the unmodified ranked ruleset.
// Check these against the pinned source before changing the displayed build.
export const guideBuild = "188329";
export type Guide = {
  bonuses: string[];
  team: string;
  research: Record<string, string>;
};

export const guides: Readonly<Record<string, Guide>> = {
  Armenians: {
    bonuses: [
      "Pay 25% less for a Mule Cart. Its upgrades have 40% more effect.",
      "Advance the Spearman and Militia lines one age early, except for Man-at-Arms.",
      "The first Fortified Church comes with a Relic.",
      "Each Galley-line ship and Dromon fires one extra shot.",
    ],
    team: "Infantry can see two tiles farther.",
    research: {
      "Cilician Fleet":
        "Adds one range to the Galley line and Dromons. Demolition Ships gain 20% more blast radius.",
      Fereters:
        "Adds 30 HP to infantry outside the Spearman line. Warrior Priests heal at twice the normal rate.",
    },
  },
  Aztecs: {
    bonuses: [
      "Begin with 50 extra gold. Each Villager can bring back three extra resources.",
      "Military production runs 15% faster.",
      "Every technology researched at the Monastery gives Monks another 5 HP.",
    ],
    team: "Relics supply 33% more gold.",
    research: {
      Atlatl: "Skirmishers gain one attack and one range.",
      "Garland Wars": "Adds four attack to infantry.",
    },
  },
  Bengalis: {
    bonuses: [
      "Each Town Center adds two Villagers when you reach a new age.",
      "Elephants resist conversion and take 25% less bonus damage.",
      "Monks gain three points of both melee and pierce armor.",
      "Cavalry has two extra attack against Skirmishers. Ships recover 15 HP each minute.",
    ],
    team: "Trade returns food equal to 10% of the gold earned.",
    research: {
      Paiks: "Increases the attack rate of Rathas and elephants by 20%.",
      Mahayana: "Each Villager and Monk uses 10% less population space.",
    },
  },
  Berbers: {
    bonuses: [
      "Villagers move 5% faster in Dark Age and 10% faster from Feudal Age onward.",
      "Stable production costs 15% less in Castle Age and 20% less in Imperial Age.",
      "Ships travel 10% faster.",
    ],
    team: "The Archery Range offers Genitours from Castle Age.",
    research: {
      Kasbah: "Every Castle on the team works 25% faster.",
      "Maghrebi Camels": "Camels recover 15 HP each minute.",
    },
  },
  Bohemians: {
    bonuses: [
      "Mining Camp upgrades are free. Save 100 wood on each Blacksmith and University.",
      "The Spearman line inflicts 25% more bonus damage.",
      "Villagers benefit from Fervor and Sanctity.",
      "Castle Age unlocks both Chemistry and the Hand Cannoneer.",
    ],
    team: "Market production and research run 80% faster.",
    research: {
      "Wagenburg Tactics": "Increases the movement speed of gunpowder units by 10%.",
      "Hussite Reforms": "Pay food in place of gold for Monks and Monastery upgrades.",
    },
  },
  Britons: {
    bonuses: [
      "Gather from herd animals 25% faster.",
      "From Castle Age, each Town Center needs half the usual wood.",
      "Foot archers gain one range in Castle Age, increasing to two in Imperial Age.",
    ],
    team: "Archery Range production and research run 10% faster.",
    research: {
      Yeomen: "Adds one range to foot archers and Skirmishers, plus two attack to the Watch Tower line.",
      Warwolf: "Trebuchets gain accuracy and deal damage in an area.",
    },
  },
  Bulgarians: {
    bonuses: [
      "The Militia line upgrades for free.",
      "Spend half the usual food on Blacksmith and Siege Workshop research.",
      "Town Centers use half as much stone. Castle Age unlocks the Krepost.",
    ],
    team: "Blacksmith upgrades research 80% faster.",
    research: {
      Stirrups: "Increases the cavalry attack rate by 33%.",
      Bagains: "The Militia line gains five melee armor.",
    },
  },
  Burgundians: {
    bonuses: [
      "Economic research unlocks one age sooner and needs 40% less food.",
      "Pay half price for Stable technologies, including Cavalier in Castle Age.",
      "Gunpowder units gain 25% attack.",
    ],
    team: "Relics supply both gold and food.",
    research: {
      "Burgundian Vineyards": "Farming provides a small, ongoing supply of gold.",
      "Flemish Revolution": "Converts the entire existing Villager population into Flemish Militia.",
    },
  },
  Burmese: {
    bonuses: [
      "Lumber Camp upgrades are free.",
      "Infantry attack rises by one each age from Feudal through Imperial.",
      "Battle Elephants gain one point of both melee and pierce armor.",
      "Pay half price for Monastery upgrades.",
    ],
    team: "Relic locations are revealed when the game begins.",
    research: {
      "Manipur Cavalry": "Cavalry gains four attack against ranged soldiers.",
      Howdah: "Battle Elephants gain an additional point of melee and pierce armor.",
    },
  },
  Byzantines: {
    bonuses: [
      "Buildings start with 10% more HP. The bonus increases by 10 percentage points per age.",
      "Spend 25% less on the Spearman line, Skirmishers and Camel Riders.",
      "Town Watch and Town Patrol are free. The Imperial Age advance costs 33% less.",
      "Fire Ships and Dromons gain 25% attack speed.",
    ],
    team: "Monks heal at twice the normal rate.",
    research: {
      "Greek Fire": "Adds one range to Fire Ships. Dromon and Bombard Tower shots affect a larger area.",
      Logistica: "Cataphracts and Varangian Guards gain trample damage.",
    },
  },
  Celts: {
    bonuses: [
      "Chop wood 15% faster. Visible livestock cannot be stolen from the Celts.",
      "Infantry movement starts 5% faster and improves by five percentage points each age.",
      "Siege units gain 25% attack speed.",
    ],
    team: "Siege Workshops produce units and research upgrades 20% faster.",
    research: {
      Stronghold:
        "Castles heal allied infantry within seven tiles. Castles and the Watch Tower line attack 33% faster.",
      "Furor Celtica": "Adds 40% HP to siege units.",
    },
  },
  Chinese: {
    bonuses: [
      "Start with three extra Villagers but give up 50 wood and 200 food.",
      "Save 5% on research in Feudal Age, 10% in Castle Age and 15% in Imperial Age.",
      "Each Town Center supplies 15 extra population space and has seven more tiles of vision.",
      "Fire Lancers and Fire Ships move 5% faster in Castle Age and 10% faster in Imperial Age.",
    ],
    team: "Each Farm holds 10% more food.",
    research: {
      "Great Wall": "Adds 30% HP to walls, the Watch Tower line and Bombard Towers.",
      Rocketry: "Scorpions, Rocket Carts and Lou Chuans gain 25% attack. Lou Chuans also fire rockets.",
    },
  },
  Cumans: {
    bonuses: [
      "In Feudal Age you may build a second Town Center and a Siege Workshop with Battering Rams. Capped Ram unlocks in Castle Age.",
      "Mounted units move 5% faster in Feudal Age, 10% in Castle Age and 15% in Imperial Age.",
      "Save 75 wood on each Stable and Archery Range.",
    ],
    team: "Palisade Walls gain 33% HP.",
    research: {
      "Steppe Husbandry":
        "Doubles production speed for the Scout Cavalry line, Steppe Lancers and Cavalry Archers.",
      "Cuman Mercenaries": "Each teammate can produce five Elite Kipchaks per Castle for free.",
    },
  },
  Danes: {
    bonuses: [
      "Food deliveries from Villagers and Fishing Ships supply 5% extra.",
      "Destroying a building returns a quarter of its resource cost as loot.",
      "Barracks and Siege Workshop research requires 66% less gold.",
      "Varangian Guards and Longships gain 10% movement speed.",
    ],
    team: "Siege units can see two tiles farther.",
    research: {
      Hamask: "Infantry damage rises as health falls.",
      "Northmen's Fury":
        "Adds one range to the Mangonel line and Catapult Galleons. Siege units and siege warships gain 40% attack against buildings.",
    },
  },
  Dravidians: {
    bonuses: [
      "Fishing Ships and shore fishermen carry 15 more food.",
      "Each advance to a new age supplies 200 wood.",
      "Skirmishers and Elephant Archers gain 25% attack speed.",
      "Barracks research is half price. Siege units need 33% less wood.",
    ],
    team: "Every Dock supports five more population.",
    research: {
      "Medical Corps": "Elephants recover 30 HP each minute.",
      "Wootz Steel": "Attacks from infantry and cavalry bypass armor.",
    },
  },
  Ethiopians: {
    bonuses: [
      "Each age advance supplies 100 food and 100 gold.",
      "Foot archers gain 18% attack speed.",
      "The Pikeman upgrade costs nothing.",
    ],
    team: "Outposts need no stone and can see three tiles farther.",
    research: {
      "Royal Heirs": "Shotel Warriors and Camel Riders take three less damage from mounted units.",
      "Torsion Engines": "Expands the area affected by attacks from Siege Workshop units.",
    },
  },
  Franks: {
    bonuses: [
      "Collect berries 15% faster and receive Mill upgrades for free.",
      "Mounted units have 20% more HP from Feudal Age onward.",
      "Building a Castle costs 15% less in Castle Age and 25% less in Imperial Age.",
    ],
    team: "Units in the Knight line can see two tiles farther.",
    research: {
      "Ordonnance Companies": "Reduces the gold required for Mounted Crossbowmen by 40%.",
      Chivalry: "Stable production and research run 40% faster.",
    },
  },
  Georgians: {
    bonuses: [
      "Begin with a Mule Cart.",
      "On higher ground, units and buildings take 15% less damage.",
      "Mounted units recover 2 HP per minute in Feudal Age, 8 in Castle Age and 14 in Imperial Age.",
      "Villagers within nine tiles of a Fortified Church work 10% faster.",
    ],
    team: "Spend 25% less on building repairs.",
    research: {
      "Svan Towers":
        "Fortifications gain two attack. Shots from the Watch Tower line also damage targets behind the first.",
      "Aznauri Cavalry": "Each mounted unit uses 20% less population space.",
    },
  },
  Goths: {
    bonuses: [
      "Loom completes instantly.",
      "Hunters carry 15 more food. Hunted animals last 20% longer.",
      "Infantry discounts rise from 15% in Dark Age to 20%, 25% and 30% in the following ages.",
      "Infantry gains one attack against buildings per age from Feudal onward.",
      "Imperial Age adds ten population space.",
    ],
    team: "Barracks production and research run 20% faster.",
    research: {
      Anarchy: "The Barracks can train Huskarls.",
      Perfusion: "Doubles the work rate of Barracks.",
    },
  },
  Gurjaras: {
    bonuses: [
      "Start with two berry bushes. Livestock inside a Mill generates food over time.",
      "Mounted units deal 20% more bonus damage in Feudal Age, 30% in Castle Age and 40% in Imperial Age.",
    ],
    team: "Camel and elephant production is 25% faster.",
    research: {
      Kshatriyas: "Reduces the food required for military units by 25%.",
      "Frontier Guards": "Adds four melee armor to Camel Riders and Elephant Archers.",
    },
  },
  Hindustanis: {
    bonuses: [
      "Villager prices fall by 8%, 13%, 18% and 23% from Dark through Imperial Age.",
      "Camel Riders gain 20% attack speed.",
      "Gunpowder units gain one point of both melee and pierce armor.",
      "Imperial Age unlocks the Caravanserai.",
    ],
    team: "Camels and the Scout Cavalry line gain two attack against buildings.",
    research: {
      "Grand Trunk Road": "Speeds up gold income by 10% and lowers the Market fee to 10%.",
      Shatagni: "Hand Cannoneers gain two range.",
    },
  },
  Huns: {
    bonuses: [
      "Skip Houses entirely, but start with 100 less wood.",
      "Cavalry Archers cost 10% less in Castle Age and 20% less in Imperial Age.",
      "Trebuchets are more accurate against units and other small targets.",
      "On nomad starts, the first Town Center provides a Horse for scouting.",
    ],
    team: "Stable production and research run 20% faster.",
    research: {
      Marauders: "Stables can train Tarkans.",
      Atheism: "Halves resources from enemy Relics and adds 100 years to Wonder and Relic victory timers.",
    },
  },
  Incas: {
    bonuses: [
      "Houses and Settlements support five extra population. Buildings need 15% less stone.",
      "Military units use 15% less food in Dark Age. The discount rises by five percentage points per age.",
      "From Castle Age, infantry Blacksmith upgrades also apply to Villagers.",
    ],
    team: "Begin the game with an extra Llama.",
    research: {
      "Andean Sling": "Removes the minimum range for Skirmishers and Slingers. Slingers also gain one attack.",
      "Fabric Shields": "Adds one melee and one pierce armor to Kamayuks, Slingers and Champi Warriors.",
    },
  },
  Italians: {
    bonuses: [
      "Spend 15% less to advance to the next age.",
      "Foot archers and Condottieri gain one point of both melee and pierce armor.",
      "Save 25% on research at Docks and Universities.",
      "Gunpowder units are 20% cheaper and Fishing Ships are 15% cheaper.",
    ],
    team: "Barracks can train Condottieri in Imperial Age.",
    research: {
      "Silk Road": "Halves the price of trade units.",
      Pirotechnia: "Hand Cannoneers gain accuracy and 15% pass-through damage.",
    },
  },
  Japanese: {
    bonuses: [
      "Pay half price for Mills, Lumber Camps and Mining Camps.",
      "From Feudal Age, infantry gains 33% attack speed.",
      "Cavalry Archers gain two attack against ranged soldiers other than Skirmishers.",
      "Fishing Ships have double HP. Their work rate bonus rises from 5% in Dark Age to 10%, 15% and 20% across the remaining ages.",
    ],
    team: "Ships in the Galley line can see four tiles farther.",
    research: {
      Yasama: "The Watch Tower line fires extra arrows.",
      Kataparuto: "Trebuchets fire, pack and unpack more quickly.",
    },
  },
  Jurchens: {
    bonuses: [
      "Food on hunted animals and livestock does not decay.",
      "Mounted units and Fire Lancers gain 25% attack speed from Feudal Age.",
      "Siege Engineers unlocks in Castle Age.",
      "Siege and fortification research runs at double speed and needs 75% less wood.",
      "Units take half damage from friendly fire.",
    ],
    team: "Gunpowder units can see two tiles farther.",
    research: {
      "Fortified Bastions": "Fortifications recover 500 HP each minute.",
      "Thunderclap Bombs":
        "Rocket Carts, Grenadiers and Lou Chuans trigger a blast when lost. Their shots produce extra explosions.",
    },
  },
  Khitans: {
    bonuses: [
      "Use Pastures in place of Farms.",
      "Melee attack upgrades provide twice the normal benefit.",
      "Training and upgrades are 15% faster for Skirmishers, the Spearman line and the Scout Cavalry line.",
      "Research Heavy Cavalry Archer in Castle Age at half price.",
    ],
    team: "Infantry gains two attack against ranged soldiers.",
    research: {
      "Lamellar Armor": "Infantry and Skirmishers return a quarter of incoming melee damage to the attacker.",
      "Ordo Cavalry": "Cavalry recovers health during combat.",
    },
  },
  Khmer: {
    bonuses: [
      "Age advances and new buildings have no building prerequisites.",
      "Farmers turn in food without walking to a Mill or Town Center.",
      "Villagers can shelter inside Houses.",
      "Battle Elephants gain 10% movement speed.",
    ],
    team: "Scorpions gain one range.",
    research: {
      "Tusk Swords": "Battle Elephants gain three attack.",
      "Double Crossbow": "Scorpions and Ballista Elephants fire a second shot.",
    },
  },
  Koreans: {
    bonuses: [
      "Collect stone 20% faster.",
      "Infantry and ranged soldiers use half the wood. Warships use 20% less wood.",
      "Archer armor and tower upgrades are free. Chemistry still gates Bombard Towers.",
    ],
    team: "Villagers can see three tiles farther.",
    research: {
      Eupseong: "Towers in the Watch Tower line gain two range.",
      Shinkichon: "Turtle Ships and Rocket Carts gain one range and launch extra projectiles.",
    },
  },
  Lithuanians: {
    bonuses: [
      "Every Town Center adds 100 food.",
      "Spearmen and Skirmishers move 10% faster.",
      "Each stored relic adds one attack to Knights and Leitis, up to four.",
    ],
    team: "Monasteries operate 20% faster.",
    research: {
      "Hill Forts": "Town Centers gain three range.",
      "Tower Shields": "Spearmen and Skirmishers gain two pierce armor.",
    },
  },
  Magyars: {
    bonuses: [
      "One hit from a Villager kills a wolf.",
      "Scout Cavalry and its upgrades cost 15% less to train.",
      "Melee attack research is free.",
    ],
    team: "Mounted archers train 25% faster.",
    research: {
      "Corvinian Army": "Pay the Magyar Huszar’s gold cost in extra food.",
      "Recurve Bow": "Mounted archers gain one attack and one range.",
    },
  },
  Malay: {
    bonuses: [
      "Age research runs 66% faster.",
      "Infantry armor research is free.",
      "Battle Elephants cost 25% less in Castle Age and 35% less in Imperial.",
      "Fish Traps are 33% cheaper and hold triple the food.",
    ],
    team: "Docks can see six tiles farther.",
    research: {
      Thalassocracy: "Turn Docks into Harbors.",
      "Forced Levy": "Units in the Militia line train for food alone, with extra food replacing gold.",
    },
  },
  Malians: {
    bonuses: [
      "Construction uses 15% less wood.",
      "Gold deposits at drop-off buildings yield an extra 10%.",
      "Barracks units gain one pierce armor in Feudal, two in Castle and three in Imperial.",
    ],
    team: "Universities operate 80% faster.",
    research: {
      Tigui: "Empty Town Centers can shoot arrows.",
      Farimba: "Cavalry gain five attack.",
    },
  },
  Mapuche: {
    bonuses: [
      "Foragers deliver 25% more food.",
      "Settlements train Spearmen and Skirmishers.",
      "Infantry, Slingers and Skirmishers gain 5 HP in Feudal, 10 in Castle and 15 in Imperial.",
      "Mounted troops earn three gold for each military kill.",
      "Enemy Castle locations are visible.",
    ],
    team: "Spearmen and Skirmishers can see two tiles farther.",
    research: {
      Malon: "Bolas Riders, Slingers and Skirmishers can hit targets behind the first.",
      Butalmapu: "The team pays 15% less for unique Castle troops and Bolas Riders.",
    },
  },
  Mayans: {
    bonuses: [
      "Start with an extra Villager and 50 less food.",
      "Resource sources last 15% longer.",
      "Foot archers are 10% cheaper in Feudal, 20% in Castle and 30% in Imperial.",
    ],
    team: "Walls cost half as much.",
    research: {
      "Hul'che Javelineers": "Skirmishers throw an extra projectile.",
      Holcans: "Eagle Warriors gain 40 HP.",
    },
  },
  Mongols: {
    bonuses: [
      "Collect food from hunting 40% faster.",
      "Cavalry Archers shoot 25% faster.",
      "Scouts and Steppe Lancers have 20% more HP in Castle Age and 30% more in Imperial.",
    ],
    team: "Scout Cavalry and its upgrades see two tiles farther.",
    research: {
      Nomads: "Keep the population space from destroyed Houses.",
      Drill: "Siege Workshop units move 50% faster.",
    },
  },
  Muisca: {
    bonuses: [
      "Pay half the gold to advance an age.",
      "Settlements cost 33% less and restore the health of nearby troops.",
      "Champi Warriors and Archery Range units gain one melee armor in Feudal, two in Castle and three in Imperial.",
      "Monks recover faith 50% faster.",
      "Caravan and Guilds are free.",
    ],
    team: "Natural gold deposits last 15% longer.",
    research: {
      Herbalism: "Archers and Champi Warriors move 15% faster.",
      Huaracas: "Slingers gain one range and train 50% faster.",
    },
  },
  Persians: {
    bonuses: [
      "Start with an extra 50 food and 50 wood.",
      "Town Centers and Docks have double HP and work 5% faster in Dark Age, rising by five points per age to 20%.",
      "Research Parthian Tactics as early as Castle Age.",
      "Build Caravanserais in Imperial Age.",
    ],
    team: "Knights and their upgrades deal two extra damage to ranged soldiers.",
    research: {
      Kamandaran: "Units in the Archer line cost extra wood in place of gold.",
      Citadels:
        "Castles gain four attack and an additional three against infantry and Rams. Incoming bonus damage falls by 25%.",
    },
  },
  Poles: {
    bonuses: [
      "Build Folwarks in place of Mills.",
      "Villager health regeneration rises from 10 in Feudal to 15 in Castle and 20 in Imperial.",
      "Stone miners also produce gold.",
      "Bloodlines and Scout Cavalry upgrades use half the food.",
    ],
    team: "Scout Cavalry and its upgrades deal one extra damage to ranged soldiers.",
    research: {
      "Szlachta Privileges": "Units in the Knight line cost 60% less gold.",
      "Lechitic Legacy": "Scout Cavalry and its upgrades damage adjacent targets when attacking.",
    },
  },
  Portuguese: {
    bonuses: [
      "Foraging yields wood alongside food.",
      "Units use 20% less gold.",
      "Build Feitorias in Imperial Age.",
      "Ships gain 10% HP in Feudal, 15% in Castle and 20% in Imperial.",
    ],
    team: "Research technologies 25% faster.",
    research: {
      Circumnavigation: "Mark the whole map as explored and train ships 33% faster.",
      Arquebus: "Gunpowder troops aim more accurately at moving targets.",
    },
  },
  Romans: {
    bonuses: [
      "Villagers gather resources, construct buildings and repair 5% faster.",
      "Infantry armor research gives double the usual protection.",
      "Scorpions use half the gold.",
      "Galleys and Dromons gain one melee and one pierce armor.",
    ],
    team: "Scorpions can fire at closer targets.",
    research: {
      Ballistas: "Scorpions shoot 33% faster. Galleys and their upgrades gain two attack.",
      Comitatenses:
        "Militia, Knights, their upgrades and Centurions train 50% faster and gain a charge attack.",
    },
  },
  Saracens: {
    bonuses: [
      "Pay a 5% Market fee. Markets cost 100 less wood.",
      "Camel units have 25% more HP.",
      "Galleys and their upgrades shoot 25% faster.",
      "Transport Ships have double HP and 20 extra spaces.",
    ],
    team: "Foot archers and Skirmishers deal two extra damage to buildings.",
    research: {
      Bimaristan: "Monks automatically heal several nearby units at once.",
      Counterweights: "Trebuchets and units in the Mangonel line gain 15% attack.",
    },
  },
  Saxons: {
    bonuses: [
      "Completing a Mill, Lumber Camp or Mining Camp awards 35 food and 10 stone.",
      "Each Town Center or Castle controlled cuts foot soldier costs by 5%, up to 20%.",
      "From Castle Age, Castles and towers fire twice their base number of arrows.",
      "Longships and Catapult Galleons have 20% more HP.",
    ],
    team: "Repairs proceed 25% faster.",
    research: {
      "Clerical Recruitment": "Monks train 33% faster and can convert from one tile farther away.",
      "Shield Wall": "Infantry grouped together gain extra armor.",
    },
  },
  Shu: {
    bonuses: [
      "Chopping wood also produces food.",
      "Pay 25% less for archer research at Archery Ranges and Blacksmiths.",
      "Siege weapons and siege warships move 10% faster in Castle Age and 15% faster in Imperial.",
    ],
    team: "Foot archers can see two tiles farther.",
    research: {
      "Coiled Serpent Array": "Spearmen and White Feather Guards gain HP when grouped near each other.",
      "Bolt Magazine": "Units in the Archer line, War Chariots and Lou Chuans fire extra shots.",
    },
  },
  Sicilians: {
    bonuses: [
      "Start with an extra 100 stone.",
      "Farm research grants 125% more additional food.",
      "Incoming bonus damage against soldiers falls by 40%.",
      "Build Donjons from Dark Age in place of Watch Towers.",
      "Construct fortifications 50% faster and Town Centers twice as fast.",
    ],
    team: "Transport Ships cost half as much and see five tiles farther.",
    research: {
      "First Crusade":
        "Up to five Town Centers each receive five Serjeants. Units resist conversion more effectively.",
      Hauberk: "Knights and their upgrades gain one melee and two pierce armor.",
    },
  },
  Slavs: {
    bonuses: [
      "Farming runs 15% faster.",
      "Research Arson and Gambesons for free.",
      "Pay 15% less for Siege Workshop units.",
      "Monks move 20% faster.",
    ],
    team: "Military buildings other than Castles add five population space each.",
    research: {
      Detinets: "Wood replaces 40% of the stone required to build Castles and towers in the Watch Tower line.",
      Druzhina: "Infantry attacks also damage nearby enemies.",
    },
  },
  Spanish: {
    bonuses: [
      "Construct buildings 30% faster.",
      "Each completed technology awards 20 gold.",
      "Blacksmith upgrades require no gold.",
      "Gunpowder troops attack 18% faster.",
      "Cannon Galleons aim more accurately at moving targets.",
    ],
    team: "Trade units deliver 25% extra gold.",
    research: {
      Inquisition: "Monks and Missionaries convert targets faster. Missionaries gain one range.",
      Supremacy: "Villagers gain 40 HP, six attack, two melee armor and two pierce armor.",
    },
  },
  Tatars: {
    bonuses: [
      "Livestock food supplies last 50% longer.",
      "Units on higher ground deal 25% extra damage.",
      "From Castle Age, every new Town Center comes with two Sheep.",
      "Research Thumb Ring and Parthian Tactics for free.",
    ],
    team: "Mounted archers see two tiles farther.",
    research: {
      "Silk Armor": "Scout Cavalry, Steppe Lancers and Cavalry Archers gain one melee and one pierce armor.",
      "Timurid Siegecraft": "Trebuchets gain two range.",
    },
  },
  Teutons: {
    bonuses: [
      "Farms cost 40% less.",
      "Town Centers hold ten extra units and towers hold five extra.",
      "Infantry and mounted units gain one melee armor in Castle Age and two in Imperial.",
      "Monks can heal from twice as far away.",
      "Research Murder Holes and Herbal Medicine for free.",
    ],
    team: "Units resist conversion more effectively.",
    research: {
      Ironclad: "Siege weapons gain four melee armor.",
      Crenellations: "Castles gain three range. Garrisoned infantry contribute arrows.",
    },
  },
  Tupi: {
    bonuses: [
      "Start with 25 extra of each resource.",
      "Villagers can shelter in Settlements.",
      "Recover 15% of each unit’s cost when it dies.",
      "Archery Range and Barracks research uses half the food.",
    ],
    team: "Towers and Castles add ten population space each.",
    research: {
      Caciques: "Champi Warriors and Slingers attack 25% faster.",
      Curare: "Foot archers and fortifications inflict poison damage.",
    },
  },
  Turks: {
    bonuses: [
      "Collect gold 25% faster.",
      "Scout Cavalry have one more pierce armor and upgrade for free.",
      "Chemistry is free. Other gunpowder research costs half as much.",
      "Gunpowder troops have 25% more HP.",
    ],
    team: "Train gunpowder troops 25% faster.",
    research: {
      Sipahi: "Mounted archers gain 20 HP.",
      Artillery: "Bombard Towers, Bombard Cannons and Cannon Galleons gain two range.",
    },
  },
  Varangians: {
    bonuses: [
      "Shepherds, fishers and hunters also produce gold.",
      "Bloodlines and Caravan are 50% more effective.",
      "Varangian Guards attack 25% faster and earn 50% extra gold.",
      "Longships and Catapult Galleons attack 15% faster.",
    ],
    team: "Knights and their upgrades deal one extra damage to infantry.",
    research: {
      "Vendel Legacy": "Attacks from the Knight line also damage nearby enemies.",
      Gothikon: "Varangian Guards can throw axes at intervals.",
    },
  },
  Vietnamese: {
    bonuses: [
      "See enemy Town Centers when the match starts.",
      "Research economic upgrades twice as fast and pay no wood for them.",
      "Foot archers and Skirmishers have 20% more HP.",
      "Research Conscription for free.",
    ],
    team: "Unlock the Imperial Skirmisher upgrade in Imperial Age.",
    research: {
      Chatras: "Battle Elephants gain 100 HP.",
      "Paper Money": "Lumberjacks generate a small amount of gold as they chop.",
    },
  },
  Vikings: {
    bonuses: [
      "Wheelbarrow and Hand Cart are free.",
      "Infantry have 20% more HP from Feudal Age onward.",
      "Warships cost 10% less in Feudal, 15% less in Castle and 20% less in Imperial.",
    ],
    team: "Docks are 15% cheaper.",
    research: {
      Chieftains: "Infantry deal five extra damage to cavalry and four extra to camel units.",
      Bogsveigar: "Longships and units in the Archer line gain one attack.",
    },
  },
  Wei: {
    bonuses: [
      "Each economic technology grants a Villager.",
      "Hei Guang Cavalry and Xianbei Raiders have 20% more HP in Castle Age and 30% more in Imperial.",
      "Traction Trebuchets and Lou Chuans cost 25% less.",
    ],
    team: "Cavalry deal two extra damage to siege weapons.",
    research: {
      Tuntian: "Soldiers generate food over time.",
      "Ming Guang Armor": "Mounted units gain four melee armor.",
    },
  },
  Wu: {
    bonuses: [
      "Completing a military production building or Dock awards 55 food.",
      "Infantry recover 10 HP per minute in Feudal, 15 in Castle and 30 in Imperial.",
      "Jian Swordsmen and Hei Guang Cavalry gain two attack in Imperial Age.",
      "Careening and Dry Dock are free.",
    ],
    team: "Build Houses twice as fast.",
    research: {
      "Red Cliffs Tactics": "Demolition Ships and Fire Archers inflict fire damage on ships and buildings.",
      "Sitting Tiger": "Traction Trebuchets and the trebuchet on the Lou Chuan launch extra shots.",
    },
  },
};

export const uniqueResearch = new Map(
  Object.entries(guides).flatMap(([civilization, guide]) =>
    Object.entries(guide.research).map(([name, effect]) => [name, { civilization, effect }] as const),
  ),
);
