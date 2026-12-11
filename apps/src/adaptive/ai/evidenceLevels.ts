import {Skill} from '../types';

export function evidenceLevelLines(skill: Skill): string {
  return Object.entries(skill.evidenceLevels ?? {})
    .map(([level, description]) => `- ${level}: ${description}`)
    .join('\n');
}

/**
 * A skill's evidence levels as prompt lines: the skill named and described,
 * then one line per level. Empty when the skill describes no levels.
 */
export function describeEvidenceLevels(skill: Skill): string {
  const levels = evidenceLevelLines(skill);
  if (!levels) return '';
  return [
    `EVIDENCE LEVELS for the skill "${skill.title}": ${skill.description}`,
    levels,
  ].join('\n');
}
