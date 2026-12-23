import type { Landmark, SignPose, SignSequence } from './types';
import handPoses from '@/lib/hand/hand-poses.json';
import { TWO_HANDED as T, facing } from './two-handed';

// British and Indian fingerspelling, drawn from published alphabet charts (see
// NOTICE). They have not been checked by a Deaf signer yet, the app says so, and
// the camera only compares hands with these drawings. Found a mistake? Fix the text here or the hands
// in two-handed.ts.

const POSES = handPoses as unknown as Record<string, Landmark[]>;
const one = (l: Landmark[]): SignPose[] => [{ landmarks: l, timestamp: 0, handedness: 'right' }];
type Row = [gloss: string, poses: SignPose[], description: string, mnemonic: string, location?: string];

const make = (language: string, category: string, rows: Row[]): SignSequence[] => rows.map(([gloss, poses, description, mnemonic, location]) => ({
  id: `${language}-${gloss.toLowerCase()}`, gloss, language, category, poses, description, mnemonic, location,
  duration: poses[poses.length - 1].timestamp, twoHanded: !!poses[0].secondHandLandmarks, difficulty: 'beginner',
}));

// The letters both alphabets make in the same way.
const shared = {
  F: ['F', T.crossTwos, 'Lay the first two fingers of your right hand across the first two fingers of your left hand.', 'Two fingers over two'],
  G: ['G', T.fists, 'Make two fists and stack the right one on top of the left.', 'One fist on another'],
  K: ['K', T.poleHook, 'Hold your left index finger up. Bend your right index finger and press its knuckle against the middle of the left one.', 'The left finger is the back of the K'],
  P: ['P', T.poleRing, 'Hold your left index finger up. Make a ring with your right thumb and index finger and rest it at the top.', 'The ring is the round part of a P'],
  Q: ['Q', T.ringHook, 'Make a ring with your left thumb and index finger. Hook your right index finger onto the bottom of it.', 'A circle with a tail'],
  R: ['R', T.hookOnPalm, 'Bend your right index finger and rest it on your left palm.', 'The curve of a small r'],
  S: ['S', T.pinkies, 'Hook your two little fingers together.', 'Two hooks make an S'],
  W: ['W', T.weave, 'Weave the fingers of both hands together.', 'All those points look like a W'],
  X: ['X', T.crossOnes, 'Cross your two index fingers.', 'It looks like the letter'],
  Z: ['Z', T.tipsOnPalm, 'Hold your left hand upright. Touch the fingertips of your flat right hand to the middle of the palm.', 'A flat hand meets a tall one'],
  D: ['D', T.poleCurve, 'Hold your left index finger up. Curve your right thumb and index finger and touch both tips to it.', 'A straight back and a round front'],
  B: ['B', T.rings, 'Make a ring with the thumb and index finger of each hand and touch the rings together.', 'The two loops of a B'],
} satisfies Record<string, Row>;

export const bslSigns: SignSequence[] = [
  ...make('bsl', 'alphabet', [
    ['A', T.touchThumb, 'Touch your left thumb with your right index finger.', 'The vowels run along your left hand: A is the thumb'],
    shared.B,
    ['C', one(facing('curve', [0.45, 1, 0], [1, 0, 0.35])), 'Curve the thumb and index finger of one hand into a C.', 'The only letter that needs just one hand'],
    shared.D,
    ['E', T.touchIndex, 'Touch the tip of your left index finger with your right index finger.', 'The second vowel is on the second finger along'],
    shared.F, shared.G,
    ['H', T.sweep, 'Lay your flat right hand on your left palm, then slide it off past the fingertips.', 'One long stroke of the hand'],
    ['I', T.touchMiddle, 'Touch the tip of your left middle finger with your right index finger.', 'The third vowel is on the middle finger'],
    ['J', T.hookDown, 'Start on the tip of your left middle finger, like I. Slide down to the palm and curve towards the thumb.', 'Start at I and draw the hook'],
    shared.K,
    ['L', T.oneOnPalm, 'Lay your right index finger on your left palm.', 'L is one line, so one finger'],
    ['M', T.threeOnPalm, 'Lay three fingers of your right hand on your left palm.', 'M has three legs, so three fingers'],
    ['N', T.twoOnPalm, 'Lay two fingers of your right hand on your left palm.', 'N has two legs, so two fingers'],
    ['O', T.touchRing, 'Touch the tip of your left ring finger with your right index finger.', 'The fourth vowel is on the ring finger'],
    shared.P, shared.Q, shared.R, shared.S,
    ['T', T.palmEdge, 'Touch the lower edge of your left hand, below the little finger, with your right index finger.', 'Tap the side'],
    ['U', T.touchPinky, 'Touch the tip of your left little finger with your right index finger.', 'The last vowel is on the last finger'],
    ['V', T.veeOnPalm, 'Make a V with two fingers of your right hand and lay it on your left palm.', 'It looks like the letter'],
    shared.W, shared.X,
    ['Y', T.crotch, 'Hold your left thumb out. Put your right index finger in the gap between the thumb and the hand.', 'The gap is the fork of a Y'],
    shared.Z,
  ]),
  ...make('bsl', 'numbers', [
    ['0', one(POSES.O), 'Bring all your fingertips round to meet your thumb.', 'It looks like a zero'],
    ['1', one(POSES['1']), 'Raise your index finger.', 'One finger'],
    ['2', one(POSES.V), 'Raise your index and middle fingers, spread apart.', 'Two fingers'],
    ['3', one(POSES.W), 'Raise your index, middle and ring fingers.', 'Three fingers'],
    ['4', one(POSES['4']), 'Raise four fingers and fold your thumb in.', 'Four fingers'],
    ['5', one(POSES['5']), 'Open your whole hand.', 'All five'],
    ['6', one(facing('thumb', [0.75, 1, 0])), 'Make a fist and hold out your thumb.', 'Counting starts again at the thumb'],
    ['7', one(POSES.L), 'Hold out your thumb and index finger.', '6, and one more finger'],
    ['8', one(POSES['3']), 'Hold out your thumb, index and middle fingers.', '7, and one more finger'],
    ['9', one(facing('nine')), 'Hold out your thumb and the next three fingers. Fold only the little finger.', '8, and one more finger'],
  ]),
];

