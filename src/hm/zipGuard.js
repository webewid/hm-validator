const fs = require('fs/promises');
const { bad } = require('../errors');

const MB = 1024 * 1024;

/**
 * Memeriksa struktur .xlsx (file zip) TANPA membongkarnya:
 * membaca daftar isi zip di akhir file, memastikan ini workbook Excel, dan
 * menolak file yang isinya setelah dibongkar terlalu besar (zip-bomb).
 */
async function inspectXlsx(filePath, { maxUncompressedMb = 30, maxEntries = 300 } = {}) {
  const notXlsx = () => bad('Isi berkas bukan file .xlsx yang valid');
  const fh = await fs.open(filePath, 'r');
  try {
    const { size } = await fh.stat();
    if (size < 100) throw notXlsx();
    const head = Buffer.alloc(4);
    await fh.read(head, 0, 4, 0);
    if (head.readUInt32LE(0) !== 0x04034b50) throw notXlsx();

    const tailLen = Math.min(size, 65557);
    const tail = Buffer.alloc(tailLen);
    await fh.read(tail, 0, tailLen, size - tailLen);
    let eocd = -1;
    for (let i = tailLen - 22; i >= 0; i--) {
      if (tail.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw notXlsx();

    const total = tail.readUInt16LE(eocd + 10);
    const cdSize = tail.readUInt32LE(eocd + 12);
    const cdOffset = tail.readUInt32LE(eocd + 16);
    if (total === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) throw bad('Berkas Excel terlalu besar atau tidak didukung');
    if (total === 0 || total > maxEntries || cdSize > 2 * MB || cdOffset + cdSize > size) throw notXlsx();

    const cd = Buffer.alloc(cdSize);
    await fh.read(cd, 0, cdSize, cdOffset);
    let p = 0;
    let sum = 0;
    const names = new Set();
    for (let i = 0; i < total; i++) {
      if (p + 46 > cd.length || cd.readUInt32LE(p) !== 0x02014b50) throw notXlsx();
      sum += cd.readUInt32LE(p + 24);
      const nameLen = cd.readUInt16LE(p + 28);
      const extraLen = cd.readUInt16LE(p + 30);
      const commentLen = cd.readUInt16LE(p + 32);
      names.add(cd.toString('utf8', p + 46, p + 46 + nameLen));
      p += 46 + nameLen + extraLen + commentLen;
    }
    if (sum > maxUncompressedMb * MB) throw bad(`Isi berkas setelah dibongkar melebihi ${maxUncompressedMb} MB`);
    if (!names.has('xl/workbook.xml') || !names.has('[Content_Types].xml')) throw notXlsx();
    return { entries: total, uncompressedBytes: sum };
  } finally {
    await fh.close();
  }
}

module.exports = { inspectXlsx };
