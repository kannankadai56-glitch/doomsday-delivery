# Driver customization: integration notes

## Where the requested pieces live
| Brief | In this project |
|---|---|
| `src/data/CharacterCatalog.ts` | `client/src/data/CharacterCatalog.ts` |
| `src/game/DriverMeshBuilder.ts` | `client/src/game/DriverMeshBuilder.ts` (portraits: `portrait.ts`) |
| `src/ui/CharacterLocker.tsx` | `client/src/ui/CharacterLocker.tsx` |
| `GarageModal.tsx` | New: `client/src/ui/GarageModal.tsx` (DRIVER and TRUCK tabs) |
| `AuthService.ts` | There are no accounts. `client/src/game/save.ts` stores coins, owned items and the equipped look in `localStorage`. |
| `RoomManager.ts` | Rooms are managed in `server/index.ts`. |

## Room sync
1. `create` and `join` carry `look: DriverLook`.
2. The server runs `sanitizeLook()` and stores it on the player.
3. `room` broadcasts include `players[].look`, so lobby chips, voice chips and truck cabs all read the same data.
4. `look` (client to server) changes clothes between races. It is ignored while racing.

## Coins
| Source | Coins |
|---|---|
| Delivery, Easy / Medium / Hardcore | 500 / 1000 / 3000 |
| Each near miss | 50 |

One Hardcore delivery unlocks the right to buy the Golden Survivor Armor.

## Adding accounts later (an AuthService)
- Keep the `Wallet` shape (`coins`, `owned`, `hardcoreDone`) plus `look`; load and save it where `load()` / `store()` are called.
- Coins and ownership are trusted from the device today, so a player can edit them. The server only checks that item ids exist.
  Before selling coins or showing rankings, award coins and run `purchase()` on the server, and check ownership in `look`.

## Adding an item
Add one line to `CATALOG`. Colours work immediately; a new shape also needs a case in `buildDriver()`.

## Not built
Spectator mode (the game has none).
