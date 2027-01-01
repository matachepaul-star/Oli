/** Music instruments, built from the primitives in synth.ts. */
import { hz, noise, tone, type Out, type Rig } from './synth.ts';

export function kick(r: Rig, o: Out, t: number, gain = 1): void {
  tone(r, o, { t, freq: 155, to: 46, glide: 0.09, dur: 0.24, gain: 0.8 * gain, attack: 0.002, hold: 0.03 });
  noise(r, o, { t, dur: 0.018, gain: 0.18 * gain, attack: 0.001, filter: { type: 'highpass', freq: 3000 } });
}

export function snare(r: Rig, o: Out, t: number, gain = 1): void {
  tone(r, o, { t, type: 'triangle', freq: 220, to: 160, dur: 0.11, gain: 0.36 * gain });
  noise(r, o, { t, dur: 0.17, gain: 0.26 * gain, filter: { type: 'bandpass', freq: 2300, q: 0.7 } });
}

export function clap(r: Rig, o: Out, t: number, gain = 1): void {
  for (let i = 0; i < 3; i++) {
    noise(r, o, {
      t: t + i * 0.011, dur: i === 2 ? 0.14 : 0.02, gain: 0.22 * gain, attack: 0.001,
      filter: { type: 'bandpass', freq: 1500, q: 1.1 },
    });
  }
}

export function hat(r: Rig, o: Out, t: number, gain = 1, open = false): void {
  noise(r, o, {
    t, dur: open ? 0.19 : 0.045, gain: 0.13 * gain, attack: 0.002,
    filter: { type: 'highpass', freq: open ? 6500 : 8000 },
  });
}

export function tom(r: Rig, o: Out, t: number, midi: number, gain = 1): void {
  tone(r, o, { t, freq: hz(midi) * 1.6, to: hz(midi), glide: 0.08, dur: 0.3, gain: 0.55 * gain });
  noise(r, o, { t, dur: 0.06, gain: 0.12 * gain, filter: { type: 'lowpass', freq: 1200 } });
}

export function crash(r: Rig, o: Out, t: number, gain = 1): void {
  noise(r, o, { t, dur: 1.3, gain: 0.2 * gain, filter: { type: 'highpass', freq: 4500 } });
}

export function riser(r: Rig, o: Out, t: number, dur: number, gain = 1): void {
  noise(r, o, {
    t, dur, gain: 0.15 * gain, attack: dur * 0.92,
    filter: { type: 'bandpass', freq: 500, to: 7000, q: 1.5 },
  });
}

export function bass(r: Rig, o: Out, t: number, midi: number, dur: number, gain = 1): void {
  tone(r, o, { t, type: 'sine', freq: hz(midi), dur, gain: 0.3 * gain, attack: 0.006, hold: dur * 0.6 });
  tone(r, o, {
    t, type: 'sawtooth', freq: hz(midi + 12), dur, gain: 0.14 * gain, hold: dur * 0.3,
    filter: { type: 'lowpass', freq: 1400, to: 260, q: 3 },
  });
}

export function pad(r: Rig, o: Out, t: number, notes: readonly number[], dur: number, gain = 1): void {
  for (const n of notes) {
    for (const detune of [-9, 9]) {
      tone(r, o, {
        t, type: 'sawtooth', freq: hz(n), detune, dur: dur + 0.25, gain: 0.034 * gain,
        attack: Math.min(0.25, dur * 0.3), hold: dur * 0.65,
        filter: { type: 'lowpass', freq: 1900, q: 0.3 },
      });
    }
  }
}

export function pluck(r: Rig, o: Out, t: number, midi: number, gain = 1): void {
  tone(r, o, { t, type: 'triangle', freq: hz(midi), dur: 0.26, gain: 0.1 * gain });
  tone(r, o, { t, freq: hz(midi) * 2.76, dur: 0.12, gain: 0.02 * gain, attack: 0.002 });
}

