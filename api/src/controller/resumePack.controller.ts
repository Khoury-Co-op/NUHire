// src/controller/resumePack.controller.ts

import { Response } from 'express';
import { dbErrorStatus } from '../config/database';
import { extractPdfText } from '../config/pdfText';
import { RESUME_PACK } from '../config/resumePack';
import { queueScreens, Screens } from '../config/screeningQueue';
import { AuthRequest } from '../models/AuthRequest';
import { DefaultsInUse, PackResumeWithText } from '../models/ResumePack';
import { ResumePackRepository } from '../repository/resumePack.repository';

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Why the defaults cannot be swapped, naming the work that stops it. */
export function inUseMessage({ votes, ratings, offers }: DefaultsInUse): string {
  const work = [
    votes > 0 && count(votes, 'vote', 'votes'),
    ratings > 0 && count(ratings, 'interview rating', 'interview ratings'),
    offers > 0 && count(offers, 'offer', 'offers'),
  ].filter(Boolean);
  return (
    `Students have already worked on this class's default resumes (${work.join(', ')}), ` +
    'so they cannot be swapped for the sample resumes.'
  );
}

export class ResumePackController {
  constructor(
    private packs: ResumePackRepository,
    private screens: Screens,
    private readText = extractPdfText
  ) {}

  // GET /resume_pdf/sample-pack/:class_id. What a load would do, so the
  // professor can confirm the swap knowing which resumes it removes. Student
  // work comes back as the 409's message, so both refusals read the same.
  preview = async (req: AuthRequest, res: Response): Promise<void> => {
    const classId = Number(req.params.class_id);
    try {
      const plan = await this.packs.preview(classId, RESUME_PACK);
      res.json({ ...plan, inUse: plan.inUse && inUseMessage(plan.inUse) });
    } catch (err) {
      console.error(`Could not preview the sample resumes for class ${classId}:`, err);
      res.status(dbErrorStatus(err)).json({ error: 'Could not check the sample resumes' });
    }
  };

  // POST /resume_pdf/sample-pack  { class_id }. Swaps the class's default
  // resumes for the pack. requireClassModerator has already checked class_id
  // and that the caller teaches it.
  load = async (req: AuthRequest, res: Response): Promise<void> => {
    const classId = Number(req.body?.class_id);
    try {
      // Read before writing: a pack file deleted from disk would otherwise be
      // stored as a resume students cannot open and the screener cannot read.
      const texts = await Promise.all(
        RESUME_PACK.map((resume) => this.readText('Resume_pdfs', resume.file_path))
      );
      const resumes: PackResumeWithText[] = [];
      const unreadable: string[] = [];
      RESUME_PACK.forEach((resume, i) => {
        const text = texts[i];
        if (text) resumes.push({ ...resume, extracted_text: text });
        else unreadable.push(resume.file_path);
      });
      if (unreadable.length > 0) {
        console.error(`Sample resume files missing or unreadable: ${unreadable.join(', ')}`);
        res.status(500).json({ error: 'The sample resume files are missing on the server' });
        return;
      }

      const result = await this.packs.load(classId, resumes);
      if ('inUse' in result) {
        res.status(409).json({ error: inUseMessage(result.inUse) });
        return;
      }
      if (result.loaded.added > 0) await queueScreens(this.screens, classId);
      res.json(result.loaded);
    } catch (err) {
      console.error(`Could not load the sample resumes into class ${classId}:`, err);
      res.status(dbErrorStatus(err)).json({ error: 'Could not load the sample resumes' });
    }
  };
}
