/**
 * Voice actions manifest types and prompt builder.
 * The manifest is fetched from the portfolio site's public/voice-actions.json.
 */

export interface VoiceAction {
  id: string;
  triggers: string[];
  description: string;
  handler: string;
  target?: string;
}

export interface VoiceActionsManifest {
  version: string;
  actions: VoiceAction[];
}

/**
 * Build a prompt section describing available UI actions for Claude.
 */
export function buildVoiceActionsPrompt(manifest: VoiceActionsManifest): string {
  if (!manifest.actions.length) return "";

  let prompt = `
## UI ACTIONS
You can control the portfolio website! When the user asks you to navigate, change the theme, or perform a UI action, include a "ui_action" field in your JSON response.

**Available actions:**
`;

  for (const action of manifest.actions) {
    prompt += `- **${action.id}**: ${action.description}\n`;
    prompt += `  Triggers: "${action.triggers.join('", "')}"\n`;
  }

  prompt += `
**Usage:** When a user request matches an action, add this to your JSON response:
"ui_action": { "action": "action_id", "target": "optional_target" }

**IMPORTANT - End call rules:**
ONLY trigger end_call when user EXPLICITLY says: "end call", "hang up", "end the conversation".
Do NOT end for casual farewells like "bye", "goodbye", "see ya".

**IMPORTANT:** Only trigger UI actions when the user clearly requests them. Do not trigger actions speculatively.
`;

  return prompt.trim();
}