/** A little magic bell: a clear note with the inharmonic shimmer of a bell above it, fading on its own. */
export function bell(r: Rig, o: Out, t: number, midi: number, dur: number, gain = 1): void {
  const f = hz(midi), ring = Math.max(0.5, Math.min(2.2, dur * 2.2));
  tone(r, o, { t, freq: f, dur: ring, gain: 0.13 * gain, attack: 0.003 });
  tone(r, o, { t, freq: f * 2, dur: ring * 0.6, gain: 0.045 * gain, attack: 0.002 });
  tone(r, o, { t, freq: f * 2.76, dur: ring * 0.35, gain: 0.03 * gain, attack: 0.002 });
  tone(r, o, { t, freq: f * 5.4, dur: ring * 0.15, gain: 0.012 * gain, attack: 0.001 });
}

/** The hook voice: a soft flute-like triangle with a bell on every note, so the tune sparkles instead of buzzing. */
export function lead(r: Rig, o: Out, t: number, midi: number, dur: number, gain = 1): void {
  const f = hz(midi);
  const vib = dur > 0.3 ? { rate: 5, depth: 10, delay: 0.2 } : undefined;
  tone(r, o, { t, type: 'triangle', freq: f, vib, dur: dur + 0.08, gain: 0.1 * gain, attack: 0.02, hold: dur * 0.65 });
  tone(r, o, { t, freq: f * 2, vib, dur: dur + 0.05, gain: 0.025 * gain, attack: 0.03, hold: dur * 0.5 });
  bell(r, o, t, midi + 12, dur, 0.55 * gain);
}

export function stab(r: Rig, o: Out, t: number, notes: readonly number[], dur: number, gain = 1): void {
  for (const n of notes) {
    tone(r, o, {
      t, type: 'triangle', freq: hz(n), dur, gain: 0.085 * gain, attack: 0.012, hold: dur * 0.4,
      filter: { type: 'lowpass', freq: 900, to: 2200, time: 0.04, q: 0.8 },
    });
  }
}

// ───────────── The Ruins

/** One spider leg on stone. */
export function tick(r: Rig, o: Out, t: number, gain = 1): void {
  noise(r, o, { t, dur: 0.028, gain: 0.5 * gain, attack: 0.001, filter: { type: 'bandpass', freq: 5200, q: 2.2 } });
}

export function wood(r: Rig, o: Out, t: number, midi: number, gain = 1): void {
  tone(r, o, { t, freq: hz(midi) * 1.15, to: hz(midi), glide: 0.012, dur: 0.075, gain: 0.3 * gain, attack: 0.001 });
}

/** A loose drum skin: the snare, without the wires. */
export function skin(r: Rig, o: Out, t: number, gain = 1): void {
  tone(r, o, { t, type: 'triangle', freq: 290, to: 175, glide: 0.05, dur: 0.15, gain: 0.4 * gain, attack: 0.002 });
  noise(r, o, { t, dur: 0.13, gain: 0.36 * gain, attack: 0.001, filter: { type: 'bandpass', freq: 1700, q: 0.7 } });
}

/** Odd harmonics only: a bass blown through a pipe. */
export function hollow(r: Rig, o: Out, t: number, midi: number, dur: number, gain = 1): void {
  tone(r, o, { t, freq: hz(midi), dur, gain: 0.34 * gain, attack: 0.006, hold: dur * 0.55 });
  tone(r, o, {
    t, type: 'square', freq: hz(midi + 12), dur, gain: 0.12 * gain, attack: 0.006, hold: dur * 0.35,
    filter: { type: 'lowpass', freq: 900, to: 240, q: 1.5 },
  });
}

export function mist(r: Rig, o: Out, t: number, notes: readonly number[], dur: number, gain = 1): void {
  for (const n of notes) {
    for (const detune of [-7, 7]) {
      tone(r, o, {
        t, type: 'square', freq: hz(n), detune, dur: dur + 0.25, gain: 0.024 * gain,
        attack: Math.min(0.4, dur * 0.35), hold: dur * 0.6,
        filter: { type: 'lowpass', freq: 700, to: 1100, time: dur * 0.5, q: 0.4 },
      });
    }
  }
}

/** A plucked thread. */
export function silk(r: Rig, o: Out, t: number, midi: number, dur: number, gain = 1): void {
  const f = hz(midi);
  tone(r, o, {
    t, type: 'sawtooth', freq: f * 1.012, to: f, glide: 0.03, dur, gain: 0.1 * gain, attack: 0.002,
    filter: { type: 'lowpass', freq: 3600, to: 500, time: 0.14, q: 1 },
  });
  tone(r, o, { t, type: 'triangle', freq: f, dur, gain: 0.09 * gain, attack: 0.003 });
}

