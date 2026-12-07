// src/config/keywordMatch.ts
//
// Scores a resume against a posting's keywords. The whole rule:
//
//   score = round(100 * (shown + listed / 2) / keywords), from 0 to 100.
//
// - A keyword is shown when it appears in the resume's experience, projects,
//   education or activities, the sections that show a skill being used. It is
//   listed when it appears only in a skills list, a summary or the like, which
//   only claim it. A listed keyword counts half, so a resume that lists every
//   keyword and shows none cannot tie one that shows them (OAS-396).
// - Sections are found by their headings (SECTIONS below), and a line such as
//   "Languages: C#, Java" counts as a list wherever it is. A resume with no
//   heading for experience, projects or education is scored as if every
//   keyword it has were shown, so an unusual layout is not marked down.
//
// - A keyword matches when its words appear in the resume as whole words, in
//   order, ignoring case. "Java" does not match "JavaScript", and "Go" does not
//   match "good". A word keeps + and # and the dots inside it, so "C++", "C#"
//   and "Node.js" are words of their own, and a full stop is not.
// - A regular plural matches its singular either way: -s, -es and -ies, so
//   "database" matches "databases", "box" matches "boxes", and "technology"
//   matches "technologies". Words in NO_PLURAL keep their s, so "Windows"
//   does not match a "maintenance window".
// - A keyword matches its synonyms too (SYNONYMS below).
// - Keywords that differ only in case, plural or synonym count once, listed as
//   first given. A keyword with no words in it, such as "  ", is ignored.
// - No keywords scores 0, with every list empty: there is nothing to match,
//   and a posting without keywords is not shown to students.
// - An empty resume matches nothing.

import { ScreeningOutcome } from '../models/Screening';

/** The keywords in each list are as given, in the order given. */
export type KeywordMatch = Omit<ScreeningOutcome, 'ai_summary'>;

// Spellings that mean the same skill. Lowercase; one group per line.
const SYNONYMS: readonly (readonly string[])[] = [['js', 'javascript']];

// Section headings, lowercase, with "&" read as "and" and punctuation dropped.
// A heading is a line that is one of these and nothing else, so "Experience"
// and "WORK EXPERIENCE:" are headings and a sentence about experience is not.
// One the lists do not know, such as "References", leaves the section as it
// was; a line before the first heading is the name and contact block.
const SECTIONS: Record<'shown' | 'listed', readonly string[]> = {
  shown: [
    'experience',
    'work experience',
    'professional experience',
    'relevant experience',
    'related experience',
    'employment',
    'employment history',
    'work history',
    'projects',
    'project experience',
    'personal projects',
    'academic projects',
    'relevant projects',
    'technical projects',
    'education',
    'coursework',
    'relevant coursework',
    'leadership',
    'leadership experience',
    'activities',
    'extracurricular activities',
    'research',
    'research experience',
    'volunteer experience',
    'volunteering',
    'certifications',
    'awards',
    'publications',
  ],
  listed: [
    'skills',
    'technical skills',
    'skills and interests',
    'skills and tools',
    'skills and technologies',
    'computer knowledge',
    'technical knowledge',
    'computer skills',
    'technologies',
    'tools',
    'languages',
    'programming languages',
    'technical proficiencies',
    'proficiencies',
    'core competencies',
    'competencies',
    'expertise',
    'areas of expertise',
    'keywords',
    'summary',
    'professional summary',
    'profile',
    'objective',
    'interests',
    'references',
  ],
};

const HEADINGS = new Map<string, 'shown' | 'listed'>([
  ...SECTIONS.shown.map((name) => [name, 'shown'] as const),
  ...SECTIONS.listed.map((name) => [name, 'listed'] as const),
]);

// A labelled line of skills inside any section, such as "Tools: Git, Jira" or
// "Languages - C#". The dash needs spaces, so "Software-defined" is not one.
const LISTED_LINE =
  /^\s*(?:technical skills|skills|technologies|tools|languages|programming languages|frameworks|libraries|software|platforms|databases)\s*(?::|\s[–-]\s)/i;

