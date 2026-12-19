"use client";

import useCountUp from "@/src/hooks/useCountUp";

interface StatCounterProps {
  value: string | null;
  label: string;
}

export default function StatCounter({
  value,
  label,
}: Readonly<StatCounterProps>) {
  const display = useCountUp(value);

  return (
    <div className="flex w-full min-w-0 flex-col items-center gap-1.5">
      <span className="font-[kanit] font-bold tracking-[0.05em] capitalize text-white text-[28px] sm:text-[32px] lg:text-[40px] leading-tight whitespace-nowrap">
        {display}
      </span>
      <span className="font-[kanit] font-medium tracking-[0.05em] capitalize text-neutral-100 text-[13px] sm:text-[20px] leading-snug text-center">
        {label}
      </span>
    </div>
  );
}
