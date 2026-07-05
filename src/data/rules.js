export const normalizationRules = [
  {
    id: 'N-ABBR-01',
    name: 'Informal shortcut / shortened word',
    action: 'FIX',
    condition: 'The full form is clear and the shortcut mainly saves typing.',
    exception: 'It is a recognized acronym/initialism, proper-name abbreviation, or reaction marker.'
  },
  {
    id: 'N-ABBR-02',
    name: 'Acronym / initialism / reaction abbreviation',
    action: 'KEEP',
    condition: 'Only if your team has a formal expansion rule and expansion does not change tone.',
    exception: 'It is a known organization, place, disease, academic/program acronym, or reaction marker.'
  },
  {
    id: 'N-ORTHO-01',
    name: 'Misspelling / typographical error',
    action: 'FIX',
    condition: 'The intended word is obvious from context.',
    exception: 'The intended word is unclear or multiple standard words are possible.'
  },
  {
    id: 'N-ORTHO-02',
    name: 'Omitted letter / informal spelling',
    action: 'FIX',
    condition: 'Missing letter is clear and the result has an accepted base form.',
    exception: 'The omission is part of slang/identity or the target word is uncertain.'
  },
  {
    id: 'N-ORTHO-03',
    name: 'Number or symbol used inside a word',
    action: 'FIX',
    condition: 'The number/symbol replaces a sound or repeated unit with clear canonical output.',
    exception: 'It is a username, hashtag, code, or brand/proper name.'
  },
  {
    id: 'N-ELONG-01',
    name: 'Repeated letters inside a word',
    action: 'FIX',
    condition: 'Repetition only lengthens an otherwise clear word.',
    exception: 'Repetition is part of a proper name, username, or the base form is unclear.'
  },
  {
    id: 'N-CAPS-01',
    name: 'Random or inconsistent casing',
    action: 'STANDARDIZE',
    condition: 'Casing is accidental, mixed, or hurts readability.',
    exception: 'It is a valid acronym/initialism or intentionally emphatic all-caps.'
  },
  {
    id: 'N-CAPS-02',
    name: 'Sentence starts with a protected item or non-alphabetic marker',
    action: 'KEEP',
    condition: 'If there is a separate casing error after the protected item.',
    exception: 'Starting item is a valid acronym/initialism, username, hashtag, URL, emoji, emoticon, code-like text, or stylized proper name.'
  },
  {
    id: 'N-CAPS-03',
    name: 'All-caps emphasis',
    action: 'KEEP_REVIEW',
    condition: 'It clearly signals shouting, anger, excitement, or strong emotion.',
    exception: 'Set a team policy. If sentiment preservation is important, preserve obvious emphasis.'
  },
  {
    id: 'N-PUNC-01',
    name: 'Structural punctuation noise inside a sentence',
    action: 'FIX',
    condition: 'Punctuation breaks readability, creates false pauses, or appears accidentally repeated.',
    exception: 'It is terminal expressive punctuation carrying tone.'
  },
  {
    id: 'N-PUNC-02',
    name: 'Expressive terminal punctuation',
    action: 'KEEP',
    condition: 'Only normalize if punctuation is clearly accidental and not expressive.',
    exception: 'It expresses shock, anger, sarcasm, excitement, doubt, or emotional intensity.'
  },
  {
    id: 'N-PUNC-03',
    name: 'Missing terminal punctuation',
    action: 'KEEP',
    condition: 'Do not normalize by adding punctuation',
    exception: 'The sentence has no final ., ?, or !'
  },
  {
    id: 'N-CS-01',
    name: 'Natural Taglish / code-switching',
    action: 'KEEP',
    condition: 'Only fix other noise around the Tagalog or English words.',
    exception: 'Tagalog-English mix is meaningful and natural.'
  },
  {
    id: 'N-MORPH-01',
    name: 'Taglish morphology: Filipino affix + English root',
    action: 'STANDARDIZE',
    condition: 'Affix-root boundary is unclear, missing, or inconsistently hyphenated.',
    exception: 'The English root and Filipino affix are meaningful and natural.'
  },
  {
    id: 'N-SLANG-01',
    name: 'Slang, netspeak, gay lingo, jejemon, or local social expression',
    action: 'KEEP',
    condition: 'Only fix spelling noise around the slang if the slang itself is intended.',
    exception: 'It carries identity, humor, tone, or community meaning.'
  },
  {
    id: 'N-EMOJI-01',
    name: 'Emoji / emoticon / reaction symbol',
    action: 'KEEP',
    condition: 'Never convert emoji to words in the normalized output unless the task explicitly requires it.',
    exception: 'Emoji conveys emotion, sentiment, tone, or pragmatic meaning.'
  },
  {
    id: 'N-REVIEW-01',
    name: 'Ambiguous meaning or multiple possible outputs',
    action: 'REVIEW',
    condition: 'Not applicable.',
    exception: 'Always preserve original uncertainty and flag for adjudication.'
  }
];

export const labelDictionary = [
  {
    id: 'ABBR',
    name: 'Abbreviations and Shortenings',
    definition: 'Condensed forms used to reduce typing effort or represent words with letters/numbers.'
  },
  {
    id: 'ELONG',
    name: 'Character Elongation / Letter Repetition',
    definition: 'Repeated letters inside a word for emphasis, intensity, informality, or emotion.'
  },
  {
    id: 'CAPS',
    name: 'Irregular Capitalizations / Casing Variation',
    definition: 'Non-standard casing such as mixed case, all caps, or lowercase sentence start depending on policy.'
  },
  {
    id: 'PUNC',
    name: 'Irregular Punctuations / Punctuation Variation',
    definition: 'Missing, excessive, misplaced, or expressive punctuation.'
  },
  {
    id: 'ORTHO',
    name: 'Orthographic Variation / Spelling Variation',
    definition: 'Non-standard spelling, typo, omitted letters, phonetic spelling, or number/symbol spelling.'
  },
  {
    id: 'EMOJI',
    name: 'Emoji / Emoticon Marker',
    definition: 'Non-letter visual or text symbol used to convey emotion, reaction, tone, or stance.'
  },
  {
    id: 'CS',
    name: 'Code-switching / Language Mixing',
    definition: 'Natural mixing of Tagalog and English words or phrases in one sentence.'
  },
  {
    id: 'MORPH',
    name: 'Taglish Morphology / Affixed English Root',
    definition: 'Filipino affixation or morphology attached to an English root/stem.'
  },
  {
    id: 'SLANG',
    name: 'Slang and Netspeak / Social Lexicon',
    definition: 'Informal social words and expressions that carry identity, humor, stance, or online community meaning.'
  }
];
