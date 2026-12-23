import { SignSequence, SignPose, Landmark } from './types';
import handPoses from '@/lib/hand/hand-poses.json';
import { bslSigns, islSigns } from './bsl-isl';

// Hand poses: wrist at origin, x right, y up, z toward the viewer, average bone
// length 1, shown as a signer's right hand facing you. The letters are real
// recordings (the most typical example of each letter in the ASL Now! dataset);
// numbers 1, 3, 4, 5, 7 and 8 are assembled from parts of those recordings.
const POSES = handPoses as unknown as Record<string, Landmark[]>;
const pose = (landmarks: Landmark[], timestamp = 0): SignPose => ({ landmarks, timestamp, handedness: 'right' });

/** Move and turn a whole hand (dx, dy, dz in bone lengths; turn in radians). */
function move(l: Landmark[], dx: number, dy: number, dz = 0, turn = 0): Landmark[] {
  const c = Math.cos(turn), s = Math.sin(turn);
  return l.map(([x, y, z]) => [x * c - y * s + dx, x * s + y * c + dy, z + dz] as Landmark);
}
const path = (l: Landmark[], ms: number, steps: [number, number, number?, number?][]): SignPose[] =>
  steps.map((p, i) => pose(move(l, ...p), Math.round((i * ms) / (steps.length - 1))));
const circle = (l: Landmark[], ms: number, r: number): SignPose[] =>
  path(l, ms, Array.from({ length: 13 }, (_, i) => [Math.sin((i / 12) * 2 * Math.PI) * r, Math.cos((i / 12) * 2 * Math.PI) * r]));

const asl = { language: 'asl', difficulty: 'beginner' as const, twoHanded: false };

const letters: [string, string, string][] = [
  ['A', 'Make a fist with your thumb resting straight up against the side of your index finger.', 'Thumb beside, not in front'],
  ['B', 'Hold four fingers straight up together and fold your thumb across your palm.', 'A flat wall of fingers'],
  ['C', 'Curve your fingers and thumb into the shape of a C.', 'It looks like the letter'],
  ['D', 'Point your index finger up. Touch your other fingertips to your thumb to make a circle.', 'The circle is the round part of a small d'],
  ['E', 'Bend all four fingers down so the tips rest on your thumb, folded underneath.', 'Fingertips sit on the thumb'],
  ['F', 'Touch your index fingertip to your thumb. Keep the other three fingers up.', 'An OK sign'],
  ['G', 'Point your index finger sideways, with your thumb parallel to it. Fold the rest.', 'Showing something small'],
  ['H', 'Point your index and middle fingers sideways, held together.', 'G with one more finger'],
  ['I', 'Make a fist and raise only your pinky.', 'The thinnest finger for the thinnest letter'],
  ['J', 'Start with an I, then swing your pinky down and round to draw a J.', 'I with a hook'],
  ['K', 'Raise your index and middle fingers in a V and place your thumb between them.', 'A V with the thumb tucked in'],
  ['L', 'Point your index finger up and your thumb out to make a right angle.', 'It looks like the letter'],
  ['M', 'Tuck your thumb under your first three fingers.', 'M has three legs, so three fingers'],
  ['N', 'Tuck your thumb under your first two fingers.', 'N has two legs, so two fingers'],
  ['O', 'Bring all your fingertips round to meet your thumb.', 'It looks like the letter'],
  ['P', 'Make a K, then tip your wrist so it points down.', 'K facing the floor'],
  ['Q', 'Make a G, then tip your wrist so it points down.', 'G facing the floor'],
  ['R', 'Cross your middle finger behind your index finger.', 'Fingers crossed'],
  ['S', 'Make a fist with your thumb across the front of your fingers.', 'Thumb in front, not beside'],
  ['T', 'Make a fist with your thumb poking up between your index and middle fingers.', 'Thumb under one finger'],
  ['U', 'Hold your index and middle fingers straight up, touching.', 'Two fingers together'],
  ['V', 'Raise your index and middle fingers and spread them apart.', 'It looks like the letter'],
  ['W', 'Raise your first three fingers and spread them. Hold your pinky down with your thumb.', 'Three points up'],
  ['X', 'Make a fist and bend your index finger into a hook.', 'A pirate’s hook'],
  ['Y', 'Stretch out your thumb and pinky and fold the middle three fingers.', 'Hang loose'],
  ['Z', 'Point with your index finger and draw a Z in the air.', 'Draw the letter'],
];

function letterPoses(g: string): SignPose[] {
  if (g === 'J') return path(POSES.I, 1500, [[0, 0], [0, 0], [0.05, -1.2, 0, -0.05], [0.35, -2.2, 0, -0.25], [1.1, -2.6, 0, -0.7], [1.7, -2.1, 0, -1], [1.7, -2.1, 0, -1]]);
  if (g === 'Z') return path(POSES['1'], 1800, [[1.3, 1], [1.3, 1], [-1.3, 1], [1.3, -1], [-1.3, -1], [-1.3, -1]]);
  return [pose(POSES[g])];
}

