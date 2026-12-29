/**
 * Grammar-aware vocabulary banks covering all 26 letters A–Z across parts of speech,
 * so rolling over ANY letter on the 26-key MX sphere produces a valid, funny story word!
 */
const THEMES = {
  adventure: {
    name: 'MX Adventure',
    starters: ['Suddenly,', 'At midnight,', 'Without warning,', 'Meanwhile,', 'In the neon desert,'],
    adj: {
      A: ['atomic', 'ancient', 'absurd'], B: ['blazing', 'bouncing', 'brazen'],
      C: ['cosmic', 'chrome', 'chaotic'], D: ['daring', 'dusty', 'digital'],
      E: ['electric', 'enormous', 'eccentric'], F: ['fearless', 'flaming', 'furious'],
      G: ['glowing', 'galactic', 'gritty'], H: ['hyper', 'hollow', 'heroic'],
      I: ['invisible', 'icy', 'infinite'], J: ['jet-powered', 'jagged', 'joyful'],
      K: ['kinetic', 'knobby', 'kaleidoscopic'], L: ['laser', 'legendary', 'loud'],
      M: ['magnetic', 'motocross', 'midnight'], N: ['neon', 'nomadic', 'nimble'],
      O: ['orbital', 'obsidian', 'overclocked'], P: ['phantom', 'pixelated', 'pink'],
      Q: ['quantum', 'quivering', 'quick'], R: ['rogue', 'roaring', 'radiant'],
      S: ['supersonic', 'spherical', 'sparking'], T: ['turbo', 'tactile', 'thunderous'],
      U: ['unstoppable', 'ultraviolet', 'unruly'], V: ['velvet', 'volcanic', 'vibrant'],
      W: ['wild', 'whirling', 'wireless'], X: ['xenon', 'x-ray', 'xtreme'],
      Y: ['yellow', 'yodeling', 'youthful'], Z: ['zigzagging', 'zealous', 'zero-gravity'],
    },
    noun: {
      A: ['astronaut', 'alchemist', 'avalanche'], B: ['biker', 'beacon', 'boulder'],
      C: ['cyborg', 'canyon', 'comet'], D: ['drifter', 'dragon', 'dune'],
      E: ['explorer', 'engine', 'eclipse'], F: ['falcon', 'fireball', 'fortress'],
      G: ['goblin', 'glacier', 'gyroscope'], H: ['hacker', 'horizon', 'hoverbike'],
      I: ['inventor', 'island', 'impulse'], J: ['juggler', 'jetpack', 'jungle'],
      K: ['keyboard', 'knight', 'kraken'], L: ['labyrinth', 'lighthouse', 'lizard'],
      M: ['mechanic', 'meteor', 'monolith'], N: ['navigator', 'nebula', 'ninja'],
      O: ['orb', 'outlaw', 'octopus'], P: ['pilot', 'portal', 'penguin'],
      Q: ['quasar', 'queen', 'quadbike'], R: ['racer', 'robot', 'ridge'],
      S: ['sphere', 'samurai', 'starship'], T: ['tinkerer', 'tornado', 'track'],
      U: ['unicorn', 'uplink', 'universe'], V: ['voyager', 'volcano', 'vortex'],
      W: ['wizard', 'wheel', 'wolf'], X: ['xylophone', 'xenobot', 'x-wing'],
      Y: ['yeti', 'yacht', 'yonder'], Z: ['zeppelin', 'zebra', 'zenith'],
    },
    verb: {
      A: ['accelerated past', 'awakened', 'ambushed'], B: ['blasted through', 'bounced over', 'built'],
      C: ['carved through', 'catapulted', 'chased'], D: ['drifted around', 'discovered', 'dodged'],
      E: ['escaped', 'electrified', 'engineered'], F: ['flipped over', 'forged', 'followed'],
      G: ['glided across', 'grabbed', 'guided'], H: ['hurdled', 'hacked', 'hunted'],
      I: ['ignited', 'invented', 'inspected'], J: ['jumped over', 'juggled', 'jammed'],
      K: ['kickstarted', 'knocked down', 'kept'], L: ['launched into', 'leaped across', 'lit up'],
      M: ['mastered', 'mapped', 'magnetized'], N: ['navigated', 'nudged', 'named'],
      O: ['orbited', 'outsmarted', 'overtook'], P: ['piloted', 'painted', 'pushed'],
      Q: ['questioned', 'quenched', 'quickened'], R: ['rolled through', 'raced past', 'rebuilt'],
      S: ['skidded across', 'summoned', 'spun around'], T: ['teleported to', 'tamed', 'turbocharged'],
      U: ['unlocked', 'unleashed', 'upgraded'], V: ['vaulted over', 'vanished into', 'visited'],
      W: ['whirled past', 'wired up', 'whispered to'], X: ['x-rayed', 'xeroxed', 'x-crossed'],
      Y: ['yelled at', 'yanked', 'yielded to'], Z: ['zoomed past', 'zapped', 'zigzagged around'],
    },
    place: {
      A: ['the asteroid belt', 'an arcade'], B: ['the bamboo forest', 'a black hole'],
      C: ['the crystal canyon', 'Cloud City'], D: ['the dirt track', 'a dark dungeon'],
      E: ['the emerald sea', 'Echo Ridge'], F: ['the foggy fjord', 'a floating island'],
      G: ['the glowing grid', 'a secret garage'], H: ['the hollow mountain', 'Highway 26'],
      I: ['the ice rink', 'an infinite loop'], J: ['the junkyard', 'Jupiter'],
      K: ['the keycap kingdom', 'Kugel Plaza'], L: ['the lava pit', 'a lunar crater'],
      M: ['the motocross arena', 'Mars'], N: ['the neon skyline', 'Nowhere'],
      O: ['the obsidian tower', 'outer space'], P: ['the pink planet', 'Pixel Park'],
      Q: ['the quantum maze', 'Quiet Bay'], R: ['the rooftop', 'a rainbow bridge'],
      S: ['the starlit desert', 'a sunken ship'], T: ['the thunderdome', 'Tokyo'],
      U: ['the underground lab', 'Uranus'], V: ['the volcano rim', 'a virtual valley'],
      W: ['the workshop', 'a winding canyon'], X: ['Sector X', 'Xeno Station'],
      Y: ['the yellow dunes', 'Yeti Peak'], Z: ['Zone Zero', 'the zenith spire'],
    },
  },
  deutsch: {
    name: 'Deutsch (Chaos-Story)',
    starters: ['Plötzlich', 'Um Mitternacht', 'Ohne Vorwarnung', 'Mitten im Nirgendwo', 'Eines Tages'],
    adj: {
      A: ['abenteuerliche', 'antike', 'atemberaubende'], B: ['blitzschnelle', 'bunte', 'brummende'],
      C: ['chaotische', 'coole', 'chromglänzende'], D: ['donnernde', 'dunkle', 'drehende'],
      E: ['elektrische', 'epische', 'eiskalte'], F: ['fliegende', 'feurige', 'furchtlose'],
      G: ['glühende', 'gigantische', 'geheime'], H: ['hyperaktive', 'hellwache', 'heroische'],
      I: ['irre', 'imaginäre', 'intergalaktische'], J: ['jubelnde', 'junge', 'jagdende'],
      K: ['klackende', 'kugelrunde', 'knallpinke'], L: ['leuchtende', 'laute', 'legendäre'],
      M: ['magnetische', 'mystische', 'mutige'], N: ['nebelige', 'neonhelle', 'neugierige'],
      O: ['orbitale', 'originelle', 'offene'], P: ['pinke', 'pixelige', 'perfekte'],
      Q: ['quirlige', 'quadratische', 'quiekende'], R: ['rasende', 'rollende', 'riesige'],
      S: ['schnelle', 'schwebende', 'stürmische'], T: ['taktile', 'turbulente', 'tolle'],
      U: ['unaufhaltsame', 'unglaubliche', 'uralte'], V: ['verrückte', 'verzauberte', 'violette'],
      W: ['wilde', 'wirbelnde', 'wundersame'], X: ['x-beliebige', 'xenonhelle', 'x-fache'],
      Y: ['yetiartige', 'yoga-fitte', 'yellow-pinke'], Z: ['zischende', 'zauberhafte', 'zackige'],
    },
    noun: {
      A: ['Astronaut', 'Alchemist', 'Adler'], B: ['Biker', 'Bär', 'Blitz'],
      C: ['Cyborg', 'Clown', 'Computer'], D: ['Drache', 'Detektiv', 'Dinosaurier'],
      E: ['Erfinder', 'Einhorn', 'Eisbär'], F: ['Falke', 'Fuchs', 'Frosch'],
      G: ['Geist', 'Goblin', 'Gletscher'], H: ['Hacker', 'Held', 'Hamster'],
      I: ['Ingenieur', 'Igel', 'Illusionist'], J: ['Jongleur', 'Jäger', 'Jetpack'],
      K: ['Kugel', 'Kater', 'Komet'], L: ['Löwe', 'Laser', 'Leuchtturm'],
      M: ['Mechaniker', 'Meteor', 'Magier'], N: ['Ninja', 'Navigator', 'Nebel'],
      O: ['Oktopus', 'Orkan', 'Orb'], P: ['Pilot', 'Pinguin', 'Pirat'],
      Q: ['Quasar', 'Quokka', 'Quellcode'], R: ['Roboter', 'Rennfahrer', 'Ritter'],
      S: ['Samurai', 'Schalter', 'Stern'], T: ['Tüftler', 'Tornado', 'Tiger'],
      U: ['Ufo-Pilot', 'Uhrwerk', 'Uhu'], V: ['Vulkan', 'Vampir', 'Vogel'],
      W: ['Zauberer', 'Wolf', 'Wirbelwind'], X: ['Xylophon', 'Xenobot', 'X-Flügler'],
      Y: ['Yeti', 'Yacht-Kapitän', 'Yoda'], Z: ['Zeppelin', 'Zebra', 'Zauberkünstler'],
    },
    verb: {
      A: ['aktivierte', 'attackierte', 'applaudierte'], B: ['baute', 'beschleunigte', 'besiegte'],
      C: ['codierte', 'crushte', 'checkte'], D: ['driftete um', 'durchbrach', 'drehte'],
      E: ['entdeckte', 'entkam', 'elektrisierte'], F: ['flog über', 'fand', 'formte'],
      G: ['glitt durch', 'griff nach', 'grüßte'], H: ['hüpfte über', 'hackte', 'holte'],
      I: ['inspirierte', 'installierte', 'imitierte'], J: ['jagte', 'jonglierte mit', 'jubelte über'],
      K: ['klickte auf', 'katapultierte', 'knackte'], L: ['landete auf', 'leuchtete über', 'lenkte'],
      M: ['meisterte', 'malte', 'magnetisierte'], N: ['navigierte durch', 'nutzte', 'nannte'],
      O: ['organisierte', 'ortete', 'opferte'], P: ['programmierte', 'packte', 'pushte'],
      Q: ['querte', 'quetschte', 'quatschte mit'], R: ['rollte durch', 'raste vorbei an', 'rettete'],
      S: ['sprang über', 'steuerte', 'sammelte'], T: ['teleportierte zu', 'tanzte um', 'testete'],
      U: ['umkreiste', 'überholte', 'untersuchte'], V: ['verfolgte', 'verzauberte', 'verließ'],
      W: ['wirbelte um', 'weckte', 'wählte'], X: ['x-rayte', 'xeroxte', 'x-te'],
      Y: ['yodelte vor', 'youtubte über', 'yankte'], Z: ['zischte durch', 'zähmte', 'zündete'],
    },
    place: {
      A: ['den Asteroidengürtel', 'eine Arcade'], B: ['den Bambuswald', 'ein schwarzes Loch'],
      C: ['die Chrom-Canyons', 'die Cloud'], D: ['die Dirt-Track-Arena', 'den Dschungel'],
      E: ['den Eismeer-Gipfel', 'das Echo-Tal'], F: ['die fliegende Insel', 'den Fjord'],
      G: ['die geheime Werkstatt', 'die Galaxie'], H: ['den Highway 26', 'die Höhle'],
      I: ['die Insel', 'eine Endlosschleife'], J: ['den Jupiter', 'den Schrottplatz'],
      K: ['das Keycap-Königreich', 'den Kugel-Platz'], L: ['den Lavasee', 'den Mondkrater'],
      M: ['die Motocross-Piste', 'den Mars'], N: ['die Neon-Stadt', 'das Nichts'],
      O: ['den Ozean', 'den Orbit'], P: ['den pinken Planeten', 'den Pixel-Park'],
      Q: ['das Quanten-Labyrinth', 'die Quelle'], R: ['das Raumschiff', 'die Regenbogenbrücke'],
      S: ['die Sternenwüste', 'das Schloss'], T: ['den Turbo-Turm', 'Tokio'],
      U: ['das Untergrund-Labor', 'den Uranus'], V: ['den Vulkanrand', 'das virtuelle Tal'],
      W: ['die Werkstatt', 'den Wolkenkratzer'], X: ['Sektor X', 'die Xeno-Basis'],
      Y: ['die Yeti-Höhle', 'die gelben Dünen'], Z: ['Zone Null', 'die Zitadelle'],
    },
  },
};

