export interface ComparedTime {
  readonly text: string;
  readonly state: 'ahead' | 'behind' | 'even';
}
