# nspanel-ui.be – Berry-Treiber für ioBroker.nspanel-ui (Tasmota32)
#
# Aufgabe: MQTT <-> UART zum Display durchreichen.
#   Adapter -> Panel : cmnd/<topic>/NspSend   {"m":["pg~fp~HAUS~~p2", ...]}
#   Panel -> Adapter : tele/<topic>/RESULT    {"NspRecv":"xy~p2~100~50"}
#   Roh-Befehl       : cmnd/<topic>/Nextion   page 0
#   Status           : tele/<topic>/RESULT    {"NspDrv":{"ver":"0.1.0","model":"NX4832T035_011","tft":"0.1.0"}}
#   TFT-Update       : NspFlash http://<pc>:8080/nspanel-ui.tft   (Fortschritt als {"NspFlash":{"percent":n}})
#   Tasten/Relais    : stat/<topic>/RESULT {"Button1":{"Action":"SINGLE"}}, cmnd/<topic>/POWER1 ON  (Tasten sind per SetOption73 von den Relais getrennt)
#   Jahreszeit       : cmnd/<topic>/NspSeason 1   (Schmuck der Boot-Animation, bleibt gespeichert; 0 = keiner)
#   Debug            : tele/<topic>/RESULT    {"NspRaw":"88"}   (alles, was kein Text ist)
#
# Installation: Datei unter "Konsolen > Dateisystem verwalten" hochladen und
# in autoexec.be eintragen:   load("nspanel-ui.be")
#
# Einstellungen oben (Pins, Baudrate, Sendeabstand) nur ändern, wenn nötig.

import string
import json
import mqtt
import persist

