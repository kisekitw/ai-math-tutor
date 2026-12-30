"use client";

import {
  GRADE_GROUPS,
  GUIDANCE_MODES,
  TUTOR_PERSONAS,
} from "../domain/settings";
import type {
  GradeLevel,
  GuidanceMode,
  ModelOption,
  TutorPersona,
  TutorSettings,
} from "@/features/shared/domain";

export function SettingsModal({
  open,
  settings,
  models,
  onChange,
  onClose,
}: {
  open: boolean;
  settings: TutorSettings;
  models: ModelOption[];
  onChange: (settings: TutorSettings) => void;
  onClose: () => void;
}) {
  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-20 flex items-end justify-center bg-[rgb(38_35_32_/_0.35)] p-2 md:items-center md:p-3"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ai-settings-title"
        data-testid="ai-settings-modal"
        className="max-h-[calc(100dvh-1rem)] w-full max-w-lg overflow-y-auto rounded-[10px] border border-[var(--border)] bg-[var(--surface)] p-3 shadow-lg md:p-4"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-3 flex items-center gap-2">
          <h2 id="ai-settings-title" className="mr-auto text-lg font-medium">
            AI 設定
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[6px] border border-[var(--border)] px-3 text-sm"
          >
            關閉
          </button>
        </div>

        <label className="mb-3 flex flex-col gap-2 text-sm">
          年級
          <select
            aria-label="年級"
            value={settings.grade}
            onChange={(event) =>
              onChange({
                ...settings,
                grade: event.target.value as GradeLevel,
              })
            }
            className="min-h-11 rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-3"
          >
            {GRADE_GROUPS.map((group) => (
              <optgroup key={group.label} label={group.label}>
                {group.grades.map((grade) => (
                  <option key={grade.id} value={grade.id}>
                    {grade.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>

        <fieldset className="mb-3">
          <legend className="mb-2 text-sm">引導強度</legend>
          <div className="grid gap-2">
            {GUIDANCE_MODES.map((mode) => {
              const selected = settings.guidanceMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() =>
                    onChange({
                      ...settings,
                      guidanceMode: mode.id as GuidanceMode,
                    })
                  }
                  className={`flex min-h-11 flex-col items-start rounded-[10px] border px-3 py-1.5 text-left ${
                    selected
                      ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                      : "border-[var(--border)] bg-[var(--surface)]"
                  }`}
                >
                  <span className="text-sm font-medium">{mode.label}</span>
                  <span className="text-sm text-[var(--ink-soft)]">
                    {mode.description}
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="mb-3">
          <legend className="mb-2 text-sm">AI 聊天風格</legend>
          <div className="grid gap-2">
            {TUTOR_PERSONAS.map((persona) => {
              const selected = settings.persona === persona.id;
              return (
                <button
                  key={persona.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() =>
                    onChange({
                      ...settings,
                      persona: persona.id as TutorPersona,
                    })
                  }
                  className={`flex min-h-11 flex-col items-start rounded-[10px] border px-3 py-1.5 text-left ${
                    selected
                      ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                      : "border-[var(--border)] bg-[var(--surface)]"
                  }`}
                >
                  <span className="text-sm font-medium">{persona.label}</span>
                  <span className="text-sm text-[var(--ink-soft)]">
                    {persona.description}
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-sm">AI 模型</legend>
          {models.length === 0 ? (
            <p className="text-sm text-[var(--ink-soft)]">目前沒有可用的模型。</p>
          ) : (
            <div className="grid gap-2">
              {models.map((model) => {
                const selected =
                  (settings.modelId ?? models[0]?.id) === model.id;
                return (
                  <button
                    key={model.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() =>
                      onChange({
                        ...settings,
                        modelId: model.id,
                      })
                    }
                    className={`inline-flex min-h-11 items-center rounded-[10px] border px-3 text-left text-sm ${
                      selected
                        ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                        : "border-[var(--border)] bg-[var(--surface)]"
                    }`}
                  >
                    {model.label}
                  </button>
                );
              })}
            </div>
          )}
        </fieldset>
      </div>
    </div>
  );
}
