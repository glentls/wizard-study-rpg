/**
 * Wizard name rules: length, allowed characters and a basic offensive-word filter.
 *
 * This is a first line of defence for a local, single-player game. Once names show up on
 * public leaderboards they must also be checked on the server, which can use a maintained
 * moderation list and catch what a static list misses.
 */
import { NAME_MAX_LENGTH, NAME_MIN_LENGTH } from './config';

export type NameCheck = { ok: true; name: string } | { ok: false; reason: string };

/**
 * Blocked anywhere inside the name, even when glued to other words ("xXslurXx").
 * Only terms that almost never appear inside innocent names belong here.
 */
const BLOCKED_ANYWHERE = [
  'fuck', 'fuk', 'fck', 'shit', 'cunt', 'bitch', 'bastard', 'whore', 'slut', 'pussy', 'penis', 'vagina', 'porn',
  'nigg', 'nigga', 'faggot', 'retard', 'tranny', 'wank', 'twat', 'hitler', 'pedophile', 'paedophile', 'molest',
  'rapist', 'killyourself', 'motherf', 'asshole', 'dickhead', 'jizz', 'cocksuck', 'blowjob', 'handjob', 'dildo',
];

/**
 * Blocked only as a whole word, because they hide inside ordinary words
 * (class, grape, peacock, Hancock, analyst, Sussex, raccoon, Nazir...).
 */
const BLOCKED_WORDS = [
  'ass', 'arse', 'cum', 'tit', 'tits', 'fag', 'fags', 'dick', 'cock', 'anal', 'sex', 'rape', 'nazi', 'nazis', 'kkk',
  'spic', 'chink', 'kike', 'coon', 'gook', 'paki', 'dyke', 'kys', 'pedo', 'homo', 'boob', 'boobs', 'nude', 'nudes', 'hoe',
];

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '!': 'i', '|': 'i', '3': 'e', '4': 'a', '@': 'a', '5': 's', '$': 's', '7': 't', '+': 't', '8': 'b', '9': 'g' };

/** "f+u+c+k+": lets a term match with stretched letters ("fuuuck"). */
const stretchy = (term: string) => new RegExp(term.split('').map((c) => `${c}+`).join(''));
const ANYWHERE_RES = BLOCKED_ANYWHERE.map(stretchy);
const WORD_SET = new Set(BLOCKED_WORDS);

function normalize(raw: string): string {
  return raw
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '') // strip accents: "fück" -> "fuck"
    .toLowerCase()
    .replace(/[0-9!|@$+]/g, (c) => LEET[c] ?? c);
}

/** True if the name contains a blocked term, including l33t spellings, accents and spacing tricks. */
export function isOffensive(raw: string): boolean {
  const norm = normalize(raw);
  const squashed = norm.replace(/[^a-z]/g, ''); // "f.u c-k" -> "fuck"
  if (ANYWHERE_RES.some((re) => re.test(squashed))) return true;
  const words = norm.split(/[^a-z]+/).filter(Boolean);
  // Drop repeated letters too, so "asss" is caught as "ass" when checking whole words.
  const collapse = (w: string) => w.replace(/(.)\1+/g, '$1$1');
  return words.some((w) => WORD_SET.has(w) || WORD_SET.has(collapse(w)) || WORD_SET.has(w.replace(/(.)\1+/g, '$1'))) || WORD_SET.has(squashed);
}

/** Checks a proposed wizard name and returns the cleaned-up version, or why it can't be used. */
export function validateName(raw: string): NameCheck {
  const name = raw.replace(/\s+/g, ' ').trim();
  if (name.length < NAME_MIN_LENGTH) return { ok: false, reason: `Names need at least ${NAME_MIN_LENGTH} characters.` };
  if (name.length > NAME_MAX_LENGTH) return { ok: false, reason: `Names can be at most ${NAME_MAX_LENGTH} characters.` };
  if (!/^[\p{L}\p{N}][\p{L}\p{N} '._-]*$/u.test(name)) return { ok: false, reason: "Use letters, numbers, spaces and ' . _ - only, starting with a letter or number." };
  if (isOffensive(name)) return { ok: false, reason: "That name isn't allowed. Please pick another." };
  return { ok: true, name };
}
