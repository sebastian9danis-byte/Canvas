// Wipes the release/ folder before a build so old-version installers don't pile up.
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, 'release');
if (fs.existsSync(dir)) {
  for (const f of fs.readdirSync(dir)) {
    try { fs.rmSync(path.join(dir, f), { recursive: true, force: true }); } catch (e) {}
  }
  console.log('Cleaned release/');
}
