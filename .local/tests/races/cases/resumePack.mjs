// resumePack.repository.ts: a professor's "Use sample resumes" clicked from
// several tabs, or twice, at once. The class's default resumes must go, each
// removal counted by one load, and each pack resume must go in once, with its
// candidate, however many loads race.

import { expectCounts, inRaceRange } from '../harness.mjs';

// Two of the default resumes every class starts with, by their real files, so
// the loads also race to remove them.
const DEFAULTS = [1, 2].map((n) => ({
  title: `sample${n}`,
  file_path: `uploads/resumes/sample${n}.pdf`,
}));

const PACK = [1, 2, 3].map((n) => ({
  title: `race pack ${n}`,
  file_path: `uploads/resumes/race-pack-${n}.pdf`,
  f_name: 'Race',
  l_name: `Candidate ${n}`,
  interview: 'https://www.youtube.com/embed/race',
  extracted_text: `Race resume ${n}.`,
}));

export default {
  async cleanup(db) {
    // Resumes cascade from the class, and candidates from their resume.
    await db.moderator.deleteMany({ where: { crn: inRaceRange } });
  },

  cases: [
    {
      name: 'resumePack.load',
      setup: async ({ db }, classId) => {
        await db.moderator.create({ data: { crn: classId, admin_email: 'race@example.edu' } });
        await db.resume_pdfs.createMany({
          data: DEFAULTS.map((resume) => ({ ...resume, class_id: classId })),
        });
      },
      write: async ({ db, repository }, classId) => {
        const result = await repository('resumePack')
          .createResumePackRepository(db)
          .load(classId, PACK);
        if (!result.loaded) throw new Error('refused: no student work was seeded');
        return `added ${result.loaded.added} replaced ${result.loaded.replaced}`;
      },
      check: async ({ db }, classId, labels) => {
        const resumes = await db.resume_pdfs.findMany({
          where: { class_id: classId },
          include: { Candidates: true },
        });
        const total = (word) =>
          labels.reduce((sum, label) => {
            const words = label.split(' ');
            return sum + Number(words[words.indexOf(word) + 1] || 0);
          }, 0);
        const added = total('added');
        const replaced = total('replaced');
        return [
          ...expectCounts(labels, {}),
          ...(resumes.some((resume) => DEFAULTS.some((d) => d.file_path === resume.file_path))
            ? ['a default resume is still in the class']
            : []),
          ...(replaced === DEFAULTS.length
            ? []
            : [`writers reported ${replaced} replaced, not ${DEFAULTS.length}`]),
          ...(resumes.length === PACK.length
            ? []
            : [`expected ${PACK.length} resumes, found ${resumes.length}`]),
          ...(resumes.every((resume) => resume.Candidates) ? [] : ['a resume has no candidate']),
          // Each resume counted by exactly one writer: none added twice, none lost.
          ...(added === PACK.length ? [] : [`writers reported ${added} added, not ${PACK.length}`]),
        ];
      },
    },
  ],
};
