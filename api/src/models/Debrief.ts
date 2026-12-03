/** A candidate as the debrief names them. `candidateId` is a `Resume_pdfs` id. */
export interface DebriefCandidate {
  candidateId: number;
  name: string;
}

/** How a group's members voted on one resume in the solo review. */
export interface DebriefResumeVote extends DebriefCandidate {
  yes: number;
  voters: number;
}

/** A group's interview ratings for one candidate, curveballs included. */
export interface DebriefInterview extends DebriefCandidate {
  /** The four ratings summed over every rater, as the offer page totals them. */
  total: number;
  raters: number;
  /** A No Show curveball sank this candidate's total. */
  noShow: boolean;
}

export interface DebriefOffer extends DebriefCandidate {
  status: 'pending' | 'accepted' | 'rejected';
}

/** One group's path through the activity, for the end-of-class debrief. */
export interface DebriefGroup {
  groupId: number;
  students: number;
  /** Most yes votes first. */
  resumeVotes: DebriefResumeVote[];
  /** Highest total first. */
  interviews: DebriefInterview[];
  offer: DebriefOffer | null;
}

export interface ClassDebrief {
  classId: number;
  groups: DebriefGroup[];
}
