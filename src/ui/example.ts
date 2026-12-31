// A small story to look around in: a valley under the clouds, and the cable car that leaves it. Its pictures are painted here.
import type { Json } from '../core/merge.ts';
import { writeBody } from '../core/merge.ts';
import { insert, newId, newScene, STRUCTURES, storiesOf, type Job, type Scene } from '../core/model.ts';
import { schema } from '../core/schema.ts';
import { act, bodyFor, bridge, doc, me, now } from './store.ts';

interface Look { sky: [string, string, string]; far: string; near: string; sun?: [x: number, y: number, r: number, color: string]; cloud?: string; cabin?: [x: number, size: number, lit?: boolean]; pylon?: number; station?: boolean; stars?: boolean; birds?: boolean; ridge?: number }
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), mix = (a: string, b: string, t: number) => { const x = rgb(a), y = rgb(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join()})`; };

async function paint(name: string, seed: number, l: Look, w = 1600, h = 900): Promise<File> {
  let s = seed * 7919 + 17; const rnd = () => ((s = (s * 48271) % 2147483647) / 2147483647);
  const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = w; c.height = h;
  const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, l.sky[0]); sky.addColorStop(0.55, l.sky[1]); sky.addColorStop(1, l.sky[2]); g.fillStyle = sky; g.fillRect(0, 0, w, h);
  if (l.stars) for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(255,255,255,${rnd() * 0.8})`; g.beginPath(); g.arc(rnd() * w, rnd() * h * 0.6, rnd() * 1.6, 0, 7); g.fill(); }
  if (l.sun) { const [x, y, r, col] = l.sun, glow = g.createRadialGradient(x * w, y * h, r * 0.5, x * w, y * h, r * 6); glow.addColorStop(0, `${col}aa`); glow.addColorStop(1, `${col}00`); g.fillStyle = glow; g.fillRect(0, 0, w, h); g.fillStyle = col; g.beginPath(); g.arc(x * w, y * h, r, 0, 7); g.fill(); }
  const puff = (y: number, n: number, a: number) => { for (let i = 0; i < n; i++) { const x = rnd() * w, yy = y + (rnd() - 0.3) * 90, r = 80 + rnd() * 200, p = g.createRadialGradient(x, yy, 0, x, yy, r), [cr, cg, cb] = rgb(l.cloud!); p.addColorStop(0, `rgba(${cr},${cg},${cb},${a})`); p.addColorStop(1, `rgba(${cr},${cg},${cb},0)`); g.save(); g.scale(1, 0.42); g.translate(0, yy / 0.42 - yy); g.fillStyle = p; g.fillRect(x - r, yy - r, r * 2, r * 2); g.restore(); } };
  const layers = 5, top = l.ridge ?? 0.42;
  for (let k = 0; k < layers; k++) {
    const t = k / (layers - 1), base = h * (top + t * (0.92 - top)), amp = h * (0.2 - t * 0.09);
    let pts = [base + (rnd() - 0.5) * amp, base + (rnd() - 0.5) * amp];
    for (let j = 0, a = amp; j < 7; j++, a *= 0.52) pts = pts.flatMap((p, i) => (i < pts.length - 1 ? [p, (p + pts[i + 1]) / 2 + (rnd() - 0.55) * a] : [p]));
    const f = g.createLinearGradient(0, base - amp, 0, h); f.addColorStop(0, mix(l.far, l.near, t)); f.addColorStop(1, mix(l.far, l.near, Math.max(0, t - 0.25))); g.fillStyle = f;
    g.beginPath(); g.moveTo(0, h); pts.forEach((y, i) => g.lineTo((i / (pts.length - 1)) * w, y)); g.lineTo(w, h); g.fill();
    if (l.cloud && k < 4) puff(base + amp * 0.75, 26, 0.16 + t * 0.12);
  }
  const line = (x: number) => h * (0.62 - (x / w) * 0.42) + Math.sin((x / w) * Math.PI) * h * 0.05, ink = mix(l.near, '#000000', 0.45);
  if (l.cabin || l.pylon !== undefined) for (const off of [0, 9]) { g.strokeStyle = ink; g.lineWidth = off ? 1.5 : 3; g.beginPath(); for (let x = 0; x <= w; x += 20) g.lineTo(x, line(x) + off); g.stroke(); }
  if (l.pylon !== undefined) { const x = l.pylon * w, y = line(x); g.strokeStyle = ink; g.lineWidth = 6; g.beginPath(); g.moveTo(x - 70, h); g.lineTo(x - 12, y - 10); g.lineTo(x + 12, y - 10); g.lineTo(x + 70, h); g.moveTo(x - 60, y); g.lineTo(x + 60, y); g.stroke(); g.lineWidth = 2.5; g.beginPath(); for (let j = 0; j < 9; j++) { const a = y + ((h - y) * j) / 9, b = y + ((h - y) * (j + 1)) / 9, wa = 12 + (58 * j) / 9, wb = 12 + (58 * (j + 1)) / 9; g.moveTo(x - wa, a); g.lineTo(x + wb, b); g.moveTo(x + wa, a); g.lineTo(x - wb, b); } g.stroke(); }
  if (l.cabin) { const [cx, z, lit] = l.cabin, x = cx * w, y = line(x); g.save(); g.translate(x, y); g.scale(z, z); g.fillStyle = ink; g.fillRect(-3, 0, 6, 46); g.fillRect(-26, -7, 52, 12); g.beginPath(); g.roundRect(-62, 44, 124, 92, 16); g.fillStyle = '#c8402e'; g.fill(); g.fillStyle = '#8f2a20'; g.fillRect(-62, 112, 124, 8); if (lit) { g.shadowColor = '#ffd98a'; g.shadowBlur = 40; } g.fillStyle = lit ? '#ffdf9c' : '#dfe9ee'; for (const wx of [-50, -15, 20]) { g.beginPath(); g.roundRect(wx, 58, 30, 38, 6); g.fill(); } g.restore(); }
  if (l.station) { const x = w * 0.6, y = h * 0.5; g.fillStyle = ink; g.beginPath(); g.moveTo(x - 210, y + 210); g.lineTo(x - 210, y + 20); g.lineTo(x - 40, y - 70); g.lineTo(x + 240, y - 20); g.lineTo(x + 240, y + 260); g.fill(); g.fillStyle = '#ffd98a'; g.shadowColor = '#ffd98a'; g.shadowBlur = 50; g.fillRect(x - 150, y + 60, 70, 46); g.shadowBlur = 0; g.fillStyle = mix(l.near, l.far, 0.35); for (const k of [-50, 30, 110]) g.fillRect(x + k, y + 60, 52, 46); g.strokeStyle = ink; g.lineWidth = 5; g.beginPath(); g.moveTo(x + 150, y - 40); g.lineTo(x + 150, y - 210); g.moveTo(x + 120, y - 160); g.lineTo(x + 180, y - 160); g.stroke(); }
  if (l.birds) { g.strokeStyle = ink; g.lineWidth = 3; for (let i = 0; i < 9; i++) { const x = w * (0.3 + rnd() * 0.4), y = h * (0.12 + rnd() * 0.25), z = 8 + rnd() * 14; g.beginPath(); g.moveTo(x - z, y - z * 0.4); g.quadraticCurveTo(x - z * 0.4, y - z * 0.5, x, y); g.quadraticCurveTo(x + z * 0.4, y - z * 0.5, x + z, y - z * 0.4); g.stroke(); } }
  if (l.cloud) puff(h * 0.97, 34, 0.3);
  const grain = g.getImageData(0, 0, w, h); for (let i = 0; i < grain.data.length; i += 4) { const n = (rnd() - 0.5) * 13; grain.data[i] += n; grain.data[i + 1] += n; grain.data[i + 2] += n; } g.putImageData(grain, 0, 0);
  return new File([await new Promise<Blob>((ok) => c.toBlob((b) => ok(b!), 'image/jpeg', 0.88))], `${name}.jpg`, { type: 'image/jpeg' });
}