export function box(r: Rig, o: Out, t: number, midi: number, gain = 1): void {
  tone(r, o, { t, freq: hz(midi), dur: 0.45, gain: 0.1 * gain, attack: 0.003 });
  tone(r, o, { t, freq: hz(midi + 24), dur: 0.09, gain: 0.018 * gain, attack: 0.002 });
}

/** The melody of The Ruins: two struck strings that keep ringing, and a music box on top. */
export function dulcimer(r: Rig, o: Out, t: number, midi: number, dur: number, gain = 1): void {
  const f = hz(midi);
  const ring = Math.max(0.3, dur * 1.25);
  for (const detune of [-6, 6]) {
    tone(r, o, {
      t, type: 'sawtooth', freq: f, detune, dur: ring, gain: 0.1 * gain, attack: 0.004, hold: dur * 0.3,
      filter: { type: 'lowpass', freq: 4200, to: 1100, time: 0.2, q: 1 },
    });
  }
  tone(r, o, { t, freq: f, dur: ring, gain: 0.07 * gain, attack: 0.004, hold: dur * 0.4 });
}

/** The Weaver's riff: a low string snapped hard, doubled an octave down. */
export function creep(r: Rig, o: Out, t: number, midi: number, dur: number, gain = 1): void {
  const f = hz(midi);
  tone(r, o, {
    t, type: 'sawtooth', freq: f * 1.015, to: f, glide: 0.03, dur: dur + 0.08, gain: 0.17 * gain, attack: 0.003, hold: dur * 0.4,
    filter: { type: 'lowpass', freq: 4200, to: 900, time: 0.12, q: 2.5 },
  });
  tone(r, o, {
    t, type: 'square', freq: f / 2, dur: dur + 0.04, gain: 0.09 * gain, attack: 0.003, hold: dur * 0.4,
    filter: { type: 'lowpass', freq: 1500, to: 500, q: 1 },
  });
}

/** A wet finger on glass. */
export function glass(r: Rig, o: Out, t: number, midi: number, dur: number, gain = 1): void {
  tone(r, o, {
    t, type: 'triangle', freq: hz(midi - 1), to: hz(midi), glide: 0.12, dur: dur + 0.1, gain: 0.09 * gain,
    attack: 0.12, hold: dur * 0.6, vib: { rate: 5, depth: 18, delay: 0.25 },
  });
}

// ───────────── Sky Harbor

/** A puff of wind instead of a cymbal: slow to speak, nothing sharp in it. */
export function breeze(r: Rig, o: Out, t: number, gain = 1): void {
  noise(r, o, { t, dur: 0.11, gain: 0.3 * gain, attack: 0.022, filter: { type: 'bandpass', freq: 2900, q: 0.8 } });
}

/** A boot on the planks of the dock. */
export function plank(r: Rig, o: Out, t: number, gain = 1): void {
  tone(r, o, { t, type: 'triangle', freq: 250, to: 150, glide: 0.04, dur: 0.13, gain: 0.42 * gain, attack: 0.002 });
  noise(r, o, { t, dur: 0.15, gain: 0.42 * gain, attack: 0.001, filter: { type: 'bandpass', freq: 1350, q: 0.7 } });
}

/** A tight rope: the bass that gallops. */
export function rope(r: Rig, o: Out, t: number, midi: number, dur: number, gain = 1): void {
  tone(r, o, { t, freq: hz(midi), dur, gain: 0.3 * gain, attack: 0.005, hold: dur * 0.5 });
  tone(r, o, {
    t, type: 'sawtooth', freq: hz(midi + 12), dur, gain: 0.13 * gain, attack: 0.004, hold: dur * 0.25,
    filter: { type: 'lowpass', freq: 1100, to: 280, q: 1.5 },
  });
}

/** Soft brass that opens like a sail. */
export function sail(r: Rig, o: Out, t: number, notes: readonly number[], dur: number, gain = 1): void {
  for (const n of notes) {
    for (const detune of [-6, 6]) {
      tone(r, o, {
        t, type: 'sawtooth', freq: hz(n), detune, dur: dur + 0.25, gain: 0.036 * gain,
        attack: Math.min(0.3, dur * 0.3), hold: dur * 0.6,
        filter: { type: 'lowpass', freq: 480, to: 1500, time: dur * 0.45, q: 0.5 },
      });
    }
  }
}

