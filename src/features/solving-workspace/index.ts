export { TutorWorkspace } from "./ui/TutorWorkspace";
export {
  HandwritingCanvas,
  type HandwritingCanvasHandle,
} from "./ui/HandwritingCanvas";
export {
  IMPORT_SYSTEM_PROMPT,
  SOCRATIC_SYSTEM_PROMPT,
  WORKED_SOLUTION_SYSTEM_PROMPT,
  buildGuideSystemPrompt,
  buildGuideUserPrompt,
  buildImportUserPrompt,
  formatTutorTurnText,
  isOffTopicStudentText,
  problemSummary,
  studentGaveUp,
} from "./domain/prompts";
export {
  activeSession,
  initialWorkspaceState,
  workspaceReducer,
} from "./domain/reducer";
export type { WorkspaceAction } from "./domain/reducer";
export {
  GUIDE_TEXT_REQUIRED_MESSAGE,
  MODELS_RESPONSE_MESSAGE,
  parseAvailableModelsResponse,
  parseGuideRequest,
} from "./domain/schema";
