#!/usr/bin/env node

import { Scanner } from './lib/scanner.js';
import { DuplicateFinder } from './lib/duplicates.js';
import { Organizer } from './lib/organizer.js';
import { Cleanup } from './lib/cleanup.js';

function formatSize(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + ' KB';
  if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
}

function drawProgressBar(current, total, width = 30) {
  const percent = Math.round((current / total) * 100);
  const filled = Math.round((current / total) * width);
  const bar = '█'.repeat(filled) + '░'.repeat(width - filled);
  process.stdout.write(`\r[${bar}] ${percent}% (${current}/${total})`);
}

function parseArgs(args) {
  const result = { command: null, directory: null, options: {} };
  
  result.command = args[0];
  result.directory = args[1];
  
  for (let i = 2; i < args.length; i++) {
    if (args[i] === '--output' && args[i + 1]) {
      result.options.output = args[++i];
    } else if (args[i] === '--older-than' && args[i + 1]) {
      result.options.olderThan = parseInt(args[++i], 10);
    } else if (args[i] === '--confirm') {
      result.options.confirm = true;
    }
  }
  
  return result;
}

async function runScan(directory) {
  const scanner = new Scanner(directory);
  
  scanner.on('scan-start', dir => {
    console.log(`Scanning: ${dir}\n`);
  });
  
  scanner.on('scan-complete', stats => {
    console.log('\n\nScan complete!');
    console.log(`Total files: ${stats.totalFiles}`);
    console.log(`Total size: ${formatSize(stats.totalSize)}`);
    
    console.log('\nBy extension:');
    for (const [ext, data] of stats.byExtension) {
      console.log(`  ${ext}: ${data.count} files, ${formatSize(data.totalSize)}`);
    }
    
    console.log('\nBy age:');
    console.log(`  Last 7 days: ${stats.byAge.week}`);
    console.log(`  Last 30 days: ${stats.byAge.month}`);
    console.log(`  Last 90 days: ${stats.byAge.quarter}`);
    console.log(`  Older: ${stats.byAge.older}`);
    
    console.log('\nTop 3 largest:');
    stats.top3.forEach((f, i) => {
      console.log(`  ${i + 1}. ${f.path} (${formatSize(f.size)})`);
    });
    
    if (stats.oldest) {
      console.log(`\nOldest file: ${stats.oldest.path}`);
      console.log(`  Modified: ${stats.oldest.mtime.toLocaleDateString()}`);
    }
  });
  
  let count = 0;
  scanner.on('file-found', () => {
    count++;
    if (count % 10 === 0) {
      process.stdout.write(`\rFiles found: ${count}`);
    }
  });
  
  await scanner.scan();
}

async function runDuplicates(directory) {
  const finder = new DuplicateFinder(directory);
  
  finder.on('scan-start', dir => {
    console.log(`Searching for duplicates in: ${dir}\n`);
  });
  
  finder.on('file-processed', ({ current, total }) => {
    drawProgressBar(current, total);
  });
  
  finder.on('duplicates-found', ({ groups, wastedSpace }) => {
    console.log(`\n\nFound ${groups} groups of duplicates`);
    console.log(`Wasted space: ${formatSize(wastedSpace)}`);
  });
  
  const result = await finder.find();
  
  if (result.duplicates.size > 0) {
    console.log('\nDuplicate groups:');
    for (const [hash, files] of result.duplicates) {
      console.log(`\n  Hash: ${hash.substring(0, 16)}...`);
      console.log(`  Size: ${formatSize(files[0].size)}`);
      files.forEach(f => console.log(`    ${f.path}`));
    }
  }
}

async function runOrganize(sourceDir, outputDir) {
  if (!outputDir) {
    console.error('Error: --output directory is required');
    process.exit(1);
  }
  
  const organizer = new Organizer(sourceDir, outputDir);
  
  organizer.on('organize-start', dir => {
    console.log(`Organizing files from: ${dir}\n`);
  });
  
  organizer.on('copy-start', ({ current, total }) => {
    drawProgressBar(current, total);
  });
  
  organizer.on('copy-error', ({ path, error }) => {
    console.log(`\nError copying ${path}: ${error}`);
  });
  
  organizer.on('organize-complete', ({ copied, errors }) => {
    console.log(`\n\nOrganization complete!`);
    console.log(`Copied: ${copied} files`);
    console.log(`Errors: ${errors}`);
  });
  
  await organizer.organize();
}

async function runCleanup(directory, olderThan, confirm) {
  if (!olderThan) {
    console.error('Error: --older-than N is required');
    process.exit(1);
  }
  
  const cleanup = new Cleanup(directory, olderThan, confirm);
  
  cleanup.on('cleanup-start', ({ directory, olderThan }) => {
    console.log(`Cleanup in: ${directory}`);
    console.log(`Files older than: ${olderThan} days`);
    console.log(confirm ? 'Mode: DELETE' : 'Mode: DRY RUN\n');
  });
  
  cleanup.on('file-found', ({ path, size, age }) => {
    console.log(`Found: ${path} (${formatSize(size)}, ${age} days old)`);
  });
  
  cleanup.on('file-deleted', ({ path }) => {
    console.log(`Deleted: ${path}`);
  });
  
  cleanup.on('cleanup-complete', ({ found, deleted, freedSpace, dryRun }) => {
    console.log(`\nCleanup complete!`);
    console.log(`Found: ${found} files`);
    if (dryRun) {
      console.log('No files deleted (dry run)');
      console.log(`Would free: ${formatSize(freedSpace)}`);
      console.log('\nRun with --confirm to delete files');
    } else {
      console.log(`Deleted: ${deleted} files`);
      console.log(`Freed: ${formatSize(freedSpace)}`);
    }
  });
  
  await cleanup.cleanup();
}

async function main() {
  const args = process.argv.slice(2);
  
  if (args.length < 2) {
    console.log('Usage: node file-organizer.js <command> <directory> [options]');
    console.log('\nCommands:');
    console.log('  scan <dir>                    Scan directory and show statistics');
    console.log('  duplicates <dir>              Find duplicate files');
    console.log('  organize <dir> --output <out> Organize files by category');
    console.log('  cleanup <dir> --older-than N  Find/delete old files');
    console.log('\nOptions:');
    console.log('  --output <dir>     Output directory for organize');
    console.log('  --older-than <N>   Age in days for cleanup');
    console.log('  --confirm          Actually delete files (cleanup)');
    process.exit(1);
  }
  
  const { command, directory, options } = parseArgs(args);
  
  try {
    switch (command) {
      case 'scan':
        await runScan(directory);
        break;
      case 'duplicates':
        await runDuplicates(directory);
        break;
      case 'organize':
        await runOrganize(directory, options.output);
        break;
      case 'cleanup':
        await runCleanup(directory, options.olderThan, options.confirm);
        break;
      default:
        console.error(`Unknown command: ${command}`);
        process.exit(1);
    }
  } catch (err) {
    if (err.code === 'ENOENT') {
      console.error(`Error: Directory not found: ${directory}`);
    } else if (err.code === 'EACCES' || err.code === 'EPERM') {
      console.error(`Error: Permission denied: ${directory}`);
      console.error('Try: System Settings > Privacy & Security > Full Disk Access > add Terminal');
    } else {
      console.error(`Error: ${err.message}`);
    }
    process.exit(1);
  }
}

main();
