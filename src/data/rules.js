export const normalizationRules = [
  {
    id: 'N-ABBR-01',
    name: 'Informal shortcut / shortened word',
    action: 'FIX',
    condition: 'The full form is clear and the shortcut mainly saves typing.',
    exception: 'It is a recognized acronym/initialism, proper-name abbreviation, or reaction marker.',
    exampleBefore: 'pls help me\nbkt siya',
    exampleAfter: 'please help me\nbakit siya'
  },
  {
    id: 'N-ABBR-02',
    name: 'Acronym / initialism / reaction abbreviation',
    action: 'KEEP',
    condition: 'Only if your team has a formal expansion rule and expansion does not change tone.',
    exception: 'It is a known organization, place, disease, academic/program acronym, or reaction marker.',
    exampleBefore: 'OMG ang lala\nPUP student ako',
    exampleAfter: 'OMG ang lala\nPUP student ako'
  },
  {
    id: 'N-ORTHO-01',
    name: 'Misspelling / typographical error',
    action: 'FIX',
    condition: 'The intended word is obvious from context.',
    exception: 'The intended word is unclear or multiple standard words are possible.',
    exampleBefore: 'bahat namin\naple',
    exampleAfter: 'bahay namin\napple'
  },
  {
    id: 'N-ORTHO-02',
    name: 'Omitted letter / informal spelling',
    action: 'FIX',
    condition: 'Missing letter is clear and the result has an accepted base form.',
    exception: 'The omission is part of slang/identity or the target word is uncertain.',
    exampleBefore: 'kaw ba yan\nkumua siya',
    exampleAfter: 'ikaw ba yan\nkumuha siya'
  },
  {
    id: 'N-ORTHO-03',
    name: 'Number or symbol used inside a word',
    action: 'FIX',
    condition: 'The number/symbol replaces a sound or repeated unit with clear canonical output.',
    exception: 'It is a username, hashtag, code, or brand/proper name.',
    exampleBefore: 'd2 ako\ngus2 ko\nku2ha',
    exampleAfter: 'dito ako\ngusto ko\nkukuha'
  },
  {
    id: 'N-ELONG-01',
    name: 'Repeated letters inside a word',
    action: 'FIX',
    condition: 'Repetition only lengthens an otherwise clear word.',
    exception: 'Repetition is part of a proper name, username, or the base form is unclear.',
    exampleBefore: 'grabeeee naman\ncuteee',
    exampleAfter: 'grabe naman\ncute'
  },
  {
    id: 'N-CAPS-01',
    name: 'Random or inconsistent casing',
    action: 'STANDARDIZE',
    condition: 'Casing is accidental, mixed, or hurts readability.',
    exception: 'It is a valid acronym/initialism or intentionally emphatic all-caps.',
    exampleBefore: 'aNG Ganda niya',
    exampleAfter: 'Ang ganda niya'
  },
  {
    id: 'N-CAPS-02',
    name: 'Sentence starts with a protected item or non-alphabetic marker',
    action: 'KEEP',
    condition: 'If there is a separate casing error after the protected item.',
    exception: 'Starting item is a valid acronym/initialism, username, hashtag, URL, emoji, emoticon, code-like text, or stylized proper name.',
    exampleBefore: `😭 sakit naman\n@ANON kaw ba yan\niPhone gamit ko\nOMG ang lala`,
    exampleAfter: `😭 sakit naman\n@ANON ikaw ba yan\niPhone gamit ko\nOMG ang lala`
  },
  {
    id: 'N-CAPS-03',
    name: 'All-caps emphasis',
    action: 'KEEP_REVIEW',
    condition: 'It clearly signals shouting, anger, excitement, or strong emotion.',
    exception: 'Set a team policy. If sentiment preservation is important, preserve obvious emphasis.',
    exampleBefore: 'AYOKO NA',
    exampleAfter: 'AYOKO NA'
  },
  {
    id: 'N-PUNC-01',
    name: 'Structural punctuation noise inside a sentence',
    action: 'FIX',
    condition: 'Punctuation breaks readability, creates false pauses, or appears accidentally repeated.',
    exception: 'It is terminal expressive punctuation carrying tone.',
    exampleBefore: 'hindi,,,, bagay kayo',
    exampleAfter: 'hindi, bagay kayo'
  },
  {
    id: 'N-PUNC-02',
    name: 'Expressive terminal punctuation',
    action: 'KEEP',
    condition: 'Only normalize if punctuation is clearly accidental and not expressive.',
    exception: 'It expresses shock, anger, sarcasm, excitement, doubt, or emotional intensity.',
    exampleBefore: 'ayoko na!!!\nbakit???',
    exampleAfter: 'ayoko na!!!\nbakit???'
  },
  {
    id: 'N-PUNC-03',
    name: 'Missing terminal punctuation',
    action: 'KEEP',
    condition: 'Do not normalize by adding punctuation',
    exception: 'The sentence has no final ., ?, or !',
    exampleBefore: 'di ko alam bakit ganun',
    exampleAfter: 'hindi ko alam bakit ganoon'
  },
  {
    id: 'N-CS-01',
    name: 'Natural Taglish / code-switching',
    action: 'KEEP',
    condition: 'Only fix other noise around the Tagalog or English words.',
    exception: 'Tagalog-English mix is meaningful and natural.',
    exampleBefore: 'di ko gets yan',
    exampleAfter: 'hindi ko gets yan'
  },
  {
    id: 'N-MORPH-01',
    name: 'Taglish morphology: Filipino affix + English root',
    action: 'STANDARDIZE',
    condition: 'Affix-root boundary is unclear, missing, or inconsistently hyphenated.',
    exception: 'The English root and Filipino affix are meaningful and natural.',
    exampleBefore: 'nagconnect ako\nmag review tayo',
    exampleAfter: 'nag-connect ako\nmag-review tayo'
  },
  {
    id: 'N-SLANG-01',
    name: 'Slang, netspeak, gay lingo, jejemon, or local social expression',
    action: 'KEEP',
    condition: 'Only fix spelling noise around the slang if the slang itself is intended.',
    exception: 'It carries identity, humor, tone, or community meaning.',
    exampleBefore: 'lodi ang galing\ncharot lang',
    exampleAfter: 'lodi ang galing\ncharot lang'
  },
  {
    id: 'N-EMOJI-01',
    name: 'Emoji / emoticon / reaction symbol',
    action: 'KEEP',
    condition: 'Never convert emoji to words in the normalized output unless the task explicitly requires it.',
    exception: 'Emoji conveys emotion, sentiment, tone, or pragmatic meaning.',
    exampleBefore: 'sakit 😭\nhaha 😂',
    exampleAfter: 'sakit 😭\nhaha 😂'
  },
  {
    id: 'N-REVIEW-01',
    name: 'Ambiguous meaning or multiple possible outputs',
    action: 'REVIEW',
    condition: 'Not applicable.',
    exception: 'Always preserve original uncertainty and flag for adjudication.',
    exampleBefore: 'bhay ko siya',
    exampleAfter: 'NEEDS_REVIEW'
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
