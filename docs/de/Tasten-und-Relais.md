<!-- nav -->
[Übersicht](README.md) › [Technik](README.md#technik) › **Tasten und Relais** · [English](../en/Buttons-and-relays.md)
<!-- /nav -->

# Tasten und Relais

Die beiden Tasten unter dem Display und die beiden Relais sind getrennt. Eine Taste schaltet von sich aus kein Relais.

## Taste koppeln

Im Admin unter **Panels → Tasten und Relais**:

- **Taste schaltet:** nichts, Relais 1 oder Relais 2.
- **bei Taste:** kurz drücken, zweimal drücken oder lang drücken.
- **schaltet zusätzlich Datenpunkt:** schaltet einen beliebigen Datenpunkt um, etwa eine Lampe.

**Tasten sofort auslösen** spart die Wartezeit von etwa einer halben Sekunde. Dafür gibt es dann nur noch „kurz drücken“.

## In Skripten

| Datenpunkt | Werte |
| --- | --- |
| `panels.<id>.button1`, `button2` | `single`, `double`, `triple`, `quad`, `penta`, `long` |
| `panels.<id>.relay1`, `relay2` | `true` oder `false`, schaltbar |

```js
on({ id: 'nspanel-ui.0.panels.panel1.button1', change: 'any', ack: true }, obj => {
    if (obj.state.val === 'double') {
        setState('nspanel-ui.0.panels.panel1.relay2', true);
    }
});
```

`change: 'any'` ist wichtig: Sonst löst zweimal dieselbe Geste nacheinander nicht aus.

<!-- next -->
---

← [Mehrere Panels](Mehrere-Panels.md) · [Übersicht](README.md) · [Datenpunkte](Datenpunkte.md) →
<!-- /next -->
