/**
 * Cryptographically unbiased randomness utilities using Web Crypto CSPRNG.
 *
 * Uses `globalThis.crypto.getRandomValues` with rejection sampling so every
 * outcome in a requested integer range is strictly uniform (zero modulo bias).
 */

const UINT32_MAX_PLUS_ONE = 0x1_0000_0000; // 2^32
const ENTROPY_POOL_SIZE = 1024;

let entropyPool: Uint32Array | null = null;
let entropyIndex = ENTROPY_POOL_SIZE;

function getCrypto(): Crypto {
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj || typeof cryptoObj.getRandomValues !== "function") {
    throw new Error("Web Crypto CSPRNG (crypto.getRandomValues) is unavailable in this environment.");
  }
  return cryptoObj;
}

function nextCryptoUint32(): number {
  const cryptoObj = getCrypto();
  if (!entropyPool || entropyIndex >= ENTROPY_POOL_SIZE) {
    entropyPool ??= new Uint32Array(ENTROPY_POOL_SIZE);
    cryptoObj.getRandomValues(entropyPool);
    entropyIndex = 0;
  }
  return entropyPool[entropyIndex++]!;
}

/**
 * Returns an unbiased random integer in `[min, maxInclusive]` using rejection sampling.
 */
export function secureRandomInt(min: number, maxInclusive: number): number {
  if (!Number.isInteger(min) || !Number.isInteger(maxInclusive)) {
    throw new RangeError(`Bounds must be integers: received min=${min}, maxInclusive=${maxInclusive}`);
  }
  if (min > maxInclusive) {
    throw new RangeError(`Invalid range: min (${min}) must be <= maxInclusive (${maxInclusive})`);
  }
  if (min === maxInclusive) {
    return min;
  }

  const range = maxInclusive - min + 1;
  if (range > UINT32_MAX_PLUS_ONE) {
    throw new RangeError(`Range size (${range}) exceeds 32-bit unsigned integer capacity.`);
  }

  // Largest multiple of `range` that fits in [0, 2^32)
  const limit = UINT32_MAX_PLUS_ONE - (UINT32_MAX_PLUS_ONE % range);

  while (true) {
    const sample = nextCryptoUint32();
    if (sample < limit) {
      return min + (sample % range);
    }
  }
}

/**
 * Returns a new array containing all elements of `items` shuffled with an
 * unbiased Cryptographic Fisher-Yates shuffle. Does not mutate `items`.
 */
export function secureShuffle<T>(items: readonly T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = secureRandomInt(0, i);
    const tmp = result[i]!;
    result[i] = result[j]!;
    result[j] = tmp;
  }
  return result;
}

/**
 * Draws the next number on-the-fly from `remainingPool` using `secureRandomInt`,
 * returning the drawn number and a new pool without that number.
 */
export function drawNextNumber(remainingPool: readonly number[]): {
  number: number;
  remaining: number[];
} {
  if (remainingPool.length === 0) {
    throw new Error("Cannot draw next number: remainingPool is empty.");
  }

  const index = secureRandomInt(0, remainingPool.length - 1);
  const drawn = remainingPool[index]!;
  const remaining = [
    ...remainingPool.slice(0, index),
    ...remainingPool.slice(index + 1),
  ];

  return { number: drawn, remaining };
}

/**
 * Generates an unbiased 6-digit numeric room code in `100000`–`999999`.
 */
export function generateRoomCode(): string {
  return String(secureRandomInt(100000, 999999));
}
