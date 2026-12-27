export const MAP_LIST_TEXT = {
  open: 'Maps',
  label: 'Maps of this project',
  fresh: 'New map',
  loading: 'Looking for maps...',
  offline: 'The maps can not be read. Is the server still running?',
  broken: 'has errors',
  copy: 'Copy',
  rename: 'Rename',
  remove: 'Delete',
  newName: 'New name',
  back: 'Back',
  of: (what: string, title: string) => `${what} ${title}`,
} as const;
