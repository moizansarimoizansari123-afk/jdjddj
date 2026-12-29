import React from 'react';

interface MatchstickEquationProps {
  equation: string;
}

export const MatchstickEquation: React.FC<MatchstickEquationProps> = ({ equation }) => {
  return (
    <div className="w-full h-full bg-[#07090e] flex items-center justify-center px-4 select-none">
      <div className="text-center">
        <div
          className="font-mono font-extrabold tracking-[0.14em] text-amber-300 drop-shadow-[0_0_12px_rgba(251,191,36,0.55)]"
          style={{ fontSize: equation.length > 10 ? 28 : 38, lineHeight: 1.1 }}
        >
          {equation}
        </div>
      </div>
    </div>
  );
};
