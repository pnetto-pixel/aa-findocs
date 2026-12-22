import { bookHandler } from '../lib/books.js';
import { handleHoldingsPreferences } from '../lib/holdings-preferences.js';
import { handleBackup } from '../lib/backup.js';

export default bookHandler('holdings', {preferences:handleHoldingsPreferences, backup:handleBackup});
