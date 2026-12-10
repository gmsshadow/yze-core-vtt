/**
 * Year Zero Engine SRD v1.0 content, © 2023 Fria Ligan AB, used under the Year Zero Engine Free
 * Tabletop License. These are the defaults a new hack starts from; the Hack Builder edits copies.
 */

export const SRD_ATTRIBUTES = [
  { key: "strength", label: "Strength", abbr: "STR", category: "physical", description: "Raw muscle power and brawn." },
  { key: "agility", label: "Agility", abbr: "AGI", category: "physical", description: "Body control, speed, and motor skills." },
  { key: "wits", label: "Wits", abbr: "WIT", category: "mental", description: "Sensory perception, intelligence, and sanity." },
  { key: "empathy", label: "Empathy", abbr: "EMP", category: "mental", description: "Personal charisma and ability to manipulate others." }
];

export const SRD_SKILLS = [
  { key: "force", label: "Force", attribute: "strength", description: "Lift, push, or break something heavy or solid. Any feat of strength." },
  { key: "melee", label: "Melee", attribute: "strength", description: "Attack or defend in close combat, unarmed or with a melee weapon." },
  { key: "stamina", label: "Stamina", attribute: "strength", description: "Physical endurance: hold your breath, resist poison, death saves." },
  { key: "marksmanship", label: "Marksmanship", attribute: "agility", description: "Fire all types of ranged weapons." },
  { key: "mobility", label: "Mobility", attribute: "agility", description: "Speed and motor control: risky climbs, jumps, foot chases, thrown weapons." },
  { key: "stealth", label: "Stealth", attribute: "agility", description: "Sneak, stay undetected, pick pockets. Opposed by Observation if someone is looking." },
  { key: "crafting", label: "Crafting", attribute: "wits", description: "Repair broken gear, build items, understand mechanical constructions." },
  { key: "observation", label: "Observation", attribute: "wits", description: "Examine an area or spot something at a distance. Often a passive roll." },
  { key: "survival", label: "Survival", attribute: "wits", description: "Stay alive in hazardous environments and extreme weather." },
  { key: "healing", label: "Healing", attribute: "empathy", description: "Get a broken character back on their feet or save them from a critical injury." },
  { key: "insight", label: "Insight", attribute: "empathy", description: "Read people and see through lies. Resists Persuasion." },
  { key: "persuasion", label: "Persuasion", attribute: "empathy", description: "Trick or convince. Opposed by Insight if the target resists." }
];

/** Example specialties (SRD p 13-14). extraPush names an attribute whose rolls may be pushed twice. */
export const SRD_SPECIALTIES = [
  { name: "Bodyguard", description: "If someone within Short range of you is hit by an attack, you can dive in to take the hit. Roll for Mobility. It doesn't count as an action in combat. If you roll one or more successes, you take the hit instead of your friend. You can push the roll." },
  { name: "Compassion", extraPush: "empathy", description: "You can push any skill roll based on Empathy twice, not just once like other characters." },
  { name: "Fast Reflexes", description: "You can draw two initiative cards instead of one during the initiative draw. Choose the one you want to use." },
  { name: "Field Surgeon", description: "You get a +1 modifier to Healing when treating someone who is about to die from a critical injury." },
  { name: "Flyweight", description: "When you block in close combat, you can use Agility instead of Strength." },
  { name: "Pack Mule", description: "Your carry limit is increased by +2." },
  { name: "Gut Feeling", description: "You can roll for Observation using Empathy instead of Wits to detect an approaching threat." },
  { name: "Quick Draw", description: "You can draw your weapon so quickly it doesn't cost you an action." },
  { name: "Reckless", extraPush: "agility", description: "You can push any skill roll based on Agility twice, not just once like other characters." },
  { name: "Hardened", track: "resolve", trackBonus: 1, description: "Your maximum Resolve score is increased by 1. You can take this specialty up to three times." },
  { name: "Second Wind", description: "When you are broken, you can get back on your feet immediately. Roll for Stamina. You cannot push the roll. For every success you roll, you get one point of Health or Resolve back (or attribute point, if using attribute damage). You can only use this specialty once while broken, and it has no effect against critical injuries." },
  { name: "Healer", description: "You are very resilient and recover quickly from injuries. The healing time of critical injuries is halved for you." },
  { name: "Sniper", description: "You get a +1 modifier to Marksmanship rolls when firing a single shot (not full auto) at Long range or more, from a hidden position." },
  { name: "Hard Hitter", description: "You get a +1 modification to Melee Combat if you sacrifice your fast action in the round." },
  { name: "Inquisitive", extraPush: "wits", description: "You can push any skill roll based on Wits twice, not just once like other characters." },
  { name: "Killer", description: "You know where to strike to make your enemy fall and not get up. Ever. When your enemy sustains a critical injury you may roll twice and choose the result you want." },
  { name: "Tough", track: "health", trackBonus: 1, description: "Your maximum Health score is increased by 1. You can take this specialty up to three times." },
  { name: "True Grit", extraPush: "strength", description: "You can push any skill roll based on Strength twice, not just once like other characters." },
  { name: "Lucky", description: "When you suffer a critical injury, you get to re-roll the dice and choose the result that you prefer." },
  { name: "Menacing", description: "You can roll for Persuasion using Strength instead of Empathy when you threaten someone." },
  { name: "Merciless", description: "You can perform a coup de grace without rolling for Empathy." },
  { name: "Weapon Specialist", description: "When you use a certain type of weapon, you get a +1 modifier. You can choose this specialty several times, once for each weapon type." },
  { name: "Musician", description: "You get a +1 modifier to all Persuasion rolls in situations where singing or playing an instrument is helpful." }
];

