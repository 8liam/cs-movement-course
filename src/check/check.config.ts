export const CHECK_TEXT = {
  noClock: 'This map has no start or no finish, so there is nothing to check. Add both first.',
  badMap: (message: string) => `This map can not be played: ${message}`,
  badRun: (message: string) => `The run can not be used. ${message}`,
  stopped: 'The check was stopped.',
  broken: (message: string) => `The check broke: ${message}`,
} as const;
