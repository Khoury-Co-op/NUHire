import { describe, expect, it } from 'vitest';
import { matchKeywords } from '../src/config/keywordMatch';

// matchKeywords is the keyword screen's scoring rule; the rule itself is written
// out at the top of src/config/keywordMatch.ts.

describe('matchKeywords', () => {
  it('scores the share of keywords found, from 0 to 100, keeping their order and spelling', () => {
    expect(matchKeywords('Python and SQL on Linux', ['SQL', 'Go', 'Python', 'Rust'])).toEqual({
      score: 50,
      matched_keywords: ['SQL', 'Python'],
      listed_keywords: [],
      missed_keywords: ['Go', 'Rust'],
    });
    expect(matchKeywords('python', ['python']).score).toBe(100);
    expect(matchKeywords('python', ['rust']).score).toBe(0);
  });

  it('rounds the score to a whole number', () => {
    expect(matchKeywords('java', ['java', 'go', 'rust']).score).toBe(33);
    expect(matchKeywords('java go', ['java', 'go', 'rust']).score).toBe(67);
  });

  it('ignores case on both sides', () => {
    expect(
      matchKeywords('Built a REST API in PYTHON', ['python', 'rest api']).matched_keywords
    ).toEqual(['python', 'rest api']);
    expect(matchKeywords('built in python', ['Python']).matched_keywords).toEqual(['Python']);
  });

  it('matches whole words only', () => {
    expect(matchKeywords('Wrote JavaScript', ['Java']).missed_keywords).toEqual(['Java']);
    expect(matchKeywords('a good team player', ['Go']).missed_keywords).toEqual(['Go']);
    expect(matchKeywords('C++ and C# developer', ['C']).missed_keywords).toEqual(['C']);
    expect(matchKeywords('Golang, Go and Java.', ['Go', 'Java']).matched_keywords).toEqual([
      'Go',
      'Java',
    ]);
  });

  it('keeps C++, C# and Node.js as words, and drops a full stop', () => {
    expect(
      matchKeywords('Used C++, C# and Node.js. Then ASP.NET.', ['C++', 'C#', 'Node.js', 'ASP.NET'])
        .score
    ).toBe(100);
  });

  it('matches a keyword of several words only as those words in order', () => {
    expect(matchKeywords('machine learning research', ['Machine Learning']).score).toBe(100);
    expect(matchKeywords('learning about machines', ['machine learning']).score).toBe(0);
  });

  it('matches regular plurals in either direction', () => {
    const resume = 'Designed databases and APIs for new technologies, packed into boxes';
    expect(matchKeywords(resume, ['database', 'API', 'technology', 'box']).score).toBe(100);
    expect(
      matchKeywords('one database, one API, one technology, one box', [
        'databases',
        'APIs',
        'technologies',
        'boxes',
      ]).score
    ).toBe(100);
  });

  it('does not strip -s from -ss words or short words', () => {
    // Sass is a stylesheet language, SAS a statistics package; iOS is not IO.
    expect(matchKeywords('Styled with Sass', ['SAS']).missed_keywords).toEqual(['SAS']);
    expect(matchKeywords('Async IO in Rust', ['iOS']).missed_keywords).toEqual(['iOS']);
  });

  it('does not read Windows as the plural of window, either way', () => {
    expect(matchKeywords('Scheduled a maintenance window', ['Windows']).score).toBe(0);
    expect(matchKeywords('Administered Windows servers', ['window']).score).toBe(0);
    expect(matchKeywords('Administered Windows servers', ['windows']).score).toBe(100);
  });

  it('matches JS and JavaScript as synonyms, either way round', () => {
    expect(matchKeywords('Frontend in JavaScript', ['JS']).matched_keywords).toEqual(['JS']);
    expect(matchKeywords('Frontend in JS', ['JavaScript']).matched_keywords).toEqual([
      'JavaScript',
    ]);
  });

  it('counts a keyword once when it repeats by case, plural or synonym', () => {
    expect(matchKeywords('python', ['Python', 'python', 'Pythons'])).toEqual({
      score: 100,
      matched_keywords: ['Python'],
      listed_keywords: [],
      missed_keywords: [],
    });
    expect(matchKeywords('', ['JS', 'JavaScript']).missed_keywords).toEqual(['JS']);
  });

  it('scores an empty resume 0, with every keyword missed', () => {
    expect(matchKeywords('', ['Python', 'SQL'])).toEqual({
      score: 0,
      matched_keywords: [],
      listed_keywords: [],
      missed_keywords: ['Python', 'SQL'],
    });
    expect(matchKeywords('   \n  ', ['Python']).score).toBe(0);
  });

  it('scores an empty keyword list 0, with both lists empty', () => {
    expect(matchKeywords('Python and SQL', [])).toEqual({
      score: 0,
      matched_keywords: [],
      listed_keywords: [],
      missed_keywords: [],
    });
    expect(matchKeywords('Python and SQL', ['  ', '!!'])).toEqual({
      score: 0,
      matched_keywords: [],
      listed_keywords: [],
      missed_keywords: [],
    });
  });
});