const DAWN: Look = { sky: ['#27405c', '#c98b6e', '#f3c98f'], far: '#a87f7c', near: '#1f2f3d', cloud: '#f4d9bd' }, DAY: Look = { sky: ['#5d93b5', '#a9cbd6', '#e6e9dc'], far: '#8fb0bd', near: '#27475a', cloud: '#ffffff' }, FOG: Look = { sky: ['#8b9aa3', '#b6c1c5', '#d9dedd'], far: '#aab6bb', near: '#59686f', cloud: '#e6ebeb' }, DUSK: Look = { sky: ['#2a2350', '#a34d63', '#f09a62'], far: '#8a4b68', near: '#1d1830', cloud: '#e59c8b' }, NIGHT: Look = { sky: ['#0b1026', '#1c2c50', '#3d5579'], far: '#2e4468', near: '#0a1122', cloud: '#5e7699', stars: true };
const LOOKS: Record<string, Look> = {
  valley: { ...DAWN, sun: [0.72, 0.36, 46, '#ffe3b0'], cabin: [0.3, 1.2] }, radio: { ...DUSK, station: true }, tools: { ...DAY, ridge: 0.55, birds: true },
  leave: { ...DAWN, cabin: [0.62, 1.5, true], pylon: 0.2 }, fog: { ...FOG, cabin: [0.5, 0.9, true] }, pylon: { ...FOG, pylon: 0.55, birds: true }, two: { ...DAY, cabin: [0.45, 1.9], sun: [0.8, 0.2, 40, '#fff6dc'] }, wind: { ...DAY, ridge: 0.6, cabin: [0.75, 0.6] },
  nest: { ...DAY, birds: true, cabin: [0.35, 2.2] }, summit: { ...NIGHT, station: true, sun: [0.2, 0.2, 30, '#e9eefc'] }, brake: { ...NIGHT, pylon: 0.4, cabin: [0.7, 1.1, true] }, descent: { ...DUSK, cabin: [0.5, 1.6, true], pylon: 0.82 }, open: { ...DAWN, sun: [0.5, 0.3, 60, '#fff0c9'], cabin: [0.25, 1, true], birds: true }, oneway: { ...DUSK, ridge: 0.5, sun: [0.3, 0.45, 54, '#ffcf9a'] },
};

