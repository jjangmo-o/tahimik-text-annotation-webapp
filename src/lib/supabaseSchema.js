export const SUPABASE_SCHEMA = {
  users: 'users',
  sentences: 'sentences',
  assignments: 'assignments',
  normalizations: 'normalizations',
  labelings: 'labelings',
  events: 'events',
};

export const LABEL_COLUMNS = [
  'ABBR',
  'ORTHO',
  'ELONG',
  'CS',
  'EMOJI',
  'SLANG',
  'MORPH',
  'PUNC',
  'CAPS',
  'LAUGH_MARKER',
  'REACTION_MARKER',
  'HASHTAG',
  'MENTION',
  'URL',
];

export function toAlphaInput(labels) {
  return LABEL_COLUMNS.map((column) => labels?.[column] ?? 0);
}
