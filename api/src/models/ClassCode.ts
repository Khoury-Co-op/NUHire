// src/models/ClassCode.ts

// The 409 from POST /classes/join when the student is already in another class.
// The frontend asks them to confirm, then repeats the request with confirm: true.
export interface JoinClassConfirmNeeded {
  error: string;
  requiresConfirm: true;
  currentClass: number;
}
