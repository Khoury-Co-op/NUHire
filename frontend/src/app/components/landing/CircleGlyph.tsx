type CircleGlyphProps = {
  /** A single character: a step number, or "?" for the help button. */
  children: React.ReactNode;
  /** Adds the raised drop shadow the navbar's icon button has; the step numbers sit flat. */
  raised?: boolean;
  /**
   * md: the landing frame's 40px disc with a 32px ring and 24px numeral (the steps).
   * sm: the design system's 36px size with a 28px ring and 15px bold glyph, the
   * App UI scale used for the navbar's "?" so it matches the Help button.
   */
  size?: 'md' | 'sm';
};

const SIZES = {
  md: { disc: 'size-10', ring: 'size-8 text-2xl font-black leading-none' },
  sm: { disc: 'size-9', ring: 'size-7 text-[15px] font-bold leading-6' },
};

/**
 * The red-outlined circle from the Figma "BTN Icons" component: a white disc
 * holding an outlined ring. Purely visual, so the caller decides whether it
 * sits inside a <button> or is just decoration.
 */
export default function CircleGlyph({ children, raised = false, size = 'md' }: CircleGlyphProps) {
  const { disc, ring } = SIZES[size];
  return (
    <span
      // No padding: Figma's padding plus the ring overflows the disc, which
      // flexbox "fixes" by squashing the ring into an oval. Centering gives
      // the same gap without the squash.
      className={`flex ${disc} shrink-0 items-center justify-center rounded-full bg-white ${
        raised ? 'drop-shadow-[0_4px_2px_rgba(0,0,0,0.25)]' : ''
      }`}
    >
      <span
        className={`flex ${ring} shrink-0 items-center justify-center rounded-full border-2 border-red-600 text-red-600`}
      >
        {children}
      </span>
    </span>
  );
}
