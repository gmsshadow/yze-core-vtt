# Year Zero Engine Core for Foundry VTT

A modular [Foundry VTT](https://foundryvtt.com) game system for running Year Zero Engine games, built from the
Year Zero Engine Standard Reference Document (SRD). The SRD is a toolkit rather than one game, so this system starts
with a **Hack Builder**: the GM picks the rules modules their game uses, names the attributes and skills, sets up
harm, pushing and resources, and the sheets, rolls and chat cards follow.

- Foundry VTT **V14** (verified 14.371), built on ApplicationV2 throughout (sheets, builder, dialogs).
- Both SRD dice systems: **dice pools** (D6s, 6 = success, 1 = bane) and **step dice** (D6 to D12, 10+ = two successes).
- No compendium build step. The builder generates a hack's specialties, weapons, tables and rules guide in the world.

> This game is not affiliated with, sponsored, or endorsed by Fria Ligan AB. The Year Zero Engine System Reference
> Document is used under Fria Ligan AB's Free Tabletop License. See [LICENSE.md](LICENSE.md) and the
> [licence agreement](docs/Year-Zero-Engine-License-Agreement.pdf).

## Install

In Foundry's **Game Systems** tab, choose **Install System** and paste this manifest URL:

```
https://raw.githubusercontent.com/gmsshadow/yze-core-vtt/refs/heads/main/system.json

```

## Getting started

1. Create a world with **Year Zero Engine Core**. A welcome window offers to create a hack (dice pool or step dice).
   You can play straight away on the SRD defaults without one.
2. Open the **Hack Builder** from the button at the top of the Items directory, or from a hack item's sheet.
3. Work through the steps, then **Save**. On the Review step, **Generate content** creates the hack's specialty
   items, SRD weapons, roll tables (critical injuries, panic, mishaps) and a rules guide journal.
4. Create characters. The **Create** button on a new character sheet walks through the SRD's creation steps with the
   hack's budgets (attribute points or step increases, skill points or skill ratings, archetype, specialty, traits).

Several hacks can live in one world. The one marked active drives every sheet; switching it re-renders everything.
Hacks can be exported to JSON and imported into another world.

## The Hack Builder

| Step | What you set |
| --- | --- |
| 1 Modules | Which SRD modules the game uses (below). Later steps and sheet sections only appear for modules that are on. |
| 2 Identity | Name, pitch, cover, theme colours, and the game's own words for character, GM, attribute, skill, push and so on. |
| 3 Dice & stats | Dice pool or step dice, attribute and skill lists (any number), and score limits. |
| 4 Characters | Creation budgets, creation options (such as ages), archetypes with key attributes and skills, specialties, traits. |
| 5 Damage | Harm model (Health/Resolve tracks with formulas, attribute damage, or conditions), conditions, critical injury tables. |
| 6 Pushing & resources | Push limit and cost, which dice count banes, panic table, and custom resources (below). |
| 7 Gear & combat | Encumbrance formula, SRD weapons, gear reliability, initiative. |
| 8 Magic | Willpower resource, disciplines, mishap table, safe and chance casting. Only with the Magic module. |
| 9 Travel | Journey tasks and terrain. Only with the Travel module. |
| 10 Advancement | XP (session questions and costs) or skill usage advancement. |
| 11 Review | Checks for broken formulas, unknown keys and gaps in tables; generates the hack's content. |

### Modules

Specialties (and tiered specialties), archetypes, personality traits, pride, conditions, critical injuries, armor and
cover, stressful situations, encumbrance, consumables and supply rolls, gear bonus, gear reliability, artifact dice,
ammo dice, initiative cards, magic, travel, vehicles, mounts, and advantage/disadvantage.

### Formulas

Track sizes, element maximums and carrying capacity are formulas over attribute and skill keys, for example
`ceil((strength + agility) / 2) + 1`. They support `+ - * / %`, brackets, and `ceil`, `floor`, `round`, `min`, `max`
and `abs`. With step dice, attributes hold their die size (6, 8, 10, 12), so the SRD's step dice Health is
`ceil((strength + agility) / 4)`.

### Resources ("elements")

Anything a game counts that the SRD leaves to the hack: Stress, Willpower, Luck, Style, Doom, Reputation, money. Each
one sets its start and maximum (or a formula), when it refreshes, and what it does in a roll:

- **Spend to re-roll** (Luck-style), or **spend for automatic successes** up to a limit (Style-style).
- **Blocks pushing** when spent, and **gained on a push** (always, on a failed push, or per bane).
- **GM scope** for pools the GM holds (Doom, Edge), shown in a GM Pools window from the Actors directory.
- **Supply** type for consumables rolled with a supply roll.

## Playing

- Click an attribute or skill to open the roll dialog: gear bonus, difficulty or advantage, modifiers, condition
  penalties, artifact and ammo dice, resource spends and pride. Dice are coloured by source.
- Chat cards show successes and banes and carry **Push**, **Re-roll**, **Apply damage** and **Apply stress** buttons.
  Pushing re-rolls in place and applies the hack's push cost (damage and stress, attribute damage, stress dice and
  panic, conditions, or doom).
- Damage goes through armor (degraded by banes), tracks or attribute damage, conditions and critical injuries, which
  are rolled on the hack's tables and added to the sheet with lethality and healing times.
- Initiative cards (1 to 10, lowest first) are dealt without repeats when the module is on.
- Advancement is either XP (award, then raise skills at the SRD costs) or usage points per roll.

## Sample games

The project was checked against three published Year Zero Engine games. Their structure (not their text) is modelled
in `tests/fixtures/sample-hacks.mjs` and run by the tests:

| Game | How it is set up |
| --- | --- |
| Sleepy Hollow | SRD dice pool, 4 attributes and 16 skills, stress dice pushes with panic, conditions and critical injuries, Vice and Virtue traits, mounts and vehicles. |
| Welcome to Grimsbury | 5 attributes, Health = `strength + endurance + agility`, Stress = `kenning + will + connect`, Luck spent on re-rolls, age-based creation options, usage advancement, Black Marks and Gold Stars as counters. |
| Terminal State | Step dice, 4 attributes with 3 skills each, Health, Resolve and Firewall tracks, per-attribute conditions, Style (auto-successes, no push after, gained on a failed push), Rep, Cred, and a GM Edge pool. |

## Development

```
npm install
node tools/check-syntax.mjs
npm test
```

Tests run in Node with a small stand-in for the Foundry API (`tests/_stubs.mjs`). They cover the dice maths, the
hack and actor schemas, every template, the builder's review checks, character creation budgets, and the three sample
games. Publishing a GitHub release runs the tests, stamps the version into `system.json` and attaches the zip.

Code is MIT licensed. See [LICENSE.md](LICENSE.md).
