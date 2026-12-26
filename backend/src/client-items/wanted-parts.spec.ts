import { MAX_WANTED, parseWanted } from './wanted-parts';

describe('parseWanted', () => {
  it('reads a shelf, with or without the words a name must carry', () => {
    expect(parseWanted('contactors,rope-attachments~شداد,oils-and-lubricants~زيت تروس')).toEqual([
      { shelf: 'contactors', words: [] },
      { shelf: 'rope-attachments', words: ['شداد'] },
      { shelf: 'oils-and-lubricants', words: ['زيت', 'تروس'] },
    ]);
  });

  it('reads the repeated form, in order', () => {
    expect(parseWanted(['relays', 'relays~قاعدة']).map((w) => w?.words)).toEqual([[], ['قاعدة']]);
  });

  it('keeps the place of what is not a shelf, and reads nothing from it', () => {
    expect(parseWanted("doors,../etc,DOORS,a'b,door-locks")).toEqual([{ shelf: 'doors', words: [] }, null, null, null, { shelf: 'door-locks', words: [] }]);
  });

  it('is bounded, and empty when nothing is asked', () => {
    expect(parseWanted(Array.from({ length: 40 }, () => 'doors').join(','))).toHaveLength(MAX_WANTED);
    expect(parseWanted(undefined)).toEqual([]);
    expect(parseWanted('doors~a b c d e f')[0]?.words).toHaveLength(4);
  });
});
