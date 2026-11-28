'use client'; // Declares that this page is a client component
import { API_BASE_URL } from '../../lib/api';
import React, { useState, useCallback, useEffect } from 'react';
import { useAuth } from './AuthContext';
import { useSocket } from './socketContext';
import type { Note } from '../../types';
const NotesPage = () => {
  // State variables to manage notes and their visibility
  const [isOpen, setIsOpen] = useState(false);
  const [note, setNote] = useState('');

  const [notes, setNotes] = useState<Note[]>([]);
  const [userEmail, setUserEmail] = useState('');
  const { user } = useAuth();
  // Use the app-wide socket. This component previously called io() at module
  // scope, which opened a SECOND connection per browser tab (the navbar renders
  // it on every page), doubling connection count for the whole class.
  const socket = useSocket();

  useEffect(() => {
    if (user && user.email) {
      setUserEmail(user.email);
    }
  }, [user]);

  const fetchNotes = useCallback(async () => {
    if (!userEmail) return;
    try {
      const response = await fetch(
        `${API_BASE_URL}/notes?user_email=${encodeURIComponent(userEmail)}`,
        {
          credentials: 'include',
        }
      );
      if (!response.ok) throw new Error('Failed to fetch notes');
      const data = await response.json();
      setNotes(data);
    } catch (error) {
      console.error('Error fetching notes:', error);
    }
  }, [userEmail]);

  useEffect(() => {
    fetchNotes();
  }, [fetchNotes]);

  useEffect(() => {
    if (!socket) return;
    // Notes are only erased by a reset, so a plain job change leaves them alone.
    const onJobUpdated = ({ reset }: { reset?: boolean }) => {
      if (reset === false) return;
      setNotes([]);
      setNote('');
    };
    socket.on('jobUpdated', onJobUpdated);
    return () => {
      socket.off('jobUpdated', onJobUpdated);
    };
  }, [socket]);

  const saveNote = async () => {
    if (!note.trim()) return;

    try {
      const response = await fetch(`${API_BASE_URL}/notes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ user_email: userEmail, content: note }),
      });

      if (!response.ok) throw new Error(`Failed to save note: ${userEmail}`);
      const newNote = await response.json();
      setNotes([...notes, newNote]);
      fetchNotes();
      setNote('');
    } catch (error) {
      console.error('Error saving note:', error);
    }
  };

  return (
    // Below sm the navbar has no room for side padding, so the wrapper keeps
    // only its height and the panel spans the screen instead of hanging off it.
    <div className="relative py-4 sm:px-4">
      {/* Toggle Notes Button */}
      <button
        className="bg-neu-red text-white px-2.5 py-2 rounded-md hover:bg-white hover:text-neu-red border-4 border-black transition sm:px-4"
        onClick={() => setIsOpen(!isOpen)}
      >
        ☰ Notes
      </button>

      {isOpen && (
        <div className="fixed inset-x-4 top-[60px] bg-white opacity-100 shadow-lg rounded-lg p-4 border border-gray-300 z-50 sm:absolute sm:inset-x-auto sm:top-14 sm:right-4 sm:w-80">
          {/* Note Input Section */}
          <div className="mb-4">
            <textarea
              placeholder="Enter your notes..."
              className="w-full p-2 border border-gray-300 bg-white text-black rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            <button
              onClick={saveNote}
              className="mt-2 w-full bg-white border border-gray-300 text-black py-2 rounded-md hover:bg-white transition"
            >
              Save Note
            </button>
          </div>

          {/* Display Saved Notes */}
          <div className="mt-4">
            <h2 className="font-bold text-black">Saved Notes:</h2>
            <div className="max-h-60 overflow-y-auto pr-1">
              {notes.length > 0 ? (
                notes.map((n) => (
                  <div key={n.id} className="mt-2 border border-gray-200 rounded-md bg-gray-50">
                    <p className="text-black p-2 max-h-24 overflow-y-auto break-words">
                      {n.content}
                    </p>
                  </div>
                ))
              ) : (
                <p className="text-black mt-2">No notes found.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default NotesPage;
