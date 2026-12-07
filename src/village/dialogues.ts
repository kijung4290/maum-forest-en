import {
  CaseRecord,
  EcoCategory,
  EcoRelationType,
  EmotionalLink,
  EmotionalRelationType,
  Person,
} from '../types/case';

export const EMOTIONAL_DIALOGUES: Record<EmotionalRelationType, string[]> = {
  'very-close': [
    'Having you by my side means everything ♥',
    'You are the first person I think of ♥',
    'Let’s go for a walk together today!',
    'Tell me anytime if anything feels heavy!',
    'I feel so safe whenever we are together 😊',
  ],
  close: [
    'Hey! How are you feeling today? ♪',
    'Want to share a warm cup of tea?',
    'You always give me so much strength!',
    'So glad to see you doing well!',
    'I’m always here if you need a hand 🌿',
  ],
  normal: [
    'Hope everything has been going smoothly!',
    'Make sure you are eating well!',
    'Good to run into you and say hello!',
    'Let’s catch up over a call this weekend 🌿',
  ],
  conflict: [
    'Oh, not this argument again...! ⚡',
    'We just keep talking past each other...',
    'I need some space right now... 💧',
    'This tension is exhausting... ⚡',
    'I wish you would keep your promises...',
  ],
  distant: [
    'I wonder how you have been lately...',
    'I mean to call, yet I keep hesitating...',
    'Quietly hoping you are doing okay...',
    'It feels a bit awkward after so long...',
  ],
  cutoff: [
    '(Turns away, avoiding eye contact)...',
    'It is still too hard to face each other...',
    'I am not ready to talk yet...',
  ],
};

export const ECO_VISIT_DIALOGUES: Record<EcoCategory, { positive: string[]; stressful: string[] }> = {
  welfare: {
    positive: [
      'Talking at the welfare center helped a lot 🌿',
      'Received steady support and care today!',
      'The center program always makes me smile ♪',
    ],
    stressful: ['The counseling session felt heavy... 💧', 'All the paperwork feels overwhelming...'],
  },
  medical: {
    positive: ['Glad I came in for my checkup 🏥', 'Feeling much lighter after treatment!'],
    stressful: ['Medical bills keep worrying me... 💧', 'Long treatments are wearing me down...'],
  },
  school: {
    positive: ['Had a great time with friends at school! 🏫', 'My teacher praised my work today ✨'],
    stressful: ['School has been feeling tough lately... 💧', 'Homework and friends feel hard right now...'],
  },
  work: {
    positive: ['Today’s shift felt rewarding! 💼', 'Working hard to support the family ✨'],
    stressful: ['Work is exhausting my energy... ⚡', 'Job stress has been piling up...'],
  },
  neighbor: {
    positive: ['Our neighbor checked in so warmly 🏡', 'So thankful for a kind friend next door ♥'],
    stressful: ['A small friction with a neighbor worries me... 💧'],
  },
  religion: {
    positive: ['My mind feels calm and peaceful here 🕊️', 'Spending time with kind folks lifts me up!'],
    stressful: ['Joining the group still feels a bit awkward...'],
  },
  economy: {
    positive: ['Got helpful guidance on family benefits 🏦', 'Living costs feel a bit more manageable!'],
    stressful: ['Financial worries are hard to shake... 💧'],
  },
  legal: {
    positive: ['Got safe, clear advice today ⚖️', 'Legal guidance gave us a path forward!'],
    stressful: ['Debt and living costs feel so heavy... ⚡', 'Not sure how to resolve this pressure... 💧'],
  },
  custom: {
    positive: ['Heading home with helpful support ✨'],
    stressful: ['This takes a lot of energy out of me... 💧'],
  },
};

export const MEMORIAL_DIALOGUES = [
  'Watching over our family from the stars ✨',
  'Wishing everyone good health and peace... 🌙',
  'Walking beside you in your hearts always ✨',
  'Take gentle care of one another 🌙',
];

export function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function firstName(name: string): string {
  const clean = name.trim();
  const parts = clean.split(/\s+/);
  return parts[0] || clean;
}

function isGrandparentRole(role: string): boolean {
  return /grandma|grandmother|grandpa|grandfather|nana|gramps/i.test(role);
}