// Sentence slot sequence for Story Grammar mode
const GRAMMAR_SLOTS = [
  { role: 'adj', prefixEn: 'A', prefixDe: 'Ein' },
  { role: 'noun', prefixEn: '', prefixDe: '' },
  { role: 'verb', prefixEn: '', prefixDe: '' },
  { role: 'adj', prefixEn: 'a', prefixDe: 'eine' },
  { role: 'noun', prefixEn: '', prefixDe: '' },
  { role: 'place', prefixEn: 'near', prefixDe: 'nahe', endsSentence: true },
];

export class StoryGame {
  constructor(engine, calibration, elements) {
    this.engine = engine;
    this.calibration = calibration;
    this.els = elements;

    this.themeKey = 'adventure';
    this.autoCommit = true;
    this.demoActive = false;

    this.slotIndex = 0; // current position in GRAMMAR_SLOTS
    this.sentenceCount = 0;
    this.words = []; // committed story tokens
    this.letterBuffer = ''; // raw letters rolled for the current word
    this.idleTimer = 0;
    this.suggestions = [];
    this.lastContactSet = new Set();

    this._bindControls();
    this._updateSuggestions();
    this._renderStory();
  }

  _bindControls() {
    this.els.themeSelect.addEventListener('change', (e) => {
      this.themeKey = e.target.value;
      this._updateSuggestions();
    });

    this.els.btnAuto.addEventListener('click', () => {
      this.autoCommit = !this.autoCommit;
      this.els.btnAuto.classList.toggle('checked', this.autoCommit);
      this.els.btnAuto.setAttribute('aria-checked', String(this.autoCommit));
    });

    this.els.btnClear.addEventListener('click', () => this.clearStory());

    this.els.btnCopy.addEventListener('click', async () => {
      const text = this.getPlainText();
      if (!text) return;
      try {
        await navigator.clipboard.writeText(text);
        this.els.btnCopy.textContent = '✓ Copied!';
        setTimeout(() => (this.els.btnCopy.textContent = 'Copy Story'), 1400);
      } catch {
        // Ignore clipboard errors
      }
    });
  }

