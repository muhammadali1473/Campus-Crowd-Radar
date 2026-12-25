// Quick checks for the matching rules: node scripts/test-match.mjs
import assert from 'node:assert/strict'
import { bestMatch, distance, eyeAspectRatio, findDuplicate, Verifier, MATCH_THRESHOLD } from '../src/lib/match.ts'

const rnd = (seed) => { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647 }
const face = (seed) => { const r = rnd(seed); return Array.from({ length: 128 }, () => r() - 0.5) }
const noisy = (v, amount, seed) => { const r = rnd(seed); return v.map((x) => x + (r() - 0.5) * amount) }

const ali = face(1), sara = face(2)
const gallery = [{ id: 'ali', name: 'Ali', descriptors: [ali, noisy(ali, 0.05, 9)] }, { id: 'sara', name: 'Sara', descriptors: [sara] }]

assert.equal(distance(ali, ali), 0)
assert.equal(bestMatch(noisy(ali, 0.1, 5), gallery)?.id, 'ali', 'same person with small noise is matched')
assert.equal(bestMatch(noisy(sara, 0.1, 6), gallery)?.id, 'sara', 'second student is matched to the right person')
assert.equal(bestMatch(face(777), gallery), null, 'a stranger is rejected')
assert.ok(distance(ali, sara) > MATCH_THRESHOLD, 'different people are far apart')

const eye = (h) => [{ x: 0, y: 0 }, { x: 1, y: -h }, { x: 2, y: -h }, { x: 3, y: 0 }, { x: 2, y: h }, { x: 1, y: h }]
assert.ok(eyeAspectRatio(eye(0.5)) > 0.26, 'open eye')
assert.ok(eyeAspectRatio(eye(0.1)) < 0.21, 'closed eye')

// needs 3 frames and one blink
let v = new Verifier(true)
assert.equal(v.update('ali', 0.3, 0).ok, false)
assert.equal(v.update('ali', 0.3, 100).ok, false, 'no blink yet, a photo would stop here')
v.update('ali', 0.15, 200)
assert.equal(v.update('ali', 0.3, 300).ok, true, 'blink then open accepts')

v = new Verifier(false)
v.update('b', 0.3, 0); v.update('b', 0.3, 100)
assert.equal(v.update('b', 0.3, 200).ok, true, 'without the blink rule 3 frames are enough')

v = new Verifier(true)
v.update('c', 0.3, 0); v.update('c', 0.15, 100); v.update('c', 0.3, 200)
assert.equal(v.update('c', 0.3, 5000).ok, false, 'a gap of over 2 seconds resets the count')

// registering a face that already belongs to someone else
assert.equal(findDuplicate([noisy(ali, 0.1, 21)], gallery, 'sara')?.id, 'ali', 'a new student with Ali face is refused')
assert.equal(findDuplicate([noisy(ali, 0.1, 22)], gallery, 'ali'), null, 're-registering yourself is fine')
assert.equal(findDuplicate([face(555)], gallery, 'new'), null, 'a genuinely new face is accepted')

console.log('all match checks passed')