const p = (...parts: (string | Json)[]): Json => ({ type: 'paragraph', content: parts.map((t) => (typeof t === 'string' ? { type: 'text', text: t } : t)) }), it = (text: string): Json => ({ type: 'text', text, marks: [{ type: 'italic' }] }), say = (who: string, text: string): Json => ({ type: 'speech', attrs: { who }, content: [{ type: 'text', text }] }), when = (id: string, ...content: Json[]): Json => ({ type: 'variant', attrs: { when: [id] }, content });

export async function makeExample(): Promise<string> {
  const pictures: Record<string, { file: string; kind: 'image' | 'video' }> = {}; let n = 1;
  for (const [name, look] of Object.entries(LOOKS)) pictures[name] = await bridge.addFile(await paint(name, n++, look));
  const story = newId(), who = me(), [stop, go, mend, down] = [newId(), newId(), newId(), newId()];
  return act(() => {
    const stamp = { at: Date.now(), by: who.name };
    insert(doc, 'stories', { id: story, story, title: 'Above the Cloud Sea', hook: 'A mechanic takes an abandoned cable car up through the clouds to answer a voice that should not be there.', ord: (storiesOf(now()).at(-1)?.ord ?? 0) + 1, ...stamp });
    const poles = Object.fromEntries(STRUCTURES[0].poles.map(([name, at, help]) => [name, insert(doc, 'poles', { story, name, at, help })]));
    let ord = 0;
    let part = '';
    const chapter = (title: string, hook: string, picture: string) => { part = insert(doc, 'chapters', { story, title, hook, ord: ++ord, ...stamp }); pin(part, picture); };
    const section = (title: string, hook: string, tint: number) => insert(doc, 'sections', { story, chapter: part, title, hook, tint, ord: ++ord, ...stamp });
    const scene = (sec: string, title: string, hook: string, picture: string, heat: number, more: Partial<Scene> & { pole?: string }, ...body: Json[]) => {
      const id = insert(doc, 'scenes', { ...newScene(story, sec, ++ord, who), title, hook, heat, ...more, ...(more.pole ? { pole: poles[more.pole] } : {}) });
      if (picture) pin(id, picture); if (body.length) writeBody(schema, bodyFor(id)!, { type: 'doc', content: body });
      return id;
    };
    const pin = (on: string, name: string, text = '') => insert(doc, 'pins', { story, on, ...pictures[name], w: 1600, h: 900, text, job: 'all', ord: ++ord, ...stamp });
    const note = (on: string, job: Job, text: string) => insert(doc, 'pins', { story, on, kind: 'note', text, job, ord: ++ord, ...stamp });
    pin(story, 'valley');

    chapter('The way up', 'Nobody has gone up for ten years', 'leave');
    const a = section('Under the clouds', 'The valley has not seen the sun for ten years', 0);
    const morning = scene(a, 'Morning shift', 'Noor oils a cable car that nobody has taken in ten years.', 'valley', 1, { pole: 'Hook', tags: ['Noor', 'Lower station'] },
      p('Six in the morning, by the station clock. Outside, the same grey ceiling as yesterday. Noor greases the wheel, tests the brake, and writes “ready” in the logbook, under three thousand other lines that say “ready”.'), say('NOOR', 'Good morning, number four. Nobody today either.'), p('The player learns the cabin here, slowly: door, lever, brake. Nothing is at stake, and that is the point.'));
    note(morning, 'art', 'Everything in the valley is blue-grey. The only warm color is the red of cabin four.'); note(morning, 'level', 'Tutorial. The lever and the brake must be used once each before the radio scene.');
    const radio = scene(a, 'The radio wakes up', 'A voice from the summit station, closed for ten years, asks for a cabin.', 'radio', 3, { pole: 'Inciting incident', tags: ['Noor', 'The voice', 'Lower station'] },
      p('The radio has hissed for so long that Noor no longer hears it. Then it stops hissing.'), say('THE VOICE', 'Lower station, this is the summit. We need a cabin. Please hurry.'), p('Nobody lives at the summit. Noor looks at the lever for a long time.'));
    note(radio, 'sound', 'The hiss stops half a second before the voice. That silence is the scare.');
    scene(a, 'Borrowed tools', 'The children next door lend their toolbox, and want a story in return.', 'tools', 2, { need: 'optional', cut: 'maybe', tags: ['Noor', 'The twins'] }, p('A short repair puzzle that teaches the wrench. If we cut it, the wrench is simply in the cabin.'));

    const b = section('First ascent', 'Up the line, blind, with ten years of rust', 4);
    scene(b, 'Leaving the platform', 'She pulls the lever all the way, for the first time.', 'leave', 3, { pole: 'First turn', tags: ['Noor', 'Cabin four'] }, p('The cable takes the weight with a groan that wakes the whole street. Windows light up one by one, far below. By the time anybody is outside, there is only a red dot, and then the cloud.'));
    const fog = scene(b, 'Through the cloud', 'Nothing to see. Noor steers by the sound of the wheels.', 'fog', 4, { tags: ['Noor', 'Cabin four'] }, p('White, everywhere. The player hears each pylon before feeling it: a hum, a click, a jolt.'), say('NOOR', 'Seven. Eight. Come on, number four.'), p('Miss the click, and the cabin swings. Miss three, and it stops, and she has to climb out on the roof.'));
    note(fog, 'level', 'Rhythm section. No interface at all: sound only. Pylons at 6, 11, 15 and 18 seconds.'); note(fog, 'art', 'Never pure white. Let shapes pass that could be mountains or could be nothing.'); note(fog, 'sound', 'Wheels in the left ear, wind in the right one.');
    const nine = scene(b, 'Pylon nine', 'Somebody is sitting on pylon nine, and waves.', 'pylon', 4, { ask: 'A man waves from the pylon. Stopping may burn the brake.', tags: ['Noor', 'Ilan', 'Pylon nine'] }, p('He has a rope, a backpack, and the calm of a person who has been waiting for a while. The cabin is not made to stop here.'), say('ILAN', 'Room for one more?'));
    insert(doc, 'options', { id: stop, story, scene: nine, label: 'Stop the cabin', effect: 'Ilan comes along. The brake is damaged.', ord: 1 }); insert(doc, 'options', { id: go, story, scene: nine, label: 'Keep the speed', effect: 'Noor arrives alone, with a good brake.', ord: 2 });
    scene(b, 'Two in the cabin', 'Ilan built this line. He knows who used to answer the radio.', 'two', 2, { onlyIf: [stop], tags: ['Noor', 'Ilan', 'Cabin four'] }, p('They share tea from the lid of his flask. Above the cloud, the light comes in all at once, and neither of them says anything.'), say('ILAN', 'The summit had one operator. Same surname as yours, I think.'));
    scene(b, 'Only the wind', 'She does not look back. The cabin feels bigger than before.', 'wind', 3, { onlyIf: [go], tags: ['Noor', 'Cabin four'] }, p('Above the cloud, the light comes in all at once. There is nobody to tell.'));
    scene(b, 'A nest on the roof', 'Something is living up there, and it is not happy.', 'nest', 1, { need: 'optional', tags: ['Noor'] }, p('Climb on the roof and move the nest to a safer place, or leave it. It comes back in the ending either way.'));

    chapter('The way down', 'What she found, and what she brings back', 'descent');
    const c = section('The summit', 'Everything is in order, and nobody is there', 6);
    const empty = scene(c, 'The empty station', 'The voice on the radio is a recording, ten years old.', 'summit', 5, { pole: 'Midpoint', tags: ['Noor', 'The voice', 'Summit station'] }, p('The lamp is on. The bed is made. On the desk, a tape turns, reaches its end, clicks, and starts again.'), say('THE VOICE', 'Lower station, this is the summit. We need a cabin. Please hurry.'), p('It is the voice of her mother.'), when(stop, p('Ilan takes off his hat. He knew before the door was open.')), when(go, p('She listens to it four times. Then she turns off the lamp, because somebody should.')));
    note(empty, 'art', 'The warmest room of the game. Make people want to stay.'); pin(empty, 'brake', 'Night light, for the window');
    insert(doc, 'comments', { story, on: empty, by: 'Mika', color: '#b8456b', at: Date.now() - 36e5, text: 'Could the player find the tape before hearing that it is her mother? I would like to stage the desk so that the photo is seen first.' });
    scene(c, 'Who started the tape?', 'Tapes do not start by themselves after ten years.', '', 3, { kind: 'gap' });
    const brake = scene(c, 'The brake', 'The cable is worn through, and night is coming.', 'brake', 4, { pole: 'Low point', ask: 'The cable may hold for one ride. Or not.', tags: ['Noor', 'Cabin four'] }, p('Three strands left out of nine. Noor counts them twice.'));
    insert(doc, 'options', { id: mend, story, scene: brake, label: 'Repair it tonight', effect: 'A long night of work. The line can live again.', ord: 1 }); insert(doc, 'options', { id: down, story, scene: brake, label: 'Ride down now', effect: 'It holds once. Nobody will come up after her.', ord: 2 });

    const e = section('Down again', 'One ride, with everything in the cabin', 3);
    scene(e, 'The long descent', 'The whole valley hears the cable sing.', 'descent', 5, { pole: 'Climax', tags: ['Noor', 'Cabin four'] }, p('Every pylon again, in the other order, and this time she knows their names.'), when(stop, p('With the brake damaged, Ilan holds the lever and Noor holds Ilan.')), when(mend, p('The new splice passes over the wheel at pylon nine. She does not breathe until it is through.')), when(down, p('At pylon three, the first strand goes, with the sound of a piano string.')), p('Then the cloud opens, for the first time in ten years, and the valley sees who is coming.'));
    scene(e, 'The line is open', 'In spring, there is a queue at the lower station.', 'open', 2, { kind: 'ending', onlyIf: [mend], pole: 'Resolution', tags: ['Noor'] }, p('The logbook has a new column. Under “passengers”, for the first time, Noor writes a number.'), when(stop, p('Ilan sells the tickets. He is terrible at it.')));
    scene(e, 'One way', 'The cable falls the next morning. She has the tape.', 'oneway', 2, { kind: 'ending', onlyIf: [down], tags: ['Noor'] }, p('It rains red rust for an hour. In the kitchen, a voice asks for a cabin, and this time somebody answers.'));
    return story;
  });
}
