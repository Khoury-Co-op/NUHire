import { embedUrl } from '@/lib/interviewRating';
import type { InterviewCandidate } from '@/types';

// The dark player card from the Figma, around the candidate's recorded
// interview. Videos are YouTube embeds, so the controls are YouTube's own.
export default function InterviewVideo({ candidate }: { candidate: InterviewCandidate }) {
  const title = `${candidate.name} · Interview`;
  return (
    <section
      aria-label={title}
      className="flex flex-col gap-3 rounded-2xl bg-gray-900 p-4 shadow-card"
    >
      <h2 className="text-[17px] font-bold leading-6 text-white">{title}</h2>
      <div className="aspect-video w-full overflow-hidden rounded-[10px] bg-black">
        {candidate.video_path ? (
          <iframe
            // A new candidate gets a fresh player rather than the last one's position.
            key={candidate.resume_id}
            title={title}
            className="size-full"
            src={embedUrl(candidate.video_path)}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
        ) : (
          <p className="flex size-full items-center justify-center text-[13px] leading-5 text-gray-400">
            This candidate has no interview video. Ask your instructor.
          </p>
        )}
      </div>
    </section>
  );
}
