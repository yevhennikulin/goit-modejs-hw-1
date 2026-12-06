import { EventEmitter } from 'events';
import fs from 'fs/promises';
import path from 'path';

export class Cleanup extends EventEmitter {
  constructor(directory, olderThanDays, confirm = false) {
    super();
    this.directory = directory;
    this.olderThanDays = olderThanDays;
    this.confirm = confirm;
    this.found = [];
    this.deleted = 0;
    this.freedSpace = 0;
  }

  async cleanup() {
    this.emit('cleanup-start', { directory: this.directory, olderThan: this.olderThanDays });
    
    const files = await fs.readdir(this.directory, { recursive: true });
    const now = Date.now();
    const threshold = this.olderThanDays * 24 * 60 * 60 * 1000;

    for (const file of files) {
      const fullPath = path.join(this.directory, file);
      
      try {
        const stat = await fs.stat(fullPath);
        if (!stat.isFile()) continue;
        
        const age = now - stat.mtime.getTime();
        
        if (age > threshold) {
          this.found.push({ path: fullPath, size: stat.size, mtime: stat.mtime });
          this.emit('file-found', { path: fullPath, size: stat.size, age: Math.floor(age / (24 * 60 * 60 * 1000)) });
          
          if (this.confirm) {
            await fs.unlink(fullPath);
            this.deleted++;
            this.freedSpace += stat.size;
            this.emit('file-deleted', { path: fullPath, size: stat.size });
          }
        }
      } catch (err) {
        if (err.code !== 'ENOENT' && err.code !== 'EACCES') {
          throw err;
        }
      }
    }

    this.emit('cleanup-complete', { 
      found: this.found.length, 
      deleted: this.deleted, 
      freedSpace: this.freedSpace,
      dryRun: !this.confirm
    });
    
    return { found: this.found, deleted: this.deleted, freedSpace: this.freedSpace };
  }
}
