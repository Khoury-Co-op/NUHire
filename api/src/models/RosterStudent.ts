/** A student on a class roster, as Manage Groups and the dashboard show them. */
export interface RosterStudent {
  id: number;
  email: string;
  f_name: string | null;
  l_name: string | null;
  /** Null for a student on the roster who is not in a group yet. */
  group_id: number | null;
}