function isParentRole(role: string): boolean {
  return /^(mom|mother|dad|father|parent)\b/i.test(role.trim()) || /\b(mother|father)\b/i.test(role);
}

function isSiblingRole(role: string): boolean {
  return /brother|sister|sibling|twin/i.test(role);
}

function isChildAge(p: Person): boolean {
  return p.age !== undefined && p.age <= 18;
}

function isSeniorAge(p: Person): boolean {
  return p.age !== undefined && p.age >= 65;
}

function roleCallFor(speaker: Person, target: Person): string {
  const tr = target.role;
  if (/grandma|grandmother/i.test(tr)) {
    if (isChildAge(speaker)) return 'Grandma';
    if (isParentRole(speaker.role)) return 'Mom';
    return firstName(target.name);
  }
  if (/grandpa|grandfather/i.test(tr)) {
    return isChildAge(speaker) ? 'Grandpa' : 'Dad';
  }
  if (/^(mom|mother)/i.test(tr)) {
    return isChildAge(speaker) ? 'Mom' : firstName(target.name);
  }
  if (/^(dad|father)/i.test(tr)) {
    return isChildAge(speaker) ? 'Dad' : firstName(target.name);
  }
  if (isSiblingRole(tr) || isChildAge(target)) return firstName(target.name);
  if (/son|daughter/i.test(tr)) return firstName(target.name);
  if (isSeniorAge(target) && !isSeniorAge(speaker)) {
    return target.gender === 'male' ? 'Dad' : 'Mom';
  }
  return firstName(target.name);
}

export interface PairDialogueExchange {
  speakerLine: string;
  listenerLine: string;
}

/**
 * Generates an intuitive two-way conversation tailored to BOTH people's family roles,
 * ages, relationship type, and the specific clinical label on their link!
 */
