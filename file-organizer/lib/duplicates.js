import { EventEmitter } from 'events';
import fs from 'fs/promises';
import { createReadStream } from 'fs';
import path from 'path';
import crypto from 'crypto';

export class DuplicateFinder extends EventEmitter {
  constructor(directory) {
    super();
    this.directory = directory;
    this.duplicates = new Map();
    this.wastedSpace = 0;
  }

  async calculateHash(filePath) {
    return new Promise((resolve, reject) => {
      const hash = crypto.createHash('sha256');
      const stream = createReadStream(filePath);
      
      stream.on('data', chunk => hash.update(chunk));
      stream.on('end', () => resolve(hash.digest('hex')));
      stream.on('error', reject);
    });
  }

  async find() {
    this.emit('scan-start', this.directory);
    
    const files = await fs.readdir(this.directory, { recursive: true });
    const filesBySize = new Map();

    for (const file of files) {
      const fullPath = path.join(this.directory, file);
      
      try {
        const stat = await fs.stat(fullPath);
        if (!stat.isFile()) continue;
        
        if (!filesBySize.has(stat.size)) {
          filesBySize.set(stat.size, []);
        }
        filesBySize.get(stat.size).push({ path: fullPath, size: stat.size });
      } catch (err) {
        if (err.code !== 'ENOENT' && err.code !== 'EACCES') {
          throw err;
        }
      }
    }

    const hashMap = new Map();
    let processed = 0;
    const toProcess = [...filesBySize.values()].filter(arr => arr.length > 1).flat();
    const total = toProcess.length;

    for (const fileInfo of toProcess) {
      try {
        const hash = await this.calculateHash(fileInfo.path);
        
        if (!hashMap.has(hash)) {
          hashMap.set(hash, []);
        }
        hashMap.get(hash).push(fileInfo);
        
        processed++;
        this.emit('file-processed', { current: processed, total, path: fileInfo.path });
      } catch (err) {
        if (err.code !== 'EACCES') {
          throw err;
        }
      }
    }

    for (const [hash, fileList] of hashMap) {
      if (fileList.length > 1) {
        this.duplicates.set(hash, fileList);
        const size = fileList[0].size;
        this.wastedSpace += size * (fileList.length - 1);
      }
    }

    this.emit('duplicates-found', { 
      groups: this.duplicates.size, 
      wastedSpace: this.wastedSpace 
    });
    
    return { duplicates: this.duplicates, wastedSpace: this.wastedSpace };
  }
}
