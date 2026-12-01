/* Reine Musiklogik: Position im Notensystem -> Tonhoehe -> Tabulatur */
(function (root) {
  'use strict';

  var DEGREE_SEMITONE = [0, 2, 4, 5, 7, 9, 11]; // C D E F G A B (Naturtoene)
  var DEGREE_NAME = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];

  // Diatonische Basis: Schritt 0 = oberste Notenlinie.
  // Violinschluessel: oberste Linie = F5 (diatonisch 5*7+3 = 38, MIDI 77)
  // Bassschluessel:   oberste Linie = A3 (diatonisch 3*7+5 = 26, MIDI 57)
  var CLEF_BASE = {
    treble: { diatonic: 38, midi: 77, label: 'Violinschluessel' },
    bass: { diatonic: 26, midi: 57, label: 'Bassschluessel' }
  };

  // Tonarten: Versetzungszeichen pro diatonischem Grad (0=C,1=D,...,6=B)
  var KEYS = {
    'C': {}, 'G': { 3: 1 }, 'D': { 3: 1, 0: 1 }, 'A': { 3: 1, 0: 1, 4: 1 },
    'E': { 3: 1, 0: 1, 4: 1, 1: 1 }, 'B': { 3: 1, 0: 1, 4: 1, 1: 1, 5: 1 },
    'F': { 6: -1 }, 'Bb': { 6: -1, 2: -1 }, 'Eb': { 6: -1, 2: -1, 5: -1 },
    'Ab': { 6: -1, 2: -1, 5: -1, 1: -1 }, 'Db': { 6: -1, 2: -1, 5: -1, 1: -1, 4: -1 }
  };

  // Standard-Stimmung, MIDI der Leersaiten (tief -> hoch)
  var STRINGS = [
    { midi: 40, name: 'E', label: 'E (tief)' },
    { midi: 45, name: 'A', label: 'A' },
    { midi: 50, name: 'D', label: 'D' },
    { midi: 55, name: 'G', label: 'G' },
    { midi: 59, name: 'B', label: 'H' },
    { midi: 64, name: 'e', label: 'e (hoch)' }
  ];

  function stepToMidi(step, clef, key) {
    var base = CLEF_BASE[clef] || CLEF_BASE.treble;
    var d = base.diatonic - step;
    var oct = Math.floor(d / 7);
    var deg = ((d % 7) + 7) % 7;
    var midi = (oct + 1) * 12 + DEGREE_SEMITONE[deg];
    var alt = (KEYS[key] || {})[deg] || 0;
    return midi + alt;
  }

  function midiToName(midi) {
    var names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    return names[midi % 12] + (Math.floor(midi / 12) - 1);
  }

  // Note auf die guenstigste Saite legen (kleinster Bund 0..15, tiefe Saite bevorzugt)
  function noteToTab(midi) {
    var best = null;
    for (var i = 0; i < STRINGS.length; i++) {
      var fret = midi - STRINGS[i].midi;
      if (fret < 0 || fret > 15) continue;
      if (!best || fret < best.fret) {
        best = { stringIndex: i, stringName: STRINGS[i].name, fret: fret };
      }
    }
    if (!best) {
      var minFret = Infinity, minIdx = 0;
      for (var j = 0; j < STRINGS.length; j++) {
        var f = Math.abs(midi - STRINGS[j].midi);
        if (f < minFret) { minFret = f; minIdx = j; }
      }
      best = { stringIndex: minIdx, stringName: STRINGS[minIdx].name, fret: midi - STRINGS[minIdx].midi };
    }
    return best;
  }

  function degreeOf(step, clef) {
    var base = CLEF_BASE[clef] || CLEF_BASE.treble;
    var d = base.diatonic - step;
    return ((d % 7) + 7) % 7;
  }

  var api = {
    KEYS: Object.keys(KEYS),
    CLEFS: Object.keys(CLEF_BASE),
    CLEF_LABEL: function (c) { return CLEF_BASE[c].label; },
    STRINGS: STRINGS,
    stepToMidi: stepToMidi,
    midiToName: midiToName,
    noteToTab: noteToTab,
    degreeOf: degreeOf,
    degreeName: function (deg) { return DEGREE_NAME[deg]; }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Music = api;
})(typeof window !== 'undefined' ? window : globalThis);