/** Physical critical injuries (SRD p 22-23). lethal: "" | "yes" | modifier text. */
export const SRD_CRITS_PHYSICAL = [
  [11, 11, "Winded", "", "", "None.", ""],
  [12, 12, "Stunned", "", "", "None.", ""],
  [13, 13, "Crippling pain", "", "", "None.", ""],
  [14, 14, "Sprained ankle", "", "", "Mobility −2 and movement is a slow action until a Healing roll is made.", ""],
  [15, 15, "Blood in eyes", "", "", "Observation and Marksmanship −2 until a Healing roll is made.", ""],
  [16, 16, "Concussion", "", "", "Mobility −2.", "D6"],
  [21, 21, "Severed ear", "", "", "Observation −2.", "D6"],
  [22, 22, "Broken toes", "", "", "Movement becomes a slow action.", "D6"],
  [23, 23, "Broken hand", "", "", "Hand cannot be used.", "D6"],
  [24, 24, "Knocked out teeth", "", "", "Persuasion −2.", "D6"],
  [25, 25, "Impaled thigh", "", "", "Movement becomes a slow action.", "2D6"],
  [26, 26, "Slashed shoulder", "", "", "Arm cannot be used.", "D6"],
  [31, 31, "Broken nose", "", "", "Persuasion and Observation −1.", "D6"],
  [32, 32, "Crotch hit", "", "", "One point of damage for every Mobility or Melee roll made.", "D6"],
  [33, 33, "Broken ribs", "", "", "Mobility and Observation −2.", "2D6"],
  [34, 34, "Gouged eye", "", "", "Marksmanship and Observation −2.", "2D6"],
  [35, 35, "Busted kneecap", "", "", "Movement becomes a slow action.", "2D6"],
  [36, 36, "Broken arm", "", "", "Arm cannot be used.", "2D6"],
  [41, 41, "Broken leg", "", "", "Movement becomes a slow action.", "2D6"],
  [42, 42, "Crushed foot", "", "", "Movement becomes a slow action.", "3D6"],
  [43, 43, "Crushed elbow", "", "", "Arm cannot be used.", "3D6"],
  [44, 44, "Punctured lung", "Yes", "Shift", "Stamina and Mobility −2.", "D6"],
  [45, 45, "Bleeding gut", "Yes", "Shift", "One point of damage for every Mobility or Melee roll made.", "D6"],
  [46, 46, "Ruptured intestines", "Yes", "Shift", "Disease with virulence 6.", "2D6"],
  [51, 51, "Busted kidney", "Yes", "Day", "Mobility −2 and movement is a slow action.", "2D6"],
  [52, 52, "Severed arm artery", "Yes −1", "Stretch", "Arm cannot be used.", "D6"],
  [53, 53, "Severed leg artery", "Yes −1", "Stretch", "Movement becomes a slow action.", "D6"],
  [54, 54, "Severed arm", "Yes −1", "Shift", "Arm cannot be used.", "Permanent"],
  [55, 55, "Severed leg", "Yes −1", "Shift", "Movement becomes a slow action.", "Permanent"],
  [56, 56, "Cracked spine", "", "", "Paralyzed from the neck down. If no Healing roll is made in time, the effect is permanent.", "3D6"],
  [61, 61, "Ruptured jugular", "Yes −1", "Round", "Stamina −1.", "2D6"],
  [62, 62, "Ruptured aorta", "Yes −2", "Round", "Stamina −2.", "3D6"],
  [63, 63, "Disemboweled", "Yes", "", "Instant death.", ""],
  [64, 64, "Crushed skull", "Yes", "", "Your story ends here.", ""],
  [65, 65, "Pierced head", "Yes", "", "You die immediately.", ""],
  [66, 66, "Impaled heart", "Yes", "", "Your heart beats for the last time.", ""]
].map(([min, max, name, lethal, timeLimit, effect, healing]) => ({ min, max, name, lethal, timeLimit, effect, healing }));