export function getPairDialogue(
  speaker: Person,
  listener: Person,
  link: EmotionalLink
): PairDialogueExchange {
  const sCall = roleCallFor(speaker, listener);
  const lCall = roleCallFor(listener, speaker);
  const lbl = (link.label || '').trim();
  const rel = link.type;

  // 1. Very-close / Close tailored exchanges
  if (rel === 'very-close' || rel === 'close') {
    // Grandparent <-> Child
    if (
      (isGrandparentRole(speaker.role) && isChildAge(listener)) ||
      (isChildAge(speaker) && isGrandparentRole(listener.role))
    ) {
      const gmaIsSpeaker = isGrandparentRole(speaker.role);
      const childName = gmaIsSpeaker ? firstName(listener.name) : firstName(speaker.name);
      const pairs: Array<[string, string]> = [
        [`${childName}, did you eat well today? ♥`, `Grandma, please rest your knees ♥`],
        [`Seeing you smile gives me strength, ${childName} 😊`, `I feel safest right here with you!`],
        [`How was school today, ${childName}?`, `Grandma! Look at the picture I drew ♪`],
        [`I’ll stay strong to look after you, ${childName} ♥`, `I’ll grow up fast and help you too!`],
      ];
      const [gLine, cLine] = pickRandom(pairs);
      return gmaIsSpeaker
        ? { speakerLine: gLine, listenerLine: cLine }
        : { speakerLine: cLine, listenerLine: gLine };
    }

    // Siblings
    if (isSiblingRole(speaker.role) || isSiblingRole(listener.role)) {
      const pairs: Array<[string, string]> = [
        [`${sCall}, let’s play after homework! ♪`, `Yes! Hanging out with ${lCall} is the best ♥`],
        [`${sCall}, want to share some snacks?`, `Thanks ${lCall}! Best team ever 😊`],
        [`${sCall}, tell me if anything bugs you`, `Having ${lCall} around makes me brave ♪`],
      ];
      const [a, b] = pickRandom(pairs);
      return { speakerLine: a, listenerLine: b };
    }

    // Grandparent <-> Mother/Father (Co-caregiving)
    if (
      (isGrandparentRole(speaker.role) && isParentRole(listener.role)) ||
      (isParentRole(speaker.role) && isGrandparentRole(listener.role))
    ) {
      const parentIsSpeaker = isParentRole(speaker.role);
      const pairs: Array<[string, string]> = [
        [`Mom, thank you for caring for the kids`, `You work so hard—take care of yourself ♥`],
        [`I’ll visit this weekend to see everyone 🌿`, `Wonderful, I’ll cook a warm dinner 😊`],
        [`I sent money for groceries this month`, `Thank you, dear—don’t push too hard ♥`],
      ];
      const [pLine, gLine] = pickRandom(pairs);
      return parentIsSpeaker
        ? { speakerLine: pLine, listenerLine: gLine }
        : { speakerLine: gLine, listenerLine: pLine };
    }

    // Elderly parent <-> Adult child
    if (
      (isSeniorAge(speaker) && !isChildAge(listener)) ||
      (isSeniorAge(listener) && !isChildAge(speaker))
    ) {
      const seniorIsSpeaker = isSeniorAge(speaker);
      const childCall = seniorIsSpeaker ? roleCallFor(speaker, listener) : roleCallFor(listener, speaker);
      const seniorCall = seniorIsSpeaker ? roleCallFor(listener, speaker) : roleCallFor(speaker, listener);
      const pairs: Array<[string, string]> = [
        [`Thanks for calling even when busy, ${childCall} ♥`, `${seniorCall}, please keep up with meals and meds!`],
        [`Hearing your voice brightens the house 😊`, `I’ll call again this weekend, ${seniorCall} ♪`],
        [`The care aide checks on me well, don’t worry`, `So glad, ${seniorCall}—tell me if anything hurts ♥`],
      ];
      const [sLine, cLine] = pickRandom(pairs);
      return seniorIsSpeaker
        ? { speakerLine: sLine, listenerLine: cLine }
        : { speakerLine: cLine, listenerLine: sLine };
    }

    // Generic close with explicit relationship label
    const labelSuffix = lbl ? ` (${lbl})` : '';
    const genericClose: PairDialogueExchange[] = [
      {
        speakerLine: `${sCall}, so grateful you’re always here ♥${labelSuffix}`,
        listenerLine: `You give me strength too, ${lCall} 😊`,
      },
      {
        speakerLine: `How’s your day, ${sCall}? Tea together? ♪`,
        listenerLine: `Yes! Talking with ${lCall} calms my mind ♥`,
      },
      {
        speakerLine: `${sCall}, don’t carry heavy days alone!`,
        listenerLine: `Thanks ${lCall}, I feel braver already 🌿`,
      },
    ];
    return pickRandom(genericClose);
  }

  // 2. Conflict / Tension tailored exchanges
  if (rel === 'conflict') {
    const labelMention = lbl ? `about ${lbl.toLowerCase()} ` : '';
    const conflictPairs: PairDialogueExchange[] = [
      {
        speakerLine: `${sCall}, same fight ${labelMention}again...! ⚡`,
        listenerLine: `Because you still haven’t kept your word, ${lCall}... ⚡`,
      },
      {
        speakerLine: `We just keep talking past each other... 💧`,
        listenerLine: `Nothing eases until ${lbl || 'this'} is solved... ⚡`,
      },
      {
        speakerLine: `Let’s talk seriously for the kids’ sake! ⚡`,
        listenerLine: `Tempers are too high right now... 💧`,
      },
      {
        speakerLine: `${sCall}, please take responsibility this time ⚡`,
        listenerLine: `I told you I have my own situation too...! ⚡`,
      },
    ];
    return pickRandom(conflictPairs);
  }

  // 3. Cutoff tailored exchanges
  if (rel === 'cutoff') {
    const cutoffPairs: PairDialogueExchange[] = [
      {
        speakerLine: `(Avoids ${listener.role}) Too hard to meet right now...`,
        listenerLine: `(Looks away · ${lbl || 'Cutoff'})...`,
      },
      {
        speakerLine: `Old hurts still make it hard to reach out...`,
        listenerLine: `Keeping our distance feels safer for now...`,
      },
      {
        speakerLine: `${lbl ? `[${lbl}] ` : ''}Not ready to talk yet...`,
        listenerLine: `(Quietly turns the other way)...`,
      },
    ];
    return pickRandom(cutoffPairs);
  }

  // 4. Distant tailored exchanges
  if (rel === 'distant') {
    const distantPairs: PairDialogueExchange[] = [
      {
        speakerLine: `Hi ${sCall}, it’s been a while... (${lbl || 'Distant'})`,
        listenerLine: `Yeah... feels a bit awkward after so long...`,
      },
      {
        speakerLine: `I wanted to call, yet kept hesitating...`,
        listenerLine: `I worried you’d be busy, ${lCall}...`,
      },
      {
        speakerLine: `Hoping you’re doing well from afar, ${sCall}...`,
        listenerLine: `Let’s check in once in a while...`,
      },
    ];
    return pickRandom(distantPairs);
  }

  // 5. Normal tailored exchanges
  const normalPairs: PairDialogueExchange[] = [
    {
      speakerLine: `How are you, ${sCall}? ${lbl ? `Keeping up our ${lbl.toLowerCase()} 🌿` : 'Take care!'}`,
      listenerLine: `Doing fine, ${lCall}! Don’t overwork yourself 😊`,
    },
    {
      speakerLine: `Let’s catch up over a call this weekend, ${sCall} ♪`,
      listenerLine: `Sounds great, ${lCall}—looking forward to it 🌿`,
    },
    {
      speakerLine: `Everything going smoothly, ${sCall}?`,
      listenerLine: `Yes, take good care too, ${lCall}!`,
    },
  ];
  return pickRandom(normalPairs);
}

