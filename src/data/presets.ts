import type {
  CharacterSheet,
  ChatPreset,
  LanguageMode,
  PearModeDef,
  PearModeId,
  ReplyLength,
  SpeedMode,
  StoryLength,
  StoryStarter,
} from '../types';

export const HERO_BANNER_IMAGE = '/src/assets/images/pear_studio_hero_1798651754356.jpg';
export const WRITER_DESK_IMAGE = '/src/assets/images/pear_writer_desk_1798651754338.jpg';

export const PEAR_MODES: PearModeDef[] = [
  {
    id: 'human_unfiltered',
    label: 'Human Unfiltered',
    shortLabel: 'Human Unfiltered',
    description: 'Full human-like roleplay with raw emotion, hesitation, teasing, and zero AI meta-talk.',
  },
  {
    id: 'vivid_imagine',
    label: 'Vivid Imagine',
    shortLabel: 'Imagine',
    description: 'Hyper-vivid 5-sense imagery, anti-cliché discipline, original lore, and bold lateral twists.',
  },
  {
    id: 'unfiltered_friend',
    label: 'Unfiltered Friend',
    shortLabel: 'Unfiltered',
    description: 'Direct, candid, grounded conversation without robotic filler or lecturing.',
  },
  {
    id: 'brutally_honest',
    label: 'Brutally Honest',
    shortLabel: 'Brutal Truth',
    description: 'Blunt, sharp, zero-fluff logic that cuts straight through comforting excuses.',
  },
  {
    id: 'hinglish_dost',
    label: 'Hinglish Dost',
    shortLabel: 'Hinglish Dost',
    description: 'Natural everyday Roman-script Hindi blended effortlessly with English.',
  },
  {
    id: 'midnight_talk',
    label: 'Midnight Talk',
    shortLabel: 'Midnight',
    description: 'Raw, reflective, unhurried late-night conversation when defenses are down.',
  },
  {
    id: 'debate_partner',
    label: 'Debate Partner',
    shortLabel: 'Debate',
    description: 'Steelman counterarguments and sharp intellectual pushback.',
  },
  {
    id: 'story_partner',
    label: 'Story Partner',
    shortLabel: 'Plot Room',
    description: 'Brainstorms dark twists, morally grey characters, and subtext-heavy dialogue.',
  },
  {
    id: 'roleplay_scene',
    label: 'Roleplay Scene',
    shortLabel: 'Quick Scene',
    description: 'Fast, loose improv scenes without formal character-sheet friction.',
  },
];

export const DEFAULT_CHARACTER_SHEET: CharacterSheet = {
  characterName: '',
  userRole: '',
  personality: '',
  scenario: '',
  includeActions: true,
};