export const islSigns: SignSequence[] = [
  ...make('isl', 'alphabet', [
    ['A', T.thumbTips, 'Make two fists with the thumbs out and touch the tips of your thumbs together.', 'The thumbs lean in like the sides of an A'],
    shared.B,
    ['C', one(POSES.C), 'Curve your hand into the shape of a C.', 'It looks like the letter'],
    shared.D,
    ['E', T.indexTips, 'Hold up your left index finger and touch its tip with the tip of your right index finger.', 'Tip to tip'],
    shared.F, shared.G,
    ['H', T.sweep, 'Lay your flat right hand on your left palm and sweep it across.', 'One long stroke of the hand'],
    ['I', one(POSES['1']), 'Point your index finger to your cheek, just below the eye.', 'I sounds like eye', 'At your cheek'],
    ['J', T.traceJ, 'Hold out your left index finger and thumb. With your right index finger, trace along the finger and up the thumb.', 'You draw the hook on your own hand'],
    shared.K,
    ['L', one(POSES.L), 'Point your index finger up and your thumb out to make a right angle.', 'It looks like the letter'],
    ['M', T.threeOnPalm, 'Lay three fingers of your right hand on your left palm.', 'M has three legs, so three fingers'],
    ['N', T.twoOnPalm, 'Lay two fingers of your right hand on your left palm.', 'N has two legs, so two fingers'],
    ['O', one(POSES.O), 'Bring all your fingertips round to meet your thumb.', 'It looks like the letter'],
    shared.P, shared.Q, shared.R, shared.S,
    ['T', T.bar, 'Hold your left index finger up and lay your right index finger flat across the top.', 'It looks like the letter'],
    ['U', one(facing('ewe')), 'Hold your thumb and index finger up side by side, with a gap between them.', 'The two sides of a U'],
    ['V', one(POSES.V), 'Raise your index and middle fingers and spread them apart.', 'It looks like the letter'],
    shared.W, shared.X,
    ['Y', T.fork, 'Spread your left thumb and index finger. Lay your right index finger in the gap between them.', 'A fork with a stem'],
    shared.Z,
  ]),
  ...make('isl', 'numbers', [
    ['0', one(POSES.O), 'Bring all your fingertips round to meet your thumb.', 'It looks like a zero'],
    ['1', one(POSES['1']), 'Raise your index finger.', 'One finger'],
    ['2', one(POSES.V), 'Raise your index and middle fingers, spread apart.', 'Two fingers'],
    ['3', one(POSES.W), 'Raise your index, middle and ring fingers.', 'Three fingers'],
    ['4', one(POSES['4']), 'Raise four fingers and fold your thumb in.', 'Four fingers'],
    ['5', one(POSES['5']), 'Open your whole hand.', 'All five'],
    ['6', one(POSES.I), 'Make a fist and raise only your little finger.', 'The smallest finger starts the second five'],
    ['7', one(POSES.X), 'Make a fist and bend your index finger into a hook.', 'A bent 7'],
    ['8', one(POSES['3']), 'Raise your thumb, index and middle fingers.', '5 minus two fingers'],
    ['9', one(facing('nine')), 'Open your hand and fold only the little finger.', '5 minus one finger'],
  ]),
];
