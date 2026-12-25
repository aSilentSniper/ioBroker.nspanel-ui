// Globale Zahlen-Variablen (nur int möglich)
int sys0=0,sys1=0,sys2=0,pos=0,need=0,more=0,slot=0,online=0,age=0
// Grundriss: Rechteck-Werte und Tipp-Position
int fx=0,fy=0,fw=0,fh=0,fc=0,fb=0,px=0,py=0
// Grundriss: Licht/Fenster-Merker und Zeichen-Hilfswerte; lx/ly = letzte Fingerposition (Wischen, seit 0.6.0)
int ld=0,wd=0,qx=0,qy=0,lx=0,ly=0
// Bildschirmschoner: sv=1 solange er aktiv ist, sy=Symbol-Nummer, pb/ps=Bild-ID des ersten großen/kleinen Symbols, pm=Bild-ID des ersten Menü-Symbols
int sv=0,sy=0,pb=0,ps=8,pm=24
// Raumseite: Kachel-Ecken, Knopf-Ecken, Schleifenzähler, Knopfart
int ax=0,ay=0,bx=0,by=0,ex=0,ey=0,kb=0,kt=0,kd=0
// Boot-Animation: bs=Schritt, bo=1 sobald der Adapter einmal da war, bp/bq/bk=Hilfswerte, bc=Leuchtfarbe
int bs=0,bo=0,bp=0,bq=0,bk=0,bc=0
// Jahreszeiten (seit 0.8.0): ss=Anlass (0 keiner, 1 Weihnachten, 2 Silvester), pj=Bild-ID des ersten Schmuck-Bilds, sn=Anzahl Flocken (kleiner = schneller)
int ss=0,pj=38,sn=15
// zf=1 solange das Feuerwerk läuft, zk=Schritt von Schmuck oder Feuerwerk, za bis zy=Hilfswerte nur für tm2
int zf=0,zk=-1,za=0,zb=0,zc=0,zd=0,ze=0,zi=0,zm=0,zn=0,zx=0,zy=0
// Schneepause im Schoner (seit 0.9.0): zs=1 solange sie läuft, zq=Schritt, pq=Bild-ID der Lichterkette (danach die Winterszene)
int zs=0,zq=0,pq=42
// Schneeflocken: zt=Oberkante, zh=Fallhöhe, zr=Radius
int zt=0,zh=0,zr=0
// Theme-Farben (RGB565)
int cBg=2178,cTile=6372,cText=63390,cMuted=42359,cAccent=64325,cOnAccent=4226,cInfo=24159,cTileAlt=8518,cOk=13867,cWarn=65185
baud=115200
// Protocol-Reparse: das HMI wertet unsere Nachrichten selbst aus
recmod=1
page 0
