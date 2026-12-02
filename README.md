<p align="center">
  <img src="docs/banner.svg" alt="Neon Rift" width="100%">
</p>

<p align="center">
  <a href="https://aielisa.github.io/neon-rift/"><b>▶ GIOCA ORA NEL BROWSER</b></a>
  &nbsp;·&nbsp; HTML5 &nbsp;·&nbsp; nessuna installazione &nbsp;·&nbsp; 100% JavaScript
</p>

---

**Neon Rift** è uno shooter arcade 2D ambientato in un'arena al neon.
Ondate di nemici geometrici ti circondano: muoviti, mira, scatta tra i proiettili e tieni alta la **combo** per moltiplicare il punteggio.
Ogni 5 ondate arriva il **Guardiano del Rift**, un boss che diventa più aggressivo quando è ferito.

<p align="center">
  <img src="docs/gameplay.png" alt="Gameplay: l'arena piena di nemici, combo x4" width="85%">
</p>

## 🎮 Come si gioca

| Tasto | Azione |
|---|---|
| **W A S D** / frecce | Muoviti |
| **Mouse** | Mira |
| **Tasto sinistro** (tieni premuto) | Spara |
| **Spazio** / **tasto destro** / Shift | **Scatto**: invulnerabile per un istante e danneggia i nemici che attraversi |
| **P** / **Esc** | Pausa |
| **M** | Audio on/off |

**Obiettivo:** sopravvivere il più a lungo possibile e battere il tuo record (viene salvato nel browser).

### La combo
Ogni uccisione fatta entro 2,5 secondi dalla precedente allunga la catena: ogni 5 nemici il moltiplicatore sale, fino a **x8**.
Se vieni colpito, la combo si azzera. Alla fine di ogni ondata ricevi un bonus.

## 👾 I nemici

| | Nome | Comportamento |
|:---:|---|---|
| <img src="docs/chaser.svg" width="56"> | **Cacciatore** | Ti insegue senza sosta. Debole ma arriva in gruppo. |
| <img src="docs/dasher.svg" width="56"> | **Caricatore** | Si ferma, prende la mira (linea tratteggiata) e carica a tutta velocità. Spostati di lato! |
| <img src="docs/shooter.svg" width="56"> | **Cecchino** | Resta a distanza e ti spara. Dall'ondata 8 spara a ventaglio. |
| <img src="docs/splitter.svg" width="56"> | **Scissore** | Lento e resistente: quando muore si divide in 3 mini-cacciatori veloci. |
| <img src="docs/boss.svg" width="56"> | **Guardiano del Rift** | Boss ogni 5 ondate: anelli di proiettili, raffiche mirate ed evocazioni. Sotto metà vita si infuria. |

## ⚡ Power-up

I nemici sconfitti a volte lasciano un potenziamento. Raccoglilo prima che sparisca!

| | Power-up | Effetto |
|:---:|---|---|
| <img src="docs/pu-spread.svg" width="48"> | **Triplo colpo** | Spari 3 proiettili a ventaglio per 10 secondi |
| <img src="docs/pu-rapid.svg" width="48"> | **Fuoco rapido** | Raddoppia la cadenza di tiro per 10 secondi |
| <img src="docs/pu-heart.svg" width="48"> | **Vita** | +1 vita (o +1000 punti se sei già al massimo) |

## 🖼️ Immagini

<p align="center">
  <img src="docs/menu.png" alt="Menu principale" width="49%">
  <img src="docs/boss.png" alt="Battaglia contro il boss" width="49%">
</p>

## 💻 Giocare sul proprio computer

1. Scarica il progetto (**Code → Download ZIP**) ed estrailo.
2. Fai doppio clic su **`index.html`**: il gioco si apre nel browser.
3. Premi **F11** per lo schermo intero.

Per sviluppo c'è anche un mini server locale per Windows (nessuna dipendenza):

```powershell
powershell -ExecutionPolicy Bypass -File serve.ps1
```

poi apri `http://localhost:8080`.

## 🛠️ Tecnologia

- **HTML5 Canvas + JavaScript puro**: nessun motore, nessuna libreria, nessun file da scaricare.
- **Audio sintetizzato** in tempo reale con la Web Audio API.
- Arena logica 1280×720 scalata su qualunque schermo.
- Effetti "game feel": screen shake, hit-stop, particelle, flash, slow-motion alla morte.

```
index.html   → pagina del gioco
game.js      → tutto il codice del gioco
serve.ps1    → server locale di prova (Windows)
docs/        → immagini del README
```

## 🗺️ Prossimi passi

- [ ] Supporto gamepad e controlli touch per smartphone
- [ ] Musica di sottofondo
- [ ] Nuovi nemici e nuovi boss
- [ ] Classifica online
- [ ] Versione desktop installabile (.exe)
