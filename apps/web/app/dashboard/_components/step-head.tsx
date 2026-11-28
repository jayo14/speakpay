import { ChevronLeft } from "lucide-react";

import s from "../dashboard.module.css";
import { SetupDots } from "./setup-dots";

/** Setup header: back (to fix a mistake) · progress dots · optional Skip. */
export function StepHead({ step, onBack, onSkip }: { step: 1 | 2 | 3 | 4 | 5; onBack?: () => void; onSkip?: () => void }) {
  return (
    <div className={s.stepHead}>
      <span>
        {onBack ? (
          <button aria-label="Back" className={s.backBtn} onClick={onBack} type="button">
            <ChevronLeft size={22} strokeWidth={2.25} />
          </button>
        ) : null}
      </span>
      <SetupDots step={step} />
      <span style={{ textAlign: "right" }}>
        {onSkip ? (
          <button className={s.linkBtn} onClick={onSkip} type="button">
            Skip
          </button>
        ) : null}
      </span>
    </div>
  );
}
