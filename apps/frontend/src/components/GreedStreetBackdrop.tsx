import React from 'react';

/**
 * Rich 1990s-inspired painted 2.5D Monopoly/GREEDSTREET city tabletop backdrop
 * with colorful buildings, streets, floating bills, and a readable dark vignette.
 */
export const GreedStreetBackdrop: React.FC = () => {
  return (
    <div className="gs-backdrop pointer-events-none fixed inset-0 overflow-hidden z-0 bg-[#121629]">
      <svg
        viewBox="0 0 1600 900"
        preserveAspectRatio="xMidYMid slice"
        className="w-full h-full opacity-40"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="gs-sky" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#1e2952" />
            <stop offset="50%" stopColor="#17203d" />
            <stop offset="100%" stopColor="#0f172a" />
          </linearGradient>
          <radialGradient id="gs-sun" cx="50%" cy="22%" r="60%">
            <stop offset="0%" stopColor="#facc15" stopOpacity="0.22" />
            <stop offset="55%" stopColor="#f97316" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#0f172a" stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect width="1600" height="900" fill="url(#gs-sky)" />
        <rect width="1600" height="900" fill="url(#gs-sun)" />

        {/* Subtle Isometric City Grid Roads */}
        <g stroke="#334155" strokeWidth="18" opacity="0.55">
          <line x1="0" y1="740" x2="1600" y2="740" />
          <line x1="0" y1="840" x2="1600" y2="840" />
          <line x1="180" y1="540" x2="180" y2="900" />
          <line x1="1420" y1="540" x2="1420" y2="900" />
        </g>
        <g stroke="#facc15" strokeWidth="3" strokeDasharray="24 22" opacity="0.45">
          <line x1="0" y1="790" x2="1600" y2="790" />
        </g>

        {/* Left City Skyline */}
        <g stroke="#0f172a" strokeWidth="4">
          <rect x="30" y="340" width="110" height="400" rx="8" fill="#ef4444" />
          <rect x="155" y="250" width="120" height="490" rx="8" fill="#3b82f6" />
          <rect x="290" y="420" width="95" height="320" rx="8" fill="#f59e0b" />
          <rect x="90" y="480" width="105" height="260" rx="8" fill="#22c55e" />
        </g>

        {/* Right City Skyline */}
        <g stroke="#0f172a" strokeWidth="4">
          <rect x="1220" y="390" width="100" height="350" rx="8" fill="#ec4899" />
          <rect x="1335" y="230" width="125" height="510" rx="8" fill="#8b5cf6" />
          <rect x="1475" y="330" width="105" height="410" rx="8" fill="#0ea5e9" />
          <rect x="1290" y="500" width="110" height="240" rx="8" fill="#f97316" />
        </g>

        {/* Lit Cartoon Windows */}
        <g fill="#fef08a" opacity="0.8">
          <rect x="55" y="370" width="22" height="22" rx="3" />
          <rect x="95" y="370" width="22" height="22" rx="3" />
          <rect x="55" y="415" width="22" height="22" rx="3" />
          <rect x="180" y="285" width="24" height="24" rx="3" />
          <rect x="225" y="285" width="24" height="24" rx="3" />
          <rect x="180" y="330" width="24" height="24" rx="3" />
          <rect x="1360" y="265" width="24" height="24" rx="3" />
          <rect x="1405" y="265" width="24" height="24" rx="3" />
          <rect x="1360" y="315" width="24" height="24" rx="3" />
          <rect x="1495" y="365" width="22" height="22" rx="3" />
          <rect x="1535" y="365" width="22" height="22" rx="3" />
        </g>

        {/* Tiny Toy Cars on the Street */}
        <g stroke="#0f172a" strokeWidth="3">
          <rect x="240" y="758" width="54" height="24" rx="8" fill="#facc15" />
          <rect x="1260" y="802" width="58" height="24" rx="8" fill="#38bdf8" />
        </g>

        {/* Floating Dollar Bills & Stars */}
        <g opacity="0.7">
          <g transform="translate(120 140) rotate(-18)">
            <rect width="58" height="30" rx="5" fill="#22c55e" stroke="#0f172a" strokeWidth="3" />
            <circle cx="29" cy="15" r="7" fill="#bbf7d0" />
          </g>
          <g transform="translate(1410 130) rotate(16)">
            <rect width="58" height="30" rx="5" fill="#22c55e" stroke="#0f172a" strokeWidth="3" />
            <circle cx="29" cy="15" r="7" fill="#bbf7d0" />
          </g>
          <polygon points="360,120 368,140 390,142 373,156 378,178 360,166 342,178 347,156 330,142 352,140" fill="#facc15" />
          <polygon points="1220,170 1226,184 1242,186 1230,196 1234,212 1220,204 1206,212 1210,196 1198,186 1214,184" fill="#facc15" />
        </g>
      </svg>

      {/* Center Readability Vignette */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 42%, rgba(16, 20, 42, 0.35) 0%, rgba(12, 16, 34, 0.88) 78%)',
        }}
      />
    </div>
  );
};
