<!-- nav -->
[Overview](README.md) › [Technology](README.md#technology) › **Buttons and relays** · [Deutsch](../de/Tasten-und-Relais.md)
<!-- /nav -->

# Buttons and relays

The two buttons below the display and the two relays are separate. A button switches no relay by itself.

## Coupling a button

In the admin under **Panels → Buttons and relays**:

- **Button switches:** nothing, relay 1 or relay 2.
- **on button:** press briefly, press twice or long press.
- **also switches a datapoint:** toggles any datapoint, such as a lamp.

**Buttons act at once** saves the wait of about half a second. In return there is only “press briefly”.

## In scripts

| Datapoint | Values |
| --- | --- |
| `panels.<id>.button1`, `button2` | `single`, `double`, `triple`, `quad`, `penta`, `long` |
| `panels.<id>.relay1`, `relay2` | `true` or `false`, switchable |

```js
on({ id: 'nspanel-ui.0.panels.panel1.button1', change: 'any', ack: true }, obj => {
    if (obj.state.val === 'double') {
        setState('nspanel-ui.0.panels.panel1.relay2', true);
    }
});
```

`change: 'any'` matters: without it, the same gesture twice in a row does not trigger the script again.

<!-- next -->
---

← [Several panels](Several-panels.md) · [Overview](README.md) · [Datapoints](Datapoints.md) →
<!-- /next -->