// Shaped like the sample pack's resumes, which use these headings.
const STUFFED = `Kevin Thornton
SUMMARY
Visionary full-stack engineer passionate about cloud and big data.
EXPERIENCE
Founder and CEO, ThorntonTech
• Architected scalable, cloud-native platforms across the full stack.
PROJECTS
• Built an AI chatbot using a hosted language model API.
SKILLS
C#, .NET, Java, Python, JavaScript, SQL, Git, Jenkins, Windows, agile, Scrum`;

const SHOWN = `Priya Raman
EDUCATION
Northeastern University. Coursework: Database Design, Algorithms.
EXPERIENCE
Software Engineering Co-op, Lantern Ridge Software
• Built a C# and .NET service, tested with NUnit and run in Jenkins on every pull request.
• Tuned the SQL Server queries behind the admin dashboard.
PROJECTS
Snapshot Diff (C#, WPF)
• Desktop app for Windows, kept in Git, with JavaScript help pages.
SKILLS
Languages: C#, Java, Python, JavaScript, SQL`;

const CARBONITE = [
  'C#',
  '.NET',
  'JavaScript',
  'Python',
  'Git',
  'Jenkins',
  'SQL',
  'Windows',
  'Agile',
  'Scrum',
];

describe('matchKeywords: shown or only listed (OAS-396)', () => {
  it('counts keywords only named in a skills list as half, so stuffing one cannot win', () => {
    const stuffed = matchKeywords(STUFFED, CARBONITE);
    expect(stuffed).toEqual({
      score: 50,
      matched_keywords: [],
      listed_keywords: CARBONITE,
      missed_keywords: [],
    });

    const shown = matchKeywords(SHOWN, CARBONITE);
    expect(shown.matched_keywords).toEqual([
      'C#',
      '.NET',
      'JavaScript',
      'Git',
      'Jenkins',
      'SQL',
      'Windows',
    ]);
    expect(shown.listed_keywords).toEqual(['Python']);
    expect(shown.missed_keywords).toEqual(['Agile', 'Scrum']);
    expect(shown.score).toBe(75);
    expect(shown.score).toBeGreaterThan(stuffed.score);
  });

  it('reads a heading in any case, with a colon or an ampersand', () => {
    const resume = 'Name\nWork Experience:\nShipped Python services.\nSkills & Interests\nRust';
    expect(matchKeywords(resume, ['Python', 'Rust'])).toMatchObject({
      matched_keywords: ['Python'],
      listed_keywords: ['Rust'],
    });
  });

  it('treats a labelled line of skills as a list, even inside experience', () => {
    const resume = 'EXPERIENCE\nBuilt a Go service.\nTools: Docker, Kubernetes\nLanguages - Rust';
    expect(matchKeywords(resume, ['Go', 'Docker', 'Rust'])).toMatchObject({
      matched_keywords: ['Go'],
      listed_keywords: ['Docker', 'Rust'],
    });
  });

  it('does not read a line that merely starts with a label word as a list', () => {
    const resume =
      'EXPERIENCE\nSoftware-defined networking with Python.\nSoftware Engineering Co-op: Go';
    expect(matchKeywords(resume, ['Python', 'Go']).matched_keywords).toEqual(['Python', 'Go']);
  });

  it('scores a resume with no experience, projects or education heading as before', () => {
    const resume = 'Jordan Lee\nPython developer who ships Go services.\nSKILLS\nRust';
    expect(matchKeywords(resume, ['Python', 'Go', 'Rust'])).toEqual({
      score: 100,
      matched_keywords: ['Python', 'Go', 'Rust'],
      listed_keywords: [],
      missed_keywords: [],
    });
  });

  it('counts the name and contact block, before any heading, as not shown', () => {
    const resume = 'Python Person, python.example.com\nEXPERIENCE\nBuilt Go services.';
    expect(matchKeywords(resume, ['Python', 'Go'])).toMatchObject({
      matched_keywords: ['Go'],
      listed_keywords: ['Python'],
    });
  });

  it('keeps the section going past a heading it does not know', () => {
    const resume = 'EXPERIENCE\nBuilt Go services.\nHobbies\nRust in my spare time.';
    expect(matchKeywords(resume, ['Go', 'Rust']).matched_keywords).toEqual(['Go', 'Rust']);
  });
});
