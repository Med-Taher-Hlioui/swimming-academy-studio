/**
 * The owner demonstration workspace (/dashboard, /swimmers, /groups, /attendance, /registrations,
 * /shark-ai, /settings, /roles) is off unless SHARK_DEMO_WORKSPACE=1 is set for the server.
 * Real testers (academy owner, parents, coaches) never see it or a link to it.
 */
export function demoWorkspaceEnabled(env: Readonly<Record<string, string | undefined>> = process.env) {
  return env.SHARK_DEMO_WORKSPACE === "1";
}
