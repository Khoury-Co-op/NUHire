// The one place the frontend describes a row that comes back from the API.
//
// `interface User` was declared 15 times across `src/app`, and the two that
// were actually in use disagreed: `id` was `number` in AuthContext and `string`
// in interview-stage, so `user.id === resume.student_id` was false for every
// student in the class. `Note.id`, `Resume.checked` and `Group.group_id` had
// the same split. Every shape below is pinned to the column type in
// `database-files/Pandployer.sql`, which is what `mysql2` actually hands back.
//
// Add to this file rather than redeclaring a shape next to the component that
// consumes it; a local copy is how the drift above happened.

/** `Users.affiliation` is an ENUM. 'none' is what the Keycloak callback writes
 *  for a first login that is not on any roster yet. */
export type Affiliation = 'student' | 'admin' | 'none';

/** MySQL `tinyint(1)`. `mysql2` does not cast these to booleans, so a column
 *  declared BOOLEAN in the dump still arrives as 0 or 1 over JSON. Comparing
 *  one with `=== true` is always false. */
export type DbBool = 0 | 1;

/** The logged-in user, as `/auth/user` returns it. */
export interface User {
  id: number;
  f_name: string;
  l_name: string;
  email: string;
  affiliation: Affiliation;
  group_id: number;
  class: number;
}

/** A roster row from `/groups/students-by-class/:class`, which lists only
 *  students, never the class's professor.
 *  `group_id` is nullable: `Users.group_id` has no NOT NULL and a student who
 *  is on the roster but not yet in a group comes back with null, which is what
 *  the admin UI shows as the "No Group" bucket. */
export interface Student {
  id: number;
  email: string;
  f_name: string;
  l_name: string;
  group_id: number | null;
}

/** One team, as the admin UI assembles it: a `GroupsInfo` row plus the roster
 *  rows that point at it and the two per-group lookups the cards display. */
export interface Group {
  group_id: number;
  students: Student[];
  isStarted: boolean;
  jobAssignment?: string;
  progress?: string;
}

/** Everything the Manage Groups board draws for one class, loaded as one value
 *  so the header's counts and the cards always come from the same moment. */
export interface ClassBoard {
  students: Student[];
  groupIds: number[];
  groups: Group[];
}

/** A course section. `crn` is the value every query and socket room calls
 *  `class`. */
export interface ClassInfo {
  crn: number;
  class_name: string;
  admin_email: string;
}

/** A class on the professor dashboard. A list is null when its request failed. */
export interface ClassOverview {
  crn: number;
  students: Student[] | null;
  groups: number[] | null;
  jobs: JobOption[] | null;
  resumes: ResumePdf[] | null;
}

/** One run of the activity in a class, as `GET /sessions/:classId` lists it.
 *  A class has at most one live session. Dates are ISO strings. */
export interface ClassSession {
  id: number;
  classId: number;
  status: 'live' | 'ended';
  mode: 'instructor' | 'self';
  startedAt: string;
  endedAt: string | null;
  resultsReleasedAt: string | null;
}

/** A row of `Moderator`: one teacher on one class. `GET /moderator/crns` and
 *  `GET /moderator/classes-full/:email` return these. */
export interface ClassModerator {
  id: number;
  crn: number;
  admin_email: string;
}

/** What GET /classes/:class_id/code and its regenerate return: the code
 *  students type to join the class. */
export interface ClassCode {
  classId: number;
  code: string;
}

/** A row of `Notes`. `id` is `int AUTO_INCREMENT`, not a string. */
export interface Note {
  id: number;
  content: string;
  user_email?: string;
  created_at?: string;
}

/** A row of `Resume`: one student's vote on one resume. The group's interview
 *  candidates are ranked from these votes by `GET /candidates/shortlist`. */
export interface Resume {
  student_id: number;
  group_id: number;
  class: number;
  timespent: number;
  resume_number: number;
  vote: 'yes' | 'no' | 'unanswered';
}

/** A row of `InterviewPage`: one student's ratings of one candidate.
 *  `checked` is the shortlist tick makeOffer restores; the column has no
 *  NOT NULL, so it can come back null. */
export interface InterviewRating {
  student_id: number;
  group_id: number;
  class: number;
  candidate_id: number;
  question1: number;
  question2: number;
  question3: number;
  question4: number;
  checked: DbBool | null;
  /** The interview screen's call. Null on a rating saved before calls existed. */
  verdict: Verdict | null;
  /** JSON array of the qualifications the student heard; null on those older rows. */
  heard: string[] | null;
}

/** The interview screen's call on a candidate. */
export type Verdict = 'strong' | 'mixed' | 'weak';

/** What `GET /interview/my-votes` returns: one of the student's own saved calls. */
export type InterviewCall = Pick<InterviewRating, 'candidate_id' | 'verdict'> & {
  heard: string[];
};

/** A shortlisted candidate on the interview screen. `resume_id` is the
 *  `Resume_pdfs` id, which is what `InterviewPage.candidate_id` stores. */
export interface InterviewCandidate {
  resume_id: number;
  name: string;
  /** The interview video's URL, empty when the candidate has none. */
  video_path: string;
}

/** A row of `Candidates`. */
export interface Candidate {
  id: number;
  resume_id: number;
  f_name: string;
  l_name: string;
  interview?: string;
}

/** A row of `Resume_pdfs`. `id` is what `Candidates.resume_id` points at. */
export interface ResumePdf {
  id: number;
  title: string;
  file_path: string;
  class_id: number;
  uploaded_at: string | null;
}

/** What `GET /resume_pdf?class_id=` returns: each resume with its candidate,
 *  whose fields are null when the resume has none (a LEFT JOIN). */
