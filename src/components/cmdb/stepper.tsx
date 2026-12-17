import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export function Stepper({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol className="flex flex-wrap items-center gap-x-2 gap-y-2 text-sm">
      {steps.map((s, i) => (
        <li
          key={s}
          aria-current={i === current ? "step" : undefined}
          className={cn("flex items-center gap-2", i > current && "text-muted-foreground")}
        >
          <span
            className={cn(
              "grid size-6 place-items-center rounded-full border text-xs",
              i === current && "border-primary bg-primary text-primary-foreground",
              i < current && "border-ok/50 text-ok",
            )}
          >
            {i < current ? <Check className="size-3.5" /> : i + 1}
          </span>
          {s}
          {i < steps.length - 1 && <span className="mx-1 h-px w-5 bg-border" />}
        </li>
      ))}
    </ol>
  );
}