class NspUi
  # --- Einstellungen -------------------------------------------------
  static VER = "0.1.8"
  static PIN_RX = 17        # ESP32-RX  <- Display-TX   (NSPanel EU)
  static PIN_TX = 16        # ESP32-TX  -> Display-RX
  static BAUD = 115200
  static MAX_QUEUE = 400    # mehr wartende Nachrichten verwirft der Treiber
  static WINDOW = 1         # naechste Nachricht erst nach der Quittung: waehrend das Display zeichnet, gehen Bytes verloren
  static ACK_TIMEOUT = 500  # ms, danach geht es auch ohne Quittung weiter

  var ser, buf, queue, pumping, gap, topic, model, tft, probes
  var flash_mode, flash_state, flash_host, flash_port, flash_path, flash_size, flash_written
  var flash_tcp, flash_buf, flash_last, flash_pct
  var inflight, sent_at, acks, wait, pump_loop, season

  def init()
    self.buf = bytes()
    self.queue = []
    self.pumping = false
    self.gap = 5            # Mindestabstand in ms (Befehl NspGap <ms>); ohne Quittung zusaetzlich 0,6 ms je Zeichen
    self.topic = nil
    self.model = ""
    self.tft = str(persist.find("nsp_tft", ""))     # gemerkt: beim Start ist noch kein hello da
    self.probes = 0
    self.season = int(persist.find("nsp_season", 0))
    self.flash_mode = 0
    self.flash_buf = bytes()
    self.inflight = 0
    self.sent_at = 0
    self.wait = 0
    self.pump_loop = / -> self.pump()
    self.acks = false      # wird true, sobald das Display quittiert (neues TFT)
    self.ser = serial(self.PIN_RX, self.PIN_TX, self.BAUD, serial.SERIAL_8N1)

    # Tasten und Relais getrennt: eine Taste schaltet kein Relais von allein, sie meldet nur ihre Aktion per MQTT
    tasmota.cmd("SetOption73 1")
    # Sensoren sind erst nach ein paar Sekunden da
    tasmota.set_timer(10000, def () self.fix_temp() end)
    tasmota.add_driver(self)
    # MQTT-Verbindung weg: das Display zeigt sofort die Warteseite (nicht erst nach der Zeitueberwachung)
    tasmota.add_rule("MQTT#Disconnected", def () self.queue = [] self.inflight = 0 if self.flash_mode == 0 self.tx("offline") end end)
    tasmota.add_cmd("NspSend", / cmd, idx, payload, payload_json -> self.cmd_send(payload, payload_json))
    tasmota.add_cmd("Nextion", / cmd, idx, payload -> self.cmd_raw(payload))
    tasmota.add_cmd("NspFlash", / cmd, idx, payload -> self.cmd_flash(payload))
    tasmota.add_cmd("NspGap", / cmd, idx, payload -> self.cmd_gap(payload))
    tasmota.add_cmd("NspSeason", / cmd, idx, payload -> self.cmd_season(payload))
    tasmota.add_cmd("NspInfo", / cmd, idx, payload -> self.cmd_info())

    # Display braucht nach dem Start einen Moment; dann nach dem Modell fragen
    # nach einem ESP-Neustart laeuft das Display weiter: sofort Warteseite zeigen, bis der Adapter da ist
    # gleich danach der Anlass: so sieht man den Schmuck, bevor der Adapter die Startseite schickt
    tasmota.set_timer(1000, def () self.send_offline() self.send_season() end)
    tasmota.set_timer(4000, def () self.send_offline() self.send_season() end)
    tasmota.set_timer(3000, def () self.probe() end)
    log("NSP: Treiber " + self.VER + " gestartet", 2)
  end

  # --- Temperaturfuehler -----------------------------------------------
  # NTC am ADC des NSPanel: ohne diese Kennwerte meldet Tasmota Unsinn (z. B. 4 Grad am Schreibtisch).
  # Tasmota antwortet {"AdcParam1":[38,32000,10000,3350,0]}: GPIO, dann die drei Kennwerte.
  # Nur wenn Tasmota einen ADC-Temperaturfuehler meldet und die Werte abweichen: einmal gesetzt, bleibt es so.
  def fix_temp()
    var sensors = tasmota.read_sensors()
    if sensors == nil || string.find(sensors, '"ANALOG":{"Temperature') < 0
      return
    end
    var r = tasmota.cmd("AdcParam1")
    if !isinstance(r, map)
      return
    end
    var p = nil
    for k: r.keys()
      if string.find(k, "AdcParam") == 0
        p = r[k]
      end
    end
    if !isinstance(p, list) || size(p) < 4
      return
    end
    if p[1] != 11200 || p[2] != 10000 || p[3] != 3950
      log("NSP: Temperaturfuehler: AdcParam1 2,11200,10000,3950 (war " + str(p) + ")", 2)
      tasmota.cmd("AdcParam1 2,11200,10000,3950")
    end
  end

  # --- MQTT-Topic ------------------------------------------------------
  def get_topic()
    if self.topic == nil
      var r = tasmota.cmd("Topic")
      if isinstance(r, map) && r.contains("Topic")
        self.topic = r["Topic"]
      else
        return "tasmota"
      end
    end
    return self.topic
  end

  def publish(payload_map)
    mqtt.publish("tele/" + self.get_topic() + "/RESULT", json.dump(payload_map), false)
  end

  def publish_drv()
    self.publish({"NspDrv": {"ver": self.VER, "model": self.model, "tft": self.tft}})
  end

  # --- Senden ----------------------------------------------------------
  # UTF-8 -> ISO-8859-1 (die Display-Schriften sind Latin-1: ue, oe, ae, ss, Grad usw.)
  def latin1(text)
    var src = bytes().fromstring(text)
    var out = bytes()
    var i = 0
    var n = size(src)
    while i < n
      var c = src[i]
      if c < 0x80
        out.add(c, 1)
        i += 1
      elif (c == 0xC2 || c == 0xC3) && i + 1 < n
        out.add(((c & 0x1F) << 6) | (src[i + 1] & 0x3F), 1)
        i += 2
      else
        out.add(0x3F, 1)           # "?" fuer Zeichen ausserhalb von Latin-1
        i += 1
        while i < n && (src[i] & 0xC0) == 0x80
          i += 1                   # Folgebytes des Zeichens ueberspringen
        end
      end
    end
    return out
  end

  def tx(text)
    var b = self.latin1(text)
    b += bytes("FFFFFF")
    self.ser.write(b)
  end

  def send_offline()
    if self.flash_mode == 0
      log("NSP: offline an Display", 2)
      self.tx("offline")
    end
  end

  def enqueue(text)
    if self.flash_mode != 0
      return                # waehrend des TFT-Updates nichts senden
    end
    if size(self.queue) >= self.MAX_QUEUE
      self.queue.remove(0)
    end
    self.queue.push(text)
    if !self.pumping
      self.pumping = true
      tasmota.add_fast_loop(self.pump_loop)
    end
  end

  # laeuft im fast_loop, solange etwas wartet: die naechste Nachricht geht direkt nach der Quittung raus
  def pump()
    if size(self.queue) == 0
      self.pumping = false
      tasmota.remove_fast_loop(self.pump_loop)
      return
    end
    var now = tasmota.millis()
    if self.acks && self.inflight >= self.WINDOW
      self.receive()                                   # Quittung sofort abholen, nicht erst im 50-ms-Takt
    end
    if self.acks && self.inflight >= self.WINDOW
      if now - self.sent_at < self.ACK_TIMEOUT
        return                                         # auf Quittung warten
      end
      self.inflight = 0                                # Quittung verloren: weiter
    end
    if now - self.sent_at < self.wait
      return
    end
    var t = self.queue[0]
    self.queue.remove(0)
    self.tx(t)
    self.sent_at = now
    if self.acks
      self.inflight += 1
      self.wait = 0
    else
      self.wait = self.gap + (size(t) * 6) / 10        # altes TFT ohne Quittung: nach Laenge warten
    end
  end

  # --- Befehle ---------------------------------------------------------
  def cmd_send(payload, payload_json)
    if isinstance(payload_json, map) && payload_json.contains("m") && isinstance(payload_json["m"], list)
      for m: payload_json["m"]
        self.enqueue(str(m))
      end
    elif size(payload) > 0
      self.enqueue(payload)
    end
    tasmota.resp_cmnd('{"NspSend":"Done"}')
  end

  def cmd_raw(payload)
    if size(payload) > 0
      self.enqueue(payload)
    end
    tasmota.resp_cmnd('{"Nextion":"Done"}')
  end

  def cmd_gap(payload)
    var g = int(payload)
    if g >= 0 && g <= 500
      self.gap = g
    end
    tasmota.resp_cmnd('{"NspGap":' + str(self.gap) + '}')
  end

  # Anlass fuer die Boot-Animation: das Display kann sich nichts merken, also bleibt er hier gespeichert.
  # Gespeichert wird nur eine Aenderung, das schont den Flash.
  def cmd_season(payload)
    if size(payload) > 0
      var n = int(payload)
      if n >= 0 && n <= 9 && n != self.season
        self.season = n
        persist.nsp_season = n
        persist.save()
        self.send_season()
      end
    end
    tasmota.resp_cmnd('{"NspSeason":' + str(self.season) + '}')
  end

  # erst ab Display-Software 0.8.0: aeltere kennen die Nachricht nicht und melden sie als beschaedigt
  def send_season()
    var v = string.split(self.tft, ".")
    if size(v) < 2 || (int(v[0]) == 0 && int(v[1]) < 8)
      return
    end
    self.enqueue("sea~" + str(self.season))
  end

  def cmd_info()
    tasmota.resp_cmnd(json.dump({"NspInfo": {"ver": self.VER, "model": self.model, "tft": self.tft,
      "queue": size(self.queue), "gap": self.gap, "acks": self.acks}}))
  end

  # --- TFT-Update (Nextion-Upload-Protokoll) ---------------------------
  # Konsole:  NspFlash http://<pc>:8080/nspanel-ui.tft
  def cmd_flash(url)
    if self.flash_mode != 0
      tasmota.resp_cmnd('{"NspFlash":"laeuft schon"}')
      return
    end
    if !self.parse_url(url)
      tasmota.resp_cmnd('{"NspFlash":"URL muss mit http:// beginnen"}')
      return
    end
    tasmota.resp_cmnd('{"NspFlash":"Start"}')
    # waehrend des Flashens keine neuen MQTT-Versuche: ein nicht erreichbarer Broker blockiert Tasmota alle paar Sekunden
    # (kein SetOption3: das startet Tasmota neu)
    tasmota.cmd("MqttRetry 3600")
    tasmota.set_timer(200, def () self.flash_begin() end)
  end

  def parse_url(url)
    if string.find(url, "http://") != 0
      return false
    end
    var u = url[7 .. size(url) - 1]
    var slash = string.find(u, "/")
    var hp = u
    self.flash_path = "/"
    if slash >= 0
      hp = u[0 .. slash - 1]
      self.flash_path = u[slash .. size(u) - 1]
    end
    var colon = string.find(hp, ":")
    self.flash_port = 80
    self.flash_host = hp
    if colon >= 0
      self.flash_host = hp[0 .. colon - 1]
      self.flash_port = int(hp[colon + 1 .. size(hp) - 1])
    end
    return size(self.flash_host) > 0
  end

  # liefert nil bei Erfolg, sonst eine Fehlermeldung
  def open_url(offset)
    if self.flash_tcp != nil
      self.flash_tcp.close()
    end
    self.flash_tcp = tcpclient()
    if !self.flash_tcp.connect(self.flash_host, self.flash_port)
      return "Verbindung zum Webserver fehlgeschlagen"
    end
    self.flash_tcp.write("GET " + self.flash_path + " HTTP/1.0\r\nHost: " + self.flash_host +
      "\r\nRange: bytes=" + str(offset) + "-\r\nConnection: close\r\n\r\n")
    var hdr = bytes()
    var hend = -1
    var tries = 0
    while hend < 0 && tries < 60
      if self.flash_tcp.available() > 0
        hdr += self.flash_tcp.readbytes(256)
        var i = 0
        while i + 3 < size(hdr)
          if hdr[i] == 13 && hdr[i + 1] == 10 && hdr[i + 2] == 13 && hdr[i + 3] == 10
            hend = i
            break
          end
          i += 1
        end
      else
        tasmota.delay(100)
        tries += 1
      end
    end
    if hend < 0
      return "keine Antwort vom Webserver"
    end
    var head = hdr[0 .. hend - 1].asstring()
    var partial = string.find(head, " 206") >= 0
    if string.find(head, " 200") < 0 && !partial
      return "Webserver: " + head[0 .. 30]
    end
    var skip = 0
    if offset > 0 && !partial
      skip = offset        # Server kennt kein Range: ab Dateianfang lesen und Anfang verwerfen
    end
    if offset == 0
      var low = string.tolower(head)
      var p = string.find(low, "content-length:")
      if p < 0
        return "Content-Length fehlt"
      end
      var rest = low[p + 15 .. size(low) - 1]
      var e = string.find(rest, "\r")
      if e >= 0
        rest = rest[0 .. e - 1]
      end
      while size(rest) > 0 && rest[0] == " "
        rest = rest[1 .. size(rest) - 1]
      end
      self.flash_size = int(rest)
    end
    self.flash_buf = bytes()
    if size(hdr) > hend + 4
      self.flash_buf = hdr[hend + 4 .. size(hdr) - 1]
    end
    var waited = 0
    while skip > 0 && waited < 400
      var have = size(self.flash_buf)
      if have > 0
        var k = have
        if k > skip
          k = skip
        end
        if k == have
          self.flash_buf = bytes()
        else
          self.flash_buf = self.flash_buf[k .. have - 1]
        end
        skip -= k
      elif self.flash_tcp.available() > 0
        self.flash_buf = self.flash_tcp.readbytes(1024)
        waited = 0
      else
        tasmota.delay(20)
        waited += 1
      end
    end
    if skip > 0
      return "Fortsetzen: Verbindung zu langsam oder abgebrochen (noch " + str(skip) + " Bytes)"
    end
    return nil
  end

  def flash_begin()
    var err = self.open_url(0)
    if err != nil
      self.flash_fail(err)
      return
    end
    if self.flash_size < 1000
      self.flash_fail("Datei zu klein: " + str(self.flash_size) + " Bytes")
      return
    end
    log("NSP: Flash " + str(self.flash_size) + " Bytes von " + self.flash_host, 2)
    self.queue = []
    self.buf = bytes()
    self.flash_mode = 1
    self.flash_state = 1
    self.flash_written = 0
    self.flash_pct = -1
    self.flash_last = tasmota.millis()
    self.tx("DRAKJHSUYDGBNCJHGJKSHBDN")
    self.tx("recmod=0")
    self.tx("recmod=0")
    self.tx("connect")
  end

  def flash_fail(msg)
    log("NSP: Flash-Fehler: " + msg, 2)
    if self.flash_tcp != nil
      self.flash_tcp.close()
    end
    self.flash_mode = 0
    tasmota.cmd("MqttRetry 10")
    self.publish({"NspFlash": {"error": msg}})
  end

  def flash_done()
    if self.flash_tcp != nil
      self.flash_tcp.close()
    end
    self.flash_mode = 0
    tasmota.cmd("MqttRetry 10")
    log("NSP: Flash fertig", 2)
    self.publish({"NspFlash": {"done": true}})
    self.model = ""
    self.probes = 0
    self.buf = bytes()
    tasmota.set_timer(10000, def () self.probe() end)
  end

  def flash_poll()
    if self.ser.available() > 0
      self.buf += self.ser.read()
    end
    if tasmota.millis() - self.flash_last > 20000
      self.flash_fail("Timeout - Display aus- und einschalten (Strom trennen)")
      return
    end
    while size(self.buf) > 0 && self.flash_mode != 0
      var b0 = self.buf[0]
      if b0 == 0x05
        self.drop(1)
        self.flash_last = tasmota.millis()
        self.write_block()
      elif b0 == 0x08
        if size(self.buf) < 5
          break
        end
        var off = self.buf[1] | (self.buf[2] << 8) | (self.buf[3] << 16) | (self.buf[4] << 24)
        self.drop(5)
        if off > 0
          var err = self.open_url(off)
          if err != nil
            self.flash_fail(err)
            return
          end
          self.flash_written = off
        end
        self.write_block()
      else
        var n = size(self.buf)
        var found = -1
        var i = 0
        while i + 2 < n
          if self.buf[i] == 0xFF && self.buf[i + 1] == 0xFF && self.buf[i + 2] == 0xFF
            found = i
            break
          end
          i += 1
        end
        if found < 0
          break
        end
        var frame = bytes()
        if found > 0
          frame = self.buf[0 .. found - 1]
        end
        self.drop(found + 3)
        if string.find(frame.asstring(), "comok") >= 0 && self.flash_state == 1
          self.flash_state = 2
          self.model = ""
          var f = string.split(frame.asstring(), ",")
          if size(f) > 2
            log("NSP: Display " + f[2], 2)
          end
          tasmota.set_timer(100, def ()
            self.tx("whmi-wris " + str(self.flash_size) + "," + str(self.BAUD) + ",res0")
          end)
        elif size(frame) > 0
          log("NSP: Flash-Antwort " + frame.tohex(), 3)
        end
      end
    end
  end

  def write_block()
    var remain = self.flash_size - self.flash_written
    if remain <= 0
      self.flash_done()
      return
    end
    var want = remain
    if want > 4096
      want = 4096
    end
    # schwaches WLAN: stockt der Download 3 s, neu verbinden und ab der fehlenden Stelle weiterladen.
    # Gesamtfrist pro Block, damit Tasmota (MQTT, Watchdog) nicht minutenlang blockiert:
    # neu verbinden nur in den ersten 10 s, nach 20 s ist Schluss.
    var start = tasmota.millis()
    var tries = 0
    var resumes = 0
    while size(self.flash_buf) < want && resumes <= 5 && tasmota.millis() - start < 20000
      if self.flash_tcp == nil
        break
      elif self.flash_tcp.available() > 0
        self.flash_buf += self.flash_tcp.readbytes(want - size(self.flash_buf))
        tries = 0
      elif tries < 60
        tasmota.delay(50)
        tries += 1
      else
        resumes += 1
        tries = 0
        if resumes <= 5 && tasmota.millis() - start < 10000
          var keep = self.flash_buf
          var off = self.flash_written + size(keep)
          log("NSP: Download stockt, weiter ab " + str(off) + " Bytes", 2)
          var err = self.open_url(off)
          if err == nil
            self.flash_buf = keep + self.flash_buf
          else
            # Socket zu: sonst landen Fehlerseite oder Bytes ab falscher Stelle als TFT-Daten im Display
            log("NSP: " + err, 2)
            self.flash_tcp.close()
            self.flash_buf = keep
          end
          self.flash_last = tasmota.millis()
        else
          break
        end
      end
    end
    if size(self.flash_buf) < want
      self.flash_fail("Download abgebrochen bei " + str(self.flash_written) + " Bytes")
      return
    end
    var blk = self.flash_buf[0 .. want - 1]
    if size(self.flash_buf) > want
      self.flash_buf = self.flash_buf[want .. size(self.flash_buf) - 1]
    else
      self.flash_buf = bytes()
    end
    self.ser.write(blk)
    self.flash_written += want
    self.flash_last = tasmota.millis()
    var pct = (self.flash_written * 100) / self.flash_size
    if pct / 5 != self.flash_pct / 5 || pct == 100
      self.flash_pct = pct
      log("NSP: Flash " + str(pct) + " %", 2)
      self.publish({"NspFlash": {"percent": pct}})
    end
  end

  # --- Modell abfragen -------------------------------------------------
  def probe()
    if self.model != "" || self.probes >= 5
      return
    end
    self.probes += 1
    self.tx("connect")
    tasmota.set_timer(5000, def () self.probe() end)
  end

  # --- Empfangen -------------------------------------------------------
  def every_50ms()
    if self.flash_mode != 0
      self.flash_poll()
      return
    end
    self.receive()
  end

  def receive()
    if self.ser.available() > 0
      self.buf += self.ser.read()
    end
    var n = size(self.buf)
    if n > 2048
      self.buf = bytes()   # Müll ohne Ende-Marker verwerfen
      return
    end
    while true
      n = size(self.buf)
      var found = -1
      var i = 0
      while i + 2 < n
        if self.buf[i] == 0xFF && self.buf[i + 1] == 0xFF && self.buf[i + 2] == 0xFF
          found = i
          break
        end
        i += 1
      end
      if found < 0
        break
      end
      var frame = bytes()
      if found > 0
        frame = self.buf[0 .. found - 1]
      end
      self.drop(found + 3)
      if size(frame) > 0
        self.on_frame(frame)
      end
    end
  end

  def drop(n)
    if n >= size(self.buf)
      self.buf = bytes()
    else
      self.buf = self.buf[n .. size(self.buf) - 1]
    end
  end

  def on_frame(frame)
    var s = frame.asstring()
    if s == "k"
      if !self.acks
        self.acks = true
        self.inflight = 0
      elif self.inflight > 0
        self.inflight -= 1
      end
      return
    end
    if string.find(s, "comok") == 0
      self.on_comok(s)
    elif string.find(s, "~") >= 0 || s == "wake"
      if string.find(s, "hello~") == 0
        var f = string.split(s, "~")
        if size(f) > 1
          if self.tft != f[1]
            self.tft = f[1]
            persist.nsp_tft = f[1]
            persist.save()
          end
          self.publish_drv()
          self.send_season()        # auch ohne WLAN und Adapter
        end
      end
      self.publish({"NspRecv": s})
    else
      self.publish({"NspRaw": frame.tohex()})
    end
  end

  # "comok 1,30601-0,NX4832T035_011,163,61488,D264B8204F0E1828,16777216"
  def on_comok(s)
    var f = string.split(s, ",")
    if size(f) > 2
      self.model = f[2]
    end
    log("NSP: Display " + self.model, 2)
    self.publish_drv()
  end
end

var nsp_ui = NspUi()
