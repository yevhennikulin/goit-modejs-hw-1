import { EventEmitter } from 'events';
import fs from 'fs/promises';
import path from 'path';

export class Scanner extends EventEmitter {
  constructor(directory) {
    super();
    this.directory = directory;
    this.stats = {
      totalFiles: 0,
      totalSize: 0,
      byExtension: new Map(),
      byAge: { week: 0, month: 0, quarter: 0, older: 0 },
      oldest: null,
      top3: []
    };
  }

  async scan() {
    this.emit('scan-start', this.directory);
    
    const files = await fs.readdir(this.directory, { recursive: true });
    const now = Date.now();
    const allFiles = [];

    for (const file of files) {
      const fullPath = path.join(this.directory, file);
      
      try {
        const stat = await fs.stat(fullPath);
        
        if (!stat.isFile()) continue;
        
        this.stats.totalFiles++;
        this.stats.totalSize += stat.size;
        
        const ext = path.extname(file).toLowerCase() || 'no extension';
        if (!this.stats.byExtension.has(ext)) {
          this.stats.byExtension.set(ext, { count: 0, totalSize: 0 });
        }
        const extStats = this.stats.byExtension.get(ext);
        extStats.count++;
        extStats.totalSize += stat.size;

        const ageInDays = (now - stat.mtime.getTime()) / (1000 * 60 * 60 * 24);
        if (ageInDays <= 7) {
          this.stats.byAge.week++;
        } else if (ageInDays <= 30) {
          this.stats.byAge.month++;
        } else if (ageInDays <= 90) {
          this.stats.byAge.quarter++;
        } else {
          this.stats.byAge.older++;
        }

        allFiles.push({ path: fullPath, size: stat.size, mtime: stat.mtime });
        
        this.emit('file-found', { path: fullPath, size: stat.size });
      } catch (err) {
        if (err.code !== 'ENOENT') {
          throw err;
        }
      }
    }

    allFiles.sort((a, b) => b.size - a.size);
    this.stats.top3 = allFiles.slice(0, 3);

    allFiles.sort((a, b) => a.mtime.getTime() - b.mtime.getTime());
    this.stats.oldest = allFiles[0] || null;

    this.emit('scan-complete', this.stats);
    return this.stats;
  }
}
