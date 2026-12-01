// Herdr's Spaces sidebar, where each repo brings its own icon: .herdr/icon.{svg,png}
// in the space's folder or repo root, else icon.{svg,png} in the repo root, read on
// the space's own machine. Spaces without one keep Herdr's colored letter avatar.

import { image } from "gpui-kit";
import { checking } from "herdr";
import Spaces from "./spaces-base.js";
import { findIcon } from "./remote-icon.js";

export default class RepoIcons extends Spaces {
  avatar(w, t, fill, g) {
    return g?.icon ? image(g.icon).size(18).flex_none().rounded(5) : super.avatar(w, t, fill, g);
  }

  // After the base has looked at a place's git, look for the icon its repo carries.
  // The previous icon stays up while asking, and when the machine can't be asked.
  async check(key, cx) {
    const previous = this.git[key]?.icon ?? null;
    await super.check(key, cx);
    const info = this.git[key];
    if (!info || checking()) return;
    info.icon = previous;
    const [on, cwd] = JSON.parse(key);
    info.icon = await findIcon(on, cwd, info.top).catch(() => previous);
  }
}
