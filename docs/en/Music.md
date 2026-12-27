<!-- nav -->
[Overview](README.md) › [Page types](README.md#page-types) › **Music** · [Deutsch](../de/Musik.md)
<!-- /nav -->

# Music

![Music page](../img/en/panel-music.png)

Title, artist, progress, volume and up to three players. From two players on there is ALL, which controls them together.
The name of a player has at most 8 characters on the panel, and FAVORITES only appears if there are any.

## Adding a player

Press **＋ Player** and choose the source. For known adapters, the datapoints fill in by themselves.

| Source | Enter |
| --- | --- |
| Alexa (`alexa2`) | Echo from the list, or its serial number |
| Spotify (`spotify-premium`) | only the instance |
| Sonos (`sonos`) | IP of the speaker, as under `sonos.0.root` |
| Squeezebox (`squeezeboxrpc`) | name as under `squeezeboxrpc.0.Players` |
| MPD (`mpd`) | not tested on a real device yet, please compare the datapoints |
| Own datapoints | everything else |

## Favorites

![Favorites](../img/en/panel-detail-favorites.png)

Up to 8 per player, on the panel behind the FAVORITES button.

- **Spotify:** choose a playlist and a device, in random order if you like. Instead of choosing from the list you can
  paste the link from “Share”. If an Echo is missing, play Spotify on it for a moment and open the page again.
- **Radio:** a station through TuneIn on an Echo. Write numbers as words, e.g. “BBC Radio Two”.
- **Voice command:** a sentence as if said to Alexa, without “Alexa”.
- **Other:** more Alexa services or your own datapoint.

<!-- next -->
---

← [Thermostat page](Thermostat-page.md) · [Overview](README.md) · [Network](Network.md) →
<!-- /next -->
