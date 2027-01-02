# Imported maps

Maps for Counter-Strike: Source by pcpie (Pieter van Heijningen), from [pietervanheijningen/bhop-maps](https://github.com/pietervanheijningen/bhop-maps) at commit `b76be72`. They are under the [MIT licence](LICENSE) of that repository, and its notice has to stay with them.

| Here | Original |
| --- | --- |
| `bhop-atom` | `bhop_atom` |
| `bhop-overline` | `bhop_overline` |
| `bhop-szaq2` | `bhop_szaq2` |
| `bhop-tran` | `bhop_tran` |

`npm run dev` has them at `/?map=bhop-tran` to play and `/?edit=bhop-tran` to edit.

[`tools/vmf`](../../tools/vmf) writes these files. Do not change them by hand:

```sh
git clone https://github.com/pietervanheijningen/bhop-maps
node tools/vmf/run.ts bhop-maps
```

- Every solid has the place and the size of the original. Textures, lights and models are left out.
- The sky, clips and glass are drawn as glass, because they stop players there too.
- A teleport that sends a player back is a reset zone.
- A VMF has no clock. Start and finish are in `tools/vmf/vmf.config.ts`, and agree with the zones that [servers use](https://github.com/srcwr/zones-cstrike).
- A map with displacements, changes of gravity, pushes, filters or sloped triggers is refused, because it would play in another way here.
