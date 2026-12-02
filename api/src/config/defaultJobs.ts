// src/config/defaultJobs.ts
//
// The five job postings every class starts with. Class 1 gets them at boot
// (database.ts) and every new class when it is created (moderator.controller).

export interface DefaultJob {
  title: string;
  file_path: string;
}

export const DEFAULT_JOB_DESCRIPTIONS: readonly DefaultJob[] = [
  {
    title: 'Carbonite',
    file_path: 'uploads/jobdescription/carbonite-jobdes.pdf',
  },
  {
    title: 'Cygilant',
    file_path: 'uploads/jobdescription/Cygilant Security Research Job Description.pdf',
  },
  {
    title: 'Motionlogic',
    file_path: 'uploads/jobdescription/QA Coop Motionlogic (Berlin, Germany).pdf',
  },
  {
    title: 'Source One',
    file_path: 'uploads/jobdescription/SourceOneJobDescription.pdf',
  },
  {
    title: 'Two Six Labs',
    file_path: 'uploads/jobdescription/Two Six Labs Data Visualization Co-op Job Description.pdf',
  },
];