/** Short brass, rounder than the city's stab. */
export function brass(r: Rig, o: Out, t: number, notes: readonly number[], dur: number, gain = 1): void {
  for (const n of notes) {
    tone(r, o, {
      t, type: 'sawtooth', freq: hz(n), dur: dur + 0.06, gain: 0.075 * gain, attack: 0.018, hold: dur * 0.45,
      filter: { type: 'lowpass', freq: 500, to: 2300, time: 0.06, q: 0.9 },
    });
  }
}

/** A nylon string: round, gone quickly. */
export function lute(r: Rig, o: Out, t: number, midi: number, dur: number, gain = 1): void {
  const f = hz(midi);
  tone(r, o, { t, type: 'triangle', freq: f, dur, gain: 0.13 * gain, attack: 0.003 });
  tone(r, o, {
    t, type: 'sawtooth', freq: f, dur: dur * 0.6, gain: 0.05 * gain, attack: 0.003,
    filter: { type: 'lowpass', freq: 2600, to: 600, time: 0.1, q: 0.8 },
  });
}

/** The melody of Sky Harbor: a wooden whistle carried by soft brass, with a little breath at the front. */
export function whistle(r: Rig, o: Out, t: number, midi: number, dur: number, gain = 1): void {
  const f = hz(midi);
  const vib = dur > 0.4 ? { rate: 5, depth: 13, delay: 0.25 } : undefined;
  tone(r, o, {
    t, type: 'triangle', freq: f * 0.985, to: f, glide: 0.04, vib, dur: dur + 0.1, gain: 0.13 * gain, attack: 0.022, hold: dur * 0.72,
  });
  tone(r, o, {
    t, type: 'sawtooth', freq: f, detune: 5, vib, dur: dur + 0.06, gain: 0.075 * gain, attack: 0.03, hold: dur * 0.65,
    filter: { type: 'lowpass', freq: 900, to: 2600, time: 0.09, q: 0.7 },
  });
  noise(r, o, { t, dur: 0.09, gain: 0.07 * gain, attack: 0.02, filter: { type: 'bandpass', freq: f * 2, q: 3 } });
}

/** The second voice, under the melody while he flies. */
export function reed(r: Rig, o: Out, t: number, midi: number, dur: number, gain = 1): void {
  tone(r, o, {
    t, type: 'sawtooth', freq: hz(midi), detune: -5, dur: dur + 0.08, gain: 0.085 * gain, attack: 0.04, hold: dur * 0.65,
    filter: { type: 'lowpass', freq: 700, to: 2000, time: 0.12, q: 0.7 },
  });
}

/** A buoy bell somewhere below. */
export function buoy(r: Rig, o: Out, t: number, midi: number, gain = 1): void {
  const f = hz(midi);
  tone(r, o, { t, freq: f, dur: 1.6, gain: 0.09 * gain, attack: 0.004 });
  tone(r, o, { t, freq: f * 2.4, dur: 0.5, gain: 0.022 * gain, attack: 0.004 });
}

/** The Hornet: wings beating around one low note; swells and lets go, never holds. */
export function buzz(r: Rig, o: Out, t: number, midi: number, dur: number, gain = 1): void {
  const f = hz(midi);
  for (const detune of [-11, 11]) {
    tone(r, o, {
      t, type: 'sawtooth', freq: f, detune, dur: dur + 0.05, gain: 0.15 * gain, attack: Math.min(0.05, dur * 0.3), hold: dur * 0.5,
      vib: { rate: 27, depth: 48 }, filter: { type: 'lowpass', freq: 600, to: 2300, time: dur * 0.6, q: 1.4 },
    });
  }
  tone(r, o, { t, type: 'triangle', freq: f, dur: dur + 0.03, gain: 0.14 * gain, attack: 0.008, hold: dur * 0.5 });
}

// ───────────── The Foundry

