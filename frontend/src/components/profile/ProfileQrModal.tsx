'use client';

import React, { useMemo, useState } from 'react';
import { X, Copy, Check, Share2, QrCode } from 'lucide-react';
import { getDefaultAvatar, getMediaUrl } from '../../utils/media';

interface ProfileQrModalProps {
  isOpen: boolean;
  onClose: () => void;
  name: string;
  username: string;
  avatar?: string;
}

// Lightweight QR Code generator (Byte mode, ECC-L, auto version 1..6) for genuine scannable SVG matrices
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a: number, b: number): number {
  return a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(ecLen: number): number[] {
  let poly = [1];
  for (let i = 0; i < ecLen; i++) {
    const next = new Array(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function computeRsEcBytes(data: number[], ecLen: number): number[] {
  const gen = rsGeneratorPoly(ecLen);
  const res = new Array(data.length + ecLen).fill(0);
  for (let i = 0; i < data.length; i++) res[i] = data[i];
  for (let i = 0; i < data.length; i++) {
    const coef = res[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) {
        res[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return res.slice(data.length);
}

const QR_VERSIONS = [
  { version: 1, totalCw: 26, dataCw: 19, ecCw: 7, align: [] as number[] },
  { version: 2, totalCw: 44, dataCw: 34, ecCw: 10, align: [6, 18] },
  { version: 3, totalCw: 70, dataCw: 55, ecCw: 15, align: [6, 22] },
  { version: 4, totalCw: 100, dataCw: 80, ecCw: 20, align: [6, 26] },
  { version: 5, totalCw: 134, dataCw: 108, ecCw: 26, align: [6, 30] },
];

function generateQrMatrix(text: string): number[][] {
  const bytes = Array.from(new TextEncoder().encode(text));
  const spec =
    QR_VERSIONS.find((v) => v.dataCw >= bytes.length + 2) || QR_VERSIONS[QR_VERSIONS.length - 1];
  const size = 17 + spec.version * 4;

  // Encode byte-mode bit stream
  const bits: number[] = [];
  const pushBits = (val: number, count: number) => {
    for (let i = count - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  pushBits(0b0100, 4);
  pushBits(Math.min(bytes.length, spec.dataCw - 2), 8);
  for (let i = 0; i < Math.min(bytes.length, spec.dataCw - 2); i++) {
    pushBits(bytes[i], 8);
  }
  pushBits(0, Math.min(4, spec.dataCw * 8 - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);

  const dataCw: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
    dataCw.push(b);
  }
  const padBytes = [0xec, 0x11];
  let pi = 0;
  while (dataCw.length < spec.dataCw) {
    dataCw.push(padBytes[pi % 2]);
    pi++;
  }
  const ecCw = computeRsEcBytes(dataCw, spec.ecCw);
  const allBits: number[] = [];
  for (const b of [...dataCw, ...ecCw]) {
    for (let i = 7; i >= 0; i--) allBits.push((b >> i) & 1);
  }

  const grid: number[][] = Array.from({ length: size }, () => new Array(size).fill(-1));
  const reserved: boolean[][] = Array.from({ length: size }, () => new Array(size).fill(false));

  const placeFinder = (r0: number, c0: number) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = r0 + r;
        const cc = c0 + c;
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
        reserved[rr][cc] = true;
        if (r === -1 || r === 7 || c === -1 || c === 7) grid[rr][cc] = 0;
        else if (r === 0 || r === 6 || c === 0 || c === 6) grid[rr][cc] = 1;
        else if (r >= 2 && r <= 4 && c >= 2 && c <= 4) grid[rr][cc] = 1;
        else grid[rr][cc] = 0;
      }
    }
  };
  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  // Alignment pattern for versions >= 2
  if (spec.align.length >= 2) {
    const center = spec.align[1];
    for (let r = -2; r <= 2; r++) {
      for (let c = -2; c <= 2; c++) {
        const rr = center + r;
        const cc = center + c;
        reserved[rr][cc] = true;
        grid[rr][cc] = Math.abs(r) === 2 || Math.abs(c) === 2 || (r === 0 && c === 0) ? 1 : 0;
      }
    }
  }

  for (let i = 8; i < size - 8; i++) {
    if (!reserved[6][i]) {
      reserved[6][i] = true;
      grid[6][i] = i % 2 === 0 ? 1 : 0;
    }
    if (!reserved[i][6]) {
      reserved[i][6] = true;
      grid[i][6] = i % 2 === 0 ? 1 : 0;
    }
  }
  reserved[size - 8][8] = true;
  grid[size - 8][8] = 1;

  // Format information slots reserved
  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      reserved[8][i] = true;
      reserved[i][8] = true;
    }
  }
  for (let i = 0; i < 8; i++) {
    reserved[8][size - 1 - i] = true;
    if (i < 7) reserved[size - 1 - i][8] = true;
  }

  // Place data bits zig-zag + mask pattern 0 ((r + c) % 2 === 0)
  let bitIdx = 0;
  let dir = -1;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    let row = dir === -1 ? size - 1 : 0;
    while (row >= 0 && row < size) {
      for (let c = 0; c < 2; c++) {
        const cc = col - c;
        if (!reserved[row][cc]) {
          const bit = bitIdx < allBits.length ? allBits[bitIdx++] : 0;
          grid[row][cc] = (row + cc) % 2 === 0 ? bit ^ 1 : bit;
        }
      }
      row += dir;
    }
    dir *= -1;
  }

  // Format bits for ECC Level L (01) + Mask 0 (000) -> 15-bit BCH string 111011111000100
  const fmtBits = '111011111000100'.split('').map(Number);
  const fCoords1: [number, number][] = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  ];
  const fCoords2: [number, number][] = [
    [size - 1, 8], [size - 2, 8], [size - 3, 8], [size - 4, 8], [size - 5, 8], [size - 6, 8], [size - 7, 8],
    [8, size - 8], [8, size - 7], [8, size - 6], [8, size - 5], [8, size - 4], [8, size - 3], [8, size - 2], [8, size - 1],
  ];
  for (let i = 0; i < 15; i++) {
    grid[fCoords1[i][0]][fCoords1[i][1]] = fmtBits[i];
    grid[fCoords2[i][0]][fCoords2[i][1]] = fmtBits[i];
  }

  return grid;
}

export const ProfileQrModal: React.FC<ProfileQrModalProps> = ({
  isOpen,
  onClose,
  name,
  username,
  avatar,
}) => {
  const [copied, setCopied] = useState(false);

  const profileUrl = useMemo(() => {
    const base =
      typeof window !== 'undefined' && window.location.origin
        ? window.location.origin
        : 'https://app.goreflexa.com';
    return `${base}/profile/${username}`;
  }, [username]);

  const matrix = useMemo(() => generateQrMatrix(profileUrl), [profileUrl]);

  if (!isOpen) return null;

  const handleCopy = () => {
    navigator.clipboard.writeText(profileUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShare = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: `${name} (@${username}) on GoReflexa`,
          text: `Connect with ${name} on GoReflexa`,
          url: profileUrl,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    handleCopy();
  };

  return (
    <div
      data-testid="profile-qr-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4 animate-in fade-in"
    >
      <div className="w-full max-w-sm rounded-3xl border border-[#E3DDD0] bg-[#FAF7F0] p-6 shadow-xl text-center space-y-4">
        <div className="flex items-center justify-between">
          <div className="inline-flex items-center gap-2 text-sm font-extrabold text-[#263746]">
            <QrCode className="h-4 w-4 text-[#174F4B]" />
            <span>Profile QR Code</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR modal"
            className="h-8 w-8 rounded-full bg-[#F5F0E6] border border-[#E3DDD0] flex items-center justify-center text-[#48565C] hover:text-[#263746] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-col items-center">
          <div className="h-14 w-14 rounded-full overflow-hidden border-2 border-[#174F4B] bg-[#DCE7DF]">
            <img
              src={avatar ? getMediaUrl(avatar) : getDefaultAvatar(name)}
              alt={name}
              className="h-full w-full object-cover"
            />
          </div>
          <p className="mt-2 text-base font-extrabold text-[#263746]">{name}</p>
          <p className="text-xs font-semibold text-[#48565C]">@{username}</p>
        </div>

        <div className="mx-auto w-fit rounded-2xl border border-[#E3DDD0] bg-[#FFFFFF] p-4 shadow-xs">
          <svg
            width={196}
            height={196}
            viewBox={`0 0 ${matrix.length + 4} ${matrix.length + 4}`}
            shapeRendering="crispEdges"
            role="img"
            aria-label={`QR code for @${username}`}
          >
            <rect width={matrix.length + 4} height={matrix.length + 4} fill="#FFFFFF" />
            {matrix.map((row, r) =>
              row.map((val, c) =>
                val === 1 ? (
                  <rect key={`${r}-${c}`} x={c + 2} y={r + 2} width={1} height={1} fill="#174F4B" />
                ) : null
              )
            )}
          </svg>
        </div>

        <p className="text-[11px] font-medium text-[#48565C] truncate px-2">{profileUrl}</p>

        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={handleCopy}
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full border border-[#E3DDD0] bg-[#F5F0E6] hover:border-[#174F4B] py-2.5 px-4 text-xs font-bold text-[#263746] transition cursor-pointer"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[#174F4B]" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Link Copied!' : 'Copy Link'}</span>
          </button>
          <button
            type="button"
            onClick={handleShare}
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#174F4B] hover:bg-[#1F635D] py-2.5 px-4 text-xs font-bold text-[#FAF7F0] transition cursor-pointer"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span>Share</span>
          </button>
        </div>
      </div>
    </div>
  );
};
