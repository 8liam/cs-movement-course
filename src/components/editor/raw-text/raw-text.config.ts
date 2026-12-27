export const RAW_TEXT = {
  title: (id: string) => `${id}.json has something wrong in it`,
  lead: 'Nothing is lost. Put it right here or in your own text editor, and the map opens.',
  problems: 'What is wrong',
  text: 'Text of the file',
  open: 'Save and open the map',
  stillWrong: 'There is still something wrong.',
  outside: 'The file was changed outside, and this is the new text.',
  bothChanged: 'The file was changed outside too. Saving here writes over it.',
} as const;