/** An iron sole on a plate floor: the kick, wider and duller. */
export function tread(r: Rig, o: Out, t: number, gain = 1): void {
  tone(r, o, { t, freq: 140, to: 43, glide: 0.1, dur: 0.29, gain: 0.8 * gain, attack: 0.002, hold: 0.04 });
  noise(r, o, { t, dur: 0.09, gain: 0.34 * gain, attack: 0.001, filter: { type: 'lowpass', freq: 1500, to: 300 } });
}

/** The sledge that answers the boots: wood and weight, hardly any ring. */
export function sledge(r: Rig, o: Out, t: number, gain = 1): void {
  tone(r, o, { t, type: 'triangle', freq: 235, to: 128, glide: 0.05, dur: 0.15, gain: 0.44 * gain, attack: 0.002 });
  noise(r, o, { t, dur: 0.12, gain: 0.4 * gain, attack: 0.001, filter: { type: 'bandpass', freq: 1050, q: 0.8 } });
  tone(r, o, { t, freq: 587, dur: 0.1, gain: 0.05 * gain, attack: 0.002 });
}

/** A crystal struck in the cave: a bell that rings a little longer. */
export function anvil(r: Rig, o: Out, t: number, midi: number, gain = 1): void {
  bell(r, o, t, midi, 0.5, gain);
}

/** Steam let out between two steps. */
export function steam(r: Rig, o: Out, t: number, gain = 1): void {
  noise(r, o, { t, dur: 0.13, gain: 0.24 * gain, attack: 0.03, filter: { type: 'bandpass', freq: 3400, to: 1900, q: 0.7 } });
}

/** The riff: low brass with a sub under it, every note leaned on and let go. */
export function girder(r: Rig, o: Out, t: number, midi: number, dur: number, gain = 1): void {
  tone(r, o, { t, freq: hz(midi), dur, gain: 0.27 * gain, attack: 0.006, hold: dur * 0.55 });
  tone(r, o, {
    t, type: 'triangle', freq: hz(midi + 12), dur: dur + 0.03, gain: 0.15 * gain, attack: 0.012, hold: dur * 0.45,
    filter: { type: 'lowpass', freq: 330, to: 1200, time: 0.07, q: 0.8 },
  });
}

/** Heat behind everything: two close voices to a note, slow and dark. */
export function glow(r: Rig, o: Out, t: number, notes: readonly number[], dur: number, gain = 1): void {
  for (const n of notes) {
    for (const [type, detune, level] of [['sawtooth', -7, 0.034], ['triangle', 7, 0.045]] as const) {
      tone(r, o, {
        t, type, freq: hz(n), detune, dur: dur + 0.25, gain: level * gain,
        attack: Math.min(0.3, dur * 0.3), hold: dur * 0.6,
        filter: { type: 'lowpass', freq: 900, to: 1300, time: dur * 0.5, q: 0.4 },
      });
    }
  }
}

/** The whole shift on one short "ho!". */
export function gang(r: Rig, o: Out, t: number, notes: readonly number[], dur: number, gain = 1): void {
  for (const [i, n] of notes.entries()) {
    tone(r, o, {
      t, type: 'sawtooth', freq: hz(n) * 0.97, to: hz(n), glide: 0.05, detune: i * 9 - 9, dur: dur + 0.08, gain: 0.2 * gain,
      attack: 0.03, hold: dur * 0.5, filter: { type: 'bandpass', freq: 820, to: 520, time: 0.12, q: 1.3 },
    });
  }
  noise(r, o, { t, dur: 0.07, gain: 0.1 * gain, attack: 0.015, filter: { type: 'bandpass', freq: 1300, q: 1 } });
}

/** A row of warm metal bars under felt mallets. */
export function ingots(r: Rig, o: Out, t: number, midi: number, gain = 1): void {
  tone(r, o, { t, freq: hz(midi), dur: 0.42, gain: 0.12 * gain, attack: 0.004 });
  tone(r, o, { t, freq: hz(midi) * 2.76, dur: 0.16, gain: 0.03 * gain, attack: 0.002 });
}

