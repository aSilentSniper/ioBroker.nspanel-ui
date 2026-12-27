<!-- nav -->
[Overview](README.md) › [Design](README.md#design) › **Floor plan** · [Deutsch](../de/Grundriss.md)
<!-- /nav -->

# Floor plan

<!-- toc -->
**On this page:** [Drawing tiles](#drawing-tiles) · [What a tile shows](#what-a-tile-shows) · [What a tap does](#what-a-tap-does) · [Floors](#floors)
<!-- /toc -->

The floor plan is the start page: one tile per room, with light, temperature and windows at a glance.

![Floor plan on the panel](../img/en/panel-plan.png)

## Drawing tiles

![Floor plan in the admin](../img/en/admin-plan.png)

1. Open **Floor plan** in the admin and choose the floor at the top.
2. **＋ Add tile** places a tile on a free spot. With **▭ Draw tile** you drag one yourself.
3. Click a tile and move it, drag its dots to change the size. The arrow keys move it precisely, `Del` deletes it.
4. For L-shaped rooms, choose the tile and press **＋ Part (L shape)**.
5. Enter the name and datapoints below, then **save**. The panel only changes after that.

## What a tile shows

| Field | Effect |
| --- | --- |
| Light | colors the tile while the light is on |
| Temperature | at the bottom of the tile; the admin tells you if the tile is too small for it |
| Window open | a blue dot as soon as a window is open (`true` = open) |

## What a tap does

Choose under **Tap in the floor plan**:

- **opens the room page:** six places for tiles, on up to 4 pages. You design it with **Design room page →**, see
  [Tiles](Tiles.md).
- **switches the light only**
- **opens the page …:** any of your [pages](Pages.md). The tile then shows the symbol and status of that page.

A dimmed tile has no function yet.

You set the temperature and humidity at the top right of the room page under **Header of the room page**.

## Floors

Up to three floors, with names of at most 4 characters (GF, UF). A floor can only be deleted when it has no tiles left.

### A tile page instead of the floor plan

A floor can show a tile page instead of the floor plan: choose or create one under **Floor “…” shows**. The floor plan
stays saved. Pages with a PIN cannot be used here.

<!-- next -->
---

← [Using the panel](Using-the-panel.md) · [Overview](README.md) · [Tiles](Tiles.md) →
<!-- /next -->
