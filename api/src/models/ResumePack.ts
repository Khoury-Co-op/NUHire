/** One resume in the sample pack, with the candidate it is loaded as. */
export interface PackResume {
  title: string;
  file_path: string;
  f_name: string;
  l_name: string;
  interview: string;
}

/** A pack resume with the text read from its PDF, ready to store. */
export interface PackResumeWithText extends PackResume {
  extracted_text: string;
}

/**
 * What loading the pack into a class did: resumes added, ones it already had,
 * the titles of pack resumes not added because another resume in the class
 * already has that title, and how many default resumes were removed to make
 * room for the pack.
 */
export interface PackLoad {
  added: number;
  alreadyLoaded: number;
  blocked: string[];
  replaced: number;
}

/**
 * Students' work on a class's default resumes: votes on them, interview
 * ratings of their candidates, and offers to them. Any of it stops the
 * defaults being swapped out, since that work would be left pointing at
 * resumes that are gone.
 */
export interface DefaultsInUse {
  votes: number;
  ratings: number;
  offers: number;
}

/** What loading the pack would do, before it is done. */
export interface PackPreview {
  /** Titles of the default resumes the pack would replace. */
  replaces: string[];
  /** Pack resumes the class does not have yet. */
  adds: number;
  /** Null when nothing stops the swap. */
  inUse: DefaultsInUse | null;
}

/** A load either happened, or was refused because students had used the defaults. */
export type PackLoadResult = { loaded: PackLoad } | { inUse: DefaultsInUse };