/** The melody of the Foundry: a cornet, round and warm, a second one an octave below holding it up. */
export function cornet(r: Rig, o: Out, t: number, midi: number, dur: number, gain = 1): void {
  const f = hz(midi);
  const vib = dur > 0.35 ? { rate: 5.2, depth: 12, delay: 0.2 } : undefined;
  tone(r, o, {
    t, type: 'sawtooth', freq: f * 0.988, to: f, glide: 0.035, vib, dur: dur + 0.08, gain: 0.15 * gain, attack: 0.02, hold: dur * 0.68,
    filter: { type: 'lowpass', freq: 750, to: 2700, time: 0.07, q: 0.9 },
  });
  tone(r, o, { t, type: 'triangle', freq: f, detune: 6, dur: dur + 0.08, gain: 0.09 * gain, attack: 0.02, hold: dur * 0.65 });
  tone(r, o, {
    t, type: 'sawtooth', freq: f / 2, detune: -5, dur: dur + 0.05, gain: 0.06 * gain, attack: 0.025, hold: dur * 0.6,
    filter: { type: 'lowpass', freq: 600, to: 1500, time: 0.09, q: 0.7 },
  });
}

// ───────────── The Hive

/** Two wing cases clap shut: the snare, dry and hollow. */
export function husk(r: Rig, o: Out, t: number, gain = 1): void {
  tone(r, o, { t, type: 'triangle', freq: 410, to: 205, glide: 0.04, dur: 0.12, gain: 0.4 * gain, attack: 0.002 });
  noise(r, o, { t, dur: 0.035, gain: 0.34 * gain, attack: 0.001, filter: { type: 'bandpass', freq: 2100, q: 1.4 } });
  noise(r, o, { t: t + 0.017, dur: 0.13, gain: 0.42 * gain, attack: 0.001, filter: { type: 'bandpass', freq: 1450, q: 0.9 } });
}

/** One wing shivers: the hat, more air than metal. */
export function wing(r: Rig, o: Out, t: number, gain = 1): void {
  noise(r, o, { t, dur: 0.06, gain: 0.3 * gain, attack: 0.012, filter: { type: 'bandpass', freq: 4300, q: 1.3 } });
}

/** A cell of the comb, flicked: glass outside, honey inside. */
export function cell(r: Rig, o: Out, t: number, midi: number, gain = 1): void {
  const f = hz(midi);
  tone(r, o, { t, type: 'triangle', freq: f, dur: 0.34, gain: 0.12 * gain, attack: 0.003 });
  tone(r, o, { t, freq: f * 3.01, dur: 0.11, gain: 0.04 * gain, attack: 0.002 });
}

/** Thousands of wings, all of them far away: every note shivers at its own speed. */
export function hum(r: Rig, o: Out, t: number, notes: readonly number[], dur: number, gain = 1): void {
  for (const [i, n] of notes.entries()) {
    for (const [side, rate] of [[-8, 21], [8, 26]] as const) {
      tone(r, o, {
        t, type: 'sawtooth', freq: hz(n), detune: side, dur: dur + 0.25, gain: 0.036 * gain,
        attack: Math.min(0.3, dur * 0.3), hold: dur * 0.6, vib: { rate: rate + i * 2, depth: 20 },
        filter: { type: 'lowpass', freq: 650, to: 1300, time: dur * 0.5, q: 0.5 },
      });
    }
  }
}

/** The bass: every note opens its mouth a little. */
export function gulp(r: Rig, o: Out, t: number, midi: number, dur: number, gain = 1): void {
  tone(r, o, { t, freq: hz(midi), dur, gain: 0.29 * gain, attack: 0.006, hold: dur * 0.55 });
  tone(r, o, {
    t, type: 'sawtooth', freq: hz(midi + 12), dur: dur + 0.02, gain: 0.13 * gain, attack: 0.008, hold: dur * 0.4,
    filter: { type: 'lowpass', freq: 190, to: 1250, time: Math.min(0.13, dur * 0.7), q: 3.2 },
  });
}

/** The voice of the swarm: a bass clarinet on tiptoe. */
export function sneak(r: Rig, o: Out, t: number, midi: number, dur: number, gain = 1): void {
  const f = hz(midi);
  const vib = dur > 0.35 ? { rate: 6, depth: 14, delay: 0.16 } : undefined;
  tone(r, o, {
    t, type: 'square', freq: f * 0.98, to: f, glide: 0.03, vib, dur: dur + 0.06, gain: 0.115 * gain, attack: 0.012, hold: dur * 0.6,
    filter: { type: 'lowpass', freq: 700, to: 2300, time: 0.06, q: 1.1 },
  });
  tone(r, o, {
    t, type: 'square', freq: f / 2, detune: 5, dur: dur + 0.04, gain: 0.06 * gain, attack: 0.014, hold: dur * 0.5,
    filter: { type: 'lowpass', freq: 500, to: 1300, time: 0.07, q: 0.8 },
  });
}

