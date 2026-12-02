'use client';

import { FaDiscord } from 'react-icons/fa';

const Footer: React.FC = () => {
  return (
    <footer className="sticky bottom-0 z-50 text-center p-2 bg-black text-neu-red">
      <div className="flex items-center justify-center font-extrabold text-sm">
        {/* A new tab, so a student mid-activity does not leave the page. */}
        <a
          href="https://discord.com/invite/jyvzqyJHy6"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center space-x-1 text-neu-red"
        >
          <FaDiscord size={18} />
          <span>Join our Discord</span>
        </a>
      </div>
    </footer>
  );
};

export default Footer;