const headingOf = (line: string): 'shown' | 'listed' | null => {
  const name = line
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^\p{L} ]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return name ? (HEADINGS.get(name) ?? null) : null;
};

/**
 * The resume's text split into what shows a skill and what only lists it.
 * Null when the resume has no heading for experience, projects or education,
 * so its sections cannot be told apart.
 */
function bySection(text: string): { shown: string; listed: string } | null {
  const shown: string[] = [];
  const listed: string[] = [];
  let section: 'shown' | 'listed' = 'listed';
  let structured = false;
  for (const line of text.split(/\r?\n/)) {
    const heading = headingOf(line);
    if (heading) {
      section = heading;
      structured ||= heading === 'shown';
      continue;
    }
    (section === 'shown' && !LISTED_LINE.test(line) ? shown : listed).push(line);
  }
  return structured ? { shown: shown.join('\n'), listed: listed.join('\n') } : null;
}

// Names that end in s but are not the plural of a skill. Lowercase.
const NO_PLURAL = new Set(['windows']);

const WORD = /[\p{L}\p{N}][\p{L}\p{N}+#]*(?:\.[\p{L}\p{N}+#]+)*/gu;

const toWords = (text: string): string[] => text.toLowerCase().match(WORD) ?? [];

// The word and every singular it could be the regular plural of. Two words
// match when they share one, which works in both directions.
function forms(word: string): string[] {
  const out = [word];
  if (NO_PLURAL.has(word)) return out;
  if (word.length > 4 && word.endsWith('ies')) out.push(`${word.slice(0, -3)}y`);
  if (/(?:[sxz]|ch|sh)es$/.test(word)) out.push(word.slice(0, -2));
  // Not -ss ("class"), and not a word of three letters or fewer ("aws", "ios").
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) out.push(word.slice(0, -1));
  return out;
}

const shareForm = (a: string[], b: string[]): boolean => a.some((form) => b.includes(form));

const samePhrase = (a: string[][], b: string[][]): boolean =>
  a.length === b.length && a.every((word, i) => shareForm(word, b[i]));

/** Every phrase a keyword can appear as: itself, or each of its synonyms. */
function spellings(words: string[]): string[][][] {
  const group = SYNONYMS.find((spelled) => spelled.includes(words.join(' ')));
  const phrases = group ? group.map(toWords) : [words];
  return phrases.map((phrase) => phrase.map(forms));
}

function appearsIn(resume: string[][], phrase: string[][]): boolean {
  for (let start = 0; start + phrase.length <= resume.length; start++) {
    if (phrase.every((word, i) => shareForm(word, resume[start + i]))) return true;
  }
  return false;
}

export function matchKeywords(resumeText: string, keywords: readonly string[]): KeywordMatch {
  const distinct: { label: string; spellings: string[][][] }[] = [];
  for (const keyword of keywords) {
    const words = toWords(keyword);
    if (words.length === 0) continue;
    const candidate = spellings(words);
    const duplicate = distinct.some((seen) =>
      seen.spellings.some((a) => candidate.some((b) => samePhrase(a, b)))
    );
    if (!duplicate) distinct.push({ label: keyword.trim(), spellings: candidate });
  }

  if (distinct.length === 0) {
    return { score: 0, matched_keywords: [], listed_keywords: [], missed_keywords: [] };
  }

  const sections = bySection(resumeText);
  const shownWords = toWords(sections ? sections.shown : resumeText).map(forms);
  const listedWords = sections ? toWords(sections.listed).map(forms) : [];
  const matched: string[] = [];
  const listed: string[] = [];
  const missed: string[] = [];
  for (const { label, spellings: phrases } of distinct) {
    if (phrases.some((phrase) => appearsIn(shownWords, phrase))) {
      matched.push(label);
    } else if (phrases.some((phrase) => appearsIn(listedWords, phrase))) {
      listed.push(label);
    } else {
      missed.push(label);
    }
  }
  return {
    score: Math.round((100 * (matched.length + listed.length / 2)) / distinct.length),
    matched_keywords: matched,
    listed_keywords: listed,
    missed_keywords: missed,
  };
}
