import { API_BASE_URL } from './api';

/**
 * Moves a student to another group in their class. The server clears the
 * student's confirmations and finished steps from the group they leave.
 * Resolves to null once moved, or to the reason it failed, ready to show.
 */
export async function reassignStudent(
  email: string,
  newGroupId: number,
  classId: string | number
): Promise<string | null> {
  try {
    const response = await fetch(`${API_BASE_URL}/groups/reassign-student`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ email, new_group_id: newGroupId, class_id: classId }),
    });
    if (response.ok) return null;
    const body: { error?: string } = await response.json().catch(() => ({}));
    return body.error || 'The student could not be moved.';
  } catch (error) {
    console.error('Error reassigning student:', error);
    return 'The server could not be reached. Check your connection and try again.';
  }
}