/**
 * Generates a personal greeting when clicking a character or gathering them,
 * using their custom dialogues first or a smart relationship-aware summary line.
 */
export function getPersonalGreeting(person: Person, caseData: CaseRecord): string {
  if (person.isDeceased) {
    if (person.customDialogues && person.customDialogues.length > 0) {
      return pickRandom(person.customDialogues);
    }
    return pickRandom(MEMORIAL_DIALOGUES);
  }

  const pool: string[] = [];
  if (person.customDialogues && person.customDialogues.length > 0) {
    pool.push(...person.customDialogues.filter((d) => d.trim().length > 0));
  }

  // Also synthesize intuitive lines from their actual emotional links
  const myLinks = caseData.emotionalLinks.filter(
    (l) => l.sourceId === person.id || l.targetId === person.id
  );
  for (const link of myLinks) {
    const otherId = link.sourceId === person.id ? link.targetId : link.sourceId;
    const other = caseData.people.find((p) => p.id === otherId);
    if (!other) continue;
    const call = roleCallFor(person, other);
    if (link.type === 'very-close' || link.type === 'close') {
      pool.push(`Feeling supported with ${call} (${link.label || 'Close'}) ♥`);
    } else if (link.type === 'conflict') {
      pool.push(`Tense with ${firstName(other.name)} over ${link.label || 'conflict'}... ⚡`);
    } else if (link.type === 'distant') {
      pool.push(`Wish I heard from ${firstName(other.name)} more often...`);
    } else if (link.type === 'cutoff') {
      pool.push(`No contact with ${firstName(other.name)} right now...`);
    }
  }

  if (pool.length === 0) {
    pool.push(`Hi! I’m ${person.name} (${person.role}) 😊`);
  }

  return pickRandom(pool);
}

/**
 * Returns a contextual line when visiting an EcoSystem building (uses actual institution name!)
 */
export function getEcoVisitLine(
  category: EcoCategory,
  relType: EcoRelationType,
  systemName?: string
): string {
  const bank = ECO_VISIT_DIALOGUES[category] || ECO_VISIT_DIALOGUES.custom;
  if (systemName) {
    if (relType === 'stressful' || relType === 'cutoff') {
      return pickRandom([
        `${systemName} is weighing heavily on me... 💧`,
        ...bank.stressful,
      ]);
    }
    return pickRandom([
      `Got helpful support from ${systemName}! 🌿`,
      `Feeling stronger thanks to ${systemName} ♪`,
      ...bank.positive,
    ]);
  }
  if (relType === 'stressful' || relType === 'cutoff') {
    return pickRandom(bank.stressful);
  }
  return pickRandom(bank.positive);
}