  stopDemo() {
    this.demoActive = false;
  }

  clearStory() {
    this.words = [];
    this.letterBuffer = '';
    this.slotIndex = 0;
    this.sentenceCount = 0;
    this.idleTimer = 0;
    this._updateSuggestions();
    this._renderStory();
  }

  getPlainText() {
    return this.words.map((w) => w.text).join(' ');
  }

  /**
   * Called when the user presses Space / Enter on the Story tab to lock in the top suggestion.
   */
  commitTopSuggestion() {
    if (this.suggestions.length > 0) {
      this.commitWord(this.suggestions[0]);
    }
  }

  _onLetterRolled(letter) {
    this.letterBuffer = (this.letterBuffer + letter).slice(-5);
    this.idleTimer = 0;
    this._updateSuggestions();

    // Flash the letter in the live ticker
    this.els.buffer.textContent = this.letterBuffer;

    // In Auto-Write mode, once 2 letters have rolled in, snap into a story word immediately!
    if (this.autoCommit && this.letterBuffer.length >= 2 && this.suggestions.length > 0) {
      this.commitWord(this.suggestions[0]);
    }
  }

  _updateSuggestions() {
    const theme = THEMES[this.themeKey] || THEMES.adventure;
    const slot = GRAMMAR_SLOTS[this.slotIndex];
    const bank = theme[slot.role];

    const buf = this.letterBuffer.toUpperCase();
    let picks = [];

    if (buf.length > 0) {
      const firstChar = buf[0];
      const candidates = bank[firstChar] || [];

      // Prioritize words matching more of the rolled prefix
      const exactPrefix = candidates.filter((w) =>
        w.replace(/[^a-zA-ZäöüÄÖÜ]/g, '').toUpperCase().startsWith(buf)
      );
      picks = [...new Set([...exactPrefix, ...candidates])];

      // Also mix in words starting with the newest rolled letter so rolling keeps evolving suggestions
      const lastChar = buf[buf.length - 1];
      if (lastChar !== firstChar && bank[lastChar]) {
        picks.push(bank[lastChar][0]);
      }
    } else {
      // Prompt suggestions for the next expected grammar slot
      const sampleLetters = ['M', 'S', 'P', 'R'];
      picks = sampleLetters.map((l) => bank[l][0]);
    }

    this.suggestions = [...new Set(picks)].slice(0, 4);
    this._renderSuggestions();
  }

