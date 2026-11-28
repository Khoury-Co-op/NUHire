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
export default function Home() {
  return (
    <div className="min-h-screen bg-white">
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