export const SRD_CRITS_MENTAL = [
  [11, 16, "Trembling", "Modifier −1 on all Agility-based rolls.", "D6"],
  [21, 21, "White hair", "None.", "Permanent"],
  [22, 24, "Anxious", "Modifier −1 on all Wits-based rolls.", "D6"],
  [25, 31, "Sullen", "Modifier −1 on all Empathy-based rolls.", "D6"],
  [32, 35, "Nightmares", "Make an Insight roll every shift spent sleeping. Failure means that the sleep doesn't count.", "D6"],
  [36, 41, "Nocturnal", "You can only sleep during the light part of the day.", "2D6"],
  [42, 43, "Phobic", "You are terrified by something related to what broke you. The GM decides what it is. You suffer one point of stress / damage to Wits each round within Short range of the object of your phobia.", "2D6"],
  [44, 45, "Alcoholic", "You must drink alcohol every day, or suffer one point of stress / damage to Agility.", "3D6"],
  [46, 51, "Claustrophobic", "Every stretch in a confined environment, you suffer one point of stress / damage to Wits.", "2D6"],
  [52, 52, "Mythomaniac", "You cannot stop yourself from lying about everything. The effect needs to be roleplayed.", "2D6"],
  [53, 54, "Paranoia", "You are certain that someone is out to get you. The effect needs to be roleplayed.", "2D6"],
  [55, 55, "Delusion", "You are totally convinced of something that is totally untrue, for example that a certain color or item doesn't exist.", "3D6"],
  [56, 56, "Hallucinations", "Make an Insight roll every shift. If you fail, you suffer a powerful hallucination. The GM determines the details.", "3D6"],
  [61, 62, "Altered personality", "Your personality is altered in a fundamental way. Determine how together with the GM. The effect should be roleplayed.", "Permanent"],
  [63, 63, "Amnesia", "You lose all memory, and cannot recollect who you or the other PCs are. The effect should be roleplayed.", "D6"],
  [64, 65, "Catatonic", "You stare blankly into oblivion, and do not respond to any stimuli.", "D6"],
  [66, 66, "Heart attack", "Your heart stops, and you die of pure fright.", ""]
].map(([min, max, name, effect, healing]) => ({ min, max, name, lethal: max === 66 ? "Yes" : "", timeLimit: "", effect, healing }));

/** Sample panic table (SRD p 10): D6 + current stress. */
export const SRD_PANIC = [
  [1, 6, "Keeping it Together", "You manage to keep your nerves in check. Barely."],
  [7, 7, "Nervous Twitch", "You and all PCs in Short range gain a stress point."],
  [8, 8, "Tremble", "You tremble uncontrollably. All skill rolls using Agility suffer a −2 modifier."],
  [9, 9, "Drop Item", "You drop a weapon or other important item – the GM decides which one."],
  [10, 10, "Freeze", "You're frozen by fear or stress for one round, losing your next turn."],
  [11, 11, "Seek Cover", "You must use your next action to move away from danger and find a safe spot if possible. You must make a retreat roll if you have an enemy at Engaged range. You lose one stress point, but all other PCs in Short range gain one stress point. After one round, you can act normally."],
  [12, 12, "Scream", "You scream for one round, losing your next turn. You lose one stress point, but every PC who hears your scream must make an immediate panic roll."],
  [13, 13, "Flee", "You must flee to a safe place and refuse to leave it. You won't attack anyone and won't attempt anything dangerous. You lose one stress point, but every PC who hears your scream must make an immediate panic roll."],
  [14, 14, "Berserk", "You must immediately attack the nearest person or creature, friendly or not. You won't stop until you or the target is broken. Every PC who witnesses your rampage must make an immediate panic roll."],
  [15, 99, "Catatonic", "You collapse to the floor and can't talk or move, staring blankly into oblivion."]
].map(([min, max, name, description]) => ({ min, max, name, description }));

