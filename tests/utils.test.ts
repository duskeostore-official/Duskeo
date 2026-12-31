import assert from 'node:assert/strict'
import test from 'node:test'
import { rupees, camelToKebab } from '../src/utils/format.ts'
import { sanitizeHref, sanitizeImageUrl, isValidHttpsUrl } from '../src/lib/url.ts'

test('rupees formats valid numbers and guards NaN/Infinity', () => {
  assert.equal(rupees(699), '₹699')
  assert.equal(rupees(1498), '₹1,498')
  assert.equal(rupees(Number.NaN), '₹0')
  assert.equal(rupees(Number.POSITIVE_INFINITY), '₹0')
  assert.equal(rupees(699.4), '₹699')
})

test('camelToKebab converts theme keys properly', () => {
  assert.equal(camelToKebab('bgHeader'), 'bg-header')
  assert.equal(camelToKebab('textOnImage'), 'text-on-image')
  assert.equal(camelToKebab('error'), 'error')
})

test('sanitizeHref blocks javascript: and data: URIs while allowing safe links', () => {
  assert.equal(sanitizeHref('javascript:alert(1)'), '#top')
  assert.equal(sanitizeHref('data:text/html,<script>alert(1)</script>'), '#top')
  assert.equal(sanitizeHref('#collection'), '#collection')
  assert.equal(sanitizeHref('/admin'), '/admin')
  assert.equal(sanitizeHref('https://duskeo.store/foo'), 'https://duskeo.store/foo')
  assert.equal(sanitizeHref('', '#fallback'), '#fallback')
})

test('sanitizeImageUrl allows http/https/relative/data:image and rejects script schemes', () => {
  assert.equal(sanitizeImageUrl('javascript:alert(1)'), '')
  assert.equal(sanitizeImageUrl('data:text/html,hi'), '')
  assert.equal(sanitizeImageUrl('/campaigns/anime.jpeg'), '/campaigns/anime.jpeg')
  assert.equal(sanitizeImageUrl('https://cdn.example.com/a.webp'), 'https://cdn.example.com/a.webp')
  assert.equal(sanitizeImageUrl('data:image/png;base64,abc'), 'data:image/png;base64,abc')
})

test('isValidHttpsUrl requires https scheme', () => {
  assert.equal(isValidHttpsUrl('https://secure.payu.in/_payment'), true)
  assert.equal(isValidHttpsUrl('http://insecure.example.com'), false)
  assert.equal(isValidHttpsUrl('javascript:void(0)'), false)
  assert.equal(isValidHttpsUrl(''), false)
})