  commitWord(rawWord) {
    const theme = THEMES[this.themeKey] || THEMES.adventure;
    const slot = GRAMMAR_SLOTS[this.slotIndex];
    const isDe = this.themeKey === 'deutsch';

    let chunk = rawWord;

    // Add starter phrase occasionally at the start of a new sentence
    if (this.slotIndex === 0) {
      const starter =
        this.sentenceCount > 0 && Math.random() < 0.65
          ? theme.starters[this.sentenceCount % theme.starters.length] + ' '
          : '';
      const prefix = isDe ? slot.prefixDe : slot.prefixEn;
      const article = starter ? prefix.toLowerCase() : prefix;
      chunk = `${starter}${article} ${rawWord}`.trim();
    } else {
      const prefix = isDe ? slot.prefixDe : slot.prefixEn;
      if (prefix) chunk = `${prefix} ${rawWord}`;
    }

    if (slot.endsSentence) {
      chunk += '.';
    }

    this.words.push({
      text: chunk,
      role: slot.role,
      letters: this.letterBuffer || rawWord[0].toUpperCase(),
      endsSentence: Boolean(slot.endsSentence),
    });

    this.letterBuffer = '';
    this.idleTimer = 0;
    this.els.buffer.textContent = '—';

    this.slotIndex = (this.slotIndex + 1) % GRAMMAR_SLOTS.length;
    if (this.slotIndex === 0) {
      this.sentenceCount++;
    }

    this._updateSuggestions();
    this._renderStory();
  }

