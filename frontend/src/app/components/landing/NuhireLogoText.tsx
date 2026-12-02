type NuhireLogoTextProps = {
  /** Text after "Hire", e.g. "?" for the "What is NUHire?" heading. */
  suffix?: string;
  /** Size, tracking and line height come from the caller, since the mark appears at 32px and 128px. */
  className?: string;
};

/** The "NU" in red, "Hire" in black. Used in the navbar and the About heading. */
export default function NuhireLogoText({ suffix = '', className = '' }: NuhireLogoTextProps) {
  return (
    <span className={`whitespace-nowrap ${className}`}>
      <span className="font-bold text-red-600">NU</span>
      <span className="font-medium text-black">Hire{suffix}</span>
    </span>
  );
}
