const Music = require('./music.js');

let fails = 0;
function eq(actual, expected, label) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) { fails++; console.log(`FAIL ${label}: erwartet ${JSON.stringify(expected)}, erhalten ${JSON.stringify(actual)}`); }
  else console.log(`ok   ${label}`);
}

// Violinschluessel: Schritt 0 = oberste Linie = F5 (MIDI 77), jeder Schritt = 1 diatonische Stufe
// darueber: -1=G5, -2=A5, -3=B5, -4=C6, -7=F6, -9=A6
// darunter: 1=E5, 2=D5, 3=C5, 8=E4, 10=C4
eq(Music.stepToMidi(0, 'treble', 'C'), 77, 'Schritt 0 = F5');
eq(Music.midiToName(77), 'F5', 'F5 Name');
eq(Music.stepToMidi(2, 'treble', 'C'), 74, 'Schritt 2 = D5');
eq(Music.stepToMidi(-2, 'treble', 'C'), 81, 'Schritt -2 = A5');
eq(Music.stepToMidi(-7, 'treble', 'C'), 89, 'Schritt -7 = F6');
eq(Music.stepToMidi(8, 'treble', 'C'), 64, 'Schritt 8 = E4');
eq(Music.stepToMidi(10, 'treble', 'C'), 60, 'Schritt 10 = C4 (mittleres C)');

// Bassschluessel: Schritt 0 = oberste Linie = A3 (MIDI 57); A2 = Schritt 7
eq(Music.stepToMidi(0, 'bass', 'C'), 57, 'Bass Schritt 0 = A3');
eq(Music.stepToMidi(7, 'bass', 'C'), 45, 'Bass Schritt 7 = A2 (offene A-Saite)');

// Tonart G-Dur: F -> Fis (Schritt 0 im Violinschluessel)
eq(Music.stepToMidi(0, 'treble', 'G'), 78, 'G-Dur: F5 -> Fis5');
// Tonart F-Dur: H (Schritt 4 = B4) -> Bb (MIDI 70)
eq(Music.stepToMidi(4, 'treble', 'F'), 70, 'F-Dur: H4 -> B4');

// Tabulatur (kleinster spielbarer Bund 0..15 wird gewaehlt)
eq(Music.noteToTab(60), { stringIndex: 4, stringName: 'B', fret: 1 }, 'C4 auf H-Saite Bund 1');
eq(Music.noteToTab(64), { stringIndex: 5, stringName: 'e', fret: 0 }, 'E4 = offene hohe e-Saite');
eq(Music.noteToTab(40), { stringIndex: 0, stringName: 'E', fret: 0 }, 'E2 = offene tiefe E-Saite');
eq(Music.noteToTab(45), { stringIndex: 1, stringName: 'A', fret: 0 }, 'A2 = offene A-Saite');
eq(Music.noteToTab(76), { stringIndex: 5, stringName: 'e', fret: 12 }, 'E5 auf e-Saite Bund 12');

console.log(fails === 0 ? '\nAlle Tests bestanden.' : `\n${fails} Test(s) fehlgeschlagen.`);
process.exit(fails === 0 ? 0 : 1);
