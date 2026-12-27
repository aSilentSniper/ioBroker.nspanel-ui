<!-- nav -->
[Overview](README.md) › [Design](README.md#design) › **Notices** · [Deutsch](../de/Meldungen.md)
<!-- /nav -->

# Notices

<!-- toc -->
**On this page:** [With rules](#with-rules) · [Levels](#levels) · [From scripts](#from-scripts)
<!-- /toc -->

A notice covers the panel until somebody taps OK.

![Notice on the panel](../img/en/panel-detail-notice.png)

If more are waiting, their number is at the top right. The most important one comes first.

## With rules

In the admin under **Display → Notices**, press **＋ Rule**. Choose a datapoint, set the condition, and enter a title (up to
18 characters) and a text (up to 120 characters).

| Condition | Example |
| --- | --- |
| becomes true, becomes false | window open |
| rises above, falls below | freezer above -15 |
| becomes equal to | washing machine reports `done` |

A rule fires once, when the condition is met. It fires again only after the condition was no longer met in between.
If the condition is already met when the adapter starts, there is no notice.

## Levels

| Level | Behavior |
| --- | --- |
| Notice | normal notice |
| Warning | with a yellow stripe, comes before normal notices |
| Alarm | red, comes first and also appears at night |

![Notice of the level alarm](../img/en/panel-detail-notice-alarm.png)

## From scripts

Write text or JSON to the datapoint `notify` of the panel:

```js
setState('nspanel-ui.0.panels.panel1.notify', 'Dinner is ready');

setState('nspanel-ui.0.panels.panel1.notify', JSON.stringify({
    title: 'Doorbell',
    text: 'Somebody is at the door.',
    level: 'warn',
    beep: 2,
    timeout: 60,
}));
```

| Field | Values |
| --- | --- |
| `title` | heading |
| `text` | text |
| `level` | `info`, `warn` or `alarm` |
| `beep` | beeps, 0 to 9 |
| `timeout` | seconds until it disappears by itself. 0 or left out = it stays |

Only beep, without a notice:

```js
setState('nspanel-ui.0.panels.panel1.buzzer', 3);
```

Replace `panel1` with the ID of your panel. You find it in the object tree under `nspanel-ui.0.panels`.

<!-- next -->
---

← [Weather](Weather.md) · [Overview](README.md) · [Trash](Trash.md) →
<!-- /next -->
