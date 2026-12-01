import LandingNavbar from './components/landing/LandingNavbar';
import HeroSection from './components/landing/HeroSection';
import AboutSection from './components/landing/AboutSection';
import InterviewerSection from './components/landing/InterviewerSection';
import FeedbackSection from './components/landing/FeedbackSection';
import LandingFooter from './components/landing/LandingFooter';
import LoginErrorPopup from './components/landing/LoginErrorPopup';

// No 'use client' here: the page itself is static and renders on the server.
// Only the pieces that hold state (the FAQ toggles, the role tabs and the
// login error) opt in to the client, inside their own files.
// The design's 4px dots on a 24px grid. The offset puts the first dot where the
// Figma frame has it; an opaque bg-white on a card or step row covers the dots.
export default function Home() {
  return (
    <div className="min-h-screen bg-white bg-[url(/landing/dot-grid.svg)] bg-[position:22px_6px]">
      <LandingNavbar />
      <main>
        <HeroSection />
        <AboutSection />
        <InterviewerSection />
        <FeedbackSection />
      </main>
      <LandingFooter />
      <LoginErrorPopup />
    </div>
  );
}
