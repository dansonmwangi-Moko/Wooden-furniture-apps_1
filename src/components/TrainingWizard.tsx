import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  ArrowRight, 
  ArrowLeft, 
  BookOpen, 
  X, 
  CheckCircle2, 
  HelpCircle, 
  Hammer, 
  Keyboard, 
  Upload 
} from "lucide-react";
import { WizardStep } from "../types";

export interface TrainingWizardProps {
  onDismiss: () => void;
  onSetClerkFocus: () => void;
}

export const WIZARD_STEPS: WizardStep[] = [
  {
    title: "Set Up Active Parameters",
    description: "Before logging numbers, type in your Operator/Clerk name and active Location ID (e.g. WH-SEC-3B) in the top configuration strip. Solid validators will illuminate once these parameters are active.",
    badge: "Step 1: Configuration"
  },
  {
    title: "Walk-Through Category Rails",
    description: "Segment materials instantly by clicking on the category filter buttons (e.g., Raw Materials, Sub Assemblies, Parts). Use the search bar for live description or part number queries as you move.",
    badge: "Step 2: Scanning & Filtering"
  },
  {
    title: "Rapid Keyboard Counting",
    description: "Key values using no-delay input fields. Press Arrow Up / Down (or Enter) to move focus instantly across rows without using the mouse! Hit -5 or +5 buttons for quick wholesale counts.",
    badge: "Step 3: Keyboard Speed Keys"
  },
  {
    title: "Direct CSV Overwrites",
    description: "Got scanner worksheets or full logs? Drag and drop physical .csv or .xlsx scanner files directly into the import hub. Run sandboxed review overlaps, and bulk merge safely in one click.",
    badge: "Step 4: Scanner Sheets Upload"
  }
];

export default function TrainingWizard({ onDismiss, onSetClerkFocus }: TrainingWizardProps) {
  const [currentStepIdx, setCurrentStepIdx] = useState(0);

  const prevStep = () => {
    setCurrentStepIdx((prev) => Math.max(prev - 1, 0));
  };

  const nextStep = () => {
    setCurrentStepIdx((prev) => Math.min(prev + 1, WIZARD_STEPS.length - 1));
  };

  const stepIcon = (idx: number) => {
    switch (idx) {
      case 0: return <Hammer className="w-5 h-5 text-amber-600" />;
      case 1: return <HelpCircle className="w-5 h-5 text-amber-600" />;
      case 2: return <Keyboard className="w-5 h-5 text-amber-600" />;
      case 3: return <Upload className="w-5 h-5 text-amber-600" />;
      default: return <BookOpen className="w-5 h-5 text-amber-600" />;
    }
  };

  const activeStep = WIZARD_STEPS[currentStepIdx];

  return (
    <div id="training-wizard-container" className="bg-[#fff7ed] border border-amber-200 p-4 rounded-xl flex flex-col gap-3 shadow-sm relative overflow-hidden transition-all duration-300">
      <div className="absolute right-3 top-3 flex items-center gap-1.5 z-10">
        <button
          onClick={onDismiss}
          className="text-amber-800 opacity-60 hover:opacity-100 text-[10px] uppercase font-bold tracking-tight bg-amber-100 hover:bg-amber-200 px-2 py-1 rounded transition-all cursor-pointer"
          title="Permanently hide training helper"
          id="btn-dismiss-training"
        >
          ✕ Close
        </button>
      </div>

      <div className="flex items-start gap-3">
        <div className="p-2 bg-amber-200 text-amber-800 rounded-lg self-start mt-0.5 shadow-inner shrink-0">
          <BookOpen className="w-4 h-4" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1 flex-wrap pr-16">
            <span className="text-[9px] font-black bg-amber-200 text-amber-900 px-2.5 py-0.5 rounded-full uppercase tracking-wider font-mono">
              {activeStep.badge}
            </span>
            <span className="text-[10px] text-amber-800/80 font-semibold font-mono">
              Step {currentStepIdx + 1} / {WIZARD_STEPS.length}
            </span>
          </div>

          <h3 className="text-xs font-bold text-amber-900 uppercase tracking-wider mt-1.5 flex items-center gap-2">
            {stepIcon(currentStepIdx)}
            {activeStep.title}
          </h3>

          <p className="text-[11px] font-medium leading-tight text-amber-800 mt-2 leading-relaxed">
            {activeStep.description}
          </p>

          <div className="flex items-center justify-between gap-3 mt-4 flex-wrap border-t border-amber-200/55 pt-3">
            <div className="flex items-center gap-1 select-none">
              {WIZARD_STEPS.map((_, i) => (
                <button
                  key={i}
                  onClick={() => setCurrentStepIdx(i)}
                  className={`w-2 h-2 rounded-full transition-all duration-200 ${
                    i === currentStepIdx
                      ? "bg-amber-600 w-4" 
                      : "bg-amber-200 hover:bg-amber-300"
                  }`}
                  aria-label={`Go to wizard step ${i + 1}`}
                />
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={prevStep}
                disabled={currentStepIdx === 0}
                className="p-1 px-2 rounded text-[10px] font-bold text-amber-800 uppercase tracking-wider hover:bg-amber-100 disabled:opacity-40 disabled:pointer-events-none transition-colors border border-amber-200/40 bg-white"
                id="wizard-btn-prev"
              >
                Prev
              </button>
              
              {currentStepIdx < WIZARD_STEPS.length - 1 ? (
                <button
                  onClick={nextStep}
                  className="p-1 px-2.5 rounded text-[10px] font-bold bg-amber-600 hover:bg-amber-700 text-white uppercase tracking-wider transition-all shadow-sm flex items-center gap-1 font-sans cursor-pointer"
                  id="wizard-btn-next"
                >
                  Next
                </button>
              ) : (
                <button
                  onClick={() => {
                    onSetClerkFocus();
                  }}
                  className="p-1 px-2.5 rounded text-[10px] font-bold bg-green-600 hover:bg-green-700 text-white uppercase tracking-wider transition-all shadow-sm flex items-center gap-1.5 font-sans cursor-pointer"
                  id="wizard-btn-solve-setup"
                >
                  Configure
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
