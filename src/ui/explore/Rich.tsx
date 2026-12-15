// Text from the catalog with *asterisks* for italics (book titles, species names).

import { Fragment } from 'react';

export function Rich({ text }: { text: string }) {
  return <>{text.split(/\*([^*]+)\*/).map((part, k) => (k % 2 ? <i key={k}>{part}</i> : <Fragment key={k}>{part}</Fragment>))}</>;
}