/** Magic mishaps (SRD p 31): D12. */
export const SRD_MISHAPS = [
  "The magic makes you unable to sleep for D6 days.",
  "Your spell drains your energy, inflicting one point of stress.",
  "Your magic hurts your body and you suffer one point of damage.",
  "The spell triggers a magical disease with a virulence of 2D6. You and everyone within Engaged range of you for the next shift are exposed to the contagion.",
  "The spell also affects a friend or other unintended victim. A healing or helping spell affects an enemy alongside the intended target.",
  "Your magic permanently alters your appearance. The GM decides how.",
  "The spell blinds you. You act as in total darkness for the next full day.",
  "The spell ravages your mind. Immediately roll for a mental critical injury.",
  "The force of the magic breaks bones in your body. Immediately roll for a physical critical injury.",
  "Your magic attracts a demon from another dimension. The demon appears within the next shift and will create all kinds of trouble.",
  "The spell backfires. An offensive spell affects you instead of your intended target. A protective or healing spell wounds instead of healing. A shapeshift goes horribly wrong and you become a dumb animal. A summoned undead, demon, or illusion turns against you.",
  "Your magic rips open a rift to another dimension, and a demon pulls you over to the other side. Time to make a new character. Your old character will come back as an NPC after D66 days but will be… changed."
].map((description, i) => ({ min: i + 1, max: i + 1, name: `Mishap ${i + 1}`, description }));

export const SRD_DISCIPLINES = [
  { key: "awareness", label: "Awareness", description: "Druidic magic of perception and knowledge." },
  { key: "healing", label: "Healing", description: "Druidic magic of mending body and spirit." },
  { key: "shapeshifting", label: "Shapeshifting", description: "Druidic magic of animal forms." },
  { key: "bloodMagic", label: "Blood Magic", description: "Sorcery of blood, fire and demons." },
  { key: "deathMagic", label: "Death Magic", description: "Sorcery of the dead and decay." },
  { key: "elementalism", label: "Elementalism", description: "Sorcery of fire, earth, air and water." },
  { key: "symbolism", label: "Symbolism", description: "Sorcery of runes, illusion and the mind." }
];

/** Weapons (SRD p 20). Damage, bonus (gear dice), range. */
export const SRD_WEAPONS = [
  ["Unarmed", "", 0, 1, "engaged", 0, "melee"],
  ["Blunt instrument", "1H", 1, 1, "engaged", 1, "melee"],
  ["Knife", "1H", 1, 2, "engaged", 0.5, "melee"],
  ["Club", "1H", 2, 1, "engaged", 1, "melee"],
  ["Sword", "1H", 2, 2, "engaged", 1, "melee"],
  ["Battleaxe", "2H", 2, 3, "engaged", 2, "melee"],
  ["Spear", "1H", 1, 2, "short", 1, "melee"],
  ["Rock", "1H", 0, 1, "medium", 0.25, "mobility"],
  ["Sling", "1H", 1, 1, "medium", 0.5, "marksmanship"],
  ["Bow", "2H", 1, 1, "long", 1, "marksmanship"],
  ["Pistol", "1H", 2, 2, "medium", 0.5, "marksmanship"],
  ["Rifle", "2H", 2, 2, "long", 1, "marksmanship"]
].map(([name, grip, bonus, damage, range, weight, skill]) => ({ name, grip, bonus, damage, range, weight, skill }));

export const SRD_RANGES = ["engaged", "short", "medium", "long", "extreme"];

export const SRD_CONDITIONS = [
  { key: "exhausted", label: "Exhausted", category: "physical", attribute: "" },
  { key: "battered", label: "Battered", category: "physical", attribute: "" },
  { key: "wounded", label: "Wounded", category: "physical", attribute: "" },
  { key: "angry", label: "Angry", category: "mental", attribute: "" },
  { key: "scared", label: "Scared", category: "mental", attribute: "" },
  { key: "disheartened", label: "Disheartened", category: "mental", attribute: "" }
];

