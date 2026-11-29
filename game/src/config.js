// Shared constants for the physics sandbox: world size, materials, tools, challenges.
// One file, one job: every number the other modules agree on lives here.
export const WORLD = {
  width: 1280,
  height: 800,
  groundTop: 760,
  wall: 40,
  gravity: 900, // px / s^2 at gravity scale 1
  step: 1 / 120, // fixed physics step
  maxBodies: 260,
  maxSand: 1600,
};

// Materials: density (relative), restitution (bounciness), friction, palette.
export const MATERIALS = {
  wood:   { density: 1.0, restitution: 0.20, friction: 0.55, fill: '#c68b59', edge: '#8a5a2e' },
  metal:  { density: 4.0, restitution: 0.10, friction: 0.40, fill: '#5b6470', edge: '#333a44' },
  rubber: { density: 0.8, restitution: 0.85, friction: 0.85, fill: '#23272e', edge: '#0e1013' },
  ice:    { density: 0.9, restitution: 0.30, friction: 0.02, fill: '#a8d8f0', edge: '#5b9ec4' },
  glass:  { density: 1.0, restitution: 0.50, friction: 0.30, fill: '#e25563', edge: '#8f2f3a' },
  balloon:{ density: 0.05, restitution: 0.40, friction: 0.20, fill: '#ff6b81', edge: '#c93a52' },
  sand:   { density: 1.2, restitution: 0.15, friction: 0.60, fill: '#e0b96f', edge: '#b08d4a' },
};

export const BALL_COLORS = ['#e25563', '#4f9de0', '#58b368', '#f2b234', '#9b7ede', '#ef8354'];

// Spawn tools, in toolbar order. `kind` is what the spawner builds.
export const TOOLS = [
  { id: 'grab',    label: 'Grab',      hint: 'Drag any body, fling it to throw' },
  { id: 'ball',    label: 'Ball',      hint: 'Click to drop a bouncy glass ball' },
  { id: 'crate',   label: 'Crate',     hint: 'Click to drop a wooden crate' },
  { id: 'plank',   label: 'Plank',     hint: 'Click to drop a wooden plank' },
  { id: 'tire',    label: 'Tire',      hint: 'Click to drop a super-bouncy tire' },
  { id: 'iron',    label: 'Iron Ball', hint: 'Click to drop a heavy iron ball' },
  { id: 'ice',     label: 'Ice Cube',  hint: 'Click to drop a slippery ice cube' },
  { id: 'sand',    label: 'Sand',      hint: 'Hold and drag to pour sand' },
  { id: 'balloon', label: 'Balloon',   hint: 'Click to release a floating balloon' },
  { id: 'erase',   label: 'Eraser',    hint: 'Click a body to remove it' },
];

export const CHALLENGES = {
  none:   { label: 'Free Play', hint: 'No challenge — just play with physics.' },
  tower:  { label: 'Tower',     hint: 'Stack a tower taller than the gold line. Hold still to win!' },
  castle: { label: 'Castle',    hint: 'Knock the castle down — fling the iron ball or drop things on it.' },
  sort:   { label: 'Sort',      hint: 'Roll each coloured ball into the matching bin.' },
};

export const PRESETS = {
  tower:  { label: 'Tower',    hint: 'A tall crate tower, ready to wobble' },
  castle: { label: 'Castle',   hint: 'A block castle with an iron ball' },
  pool:   { label: 'Ball Pit', hint: 'A pit full of colourful balls' },
};

export const TOWER_WIN_HEIGHT = 420; // px above the ground
export const CASTLE_WIN_FRACTION = 0.75; // fraction of castle blocks displaced
export const SORT_BALLS = 6;
