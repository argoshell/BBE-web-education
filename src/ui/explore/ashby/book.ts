// The book the Ashby pages follow, and where its scanned pages can be read.

export const BOOK = {
  title: 'Design for a Brain',
  edition: '2nd edition, 1960',
  /** The scan the figures in `book/` were cropped from. */
  scan: 'https://archive.org/details/designforbrainor00ashb',
};

/** Where a page of the scan can be read (the archive numbers leaves from 0). */
export const scanPageUrl = (scanPage: number) => `${BOOK.scan}/page/n${scanPage - 1}/mode/1up`;
