/** A row of `Candidates`: the person behind one resume. */
export interface Candidate {
  id: number;
  resume_id: number;
  interview: string;
  f_name: string;
  l_name: string;
}

/** A candidate as the professor's offer and popup lists show one. `id` is the
 *  resume id, which is what votes, interviews and offers store. */
export interface CandidateListing {
  id: number;
  f_name: string;
  l_name: string;
  resume_id: number;
  title: string;
}

/** A candidate with their resume's file, for the interview and offer cards. */
export type CandidateWithFile = Candidate & { file_path: string; title: string };
