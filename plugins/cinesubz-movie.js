// ONYX-MD-V2/plugins/cinesubz-movie.js
// Dependencies: npm install cinesubz-scraper
// Note: ONYX-MD-V2's cmd/askButtons API needs to be verified against your actual code

const { searchCineSubz, scrapeCineSubz } = require('cinesubz-scraper');

// Temporary storage for user selection state
const pending = new Map();

// Adjust according to ONYX-MD-V2's actual plugin registration method
// If it uses ESM import, change to: import { cmd } from '../lib/commands.js';
// The following assumes a CommonJS-style registration function
module.exports = function(registerCommand) {
  
  registerCommand({
    name: 'cinesubz',
    category: 'download',
    desc: 'Search CineSubz movies'
  }, async (c) => {
    const query = c.args.join(' ').trim();
    if (!query) return c.reply('Please provide a movie name, e.g.: .cinesubz Avatar');

    await c.reply('🔍 Searching CineSubz...');
    
    try {
      const results = await searchCineSubz(query);
      if (!results || results.length === 0) {
        return c.reply('No related movies found.');
      }

      // Take the first result
      const first = results[0];
      const detail = await scrapeCineSubz(first.url);
      
      // Cache details
      pending.set(c.sender, { detail, timestamp: Date.now() });

      // Extract description (truncate to avoid being too long)
      const desc = (detail.description || 'No description available').slice(0, 300);
      
      // Find 720p and lower quality links
      const links = detail.downloadLinks || [];
      const hd = links.find(l => /720p/i.test(l.quality)) || links[0];
      const sd = links.find(l => /480p|360p|SD/i.test(l.quality)) || links[1] || links[0];

      // Display description + two buttons
      // Note: askButtons signature needs to be adjusted according to ONYX-MD-V2's actual API
      await c.askButtons({
        body: `🎬 *${detail.title}*\n\n${desc}\n\nPlease select quality:`,
        choices: [
          { 
            text: hd ? `720p (${hd.quality})` : '720p', 
            run: (x) => sendFile(x, hd) 
          },
          { 
            text: sd ? `Lower (${sd.quality})` : 'Lower quality', 
            run: (x) => sendFile(x, sd) 
          }
        ]
      });

    } catch (e) {
      await c.reply(`Search failed: ${e.message}`);
    }
  });
};

async function sendFile(c, linkObj) {
  if (!linkObj || !linkObj.directUrl) {
    return c.reply('No download link available for this quality.');
  }

  const url = linkObj.directUrl;
  const quality = linkObj.quality || 'unknown';
  
  // Attempt to send as document (video/mp4)
  // If file exceeds WhatsApp limit, fallback to sending link
  await c.reply(`📤 Sending ${quality} as document...`);
  
  try {
    await c.sock.sendMessage(c.from, {
      document: { url: url },
      mimetype: 'video/mp4',
      fileName: `movie_${quality.replace(/[^a-z0-9]/gi, '_')}.mp4`,
      caption: `🎬 Quality: ${quality}\nSource: CineSubz`
    });
  } catch (e) {
    // If sending fails (may exceed limit), send direct link
    await c.reply(`❌ Document send failed (may exceed WhatsApp limit).\n\nDirect link:\n${url}`);
  }
}