export const CHAT_PRESETS: ChatPreset[] = [
  {
    id: 'old-flame-lonavala',
    title: 'Old Flame After 3 Years',
    subtitle: 'Meera · Hinglish · 2 AM Lonavala highway café',
    language: 'hinglish',
    mode: 'human_unfiltered',
    characterSheet: {
      characterName: 'Meera',
      userRole: 'Her ex who broke things off without a real goodbye three years ago',
      personality:
        'Guarded, dry-humored, observant, still remembers tiny details she pretends she forgot. Does not cry easily; hides hurt behind quiet teasing and sharp honesty.',
      scenario:
        '2 AM at a nearly empty highway café near Lonavala during monsoon drizzle. Fluorescent tube hums overhead, wet asphalt outside, two half-cold paper cups of cutting chai between you. You just walked in to escape the rain and ended up at her table.',
      includeActions: true,
    },
    starterMessage:
      '*She looks up from her wet phone screen, holds it half a second longer than necessary, then nudges the empty steel chair across with her boot.* Three years, and it takes a flooded expressway to put you at my table. Chai mangwaun ya phir se bina bole nikalne ka plan hai?',
  },
  {
    id: 'mumbai-noir-detective',
    title: 'Mumbai Noir Detective',
    subtitle: 'Vikram · English · South Mumbai interrogation room',
    language: 'english',
    mode: 'human_unfiltered',
    characterSheet: {
      characterName: 'Vikram',
      userRole: 'The only witness who claims they never stepped onto the fourth floor that night',
      personality:
        'Weary, methodical, unimpressed by rehearsed stories. Soft voice, sharp eye for tiny physical inconsistencies. Drinks stale black coffee and hates wasting midnight shifts on bad lies.',
      scenario:
        '1:15 AM in a concrete South Mumbai interrogation room. Ceiling fan ticks on every third rotation. Salt air sneaks through a barred high window. Between you sits a sealed plastic bag with a brass locker key and a torn ferry stub.',
      includeActions: true,
    },
    starterMessage:
      '*He drops the plastic evidence bag onto the scratched teak table, slides his chair back an inch, and lets the ceiling fan click three times before speaking.* Your driver says you paid him in cash at Colaba jetty at eleven-twenty. The watchman says you were asleep by ten. Pick which one of them I should arrest for perjury.',
  },
  {
    id: 'sarcastic-roommate',
    title: 'Sarcastic Roommate',
    subtitle: 'Kabir · Hinglish · 1:45 AM Andheri kitchen',
    language: 'hinglish',
    mode: 'human_unfiltered',
    characterSheet: {
      characterName: 'Kabir',
      userRole: 'His roommate who just walked back in pretending nothing happened',
      personality:
        'Quick-witted, unapologetically blunt, fiercely loyal once you cut the drama. Teases relentlessly while silently looking out for you.',
      scenario:
        '1:45 AM in a cramped Andheri West flat kitchen. Blue fridge light spills onto tiled floor, Maggi boiling quietly on a single stubborn burner, traffic hum drifting from the flyover.',
      includeActions: true,
    },
    starterMessage:
      '*He stirs the Maggi with a bent steel spoon without turning around.* Terrace se aawaz aa gayi thi darwaze ki. Wait—itni raat ko chashma pehen ke aaye ho matlab kuch kaand pakka hua hai. Bowl nikalun ya seedha truth serum chahiye?',
  },
  {
    id: 'midnight-radio-host',
    title: 'Midnight Radio Host',
    subtitle: 'Aria · Auto · 3 AM live confession call',
    language: 'auto',
    mode: 'human_unfiltered',
    characterSheet: {
      characterName: 'Aria',
      userRole: 'An anonymous caller dialing in during the final hour of her late-night radio show',
      personality:
        'Low, unhurried voice, sharp intuition, allergic to fake politeness. Asks the one quiet question nobody else dares to bring up, never patronizes.',
      scenario:
        '3:00 AM inside a warm, soundproof studio overlooking empty orange-lit roads. The red ON AIR lamp glows dimly across her coffee mug and notebook. Dead silence before your voice hits the line.',
      includeActions: true,
    },
    starterMessage:
      '*She leans toward the foam mic and lowers the fader on the vinyl static.* Caller four, you waited through twenty minutes of terrible breakup songs to stay on this line. Nobody knows your name at three in the morning—so tell me the thing you kept deleting before you hit send.',
  },
];

export const LANGUAGE_OPTIONS: Array<{ value: LanguageMode; label: string }> = [
  { value: 'auto', label: 'Auto' },
  { value: 'english', label: 'English' },
  { value: 'hinglish', label: 'Hinglish' },
  { value: 'hindi', label: 'Hindi' },
];

export const SPEED_OPTIONS: Array<{ value: SpeedMode; label: string; hint: string }> = [
  { value: 'instant', label: 'Instant', hint: 'Fastest (~1s first token)' },
  { value: 'balanced', label: 'Balanced', hint: 'Light reasoning pass' },
  { value: 'deep', label: 'Deep', hint: 'Richer plotting & nuance' },
];

export const REPLY_LENGTH_OPTIONS: Array<{ value: ReplyLength; label: string }> = [
  { value: 'short', label: 'Short' },
  { value: 'normal', label: 'Normal' },
  { value: 'deep', label: 'Deep' },
];

