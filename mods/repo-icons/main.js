// Herdr's Spaces sidebar, where each repo brings its own icons (see remote-icon.js for the
// files it reads, on the space's own machine).
//
// Two halves meet in the shared "space.icons" map, the contract proposed in
// herdrdev/herdr-app#1183: { [space id]: { kind: "image" | "emoji" | "letter", value } }.
// check() writes the repo's icons there, marked source "repo"; avatar() draws whatever is
// there, so another mod's pick (any entry without source "repo") is drawn and never replaced.
// Spaces without an entry keep Herdr's colored letter avatar.

import { image } from "gpui-kit";
import { checking, panes, setShared, shared, spaces } from "herdr";
import Spaces, { where } from "./spaces-base.js";
import { findIcons, orgAvatar } from "./remote-icon.js";

const ICONS = "space.icons";

export default class RepoIcons extends Spaces {
  avatar(w, t, fill, g) {
    const pick = (shared(ICONS) ?? {})[w.id];
    if (pick?.kind === "image" && pick.value) return image(pick.value).size(18).flex_none().rounded(5);
    if ((pick?.kind === "emoji" || pick?.kind === "letter") && pick.value) {
      return super.avatar({ ...w, name: pick.value }, t, fill, g);
    }
    return super.avatar(w, t, fill, g);
  }

  // After the base has looked at a place's git, look for the icons its repo carries.
  // When the machine can't be asked, the spaces there keep what they showed.
  async check(key, cx) {
    await super.check(key, cx);
    const info = this.git[key];
    if (!info || checking()) return;
    const [on, cwd] = JSON.parse(key);
    let found;
    try {
      found = await findIcons(on, cwd, info.top);
    } catch {
      return;
    }
    const ps = panes();
    const here = spaces().filter((w) => where(w, ps) === key);
    const needsOrg = Boolean(found.owner) && here.some((w) => !(found.local ?? found.named[w.name.toLowerCase()] ?? found.icon));
    const org = needsOrg ? await orgAvatar(found.owner) : null;
    this.publish(here, { ...found, org });
  }

  // This checkout's local icon wins, then the repo's icon for the space's name, then the repo's own,
  // then the GitHub owner's picture when the repo defines no icon.
  publish(here, { local, icon, named, org }) {
    const all = { ...(shared(ICONS) ?? {}) };
    const live = new Set(spaces().map((w) => w.id));
    let changed = false;
    for (const [id, pick] of Object.entries(all)) {
      if (pick?.source === "repo" && !live.has(id)) {
        delete all[id];
        changed = true;
      }
    }
    for (const w of here) {
      if (all[w.id] && all[w.id].source !== "repo") continue;
      const value = local ?? named[w.name.toLowerCase()] ?? icon ?? org;
      const next = value ? { kind: "image", value, source: "repo" } : undefined;
      if (JSON.stringify(all[w.id]) === JSON.stringify(next)) continue;
      if (next) all[w.id] = next;
      else delete all[w.id];
      changed = true;
    }
    if (changed) setShared(ICONS, all);
  }
}
