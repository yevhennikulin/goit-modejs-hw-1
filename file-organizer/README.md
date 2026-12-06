# file-organizer

CLI утиліта для роботи з файлами. Дозволяє сканувати директорії, шукати дублікати, сортуватии файли по категоріях та видаляти старі файли.

## Встановлення

Потрібен Node.js версії 18 або новіше.

```bash
git clone https://github.com/username/goit-nodejs-hw-01.git
cd goit-nodejs-hw-01/file-organizer
npm install
```

## Використання

### scan

Сканує директорію і показує статистику: кількість файлів, розмір, групуваня по розширенню, вік файлів, топ 3 найбільших і найстаріший файл.

```bash
node file-organizer.js scan /path/to/directory
```

Приклад виводу:
```
Scanning: /Users/user/Downloads

Scan complete!
Total files: 156
Total size: 2.34 GB

By extension:
  .pdf: 45 files, 234.56 MB
  .jpg: 67 files, 1.2 GB
  .zip: 12 files, 456.78 MB

By age:
  Last 7 days: 23
  Last 30 days: 45
  Last 90 days: 56
  Older: 32
```

### duplicates

Шукає дублікати файлів використовуючи SHA256 хеші. Спочатку групує файли по розміру, потім хешує тільки файли з однаковим розміром, що працює швидше.

```bash
node file-organizer.js duplicates /path/to/directory
```

Показує групи дублікатів і скільки місця вони займають.

### organize

Копіює файли в вихідну директорію, сортуючи по категоріях: Documents, Images, Videos, Audio, Archives, Code, Other.

```bash
node file-organizer.js organize /path/to/source --output /path/to/destination
```

Для файлів більше 10 МБ використовує streams замість звичайного копіювання. Якщо файл з такою назвою вже існує, додає номер в дужках: file(1).pdf, file(2).pdf і тд.

### cleanup

Шукає файли старіше вказаної кількості днів. По замовчуванню працює в режимі dry run, тобто тільки показує файли але не видаляє.

```bash
node file-organizer.js cleanup /path/to/directory --older-than 90
```

Щоб реально видалити файли треба додати флаг confirm:

```bash
node file-organizer.js cleanup /path/to/directory --older-than 90 --confirm
```

## Структура проекту

```
file-organizer/
  file-organizer.js    Головний файл, точка входу, парсинг аргументів
  lib/
    scanner.js         Клас Scanner для сканування директорій
    duplicates.js      Клас DuplicateFinder для пошуку дублікатів
    organizer.js       Клас Organizer для сортування файлів
    cleanup.js         Клас Cleanup для видалення старих файлів
  package.json         Залежності та конфігурація
  README.md            Документація
```

## Події

Всі класи наслідують EventEmitter і генерують події для відслідковування прогресу:

Scanner: scan-start, file-found, scan-complete
DuplicateFinder: scan-start, file-processed, duplicates-found  
Organizer: organize-start, copy-start, copy-complete, copy-error, organize-complete
Cleanup: cleanup-start, file-found, file-deleted, cleanup-complete

## Обробка помилок

Програма обробляє помилки ENOENT, коли директорія не знайдена, та EACCES, коли немає прав доступу. При помилці виводить повідомленя і завершується з кодом 1.

## Автор

Yevhen Nikulin, GoIT Neoversity
