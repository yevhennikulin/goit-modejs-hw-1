import { EventEmitter } from 'events';
import fs from 'fs/promises';
import { createReadStream, createWriteStream } from 'fs';
import { pipeline } from 'stream/promises';
import path from 'path';

const CATEGORIES = {
  Documents: ['.pdf', '.doc', '.docx', '.txt', '.xls', '.xlsx', '.ppt', '.pptx', '.odt'],
  Images: ['.jpg', '.jpeg', '.png', '.gif', '.bmp', '.svg', '.webp', '.ico'],
  Videos: ['.mp4', '.avi', '.mkv', '.mov', '.wmv', '.flv', '.webm'],
  Audio: ['.mp3', '.wav', '.flac', '.aac', '.ogg', '.wma'],
  Archives: ['.zip', '.rar', '.7z', '.tar', '.gz', '.bz2'],
  Code: ['.js', '.ts', '.py', '.java', '.c', '.cpp', '.h', '.css', '.html', '.json', '.xml']
};

const SIZE_THRESHOLD = 10 * 1024 * 1024;

export class Organizer extends EventEmitter {
  constructor(sourceDir, outputDir) {
    super();
    this.sourceDir = sourceDir;
    this.outputDir = outputDir;
    this.copied = 0;
    this.errors = 0;
  }

  getCategory(ext) {
    for (const [category, extensions] of Object.entries(CATEGORIES)) {
      if (extensions.includes(ext.toLowerCase())) {
        return category;
      }
    }
    return 'Other';
  }

  async getUniquePath(destPath) {
    let finalPath = destPath;
    let counter = 1;
    
    while (true) {
      try {
        await fs.access(finalPath);
        const ext = path.extname(destPath);
        const base = path.basename(destPath, ext);
        const dir = path.dirname(destPath);
        finalPath = path.join(dir, `${base}(${counter})${ext}`);
        counter++;
      } catch {
        return finalPath;
      }
    }
  }

  async organize() {
    this.emit('organize-start', this.sourceDir);
    
    const files = await fs.readdir(this.sourceDir, { recursive: true });
    const total = files.length;
    let current = 0;

    for (const file of files) {
      const sourcePath = path.join(this.sourceDir, file);
      current++;
      
      try {
        const stat = await fs.stat(sourcePath);
        if (!stat.isFile()) continue;

        const ext = path.extname(file);
        const category = this.getCategory(ext);
        const categoryDir = path.join(this.outputDir, category);
        
        await fs.mkdir(categoryDir, { recursive: true });
        
        let destPath = path.join(categoryDir, path.basename(file));
        destPath = await this.getUniquePath(destPath);

        this.emit('copy-start', { source: sourcePath, dest: destPath, current, total });

        if (stat.size >= SIZE_THRESHOLD) {
          await pipeline(
            createReadStream(sourcePath),
            createWriteStream(destPath)
          );
        } else {
          await fs.copyFile(sourcePath, destPath);
        }

        this.copied++;
        this.emit('copy-complete', { source: sourcePath, dest: destPath });
      } catch (err) {
        this.errors++;
        this.emit('copy-error', { path: sourcePath, error: err.message });
      }
    }

    this.emit('organize-complete', { copied: this.copied, errors: this.errors });
    return { copied: this.copied, errors: this.errors };
  }
}