  _renderSuggestions() {
    const slot = GRAMMAR_SLOTS[this.slotIndex];
    const roleLabels = { adj: 'Adjective', noun: 'Noun', verb: 'Verb', place: 'Place' };
    this.els.nextRole.textContent = roleLabels[slot.role] || slot.role;
    this.els.suggestions.innerHTML = '';

    this.suggestions.forEach((word, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `story-chip ${idx === 0 ? 'primary' : ''}`;
      btn.textContent = word;
      btn.addEventListener('click', () => this.commitWord(word));
      this.els.suggestions.appendChild(btn);
    });
  }

  _renderStory() {
    if (this.words.length === 0) {
      this.els.storyOutput.innerHTML = `
        <span class="story-empty">
          Roll your MX sphere (press <code>A–Z</code>, Arrow keys, drag the 3D sphere, or hit <strong>▶ Auto-Roll Story</strong>) to spin a story…
        </span>
      `;
      this.els.wordCount.textContent = '0 words';
      return;
    }

    this.els.storyOutput.innerHTML = this.words
      .map(
        (w, i) =>
          `<span class="story-word role-${w.role} ${i === this.words.length - 1 ? 'newest' : ''}" title="Rolled from: ${w.letters}">${w.text}</span>`
      )
      .join(' ') + '<span class="story-caret"></span>';

    this.els.wordCount.textContent = `${this.words.length} ${this.words.length === 1 ? 'chunk' : 'chunks'}`;
    this.els.storyOutput.scrollTop = this.els.storyOutput.scrollHeight;
  }

  updateAndRender(dt, continuousInput) {
    if ((continuousInput.x !== 0 || continuousInput.z !== 0) && this.demoActive) {
      this.stopDemo();
    }

    this.engine.update(dt, continuousInput);

    // Detect newly touched switches on the rolling sphere -> feed letters into autocomplete!
    const current = this.engine.contactKeys;
    for (const slotId of current) {
      if (!this.lastContactSet.has(slotId)) {
        const letter = this.calibration.getLetterForSlot(slotId);
        if (letter) this._onLetterRolled(letter);
      }
    }
    this.lastContactSet = new Set(current);

    // Gentle auto-commit if the user rolled 1 letter and paused for 0.9s
    if (this.autoCommit && this.letterBuffer.length === 1) {
      this.idleTimer += dt;
      if (this.idleTimer > 0.9 && this.suggestions.length > 0) {
        this.commitWord(this.suggestions[0]);
      }
    }
  }
}
