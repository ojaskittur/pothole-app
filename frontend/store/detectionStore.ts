import { create } from "zustand";
import { Detection } from "../services/detectionService";

interface DetectionState {
  detections: Detection[];
  currentDetection: Detection | null;
  setDetections: (d: Detection[]) => void;
  setCurrentDetection: (d: Detection | null) => void;
  prependDetection: (d: Detection) => void;
}

export const useDetectionStore = create<DetectionState>((set) => ({
  detections: [],
  currentDetection: null,
  setDetections: (detections) => set({ detections }),
  setCurrentDetection: (currentDetection) => set({ currentDetection }),
  prependDetection: (d) =>
    set((s) => ({ detections: [d, ...s.detections] })),
}));
