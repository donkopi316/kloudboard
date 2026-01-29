/**
 * Script to clear the localStorage cache for the favorite channels feature
 *
 * Run this in your browser console after applying the database migration:
 * 1. Open your app in the browser
 * 2. Open DevTools (F12)
 * 3. Go to Console tab
 * 4. Paste and run this code
 */

// Clear the cache that's preventing the favorite feature from working
localStorage.removeItem('channel_members_is_starred_exists');

console.log('✅ Cleared favorite channels cache!');
console.log('🔄 Please refresh the page to enable the favorite feature.');