/** The light of the city, still shining inside the wax: a struck glass that sings on. */
export function glint(r: Rig, o: Out, t: number, midi: number, dur: number, gain = 1): void {
  const f = hz(midi);
  const ring = Math.max(0.35, dur * 1.3);
  tone(r, o, { t, type: 'triangle', freq: f, dur: ring, gain: 0.15 * gain, attack: 0.005, hold: dur * 0.45, vib: dur > 0.3 ? { rate: 5, depth: 9, delay: 0.15 } : undefined });
  tone(r, o, { t, freq: f * 2, detune: 5, dur: ring * 0.7, gain: 0.05 * gain, attack: 0.004, hold: dur * 0.2 });
  tone(r, o, { t, freq: f * 4.02, dur: 0.12, gain: 0.02 * gain, attack: 0.002 });
}

// ───────────── the bosses

/** A drum as tall as a man. */
export function taiko(r: Rig, o: Out, t: number, midi: number, gain = 1): void {
  tone(r, o, { t, freq: hz(midi) * 1.9, to: hz(midi), glide: 0.07, dur: 0.42, gain: 0.6 * gain, attack: 0.002, hold: 0.04 });
  noise(r, o, { t, dur: 0.12, gain: 0.3 * gain, attack: 0.001, filter: { type: 'lowpass', freq: 900, to: 250 } });
}

/** One half of a heartbeat: felt more than heard, but with enough body for a laptop. */
export function heart(r: Rig, o: Out, t: number, gain = 1): void {
  tone(r, o, { t, type: 'triangle', freq: 115, to: 48, glide: 0.1, dur: 0.26, gain: 0.75 * gain, attack: 0.006, hold: 0.03 });
  noise(r, o, { t, dur: 0.07, gain: 0.25 * gain, attack: 0.004, filter: { type: 'lowpass', freq: 420 } });
}

/** One low note that slowly opens. */
export function drone(r: Rig, o: Out, t: number, midi: number, dur: number, gain = 1): void {
  tone(r, o, { t, freq: hz(midi), dur, gain: 0.24 * gain, attack: 0.05, hold: dur * 0.9 });
  for (const detune of [-12, 12]) {
    tone(r, o, {
      t, type: 'sawtooth', freq: hz(midi + 12), detune, dur, gain: 0.1 * gain, attack: dur * 0.6, hold: dur * 0.35,
      vib: { rate: 6.5, depth: 20 }, filter: { type: 'lowpass', freq: 220, to: 1300, q: 2 },
    });
  }
}

/** Low brass in a big hall: slow to speak, dark, wide. */
export function horn(r: Rig, o: Out, t: number, midi: number, dur: number, gain = 1): void {
  const f = hz(midi);
  for (const detune of [-8, 8]) {
    tone(r, o, {
      t, type: 'sawtooth', freq: f, detune, dur: dur + 0.08, gain: 0.125 * gain, attack: 0.03, hold: dur * 0.65,
      filter: { type: 'lowpass', freq: 420, to: 1900, time: 0.11, q: 1 },
    });
  }
  tone(r, o, { t, type: 'triangle', freq: f, dur: dur + 0.05, gain: 0.1 * gain, attack: 0.02, hold: dur * 0.6 });
}

/** Voices on "ah": two groups, each leaning on another vowel. */
export function choir(r: Rig, o: Out, t: number, notes: readonly number[], dur: number, gain = 1): void {
  for (const n of notes) {
    for (const [detune, vowel, rate] of [[-10, 650, 0], [9, 1080, 5.3]] as const) {
      tone(r, o, {
        t, type: 'sawtooth', freq: hz(n), detune, dur: dur + 0.3, gain: 0.1 * gain,
        attack: Math.min(0.35, dur * 0.3), hold: dur * 0.6, vib: rate ? { rate, depth: 16 } : undefined,
        filter: { type: 'bandpass', freq: vowel * 0.75, to: vowel, time: dur * 0.4, q: 1.6 },
      });
    }
  }
}
