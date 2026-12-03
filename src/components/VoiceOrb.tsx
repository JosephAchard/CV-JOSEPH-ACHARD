import { Mic } from 'lucide-react';

interface VoiceOrbProps {
  title: string;
  subtitle: string;
  badge: string;
  onClick: () => void;
}

/**
 * The landing page's centrepiece: a living blue orb that opens the voice interview.
 * Layers, back to front: sound ripples, orbiting dots, a soft aura, then the
 * morphing sphere itself (swirl, gloss, microphone and dancing voice bars).
 */
export function VoiceOrb({ title, subtitle, badge, onClick }: VoiceOrbProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${title}. ${subtitle}`}
      className="voice-orb group flex cursor-pointer flex-col items-center text-center focus-visible:outline-none"
    >
      <span className="orb-stage" aria-hidden="true">
        <span className="orb-ripple" style={{ animationDelay: '0s' }} />
        <span className="orb-ripple" style={{ animationDelay: '1.1s' }} />
        <span className="orb-ripple" style={{ animationDelay: '2.2s' }} />

        <span className="orb-orbit">
          <span className="orb-satellite orb-satellite-1" />
          <span className="orb-satellite orb-satellite-2" />
          <span className="orb-satellite orb-satellite-3" />
        </span>

        <span className="orb-aura" />

        <span className="orb-float">
          <span className="orb-body">
            <span className="orb-swirl" />
            <span className="orb-gloss" />
            <span className="orb-core">
              <Mic className="h-10 w-10 sm:h-12 sm:w-12" strokeWidth={2} />
              <span className="orb-bars">
                {[0, 1, 2, 3, 4].map((i) => (
                  <span key={i} className="orb-bar" style={{ animationDelay: `${i * 0.13}s` }} />
                ))}
              </span>
            </span>
          </span>
        </span>

        <span className="orb-badge">
          <span className="orb-live-dot" />
          {badge}
        </span>
      </span>

      <span className="mt-7 font-serif text-[1.75rem] font-semibold leading-tight tracking-[-0.01em] text-[#0B0B12] transition-colors group-hover:text-[#2340E8] sm:text-[2rem]">
        {title}
      </span>
      <span className="mt-2 max-w-[28ch] text-[15px] leading-relaxed text-[#5E5E63]">
        {subtitle}
      </span>
    </button>
  );
}
