import { SYSTEM_ID } from "./config.mjs";

export function registerSettings() {
  game.settings.register(SYSTEM_ID, "activeHack", {
    name: "YZE.Settings.ActiveHack",
    hint: "YZE.Settings.ActiveHackHint",
    scope: "world",
    config: false,
    type: String,
    default: ""
  });

  /** World-wide GM pools (Doom Points, Edge...): { [elementKey]: value } */
  game.settings.register(SYSTEM_ID, "gmPools", {
    scope: "world",
    config: false,
    type: Object,
    default: {},
    onChange: () => Hooks.callAll("yzeGmPoolsChanged")
  });

  game.settings.register(SYSTEM_ID, "welcomeShown", {
    scope: "world",
    config: false,
    type: Boolean,
    default: false
  });

  game.settings.register(SYSTEM_ID, "showWelcome", {
    name: "YZE.Settings.ShowWelcome",
    hint: "YZE.Settings.ShowWelcomeHint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true
  });
}
