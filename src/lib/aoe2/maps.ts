/** OpenBracket's competitive map notes. Thumbnails are illustrative layouts,
 * not seeded game previews. Keep generation data out of the roster editor. */
export const terrains = {
  open: "Open land",
  forest: "Closed land",
  ridge: "High ground",
  islands: "Water",
  lake: "Hybrid",
  coast: "Hybrid",
  river: "River crossing",
  nomad: "Nomad",
  random: "Variable",
  world: "Real World",
  special: "Special",
};

type MapNotes = [name: string, layout: keyof typeof terrains, description: string];

export const maps: MapNotes[] = [
  [
    "Alpine Lakes",
    "lake",
    "Small lakes break up snowy terrain. Scout the shore fish and decide early whether a dock is worth the wood.",
  ],
  [
    "Amazon Tunnels",
    "forest",
    "Forests funnel both teams into narrow approaches. Scout the openings before committing to a long boom.",
  ],
  [
    "Archipelago",
    "islands",
    "Several islands leave uncertain landing routes. Protect fishing boats while looking for an unguarded beach.",
  ],
  [
    "Atacama",
    "open",
    "Wood is concentrated toward the center. Early control of the main forest can matter more than protecting a distant resource.",
  ],
  [
    "Baltic",
    "lake",
    "Players settle around an inland sea. A navy can defend fishing spots, but a land route remains around the shore.",
  ],
  [
    "Bog Islands",
    "islands",
    "Shallow terrain connects islands. Watch for units crossing the bog alongside ships.",
  ],
  [
    "Bogland",
    "lake",
    "Wetlands make routes hard to read at first glance. Check the shallows before deciding where to wall.",
  ],
  [
    "Border Dispute",
    "open",
    "Close starts put pressure on early resource collection. Find the enemy base before choosing a first lumber camp.",
  ],
  [
    "Budapest",
    "river",
    "Two starting town centers make it possible to grow quickly. Keep both economies working and check routes between them.",
  ],
  [
    "Cliffbound",
    "ridge",
    "A ring of cliffs compresses the savanna. Scout the gaps early and plan a second route for reinforcements.",
  ],
  [
    "Coastal",
    "coast",
    "An outer shoreline supports fishing, while land armies can reach opposing bases across the interior.",
  ],
  [
    "Coastal Forest",
    "coast",
    "A wooded interior and a navigable shoreline provide two routes of attack. Check for docks before closing the land approaches.",
  ],
  [
    "Continental",
    "coast",
    "Water around a large landmass opens a choice between expanding offshore and contesting the middle.",
  ],
  [
    "Crater",
    "ridge",
    "A basin framed by higher terrain rewards scouting the rim before moving out toward contested resources.",
  ],
  [
    "Fortified Clearing",
    "forest",
    "Fortifications cover the opening economy. Look for ways to take space outside the starting defenses.",
  ],
  [
    "Ghost Lake",
    "lake",
    "An icy center offers a direct route across the map. Plan walls around the edge of the frozen water.",
  ],
  [
    "Glade",
    "forest",
    "Small clearings among woodlines create natural defensive positions. Scout the gaps between forests.",
  ],
  [
    "Golden Pit",
    "ridge",
    "The largest gold deposits sit in a depression. Holding the high ground around the pit can deny access to the mines.",
  ],
  [
    "Golden Swamp",
    "lake",
    "Gold in the middle draws armies toward the shallows. Ships and ground units can contest the same resources.",
  ],
  [
    "Graupel",
    "nomad",
    "Scout a landing from your transport before placing the first Town Center. Weigh the safety of a landing site against access to shoreline food.",
  ],
  [
    "Haboob",
    "open",
    "A desert battlefield with limited cover. Scout forward resource lines and the space between wood patches.",
  ],
  [
    "Highland",
    "river",
    "A river divides the land. Locate crossings early and watch the opposite bank for enemy docks.",
  ],
  [
    "Hill Fort",
    "ridge",
    "A fortified, elevated starting position gives time to build. Expanding beyond it exposes the next resource lines.",
  ],
  [
    "Islands",
    "islands",
    "Separate home islands make docks essential. Protect fishing boats and keep a transport route in mind.",
  ],
  [
    "Kawasan",
    "lake",
    "Ponds give access to fish without removing the land threat. Scout the routes between water and exposed farms.",
  ],
  [
    "Kilimanjaro",
    "ridge",
    "High terrain in the middle creates an enduring positional advantage. Check the slopes before taking a fight.",
  ],
  [
    "Land Madness",
    "open",
    "Open approaches and awkward walls favor mobility. Secure a safe woodline before sending units across the map.",
  ],
  [
    "Land Nomad",
    "nomad",
    "Scattered villagers build a first town center on land. Bring them together near food and a defensible woodline.",
  ],
  [
    "MegaRandom",
    "random",
    "Resources, starting units, terrain and water vary widely. Read the opening before choosing a build order.",
  ],
  [
    "Michi",
    "forest",
    "A solid belt of trees divides the teams. Prepare for the first cut through the forest and defend the trade route behind it.",
  ],
  [
    "Mountain Pass",
    "ridge",
    "Mountainous ground limits movement. Check each pass before investing in walls or a forward base.",
  ],
  [
    "Nomad",
    "nomad",
    "Villagers start apart with no town center. Choose a settlement near resources while leaving room for a dock and fishing economy.",
  ],
  [
    "Northern Isles",
    "islands",
    "Island starts reward early naval scouting. Look for transports slipping past the main fight at sea.",
  ],
  [
    "Oasis",
    "forest",
    "A large central forest separates the flanks. Keep track of both outside routes and the possibility of a late cut through the trees.",
  ],
  [
    "Pilgrims",
    "islands",
    "Small starting islands push players toward larger land. Balance an early landing against control of the water.",
  ],
  [
    "Rivers",
    "river",
    "Water channels divide the map into land pockets. Check shallows and dock locations before planning expansion.",
  ],
  [
    "Runestones",
    "open",
    "An open land start with scattered woodland. Scout for small gaps and opportunities to pressure exposed gold.",
  ],
  [
    "Scandinavia",
    "coast",
    "Snowy land connects the players with water on the flanks. Competing for fish can leave a land approach vulnerable.",
  ],
  [
    "Serengeti",
    "open",
    "Open savanna and scattered trees demand careful early scouting. Mobile units can slip between resource camps.",
  ],
  [
    "Socotra",
    "coast",
    "A small shared island brings opponents close together. Scout both bases immediately and protect starting food.",
  ],
  [
    "Team Islands",
    "islands",
    "Each team shares an island. Coordinate naval production and guard the coastline against transports.",
  ],
  [
    "Team Moats",
    "lake",
    "Moats shape the approaches to each team. Identify crossings and coordinate who contests the water.",
  ],
  [
    "Valley",
    "ridge",
    "A low central valley offers plentiful hunt. Moving villagers downhill early trades food income against safety.",
  ],
  [
    "Yucatán",
    "forest",
    "Dense woodland and abundant food create room to grow. Watch the openings between the forests as the game develops.",
  ],
  // Random Map and the reimagined Ensemble Studios maps. Include a practical
  // scouting or tournament preparation question for each layout.
  [
    "Acclivity",
    "ridge",
    "Survey the rocky slopes before planning a defensive line. Save space on buildable ground near food and wood.",
  ],
  [
    "Aftermath",
    "open",
    "The opening walls have gaps. Inspect them before sending the scout away, then decide which breach is worth repairing first.",
  ],
  [
    "Aquarena",
    "lake",
    "Sea walls buy time to start fishing. Look for oysters and neutral ports before committing wood to a second dock.",
  ],
  [
    "Canals",
    "river",
    "Trace the channels from your first dock. Check where a fleet can change rivers and reach a second fishing economy.",
  ],
  [
    "Capricious",
    "random",
    "The amount of neutral food and wood can swing sharply between seeds. Count nearby resources before settling on an opening.",
  ],
  [
    "Cenotes",
    "lake",
    "Small pools change the shape of the land routes. Check the gaps between pools when placing the first line of houses.",
  ],
  [
    "Chaos Pit",
    "forest",
    "The starting clearing lacks gold. Decide where to cut out of the trees and how to keep that route open once the first miners leave.",
  ],
  [
    "City of Lakes",
    "lake",
    "Check which lakes both sides can reach. Fishing in more than one lake makes it harder to lose an entire food supply at once.",
  ],
  [
    "Crater Lake",
    "lake",
    "Scout both directions around the basin. A dock can give early warning of movement along the opposite shore.",
  ],
  [
    "Crossroads",
    "open",
    "Follow each approach to the center on a practice seed. Check how soon the first scouting unit can reach an opposing woodline.",
  ],
  [
    "Crownwood",
    "ridge",
    "The forests lie on hilltops. Follow the slopes from the starting base and leave a route for villagers to retreat downhill.",
  ],
  [
    "Dingos",
    "coast",
    "Collect livestock early while it is still within easy reach. Look for a safer route along the coast when predators block the interior.",
  ],
  [
    "Dorothea Quarry",
    "lake",
    "Oysters in the basin offer food away from home. Check the heights around the water before committing villagers to the descent.",
  ],
  [
    "Dunesprings",
    "lake",
    "Choose between nearby springs and a push toward the central pond. Check the reach of your starting gold before expanding into greener terrain.",
  ],
  [
    "Eruption",
    "ridge",
    "Valuable resources sit high on the volcano. Before moving uphill, plan how to replace a villager or reinforce a camp on the summit.",
  ],
  [
    "Frigid Lake",
    "lake",
    "Scout the boundary between ice and open water. See which patches of food are reachable from land before investing in a dock.",
  ],
  [
    "Glacis",
    "open",
    "Partial walls protect part of the starting economy. Find the first exposed resources beyond those walls and keep an exit open.",
  ],
  [
    "Golden Stream",
    "river",
    "The mangrove channel rewards early expansion beyond the starting resources. Scout where villagers can work without being cut off from home.",
  ],
  [
    "Graveyards",
    "open",
    "Use the ruins as landmarks while scouting. Check paths through the debris before placing a forward camp beside a neutral resource.",
  ],
  [
    "Greenland",
    "lake",
    "Much of the water freezes over. Test the ice for a land route before assuming that an island economy is secure.",
  ],
  [
    "Hamburger",
    "coast",
    "Check fishing access on both sides of the land. A second shoreline can keep food coming if the first dock falls.",
  ],
  [
    "Hengehold",
    "open",
    "The stones in the middle draw players toward relics and hunt. Scout a safe path for monks while contesting the central food.",
  ],
  [
    "Hollow Woodlands",
    "lake",
    "Baobabs mark the starting pockets. Compare the distance to the water with the route out of your woods before sending villagers forward.",
  ],
  [
    "Isthmus",
    "coast",
    "A thin strip of sand separates two fishing grounds. Check which sections allow construction and protect both sides of the land connection.",
  ],
  [
    "Karsts",
    "lake",
    "Look beyond the rock formations for gold and stone. Wet ground can leave fewer places for buildings than the open space suggests.",
  ],
  [
    "Loch Ness",
    "river",
    "Scout the crossing in the middle of the river first. Compare the cost of holding it with moving villagers to additional resources along the bank.",
  ],
  [
    "Lowland",
    "ridge",
    "The starting heights give a view of the low ground. Find a second resource camp below before the supplies around the base run out.",
  ],
  [
    "Mangrove Jungle",
    "forest",
    "Check the edges of the mangroves for gaps. Identify usable building sites while scouting a route through the wet terrain.",
  ],
  [
    "Marketplace",
    "open",
    "Find the trading post and scout its approaches. In team games, check how far carts can travel without passing an exposed flank.",
  ],
  [
    "Meadow",
    "open",
    "The meadow offers little natural cover. Identify a second woodline early and plan short walls around the first lumber camp.",
  ],
  [
    "Metropolis",
    "open",
    "Three starting Town Centers can consume a large amount of food. Assign each base a gathering role before filling all three production queues.",
  ],
  [
    "Mired",
    "nomad",
    "Move out of the bog to found a Town Center. Weigh the value of nearby hunt against the risk of settling beside an opponent.",
  ],
  [
    "Moats",
    "lake",
    "A narrow water barrier buys a little time. Check where a crossing, a transport or a ranged unit can reach workers on the bank.",
  ],
  [
    "Mongolia",
    "ridge",
    "Cliffs can form natural barriers. Check where each cliff ends before relying on it to protect a second gold or stone camp.",
  ],
  [
    "Morass",
    "forest",
    "The rainforest leaves valuable food around its edge. Plan a scouting loop through the mud to find the safest hunting ground.",
  ],
  [
    "Mountain Dunes",
    "ridge",
    "The first settlement overlooks the surrounding sand. Mark places to approach a neighboring dune without climbing the entire slope under pressure.",
  ],
  [
    "Mountain Range",
    "ridge",
    "Rocky ground along the range limits construction. Trace the gaps between peaks before choosing where to expand past the divide.",
  ],
  [
    "Mountain Ridge",
    "ridge",
    "Check building placement on the ridge as you scout. A path for units can be too rocky for a wall or a forward production building.",
  ],
  [
    "Murkwood",
    "nomad",
    "Find firm ground near fish or wildlife for the first Town Center. Leave room to expand as you explore the swamp.",
  ],
  [
    "Nile Delta",
    "river",
    "Trace the river branches toward the outer lands. Check where a transport can shorten a long walk to a new settlement.",
  ],
  [
    "Pacific Islands",
    "islands",
    "Start by collecting the scattered herd and scouting your shoreline. Find a landing beach while the first fishing ships explore.",
  ],
  [
    "Paradise Island",
    "coast",
    "Explore the jungle in short loops from the coast. Check how much food is protected by the tree line before choosing a first dock site.",
  ],
  [
    "Prairie",
    "open",
    "Small patches of woodland offer limited shelter. Use the first houses to close the most direct approach to the lumber camps.",
  ],
  [
    "Ravines",
    "ridge",
    "Check whether the nearest ravine blocks a direct route. Look for a second approach before committing to a narrow entrance.",
  ],
  [
    "Ring Fortress",
    "forest",
    "Inspect the fortification line for openings and check which starting resources are inside it. Protect the first workers to venture beyond the ring.",
  ],
  [
    "River Divide",
    "river",
    "Gather the fish along your bank while scouting the opposite side. Decide which crossing gives the safest access to extra resources.",
  ],
  [
    "Sacred Springs",
    "lake",
    "Locate the nearest springs and compare the distance to each side. Watch the paths between them when moving villagers out from the base.",
  ],
  [
    "Salt Marsh",
    "lake",
    "Test the marsh for buildable ground near the starting economy. Keep enough dry space for the buildings needed on the way to Castle Age.",
  ],
  [
    "Sandbank",
    "coast",
    "Scout the edge of the sand for deer and access to the water. Check how far villagers must travel to return their first load of food.",
  ],
  [
    "Sandrift",
    "open",
    "A broad desert separates settlements. Check the ends of the starting forests before sending a scout across the open sand.",
  ],
  [
    "Sardis",
    "forest",
    "The walled opening leads to a fight for the central Trade Workshop. Watch the approaches to the city as you leave the base.",
  ],
  [
    "Seasons",
    "random",
    "The landscape cycles through four seasons. Practice a full cycle and check how each change affects the opening food plan.",
  ],
  [
    "Seize the Mountain",
    "ridge",
    "Compare the routes up the mountain from each starting base. Test the forest gaps at the exact map size the competition will use.",
  ],
  [
    "Sherwood Forest",
    "forest",
    "Use the available animals to discover paths among the trees. Keep track of which clearings can support a second settlement.",
  ],
  [
    "Shipwreck",
    "coast",
    "Scout outward from the wreck before rebuilding. Keep an eye on nearby rivals while looking for a protected stretch of coast.",
  ],
  [
    "Shoals",
    "coast",
    "Fish are spread out in small groups. Look for ways to use the same ships to protect fishing boats and reach coastal gold.",
  ],
  [
    "Shrubland",
    "open",
    "Extra berries lie around the perimeter. Compare a safe starting mill with a second, more exposed mill near the outside forage.",
  ],
  [
    "Stonefront",
    "ridge",
    "The quarries can supply what the starting area lacks. Find a route around the rocks that leaves room for a mining camp.",
  ],
  [
    "Stranded",
    "nomad",
    "Leave the starting island and look for a more productive Town Center site. Check landing space as well as the distance to food.",
  ],
  [
    "Team Glaciers",
    "river",
    "A cold river divides the teams. Coordinate which ally covers the water and which one checks the land approaches.",
  ],
  [
    "Thames",
    "river",
    "Scout the river crossings and the central monument. Confirm the tournament build, as the crossing count changed in update 185872.",
  ],
  [
    "The Passage",
    "river",
    "A thin channel separates the two sides. Test the number of crossing points with the intended number of players before using a team seed.",
  ],
  [
    "Volcanic Island",
    "coast",
    "Compare the route around the coast with the approach toward the volcano. Check the room for docks before planning a naval opening.",
  ],
  [
    "Vulpine",
    "forest",
    "Hunting foxes can bring in gold. Check which ground will support new buildings before cutting a route into the central trees.",
  ],
  [
    "Wade",
    "lake",
    "Scout the shallows in both directions. Check where land units can cross and where a second settlement could collect fish safely.",
  ],
  [
    "Water Nomad",
    "nomad",
    "Agree on a meeting point before the first Town Center goes up. Scout for a site that can support both workers and a fishing economy.",
  ],
  [
    "Wolf Hill",
    "ridge",
    "Scout for herdables in separate groups. Check the approaches to the hill before leaving a lone unit on the high ground.",
  ],
  // Geography and special maps use setup prompts so a host can test how the
  // chosen size and spawn settings affect an asymmetric draw.
  [
    "Amazon",
    "world",
    "Test both banks of the Amazon. Check which starts can place a dock safely and which have the easiest route through the forest.",
  ],
  [
    "Antarctica",
    "world",
    "Explore the edge of the ice. Check where units can walk between shorelines and which starts need a transport to expand.",
  ],
  [
    "Aral Sea",
    "world",
    "Scout around the inland sea before placing the first dock. Compare how easily each team can reach open fishing water.",
  ],
  [
    "Australia",
    "world",
    "Check the distance from each coastal start to the interior. On a large map, time the trip around the coast as well as over land.",
  ],
  [
    "Black Sea",
    "world",
    "Test the water route across the sea against the land route around it. Compare the fishing space on the northern and southern shores.",
  ],
  [
    "Bohemia",
    "world",
    "Look for paths from the basin toward the hills. Check the starting positions for access to wood and a second gold camp.",
  ],
  [
    "Britain",
    "world",
    "Check the routes between the north and south of the island. Identify the stretches of coast where a transport can shorten that journey.",
  ],
  [
    "Byzantium",
    "world",
    "Trace the connections between the sea and the approaches to the straits. Check which settlements can support a dock without giving up land access.",
  ],
  [
    "Caucasus",
    "world",
    "Scout the passes across the mountains. Compare the number of viable routes for a large group of units from each side of the range.",
  ],
  [
    "Central America",
    "world",
    "Map the narrowest parts of the land bridge. Decide which coast needs early vision and which can shelter a fishing economy.",
  ],
  [
    "China",
    "world",
    "Compare inland and coastal start positions. Check where the main rivers interrupt a direct route between allied bases.",
  ],
  [
    "Earth",
    "world",
    "Try several starting assignments. Measure the time to meet an ally across continents and the space available to players sharing one landmass.",
  ],
  [
    "France",
    "world",
    "Scout the river crossings between the interior and the coast. Check that allies can reach each other without a long detour.",
  ],
  [
    "Horn of Africa",
    "world",
    "Explore the tip of the peninsula. Compare the water route along its two shores with the route inland toward neutral resources.",
  ],
  [
    "Iberia",
    "world",
    "Check both coasts of the peninsula for landing sites. Test whether a northern start has the same access to open land as a southern one.",
  ],
  [
    "India",
    "world",
    "Trace the coastline toward the southern tip. Check where a fleet can support an inland push and where terrain separates the two.",
  ],
  [
    "Indochina",
    "world",
    "Scout the channels through the lowlands. Check whether a forward dock can support more than one river route.",
  ],
  [
    "Indonesia",
    "world",
    "Count how many players share an island before setting team positions. Check for an unoccupied island big enough for a second settlement.",
  ],
  [
    "Italy",
    "world",
    "Compare the trip down the peninsula with a transport landing on the opposite coast. Check the space available for team trade.",
  ],
  [
    "Madagascar",
    "world",
    "Explore the long coastline and locate the closest route inland. Check which ends of the island offer a safe first expansion.",
  ],
  [
    "Manchuria",
    "world",
    "Check the paths through northeastern Asia to the coast. Compare how much land each starting position can reach before crossing water.",
  ],
  [
    "Mideast",
    "world",
    "Check which waterways connect on this layout. A dock facing an enclosed body of water may offer food without access to the other bases.",
  ],
  [
    "Norse Lands",
    "world",
    "Explore the inlets before choosing a first dock. Measure how long a land route around the shoreline takes compared with a short crossing.",
  ],
  [
    "Philippines",
    "world",
    "Mark the closest neighboring islands and identify a backup landing. Check that the selected player count leaves enough shoreline for expansion.",
  ],
  [
    "Sea of Japan",
    "world",
    "Compare island and mainland starting space. Scout for routes across the sea where a transport can avoid the main fishing lanes.",
  ],
  [
    "Siberia",
    "world",
    "Test the distance between neighbors on the intended map size. Check how the rivers affect travel across the northern expanse.",
  ],
  [
    "Strait of Malacca",
    "world",
    "Scout both shores of the strait. Check where the channel narrows enough for a single position to cover both naval approaches.",
  ],
  [
    "Texas",
    "world",
    "Compare access to the gulf with room to expand inland. Time the opening journey between the most widely separated player positions.",
  ],
  [
    "West Africa",
    "world",
    "Explore the coastline along the gulf. Compare the first source of food at a coastal start with the options for a player farther inland.",
  ],
  [
    "Border Stones",
    "special",
    "Check the stone formations between starting positions. Test how readily each side can move out while keeping an approach to its home base open.",
  ],
  [
    "Canyons",
    "special",
    "Trace the canyon entrances from both team positions. Test whether units sent in a group take the same route as a single scout.",
  ],
  [
    "Enemy Archipelago",
    "special",
    "Identify which players share land immediately. Agree on a landing plan with the nearest ally before dedicating the fleet to fishing.",
  ],
  [
    "Enemy Islands",
    "special",
    "Check the opposing spawns on each island. Compare how quickly both allies can send help across the water.",
  ],
  [
    "Far Out",
    "special",
    "Time the journey from each starting point to the nearest teammate. Test the extremities of the layout for isolated players.",
  ],
  [
    "Forest Breach",
    "special",
    "A player behind trees may have time to build while a teammate starts beside a rival. Check all team positions before choosing sides.",
  ],
  [
    "Front Line",
    "special",
    "Identify the exposed player on each team. Practice how soon a player farther back can reach the front with reinforcements.",
  ],
  [
    "Holy Line",
    "special",
    "Check relic distribution and the routes between opposing starts. Verify the victory conditions in the lobby before practicing a relic strategy.",
  ],
  [
    "Inner Circle",
    "special",
    "Identify the players with the shortest route to the center. Check whether nearby teammates can cover an outward expansion.",
  ],
  [
    "Journey South",
    "special",
    "Scout the route south and check how the chosen game mode changes the starting economy. Rehearse the move at tournament speed.",
  ],
  [
    "Jungle Islands",
    "special",
    "Check each island for gaps in the jungle large enough for a landing. Plan for space behind the dock when selecting a beach.",
  ],
  [
    "Jungle Lanes",
    "special",
    "Trace each lane to its opposite end. Test where units can change lanes without cutting through trees.",
  ],
  [
    "Motherland",
    "special",
    "Compare the land around each team’s first settlement. Check whether either side has a route to resources outside the main contested area.",
  ],
  [
    "Open Plains",
    "special",
    "Time the fastest path across the plain. Scout both flanks before relying on a single line of houses for protection.",
  ],
  [
    "Ring of Water",
    "special",
    "Trace the shoreline all the way around the ring. Check for land connections before deciding where to place a transport fleet.",
  ],
  [
    "Snake Forest",
    "special",
    "Follow the turns in the tree line. Identify places where a short cut through the forest would save a long march around it.",
  ],
  [
    "Snake Pit",
    "special",
    "Check the exits from the pit for narrow turns. Test team positions with the tournament’s starting age and player count.",
  ],
  [
    "Sprawling Stream",
    "special",
    "Follow each branch of the stream to see which paths it divides. Check the distance between adjacent crossings on the intended map size.",
  ],
  [
    "Swirling River",
    "special",
    "Scout around each bend to see which banks are close together. Compare a short transport crossing with the route along the river.",
  ],
  [
    "The Eye",
    "special",
    "Check the space in the middle and the routes that bypass it. Test whether an outer start can reach an ally before meeting an opponent.",
  ],
  [
    "Twin Forests",
    "special",
    "Compare the gaps alongside both forests. Decide which approach needs immediate vision and which can be closed with a few buildings.",
  ],
  [
    "Yin Yang",
    "special",
    "Follow both curved approaches from the starting base. Check where a change of direction can take units into the opposite flank.",
  ],
];