export type ResumePdfWithCandidate = Pick<ResumePdf, 'id' | 'title' | 'file_path' | 'class_id'> & {
  first_name: string | null;
  last_name: string | null;
  interview: string | null;
};

/** What `POST /resume_pdf/sample-pack` did: resumes added, and ones the class already had. */
export interface SamplePackLoad {
  added: number;
  alreadyLoaded: number;
  /** Pack titles another resume in the class already has, so they were not added. */
  blocked: string[];
  /** Default resumes removed to make room for the pack. */
  replaced: number;
}

/** What `GET /resume_pdf/sample-pack/:class_id` says a load would do. */
export interface SamplePackPreview {
  /** Titles of the default resumes it would remove. */
  replaces: string[];
  /** Sample resumes the class does not have yet. */
  adds: number;
  /** Why students' work on the defaults stops the swap; null when nothing does. */
  inUse: string | null;
}

/** One card on the make-offer page: a candidate with their interview video and
 *  resume file resolved. `candidate_id` is the candidate's `resume_id`, which is
 *  what `InterviewPage.candidate_id` stores. */
export type OfferCandidate = Pick<Candidate, 'f_name' | 'l_name'> & {
  candidate_id: number;
  video_path: string;
  resume_path: string;
};

/** A `job_descriptions` row, trimmed to what the assignment dropdowns read. */
export interface JobOption {
  id: number;
  title: string;
}

/** The `jobUpdated` socket event: the professor changed a group's job.
 *  `reset` is true only when that change also erased the group's work. */
export interface JobUpdatedEvent {
  job: string;
  reset: boolean;
}

/** The `groupChanged` socket event: the professor moved this student to
 *  another group in the same class. */
export interface GroupChangedEvent {
  groupId: number;
  classId: number;
}

/** A candidate as the teacher panel lists one: id plus display name. */
export interface CandidateOption {
  id: number;
  name: string;
}

/** A row of `Offers`: the one offer a group makes, which the professor accepts
 *  or rejects. */
export interface Offer {
  id: number;
  class_id: number;
  group_id: number;
  candidate_id: number;
  status: 'pending' | 'accepted' | 'rejected';
}

/** An offer a group has made that the teacher has not answered yet. */
export interface PendingOffer {
  classId: number;
  groupId: number;
  candidateId: number;
  candidateName?: string;
}

/** An offer the teacher accepted, as shown on the group's card. */
export interface AcceptedOffer {
  groupId: number;
  candidateName: string;
}

/** `Progress.step`, an ENUM. */
export type Step = 'none' | 'job_description' | 'res_1' | 'interview' | 'offer' | 'employer';

/** A roster row from `/groups/live/:classId`. */
export type LiveStudent = Pick<Student, 'id' | 'email' | 'f_name' | 'l_name'> & {
  group_id: number;
  started: DbBool | null;
  /** When the student was first connected since their group started. Null means no gate waits for them. */
  present_at: string | null;
  step: Step | null;
  review_completed_at: string | null;
  online: boolean;
};

/** `GET /groups/barrier-status/:classId/:groupId`: has every present member finished `step`? */
export interface BarrierStatus {
  step: string;
  completedCount: number;
  totalCount: number;
  released: boolean;
}

/** Gemini's notes on one screened resume, as `api/src/models/ScreenerReply.ts` sends them. */
export interface ScreenerReply {
  /** What fits the posting, each quoting the resume. */
  strengths: string[];
  /** What the posting asks for that the resume does not show. */
  gaps: string[];
  /** Why the score is what it is. */
  score_explanation: string;
}

/**
 * A `Screening_Results` row's status. `refused`: not sent to the screener,
 * because real resumes are off for this deployment.
 */
export type ScreeningStatus = 'pending' | 'done' | 'failed' | 'refused';

/**
 * One resume's screening result for a group's posting, from
 * `GET /screening/:classId/:groupId/jobs/:jobId`. `score` and the keyword lists
 * come from code; `summary` is null until the screen is done.
 */
export interface ScreeningResult {
  job_id: number;
  resume_id: number;
  status: ScreeningStatus;
  score: number | null;
  /** Shown in the resume's experience, projects or education. */
  matched_keywords: string[];
  /** Only named in a skills list or summary; each counts half. */
  listed_keywords: string[];
  missed_keywords: string[];
  summary: ScreenerReply | null;
}

/** One posting's screening in a class, as `GET /screening/class/:classId` sends it. */
export interface JobScreening {
  job_id: number;
  title: string;
  keywords: string[];
  /** The groups assigned the posting, in order. */
  groups: number[];
  counts: Record<ScreeningStatus, number> & { total: number };
  results: (ScreeningResult & { name: string; file_path: string | null })[];
}

/** What a `Popup` shows. */
export interface PopupMessage {
  headline: string;
  message: string;
}

/** A candidate in the debrief. `candidateId` is a `Resume_pdfs` id. */
export interface DebriefCandidate {
  candidateId: number;
  name: string;
}

/** One group's path through the activity, from `GET /debrief`. */
export interface DebriefGroup {
  groupId: number;
  students: number;
  /** Most yes votes first. */
  resumeVotes: (DebriefCandidate & { yes: number; voters: number })[];
  /** Highest total first; a total sums all four ratings over every rater. */
  interviews: (DebriefCandidate & { total: number; raters: number; noShow: boolean })[];
  offer: (DebriefCandidate & { status: Offer['status'] }) | null;
}

export interface ClassDebrief {
  classId: number;
  groups: DebriefGroup[];
}

/** What `PUT /jobs/:id/keywords` did to the job's screens. */
export interface KeywordChange {
  changed: boolean;
  requeued: number;
  cleared: number;
}