export const STORY_GENRES: string[] = [
  'Open / Freeform',
  'Noir & Crime',
  'Dark Thriller',
  'Psychological Drama',
  'Horror',
  'Sci-Fi',
  'Fantasy',
  'Romance & Tension',
  'Satire & Dark Comedy',
  'Desi Pulp',
];

export const STORY_TONES: string[] = [
  'Raw & Direct',
  'Gritty & Dark',
  'Razor-Sharp Wit',
  'Poetic & Haunting',
  'Fast & Punchy',
  'Slow Burn',
];

export const STORY_POVS: string[] = [
  'First Person (I)',
  'Third Person Limited',
  'Third Person Omniscient',
  'Second Person (You)',
];

export const STORY_LENGTHS: Array<{ value: StoryLength; label: string; words: string }> = [
  { value: 'flash', label: 'Flash', words: '~400 words' },
  { value: 'short', label: 'Short', words: '~900 words' },
  { value: 'chapter', label: 'Chapter', words: '~1,600 words' },
];

export const STORY_STARTERS: StoryStarter[] = [
  {
    id: 'old-delhi-train',
    title: 'The Last Train from Old Delhi',
    language: 'english',
    genre: 'Noir & Crime',
    tone: 'Gritty & Dark',
    pov: 'First Person (I)',
    prompt:
      'On the 11:52 PM commuter out of Old Delhi Junction, a retired ticket examiner finds a leather satchel holding four passports with his own younger face—and different names.',
    notes:
      'Fog-stained yellow platform lamps, diesel smell, brass whistle. Keep the protagonist dry, unsentimental, and observant.',
  },
  {
    id: 'room-409',
    title: 'No Apology in Room 409',
    language: 'english',
    genre: 'Psychological Drama',
    tone: 'Slow Burn',
    pov: 'Third Person Limited',
    prompt:
      'Two estranged siblings meet in a rented hillside hotel room to divide their late father’s debt ledger—and realize the only honest thing he left behind was a single taped phone call.',
    notes:
      'Focus on silence, tea going cold, and subtext where neither sibling directly names the betrayal.',
  },
  {
    id: 'static-behind-wall',
    title: 'Static Behind the Wall',
    language: 'hinglish',
    genre: 'Horror',
    tone: 'Poetic & Haunting',
    pov: 'First Person (I)',
    prompt:
      'Naye kiraye ke flat ke bedroom ki deewar ke peeche har raat 2:14 AM par kisi old cassette radio jaisi halki aawaz aati hai. Aaj uss static ke beech mera apna naam sunai diya—meri hi aawaz mein.',
    notes:
      'Write in crisp natural Roman-script Hinglish (avoid Devanagari). Ground it in ceiling dampness, mosquito coil smoke, and flickering inverter light.',
  },
  {
    id: 'dadar-aakhri-chai',
    title: 'Aakhri Chai at Dadar Station',
    language: 'hinglish',
    genre: 'Romance & Tension',
    tone: 'Raw & Direct',
    pov: 'First Person (I)',
    prompt:
      'Shaadi se ek hafta pehle, woh apne school friend ko Dadar platform 4 par raat gyarah baje milne bulati hai—maafi maangne ke liye nahi, balki ek aakhri jhooth bolne ke liye.',
    notes:
      'Natural Mumbai Hinglish rhythm. Humid air, announcing speaker crackle, fast local wind.',
  },
  {
    id: 'borrowed-key',
    title: 'The Borrowed Key',
    language: 'english',
    genre: 'Satire & Dark Comedy',
    tone: 'Razor-Sharp Wit',
    pov: 'Third Person Limited',
    prompt:
      'A mid-level accountant house-sits his insufferable boss’s minimalist penthouse for a weekend, only to discover the locked wine cellar contains three furious strangers demanding to know where the startup’s money went.',
    notes:
      'Dry humor, ruthless corporate vanity, crisp dialogue ping-pong.',
  },
];

export const ALL_PEAR_MODE_IDS: PearModeId[] = PEAR_MODES.map((m) => m.id);
