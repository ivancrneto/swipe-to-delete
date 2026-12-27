import { File, Paths } from 'expo-file-system';

import { createKeptItems } from './keptItems';

const getFile = () => new File(Paths.document, 'kept-items.txt');

export const keptItems = createKeptItems({
  read() {
    const file = getFile();
    // Unlike textSync, this doesn't reject the whole file over one bad byte.
    return file.exists ? new TextDecoder().decode(file.bytesSync()) : '';
  },
  append(text) {
    const file = getFile();
    if (!file.exists) file.create();
    const handle = file.open();
    try {
      handle.offset = handle.size;
      handle.writeBytes(new TextEncoder().encode(text));
    } finally {
      handle.close();
    }
  },
  clear() {
    const file = getFile();
    if (file.exists) file.delete();
  },
});
