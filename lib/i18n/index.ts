import { en } from "./en";

export type MessageKey = keyof typeof en;
export type MessageVars = Record<string, string | number>;

export function interpolate(template: string, vars?: MessageVars): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.hasOwn(vars, name) ? String(vars[name]) : match,
  );
}

export function t(key: MessageKey, vars?: MessageVars): string {
  return interpolate(en[key], vars);
}