export const SRD_TRAITS = [
  { key: "pride", label: "Pride", hint: "Once per session, check your Pride for one automatic success." },
  { key: "weakness", label: "Weakness", hint: "Roleplaying it earns extra XP." },
  { key: "darkSecret", label: "Dark Secret", hint: "Something from your past that still threatens you." },
  { key: "bigDream", label: "Big Dream", hint: "Your long-term goal." },
  { key: "buddy", label: "Buddy", hint: "The PC you feel closest to." },
  { key: "relationships", label: "Relationships", hint: "One short sentence for each other PC." }
];

export const SRD_XP_QUESTIONS = [
  "Did you participate in the game session?",
  "Did you explore a new location?",
  "Did you defeat one or more dangerous adversaries?",
  "Did you overcome an obstacle without using force?",
  "Did you act according to your weakness / dark secret / big dream / relationships?",
  "Did you perform another extraordinary action of some kind?"
];

/** Terrain (SRD p 41). */
export const SRD_TERRAIN = [
  ["Road", "×1", "+3", "As terrain", "As terrain", "Long"],
  ["Open", "×1", "+1", "−1", "+1", "Extreme"],
  ["Woods", "×½", "−1", "+1", "+1", "Medium"],
  ["Hills", "×½", "0", "0", "0", "Long"],
  ["Mountains", "×⅓", "−1", "−2", "−1", "Long"],
  ["Lake/River", "×1 (boat)", "+2", "—", "0", "Extreme"],
  ["Swamp", "×¼", "−1", "−1", "0", "Long"],
  ["Ruins", "×½", "0", "−2", "−1", "Medium"]
].map(([name, speed, driving, foraging, hunting, encounter]) => ({ name, speed, driving, foraging, hunting, encounter }));

export const SRD_TRAVEL_TASKS = [
  "Marching", "Driving", "Gathering", "Keeping watch", "Foraging", "Hunting", "Fishing", "Making camp", "Cooking", "Resting", "Sleeping", "Exploring"
];

/** Stressful situations (SRD p 20): potential stress. */
export const SRD_STRESS_FACTORS = [
  ["Being threatened with violence", 1], ["Seeing a friendly character suffer a lethal critical injury", 1],
  ["Seeing something unnatural", 1], ["Seeing a friendly character die", 2], ["Being interrogated", 2],
  ["Facing a frightening supernatural being", 2], ["Witnessing a massacre", 3], ["Being tortured", 3],
  ["Witnessing a horrible supernatural event", 3]
];

/** Critical vehicle damage (SRD p 27), D6 rows only use the first six. */
export const SRD_VEHICLE_CRITS = [
  ["Ricochet", "The attack bounces off the vehicle and strikes another random target in the same zone, inflicting the same damage to it."],
  ["Skid", "The driver must make an immediate skill roll (not an action) – failure means that the driver loses their next turn."],
  ["Windshield Shattered", "Reduces the Maneuverability of the vehicle one step."],
  ["Driver Hit", "The driver suffers damage equal to the damage inflicted on the vehicle."],
  ["Passenger Hit", "A random passenger suffers damage equal to the damage inflicted on the vehicle, and a critical injury. Re-roll if no passengers are present."],
  ["Wheel Blown", "A wheel or thruster is blown out, giving a −2 modifier to all driving skill rolls."],
  ["Severe Spin", "The driver must make an immediate skill roll – failure means the vehicle crashes and is wrecked. Each passenger suffers D3 falling damage plus one per zone of altitude, mitigated by armor."],
  ["Fuel Fire", "The vehicle and everyone inside is exposed to intensity 6 (C) fire."],
  ["Weapon Disabled", "A random mounted weapon is disabled. Re-roll if none."],
  ["Massive Crash", "The vehicle is wrecked; each passenger suffers D6 falling damage plus one per zone of altitude, mitigated by armor."],
  ["Engine Disabled", "The vehicle can't continue. An aerial vehicle can make a controlled landing, losing one zone of altitude per round."],
  ["Explosion", "Everyone inside is exposed to a blast power 9 (B) explosion, and the vehicle is destroyed beyond repair."]
].map(([name, description], i) => ({ min: i + 1, max: i + 1, name, description }));