const aslAlphabet: SignSequence[] = letters.map(([gloss, description, mnemonic]) => {
  const poses = letterPoses(gloss);
  return { ...asl, id: `asl-${gloss.toLowerCase()}`, gloss, category: 'alphabet', description, mnemonic, poses, duration: poses[poses.length - 1].timestamp };
});

const numbers: [string, string, string, string][] = [
  ['0', 'O', 'Bring all your fingertips round to meet your thumb.', 'The same shape as O'],
  ['1', '1', 'Raise your index finger and fold the rest.', 'One finger'],
  ['2', 'V', 'Raise your index and middle fingers, spread apart. Signers usually turn the palm towards themselves.', 'The same shape as V'],
  ['3', '3', 'Raise your thumb, index and middle fingers.', 'The thumb counts as one'],
  ['4', '4', 'Spread your four fingers and fold your thumb across your palm.', 'Everything but the thumb'],
  ['5', '5', 'Open your whole hand and spread your fingers.', 'High five'],
  ['6', 'W', 'Touch your thumb to your pinky. Keep the other three fingers up.', 'Thumb to the smallest finger, smallest of the four'],
  ['7', '7', 'Touch your thumb to your ring finger. Keep the others up.', 'One finger along from 6'],
  ['8', '8', 'Touch your thumb to your middle finger. Keep the others up.', 'One finger along from 7'],
  ['9', 'F', 'Touch your thumb to your index finger. Keep the others up.', 'The same shape as F'],
];
const aslNumbers: SignSequence[] = numbers.map(([gloss, key, description, mnemonic]) => ({
  ...asl, id: `asl-${gloss}`, gloss, category: 'numbers', description, mnemonic, poses: [pose(POSES[key])], duration: 0,
}));

// Words depend on where the hand is on the body and on facial expression. A
// floating hand can show the shape and the movement only, so the UI says where
// each one happens and never grades them from the camera.
// Signs made against the body turn the palm in, so the viewer sees the back of the hand.
const palmIn = (l: Landmark[]) => l.map(([x, y, z]) => [-x, y, -z] as Landmark);
const FLAT = POSES.B;
const OPEN = POSES['5'];
const word = (id: string, gloss: string, location: string, description: string, mnemonic: string, poses: SignPose[]): SignSequence => ({
  ...asl, id, gloss, category: 'greetings', location, description, mnemonic, poses, duration: poses[poses.length - 1].timestamp,
});
const aslCommon: SignSequence[] = [
  word('asl-hello', 'HELLO', 'At your forehead', 'Hold a flat hand near your forehead and move it outwards, away from your head.', 'A relaxed salute',
    path(FLAT, 1300, [[0.6, 0, 0, -0.35], [0.6, 0, 0, -0.35], [-1.2, 0.2, 0.6, 0.05], [-1.2, 0.2, 0.6, 0.05]])),
  word('asl-goodbye', 'GOODBYE', 'In front of you', 'Hold up an open hand and wave.', 'The wave you already know',
    path(OPEN, 1400, [[0, 0, 0, 0], [-0.5, 0, 0, 0.3], [0.5, 0, 0, -0.3], [-0.5, 0, 0, 0.3], [0.5, 0, 0, -0.3], [0, 0, 0, 0]])),
  word('asl-please', 'PLEASE', 'On your chest', 'Lay a flat hand on your chest and move it in a circle.', 'A warm feeling in the chest', circle(palmIn(FLAT), 1600, 0.8)),
  word('asl-thankyou', 'THANK YOU', 'Starting at your chin', 'Touch your fingertips to your chin, then move your hand forward and down, towards the person.', 'Thanks, sent from your lips to them',
    path(palmIn(FLAT), 1300, [[0, 0.9, -0.5], [0, 0.9, -0.5], [0, -0.9, 1], [0, -0.9, 1]])),
  word('asl-sorry', 'SORRY', 'On your chest', 'Make a fist with your thumb at the side, and circle it on your chest.', 'Rubbing a sore heart', circle(palmIn(POSES.A), 1600, 0.8)),
];

export const realSigns: SignSequence[] = [...aslAlphabet, ...aslNumbers, ...aslCommon, ...bslSigns, ...islSigns];

export function getSign(id: string): SignSequence | undefined {
  return realSigns.find(s => s.id === id);
}
export function getSignsByLanguage(language: string): SignSequence[] {
  return realSigns.filter(s => s.language === language);
}
export function getSignsByCategory(language: string, category: string): SignSequence[] {
  return realSigns.filter(s => s.language === language && s.category === category);
}
